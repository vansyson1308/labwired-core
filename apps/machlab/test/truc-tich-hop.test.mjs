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
import { saidWrong, sheetWrong } from '../truc/doi-chieu.js';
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
const PROGRAMS = { cad3dCommit: '1'.repeat(40), labCommit: '2'.repeat(40), contractSha256: '3'.repeat(64) };
const SCOPE = { tool: 'dau', frame: 'khung', notJudged: ['tay_phu'], unverifiedJoints: ['ray_x', 'truc'], machine: 'NOT_JUDGED' };
const whole = (told, trace) => integration(told, { proof: PROOF, programs: PROGRAMS, scope: SCOPE, traces: [named(trace, 't.json', sha(JSON.stringify(trace)))] });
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
    assert.equal(contradictsWhole({ ...doc, layers: { ...doc.layers, drive: { ...doc.layers.drive, status: 'PASS', basis: 'recomputed' } } }), 'layers.drive');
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
    assert.equal(edited((d) => { Object.assign(d.checks.zMax, { value: 0.02, status: 'PASS', why: null }); }), 'layers.onPath');
    assert.equal(edited((d) => { d.policy.sha256 = '1'.repeat(64); }), 'policy');
    assert.equal(edited((d) => { delete d.checks.closing; }), 'checks.closing');
    assert.equal(edited((d) => { delete d.layers.geometry; }), 'layers.geometry');
    assert.equal(edited((d) => { d.schema = 'hsa.path-integration/v1'; }), 'schema', 'bản 1 không bao giờ được nâng thành đạt');
    // Sửa trọn vẹn, không để lại mâu thuẫn: chỉ còn cách tính lại từ trace, và nó ra số khác.
    const d = structuredClone(doc);
    Object.assign(d.checks.zMax, { value: 0.02, status: 'PASS', why: null });
    for (const l of ['onPath', 'timed', 'timing']) Object.assign(d.layers[l], { status: 'PASS', why: '' });
    d.overall = worstOf([...Object.values(d.layers), ...Object.values(d.checks)].map((x) => x.status));
    assert.deepEqual([contradictsWhole(d), d.overall], [null, 'BLOCKED']);
    assert.ok(Math.abs(report(runOf(late, made.configText, sha), known).layers.total.checks.zMax.value - d.checks.zMax.value) > 0.1);
  });

  test('báo cáo con thiếu, cũ hoặc trượt thì cả chuỗi không đạt', () => {
    const own = (proof) => whole(report(run, { ...known, proof }), made.trace).doc.overall;
    assert.deepEqual([own(null), ...['FAIL', 'INCONCLUSIVE', 'BLOCKED', 'lạ'].map((status) => own({ ...known.proof, status }))], ['BLOCKED', 'FAIL', 'INCONCLUSIVE', 'BLOCKED', 'INCONCLUSIVE']);
    assert.equal(integration(report(run, known), { proof: PROOF, programs: PROGRAMS, scope: SCOPE, traces: [] }).doc.overall, 'BLOCKED');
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

  // Bảy phản ví dụ của QC vòng 10.1 và vài chỗ cùng loại. Mỗi ca sửa một chỗ rồi băm lại, nên mọi mã vẫn khớp nhau.
  describe('sửa một chỗ rồi băm lại', () => {
    const tamper = (edit = () => {}, { rehash = true } = {}) => {
      const trace = structuredClone(made.trace);
      const doc = structuredClone(whole(report(run, known), trace).doc);
      let configText = made.configText;
      edit({ trace, doc, config: (change) => { const c = JSON.parse(configText); change(c); configText = JSON.stringify(c); trace.source.configSha256 = doc.traces[0].configSha256 = sha(configText); } });
      const text = JSON.stringify(trace);
      if (rehash && doc.traces[0]) doc.traces[0].sha256 = sha(text);
      const [i] = report(run, known).ideal;
      return sheetWrong(doc, { traces: [{ text, configText }], proof: PROOF, programs: PROGRAMS, schedule: { startUs: i.fromUs, cycleUs: i.cycleUs, turns: 3, stepsPerTurn: 3200 }, scope: SCOPE, again: whole(report(run, known), made.trace).doc }, sha);
    };
    const NONE = '0'.repeat(64);
    test('đối chứng cùng cách ghi: không thấy gì sai', () => assert.deepEqual(tamper(), []));
    for (const [field, edit, got] of [
      ['policy.sha256', ({ doc }) => { doc.policy.sha256 = NONE; }, NONE],
      ['policy.id', ({ doc }) => { doc.policy.id = 'hsa.timed-policy/v1'; }, 'hsa.timed-policy/v1'],
      ['programs.contractSha256', ({ doc }) => { doc.programs.contractSha256 = NONE; }, NONE],
      ['programs.cad3dCommit', ({ doc }) => { doc.programs.cad3dCommit = 'x'; }, 'x'],
      ['programs.labCommit', ({ doc }) => { doc.programs.labCommit = 'x'; }, 'x'],
      ['schedule.cycleUs', ({ doc }) => { doc.schedule.cycleUs = 500000; }, 500000],
      ['schedule.startUs', ({ doc }) => { doc.schedule.startUs += 1; }],
      ['schedule.stepsPerTurn', ({ doc }) => { doc.schedule.stepsPerTurn = 800; }, 800],
      ['schedule.turns', ({ doc }) => { doc.schedule.turns = 4; }, 4],
      ['schedule', ({ doc }) => { doc.schedule = null; }, null],
      ['schedule.tickUs', ({ doc }) => { doc.schedule.tickUs = 1000; }, 1000],
      ['scope.tool', ({ doc }) => { doc.scope.tool = 'khac'; }, 'khac'],
      ['scope.unverifiedJoints', ({ doc }) => { doc.scope.unverifiedJoints = []; }],
      ['scope.machine', ({ doc }) => { doc.scope.machine = 'PASS'; }, 'PASS'],
      ['checks.xyMax.value', ({ doc }) => { doc.checks.xyMax.value /= 2; }],
      ['checks.deadline.limit', ({ doc }) => { doc.checks.deadline.limit = 2e6; }, 2e6],
      ['layers.onTime.basis', ({ doc }) => { doc.layers.onTime.basis = 'inherited'; }, 'inherited'],
      ['turnEnds[2].model', ({ doc }) => { doc.turnEnds[2].model -= 1; }],
      ['overall', ({ doc }) => { doc.overall = 'INCONCLUSIVE'; }, 'INCONCLUSIVE'],
      ['proof.sha256', ({ doc }) => { doc.proof.sha256 = NONE; }, NONE],
      ['proof.packageSha256', ({ doc }) => { doc.proof.packageSha256 = 'e'.repeat(64); }],
      ['proof.revision', ({ doc }) => { doc.proof.revision = 'R2'; }, 'R2'],
      ['schema', ({ doc }) => { doc.schema = 'hsa.path-integration/v2'; }, 'hsa.path-integration/v2'],
      ['traces.length', ({ doc }) => { doc.traces.push(structuredClone(doc.traces[0])); }, 2],
      ['traces.length', ({ doc }) => { doc.traces = []; }, 0],
      ['traces[0].commands', ({ doc }) => { doc.traces[0].commands = 'schedule'; }, 'schedule'],
      ['traces[0] for.proofSha256', ({ trace }) => { trace.for.proofSha256 = NONE; }, NONE],
      ['traces[0] for.contentHash', ({ trace }) => { trace.for.contentHash = 'e'.repeat(64); }],
      ['traces[0] for.targetSha256', ({ trace }) => { trace.for.targetSha256 = 'e'.repeat(64); }],
      ['traces[0] events[1].angleMod360Deg', ({ trace }) => { trace.events[1].angleMod360Deg = 123; }, 123],
      ['traces[0] events[1].model.angleMod360Deg', ({ trace }) => { trace.events[1].model.angleMod360Deg = 123; }, 123],
      ['traces[0] events[7].angleDeg', ({ trace }) => { trace.events[7].angleDeg += 0.01; }],
      ['traces[0] drive.zeroDeg', ({ trace }) => { trace.drive.zeroDeg = 90; }, 90],
      ['traces[0] clock.cycleUs', ({ trace }) => { trace.clock.cycleUs = 500000; }, 500000],
      ['traces[0] clock.startUs', ({ trace }) => { trace.clock.startUs -= 5; }],
      ['traces[0] source.firmwareSha256', ({ trace, doc }) => { trace.source.firmwareSha256 = doc.traces[0].firmwareSha256 = NONE; }, NONE],
      ['traces[0] drive.step', ({ config }) => config((c) => { c.config.stepsPerTurn = 800; })],
      ['traces[0] events[3].seq', ({ trace }) => { [trace.events[3], trace.events[4]] = [trace.events[4], trace.events[3]]; }, 4],
    ]) test(`${field} sai thì nêu đúng trường đó`, () => {
      const wrong = tamper(edit);
      assert.ok(wrong.some((w) => w.field === field && (got === undefined || w.got === got)), `${field}: ${saidWrong(wrong)}`);
    });
    test('không băm lại thì mã tệp lộ ra', () => assert.ok(tamper(({ trace }) => { trace.id = 'khác'; }, { rehash: false }).some((w) => w.field === 'traces[0].sha256')));
  });

  test('trễ cụm cuối và hụt một bước, dựng từ trace thật: trượt đúng một điều kiện', () => {
    const at = (edit) => { const t = structuredClone(made.trace); edit(t.events); Object.assign(t.source, { commands: 'schedule', firmwareSha256: null }); return whole(report(runOf(t, made.configText, sha), known), t).doc; };
    const angle = (n) => ({ steps: n, angleDeg: (n * 360) / 3200, angleMod360Deg: ((n * 360) / 3200) % 360 });
    assert.deepEqual(failing(at((all) => { for (const e of all) if (e.steps === 9600) e.tUs += 1e6; })), ['deadline']);
    assert.deepEqual(failing(at((all) => { for (const e of all) if (e.steps >= 9500) e.model = angle(e.steps - 1); })), ['phase']);
  });
});
