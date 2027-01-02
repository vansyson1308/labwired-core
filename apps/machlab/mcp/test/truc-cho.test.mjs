// SPDX-License-Identifier: MIT
// Chờ, hủy, quá giờ, gọi lặp và kết quả cũ của công cụ trục. Engine thật; chỉ hạn giờ và lúc hủy là của phép thử.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readLab } from '../../tools/lab-files.mjs';
import { axisTools } from '../truc.mjs';

const BUILD = { cad3dCommit: '1'.repeat(40), labCommit: '2'.repeat(40), contractSha256: '3'.repeat(64) };
const open = [];
const tools = (options) => { const all = {}; const axis = axisTools((name, _d, _i, _o, run) => { all[name] = run; }, readLab(), options); open.push(axis); return all; };
after(() => { for (const a of open) a.dispose(); });
const config = { stepsPerTurn: 800, speedDegPerS: 720, program: [{ do: 'home' }, { do: 'turn', degrees: 90 }] };
const never = new AbortController().signal;

test('gọi lặp cùng cấu hình ra cùng mã, và không trộn với lần chạy khác', async () => {
  const t = tools({ build: BUILD });
  const [a, b] = await Promise.all([t.lab_run_axis(config, never), t.lab_run_axis({ ...config, speedDegPerS: 700 }, never)]);
  const again = await t.lab_run_axis(config, never);
  assert.equal(again.run, a.run);
  assert.notEqual(b.run, a.run);
  const strip = ({ waited, ...rest }) => rest;
  assert.deepEqual(strip(again), strip(a));
  // Bản đóng gói biết mã của chính nó: không nhận lời khác.
  const ask = { run: a.run, mechanism: { contentHash: 'c'.repeat(64), targetSha256: null, proofSha256: null, packageSha256: null, revision: null }, grid: null, poses: [], target: null, proof: null, scope: null };
  await assert.rejects(t.lab_report_axis_run({ ...ask, programs: { ...BUILD, contractSha256: '0'.repeat(64) } }), { code: 'programs-mismatch' });
  assert.equal((await t.lab_report_axis_run({ ...ask, programs: null })).programsFrom, 'build');
  // Chưa có tư thế nào thì bị chặn, không phải đạt; và không có báo cáo tích hợp nào.
  const none = await t.lab_report_axis_run({ ...ask, programs: null });
  assert.deepEqual([none.overall, none.onPath, none.onTime, none.integration], ['BLOCKED', 'BLOCKED', 'BLOCKED', null]);
});

test('hủy giữa chừng và quá giờ đều dừng sạch, không giữ kết quả dở, lần sau vẫn chạy được', async () => {
  const t = tools({});
  const stop = new AbortController();
  const going = t.lab_run_axis({ ...config, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] }, stop.signal);
  setTimeout(() => stop.abort(new Error('người dùng hủy')), 20);
  await assert.rejects(going, /hủy/);
  const good = await t.lab_run_axis(config, never);
  assert.equal(good.final.homed, true);
  const short = tools({ timeoutMs: 30 });
  await assert.rejects(short.lab_run_axis({ ...config, stepsPerTurn: 3200, speedDegPerS: 360, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] }, never), { code: 'timeout' });
});

test('lần chạy đã bị đẩy khỏi bộ nhớ thì nói đã mất và chỉ cách lấy lại, không dùng số cũ', async () => {
  const t = tools({});
  const first = await t.lab_run_axis(config, never);
  for (let k = 0; k < 8; k += 1) await t.lab_run_axis({ ...config, speedDegPerS: 600 + 10 * k }, never);
  await assert.rejects(t.lab_read_axis_run({ run: first.run, what: 'steps', offset: 0, limit: 1, every: 1 }), { code: 'run-gone' });
  assert.equal((await t.lab_run_axis(config, never)).run, first.run);
});
