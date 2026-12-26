// SPDX-License-Identifier: MIT
// Báo cáo tách sai số. Nguồn tư thế ở đây là GIẢ: tay quay X = 12·cos θ, hoặc chính đường mục tiêu cộng một
// sai lệch biết trước. Nó chỉ thử phép so sánh, không nói gì về cơ cấu nào.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { LIMITS_MM, poseTable, report, targetAt } from '../truc/bao-cao.js';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';

const lab = readAxisLab();
const engines = [0, 1, 2].map(() => axisEngine({ lab, watchdogMs: 60000 }));
after(() => { for (const e of engines) e.dispose(); });
const HOME = { do: 'home' };
const run = async (i, config) => (await runAxis(engines[i], { stepsPerTurn: 800, speedDegPerS: 360, ...config })).trace;
const angles = (t) => [...new Set(t.rows.filter((r) => r[1] !== null).flatMap((r) => [r[3], r[5]]))];
const crank = (d) => [12 * Math.cos((d * Math.PI) / 180), 0, 0];

const P = { A: [-4, -2], B: [-2, 2], C: [0, 1], D: [1, -1], E: [4, 1] };
const TEN_B = [[0, 'A', 2.5], [30, 'A', 0], [60, 'B', 0], [90, 'C', 0], [120, 'C', 2.5], [150, 'D', 2.5], [180, 'D', 0], [210, 'E', 0], [240, 'E', 2.5], [330, 'A', 2.5], [360, 'A', 2.5]]
  .map(([deg, p, z]) => ({ deg, at: [...P[p], z] })).flatMap((x, i, all) => (i ? [{ fromDeg: all[i - 1].deg, toDeg: x.deg, from: all[i - 1].at, to: x.at }] : []));
const onTarget = (d) => targetAt(TEN_B, d).at;

test('ngưỡng ở đây đúng bằng tiêu chí đã chốt của bài vẽ', { skip: !existsSync(join(import.meta.dirname, '../../hardware-demo/ve-duong/tieu-chi.json')) && 'không có ứng dụng cạnh bên' }, () => {
  const t = JSON.parse(readFileSync(join(import.meta.dirname, '../../hardware-demo/ve-duong/tieu-chi.json'), 'utf8'));
  const timed = t.chay_theo_thoi_gian;
  assert.deepEqual(LIMITS_MM, { xyMax: t.xy_max_mm, xyRms: t.xy_rms_mm, zDraw: t.z_ve_mm, zTravel: t.z_chuyen_it_nhat_mm, zSchedule: t.z_theo_lich_mm, xyLift: t.xy_khi_nhac_ha_mm, lostStep: timed.mat_buoc_xy_mm, gridUs: timed.luoi_us });
  assert.deepEqual([timed.xy_max_mm, timed.xy_rms_mm, timed.z_chuyen_it_nhat_mm], [t.xy_max_mm, t.xy_rms_mm, t.z_chuyen_it_nhat_mm], 'chạy theo thời gian không được ngưỡng rộng hơn');
});

test('lịch mục tiêu: đúng ở mốc, giữa đoạn và khi qua vòng', () => {
  assert.deepEqual([onTarget(0), onTarget(60), onTarget(360), onTarget(-150)], [[-4, -2, 2.5], [-2, 2, 0], [-4, -2, 2.5], [4, 1, 0]]);
  assert.deepEqual([onTarget(45), targetAt(TEN_B, 135).kind, targetAt(TEN_B, 45).kind, targetAt(TEN_B, 350).kind], [[-3, 0, 0], 'travel', 'draw', 'hold']);
});

describe('tách sai số', { concurrency: 3 }, () => {
  test('mất một bước: 0,09425 mm ở 90°, dưới ngưỡng; mất nhiều bước thì quá', async () => {
    const [one, many] = await Promise.all([1, 5].map((count, i) => run(i, { program: [HOME, { do: 'move', steps: 200 }], fault: { kind: 'lost_steps', afterPulse: 50, count } })));
    const a = report(one, poseTable(angles(one).map((d) => [d, ...crank(d)])));
    assert.ok(Math.abs(a.layers.lostSteps.worst.mm - 0.09425) < 5e-6);
    assert.deepEqual([a.layers.lostSteps.worst.commandDeg, a.layers.lostSteps.state, a.layers.timing.state, a.overall], [90, 'PASS', 'BLOCKED', 'BLOCKED']);
    const b = report(many, poseTable(angles(many).map((d) => [d, ...crank(d)])));
    assert.deepEqual([b.layers.lostSteps.state, b.layers.drive.state, b.overall], ['FAIL', 'PASS', 'FAIL']);
    // Bỏ tư thế của một góc: phần còn lại vẫn sạch cũng chỉ là chưa kết luận.
    const c = report(one, poseTable(angles(one).slice(1).map((d) => [d, ...crank(d)])));
    assert.deepEqual([c.layers.poses.state, c.layers.poses.missing, c.layers.lostSteps.state], ['INCONCLUSIVE', 1, 'INCONCLUSIVE']);
  });

  test('bài 10B, đầu công tác trùng mục tiêu: 800 bước vẫn quá ngưỡng theo thời gian, 3200 bước thì đạt', async () => {
    const program = [HOME, { do: 'turn', degrees: 360 }];
    const [coarse, fine] = await Promise.all([800, 3200].map((stepsPerTurn, i) => run(i, { stepsPerTurn, program })));
    const [a, b] = [coarse, fine].map((t) => report(t, onTarget, { segments: TEN_B }));
    for (const r of [a, b]) assert.deepEqual([r.layers.geometry.state, r.layers.geometry.worst.mm, r.layers.geometry.zTravelLowest.mm], ['PASS', 0, 2.5]);
    // Tính tay: tốc độ lớn nhất của s là 15/8 mỗi đoạn; đoạn EA dài √73 trong 90°, AB dài √20 trong 30°.
    const lag = (n) => Math.max(...[[Math.sqrt(20), 30], [Math.sqrt(73), 90]].map(([len, d]) => (len * 1.875 * (360 / n)) / d));
    assert.ok(Math.abs(a.layers.timing.worst.mm - lag(800)) < 1e-3, `${a.layers.timing.worst.mm} so với ${lag(800)}`);
    assert.ok(Math.abs(b.layers.timing.worst.mm - lag(3200)) < 1e-3);
    assert.deepEqual([a.layers.timing.state, a.overall, b.layers.timing.state, b.overall], ['FAIL', 'FAIL', 'PASS', 'PASS']);
  });

  test('cơ cấu lệch pha 10° bị bắt ở tầng hình học, dù trục chạy đúng', async () => {
    const t = await run(2, { stepsPerTurn: 800, program: [HOME, { do: 'turn', degrees: 360 }] });
    const r = report(t, (d) => onTarget(d - 10), { segments: TEN_B });
    assert.deepEqual([r.layers.drive.state, r.layers.lostSteps.state, r.layers.geometry.state, r.overall], ['PASS', 'PASS', 'FAIL', 'FAIL']);
  });
});
