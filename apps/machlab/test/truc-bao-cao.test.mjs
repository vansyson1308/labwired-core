// SPDX-License-Identifier: MIT
// Báo cáo tách sai số. Nguồn tư thế ở đây là GIẢ: tay quay X = 12·cos θ, hoặc chính đường mục tiêu cộng một
// sai lệch biết trước. Nó chỉ thử phép so sánh, không nói gì về cơ cấu nào.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { RIGID, LIMITS_MM, anglesOf, integration, poseTable, readTarget, report, targetAt } from '../truc/bao-cao.js';
import { CLOCK_US, POLICY, POLICY_SHA256, TIMED } from '../truc/theo-gio.js';
import { SLOW_MS } from './cham.mjs';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';

const lab = readAxisLab();
const engines = [0, 1, 2].map(() => axisEngine({ lab, watchdogMs: SLOW_MS }));
after(() => { for (const e of engines) e.dispose(); });
const HOME = { do: 'home' };
const run = async (i, config) => (await runAxis(engines[i], { stepsPerTurn: 800, speedDegPerS: 360, ...config })).trace;
const crank = (d) => [12 * Math.cos((d * Math.PI) / 180), 0, 0];

const P = { A: [-4, -2], B: [-2, 2], C: [0, 1], D: [1, -1], E: [4, 1] };
const ROWS = [[0, 'A', 2.5], [30, 'A', 0, 'lower'], [60, 'B', 0, 'draw'], [90, 'C', 0, 'draw'], [120, 'C', 2.5, 'lift'], [150, 'D', 2.5, 'travel'], [180, 'D', 0, 'lower'], [210, 'E', 0, 'draw'], [240, 'E', 2.5, 'lift'], [330, 'A', 2.5, 'travel'], [360, 'A', 2.5, 'dwell']];
const TARGET = {
  schema: 'hsa.path-target/v1', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
  start: { angle: 0, at: [...P.A, 2.5] }, segments: ROWS.slice(1).map(([to, p, z, kind]) => ({ kind, to, at: [...P[p], z] })),
};
const GOAL = readTarget(TARGET);
const onTarget = (d) => targetAt(GOAL, d).at;
/** Bằng chứng cơ khí GIẢ, chỉ để thử phép ghép tầng. Tốc độ lớn nhất tính tay: s′ lớn nhất là 15/8. */
const PROOF = { status: 'PASS', fastest: { xyMmPerDeg: (Math.sqrt(20) * 1.875) / 30 } };

test('ngưỡng ở đây đúng bằng tiêu chí đã chốt của bài vẽ', { skip: !existsSync(join(import.meta.dirname, '../../hardware-demo/ve-duong/tieu-chi.json')) && 'không có ứng dụng cạnh bên' }, () => {
  const t = JSON.parse(readFileSync(join(import.meta.dirname, '../../hardware-demo/ve-duong/tieu-chi.json'), 'utf8'));
  const timed = t.chay_theo_thoi_gian;
  assert.deepEqual(LIMITS_MM, { xyMax: t.xy_max_mm, xyRms: t.xy_rms_mm, zDraw: t.z_ve_mm, zTravel: t.z_chuyen_it_nhat_mm, zSchedule: t.z_theo_lich_mm, xyLift: t.xy_khi_nhac_ha_mm, closing: t.khep_kin_mm, lostStep: timed.mat_buoc_xy_mm });
  assert.deepEqual(TIMED, { xyMax: timed.xy_max_mm, xyRms: timed.xy_rms_mm, zMax: timed.z_theo_lich_mm, zDrawing: timed.z_ve_mm, zClear: timed.z_chuyen_it_nhat_mm, xyLifting: timed.xy_khi_nhac_ha_mm, closing: timed.khep_kin_mm, turns: timed.so_vong, phase: timed.lech_pha_buoc });
  assert.deepEqual([CLOCK_US, POLICY, POLICY_SHA256], [timed.dong_ho_us, t.chinh_sach_theo_gio.id, t.chinh_sach_theo_gio.sha256]);
  for (const k of ['xy_max_mm', 'xy_rms_mm', 'z_ve_mm', 'z_chuyen_it_nhat_mm', 'z_theo_lich_mm', 'xy_khi_nhac_ha_mm', 'khep_kin_mm', 'so_vong']) assert.equal(timed[k], t[k], `${k}: chạy theo thời gian không được khác ngưỡng hình học`);
});

test('lịch mục tiêu: đúng ở mốc, giữa đoạn và khi qua vòng', () => {
  assert.deepEqual([onTarget(0), onTarget(60), onTarget(360), onTarget(-150)], [[-4, -2, 2.5], [-2, 2, 0], [-4, -2, 2.5], [4, 1, 0]]);
  assert.deepEqual([onTarget(45), targetAt(GOAL, 135).kind, targetAt(GOAL, 45).kind, targetAt(GOAL, 350).kind, targetAt(GOAL, 60).id], [[-3, 0, 0], 'travel', 'draw', 'dwell', 's3']);
});

test('đề không đọc được cho chắc thì từ chối; ngưỡng rộng hơn không được dùng và được nêu tên', () => {
  for (const wrong of [{ schema: 'hsa.path-target/v2' }, { law: 'line' }, { units: { length: 'in', angle: 'deg' } }, { segments: TARGET.segments.slice(0, -1) }]) assert.throws(() => readTarget({ ...TARGET, ...wrong }), { code: 'bad-target' });
  const loose = readTarget({ ...TARGET, tolerance: { xyMax: 0.2, xyRms: 0.02 }, levels: { clear: 1 } });
  assert.deepEqual([loose.limits.xyMax, loose.limits.xyRms, loose.wider], [0.1, 0.02, ['xyMax', 'zTravel', 'lostStep']]);
});

describe('tách sai số', { concurrency: 3 }, () => {
  test('mức cao đặt đúng bằng độ cao đi chuyển: hụt vài phần triệu mm vẫn là hụt, và lời báo đọc ra được', async () => {
    const t = await run(0, { stepsPerTurn: 3200, program: [HOME, { do: 'turn', degrees: 360 }] });
    const low = (d) => { const [x, y, z] = onTarget(d); return [x, y, z - 4e-6]; };
    const a = report(t, { target: { ...TARGET, levels: { clear: 2.5 } }, poseOf: poseTable(anglesOf(t).map((d) => [d, ...low(d)])), proof: PROOF });
    assert.equal(a.layers.geometry.state, 'FAIL');
    assert.match(a.layers.geometry.why.join(' '), /Z chỉ còn 2,499996 mm, phải từ 2,5 trở lên/);
  });

  test('mất một bước: 0,09425 mm ở 90°, dưới ngưỡng; mất nhiều bước thì quá', async () => {
    const [one, many] = await Promise.all([1, 5].map((count, i) => run(i, { program: [HOME, { do: 'move', steps: 200 }], fault: { kind: 'lost_steps', afterPulse: 50, count } })));
    const table = (t) => poseTable(anglesOf(t).map((d) => [d, ...crank(d)]));
    const a = report(one, { poseOf: table(one) });
    assert.ok(Math.abs(a.layers.stepLoss.worst.mm - 0.09425) < 5e-6);
    assert.deepEqual([a.layers.stepLoss.worst.commandDeg, a.layers.stepLoss.state, a.layers.mechanical.state, a.layers.geometry.state, a.layers.total.state, a.overall], [90, 'PASS', 'BLOCKED', 'BLOCKED', 'BLOCKED', 'BLOCKED']);
    const b = report(many, { poseOf: table(many) });
    assert.deepEqual([b.layers.stepLoss.state, b.layers.drive.state, b.overall], ['FAIL', 'PASS', 'FAIL']);
    // Bỏ tư thế của một góc: phần còn lại vẫn sạch cũng chỉ là chưa kết luận, trừ khi có cận đã chứng minh cho mọi góc.
    const holey = poseTable(anglesOf(one).slice(0, -1).map((d) => [d, ...crank(d)]));
    const c = report(one, { poseOf: holey });
    assert.deepEqual([c.angles.missing, c.layers.stepLoss.state, c.layers.stepLoss.worst?.bound], [1, 'INCONCLUSIVE', undefined]);
    const d = report(one, { poseOf: holey, proof: { status: 'PASS', fastest: { xyMmPerDeg: (12 * Math.PI) / 180 } } });
    assert.deepEqual([d.layers.stepLoss.state, d.layers.stepLoss.worst.bound], ['PASS', true]);
    assert.deepEqual([d.layers.mechanical.state, d.layers.mechanical.why], ['PASS', [RIGID]], 'cơ khí đạt thì phải nói luôn phần chưa kiểm');
    assert.deepEqual(Object.values(report(one).layers).map((l) => l.state).filter((x) => x === 'PASS').length, 1, 'không có tư thế nào thì chỉ firmware được đạt');
  });

  test('bài 10B, đầu công tác trùng mục tiêu: 800 bước vẫn quá ngưỡng theo thời gian, 3200 bước thì đạt', async () => {
    const program = [HOME, { do: 'turn', degrees: 1080 }];
    const [coarse, fine] = await Promise.all([800, 3200].map((stepsPerTurn, i) => run(i, { stepsPerTurn, program })));
    const [a, b] = [coarse, fine].map((t) => report(t, { poseOf: onTarget, target: TARGET, proof: PROOF }));
    for (const r of [a, b]) { assert.deepEqual([r.layers.geometry.state, r.layers.geometry.zTravelLowest.mm], ['PASS', 2.5]); assert.ok(r.layers.geometry.worst.mm < 1e-9); }
    // Tính tay: tốc độ lớn nhất của s là 15/8 mỗi đoạn; đoạn EA dài √73 trong 90°, AB dài √20 trong 30°.
    const lag = (n) => Math.max(...[[Math.sqrt(20), 30], [Math.sqrt(73), 90]].map(([len, d]) => (len * 1.875 * (360 / n)) / d));
    for (const [r, n] of [[a, 800], [b, 3200]]) {
      for (const l of ['timing', 'total']) assert.ok(Math.abs(r.layers[l].worst.mm - lag(n)) < 1e-3, `${l} ${r.layers[l].worst.mm} so với ${lag(n)}`);
      assert.ok(Math.abs(r.layers.quantization.worst.mm - lag(n) / 2) < 1e-9);
    }
    assert.deepEqual([a.layers.quantization.state, a.layers.timing.state, a.layers.total.state, a.overall], ['PASS', 'FAIL', 'FAIL', 'FAIL']);
    assert.deepEqual([...Object.values(b.layers).map((l) => l.state), b.overall], Array(8).fill('PASS'));
    // Bằng chứng cơ khí thiếu hoặc chưa đạt thì không tầng nào của Mạch Lab bù được.
    assert.equal(report(fine, { poseOf: onTarget, target: TARGET }).overall, 'BLOCKED');
    assert.equal(report(fine, { poseOf: onTarget, target: TARGET, proof: { ...PROOF, status: 'INCONCLUSIVE' } }).overall, 'INCONCLUSIVE');
    const names = { proof: { revision: 'R1' }, programs: {}, scope: { tool: 'dau', frame: 'khung', notJudged: [], unverifiedJoints: [], machine: 'NOT_JUDGED' }, traces: [{ file: 'a.json', sha256: '0'.repeat(64), commands: 'firmware_simulated', firmwareSha256: '1'.repeat(64), configSha256: '2'.repeat(64) }] };
    assert.deepEqual([integration(b, names).doc.overall, integration(b, { ...names, traces: [] }).doc.overall, integration(a, names).doc.layers.timing.status], ['PASS', 'BLOCKED', 'FAIL']);
  });

  test('cơ cấu lệch pha 10° bị bắt ở tầng hình học, dù trục chạy đúng', async () => {
    const t = await run(2, { stepsPerTurn: 800, program: [HOME, { do: 'turn', degrees: 360 }] });
    const r = report(t, { poseOf: (d) => onTarget(d - 10), target: TARGET, proof: PROOF });
    assert.deepEqual([r.layers.drive.state, r.layers.stepLoss.state, r.layers.geometry.state, r.overall], ['PASS', 'PASS', 'FAIL', 'FAIL']);
  });
});
