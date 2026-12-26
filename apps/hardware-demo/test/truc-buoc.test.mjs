// SPDX-License-Identifier: MIT
// Firmware một trục trên engine LabWired thật của repo: vết chân ra lịch góc, và vết bị sửa thì bị bắt.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { readSchedule } from '../angle-source.mjs';
import { capture, schedule, steps } from '../e2e/truc-buoc/chay.mjs';

const REPO = join(import.meta.dirname, '../../..');
const AXIS = { axis: 'truc', homeDeg: 0, direction: 1, stepsPerTurn: 800, every: 10 };

test('lệnh +120 rồi −50: đếm trên chân, quay đầu đúng chỗ, lịch đọc được và khai là firmware', async () => {
  const t = await capture(REPO, ['+120', '-50']);
  assert.deepEqual([t.said, steps(t).length, steps(t).at(-1).step], [['T,120,120', 'T,50,70'], 170, 70]);
  const s = readSchedule(schedule(t, AXIS), { joint: 'truc', min: 0, max: 360 });
  assert.deepEqual([s.source, s.samples[0].step, Math.max(...s.samples.map((x) => x.step)), s.angles.at(-1)], ['firmware', 0, 120, 31.5]);
  const bend = (change) => { const c = structuredClone(t); change(c); return () => steps(c); };
  const [up] = [t.edges.findIndex(([, pin, v]) => pin === 'STEP' && v)];
  for (const [name, change] of Object.entries({
    'mất một xung': (c) => c.edges.splice(up, 2), 'mất một sườn': (c) => c.edges.splice(up, 1), 'thêm một xung': (c) => { const e = c.edges.at(-1)[0]; c.edges.push([e + 100, 'STEP', 1], [e + 180, 'STEP', 0]); },
    'bỏ lần đổi chiều': (c) => c.edges.splice(c.edges.findLastIndex(([, pin]) => pin === 'DIR'), 1), 'sửa lời firmware': (c) => { c.said[1] = 'T,50,71'; }, 'sửa lệnh': (c) => { c.commands[0] = '+121'; }, 'đảo thứ tự': (c) => c.edges.reverse(),
  })) assert.throws(bend(change), /Firmware một trục/, name);
});

test('lệnh hỏng: firmware báo lỗi, không phát xung nào', async () => {
  const t = await capture(REPO, ['+0', '7', '+99999', '-1']);
  assert.deepEqual([t.said, t.edges.filter(([, pin, v]) => pin === 'STEP' && v).length], [['E', 'E', 'E', 'T,1,-1'], 1]);
});
