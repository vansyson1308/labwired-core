// SPDX-License-Identifier: MIT
// Tầng tích hợp: một trace đúng lược đồ, đúng thứ tự, đúng cấu hình và đúng mã băm vẫn có thể sai mục tiêu.
// Lịch bị dời ở đây là NGUỒN THỬ (commands "schedule"), không phải lịch mà firmware từng phát. Đường của sản
// phẩm là lab_run_axis, và nó không nhận trace từ ngoài.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { lateBunch } from '../../hardware-demo/e2e/noi-duong.mjs';
import { contradictsWhole, integration, readTarget, report, targetAt, worstOf } from '../truc/bao-cao.js';
import { SLOW_MS } from './cham.mjs';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';
import { breaks, driveTrace, named, runOf } from '../truc/hsa-trace.js';

const sha = (x) => createHash('sha256').update(x).digest('hex');
const [A, B, C, D, E] = [[-4, -2], [-2, 2], [0, 1], [1, -1], [4, 1]];
const at = (p, z) => [...p, z];
const TARGET = {
  schema: 'hsa.path-target/v1', title: 'x', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345', start: { angle: 0, at: at(A, 2.5) },
  segments: [[30, 'lower', A, 0], [60, 'draw', B, 0], [90, 'draw', C, 0], [120, 'lift', C, 2.5], [150, 'travel', D, 2.5], [180, 'lower', D, 0], [210, 'draw', E, 0], [240, 'lift', E, 2.5], [330, 'travel', A, 2.5], [360, 'dwell', A, 2.5]].map(([to, kind, p, z], i) => ({ id: `d${i}`, kind, to, at: at(p, z) })),
  levels: { drawing: 0, clear: 2 }, tolerance: { xyMax: 0.1, xyRms: 0.05, zMax: 0.1, zDrawing: 0.05, xyLifting: 0.05, closing: 0.01 },
};
const GOAL = readTarget(TARGET);
const poseOf = (d) => targetAt(GOAL, d).at;
const known = { poseOf, target: TARGET, proof: { status: 'PASS', fastest: { xyMmPerDeg: (Math.sqrt(20) * 1.875) / 30 } } };
const PROOF = { sha256: 'c'.repeat(64), packageSha256: 'd'.repeat(64), contentHash: 'a'.repeat(64), targetSha256: 'b'.repeat(64), revision: 'R1' };
const whole = (told, trace) => integration(told, { proof: PROOF, programs: {}, traces: [named(trace, 't.json', sha(JSON.stringify(trace)))] });
const failing = (doc) => Object.entries(doc.checks).filter(([, c]) => c.status !== 'PASS').map(([n]) => n);

const engine = axisEngine({ lab: readAxisLab(), watchdogMs: SLOW_MS });
after(() => engine.dispose());
let run;
let made;
before(async () => {
  run = (await runAxis(engine, { stepsPerTurn: 3200, speedDegPerS: 360, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] })).trace;
  made = driveTrace(run, { contentHash: PROOF.contentHash, targetSha256: PROOF.targetSha256, proofSha256: PROOF.sha256 }, sha);
});

describe('tầng tích hợp', { concurrency: false }, () => {
  test('đọc ngược trace đã lưu ra đúng báo cáo của lần chạy', () => {
    const [own, back] = [report(run, known), report(runOf(made.trace, made.configText, sha), known)];
    assert.deepEqual([back.overall, own.overall], ['PASS', 'PASS']);
    for (const [name, c] of Object.entries(own.layers.total.checks)) {
      const b = back.layers.total.checks[name];
      assert.equal(b.status, c.status, name);
      assert.ok(b.value === c.value || Math.abs(b.value - c.value) < 1e-9, `${name}: ${b.value} và ${c.value}`);
    }
    assert.deepEqual([contradictsWhole(whole(own, made.trace).doc), whole(own, made.trace).doc.overall], [null, 'PASS']);
  });

  test('cụm xung bị dời, trace vẫn hợp lệ mọi mặt: trượt vì Z lệch lịch, không phải vì mã băm', () => {
    const late = lateBunch(made.trace);
    assert.deepEqual([breaks(late), late.source.configSha256, late.events.length], [null, sha(made.configText), made.trace.events.length]);
    const told = report(runOf(late, made.configText, sha), known);
    const { doc } = whole(told, late);
    assert.deepEqual([doc.overall, doc.layers.timed.status, doc.layers.drive.status, failing(doc)], ['FAIL', 'FAIL', 'BLOCKED', ['zMax']]);
    const z = doc.checks.zMax;
    assert.ok(z.value > 0.18 && z.limit === 0.1 && z.angleDeg > 0 && z.angleDeg < 30, JSON.stringify(z));
    assert.equal(doc.checks.xyMax.value, whole(report(run, known), made.trace).doc.checks.xyMax.value, 'XY không đổi: nhìn mình XY thì không bao giờ thấy');
    // Đổi nhãn nguồn thành firmware mà không có firmware nào phát lịch đó: không qua được luật của báo cáo.
    assert.equal(contradictsWhole({ ...doc, layers: { ...doc.layers, drive: { ...doc.layers.drive, status: 'PASS' } } }), 'layers.drive');
  });

  test('lịch thử không lệch gì vẫn không thành đạt', () => {
    const same = lateBunch(made.trace, { us: 0 });
    const { doc } = whole(report(runOf(same, made.configText, sha), known), same);
    assert.deepEqual([failing(doc), doc.layers.timed.status, doc.overall], [[], 'PASS', 'BLOCKED']);
  });

  test('sửa số rồi băm lại: báo cáo tự mâu thuẫn, hoặc chạy lại phép chấm ra số khác', () => {
    const late = lateBunch(made.trace);
    const { doc } = whole(report(runOf(late, made.configText, sha), known), late);
    const edited = (change) => { const d = structuredClone(doc); change(d); return contradictsWhole(d); };
    assert.equal(edited((d) => { d.overall = 'PASS'; }), 'overall');
    assert.equal(edited((d) => { d.checks.zMax.status = 'PASS'; }), 'checks.zMax');
    assert.equal(edited((d) => { d.checks.zMax.limit = 0.5; d.checks.zMax.status = 'PASS'; }), 'checks.zMax');
    assert.equal(edited((d) => { Object.assign(d.checks.zMax, { value: 0.02, status: 'PASS', why: null }); }), 'layers.timed');
    assert.equal(edited((d) => { d.policy.sha256 = '1'.repeat(64); }), 'policy');
    assert.equal(edited((d) => { delete d.checks.closing; }), 'checks.closing');
    assert.equal(edited((d) => { delete d.layers.geometry; }), 'layers.geometry');
    assert.equal(edited((d) => { d.schema = 'hsa.path-integration/v1'; }), 'schema', 'bản 1 không bao giờ được nâng thành đạt');
    // Sửa trọn vẹn, không để lại mâu thuẫn: chỉ còn cách tính lại từ trace, và nó ra số khác.
    const d = structuredClone(doc);
    Object.assign(d.checks.zMax, { value: 0.02, status: 'PASS', why: null });
    for (const l of ['timed', 'timing']) Object.assign(d.layers[l], { status: 'PASS', why: '' });
    d.overall = worstOf([...Object.values(d.layers), ...Object.values(d.checks)].map((x) => x.status));
    assert.deepEqual([contradictsWhole(d), d.overall], [null, 'BLOCKED']);
    assert.ok(Math.abs(report(runOf(late, made.configText, sha), known).layers.total.checks.zMax.value - d.checks.zMax.value) > 0.1);
  });

  test('báo cáo con thiếu, cũ hoặc trượt thì cả chuỗi không đạt', () => {
    const own = (proof) => whole(report(run, { ...known, proof }), made.trace).doc.overall;
    assert.deepEqual([own(null), ...['FAIL', 'INCONCLUSIVE', 'BLOCKED', 'lạ'].map((status) => own({ ...known.proof, status }))], ['BLOCKED', 'FAIL', 'INCONCLUSIVE', 'BLOCKED', 'INCONCLUSIVE']);
    assert.equal(integration(report(run, known), { proof: PROOF, programs: {}, traces: [] }).doc.overall, 'BLOCKED');
  });

  test('cấu hình tráo, công tắc gốc biết góc, xung trùng giờ', () => {
    const edited = (change) => { const t = structuredClone(made.trace); change(t); return t; };
    assert.throws(() => runOf(made.trace, `${made.configText} `, sha), { code: 'trace-config' });
    const other = made.configText.replace('"stepsPerTurn":3200', '"stepsPerTurn":800');
    assert.throws(() => runOf(edited((t) => { t.source.configSha256 = sha(other); }), other, sha), { code: 'trace-config' }, 'mã khớp nhưng cấu hình nói bước khác');
    assert.equal(breaks(edited((t) => { t.events[0].observed.angleDeg = 0; })), 'trace_home');
    const twin = edited((t) => { const s = t.events.filter((e) => e.kind === 'step'); s[500].tUs = s[499].tUs; });
    assert.equal(breaks(twin), null, 'định dạng cho phép');
    assert.equal(report(runOf(twin, made.configText, sha), known).overall, 'BLOCKED');
  });
});
