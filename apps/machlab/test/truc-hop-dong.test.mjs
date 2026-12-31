// SPDX-License-Identifier: MIT
// Trace trao đổi với CAD3D. Lược đồ và ví dụ hỏng là của CAD3D, đọc thẳng từ một checkout của commit đã ghim
// (CAD3D_SRC); không có checkout thì phần đó bỏ qua và nói rõ, không có bản chép riêng nào ở đây.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { anglesOf, contradictsWhole, integration, readTarget, report, targetAt } from '../truc/bao-cao.js';
import { SLOW_MS } from './cham.mjs';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';
import { breaks, driveTrace, named } from '../truc/hsa-trace.js';
import { CHECKS, POLICY, POLICY_SHA256, TIMED, VERDICTS, deadlineUs } from '../truc/theo-gio.js';

const sha = (x) => createHash('sha256').update(x).digest('hex');
const engine = axisEngine({ lab: readAxisLab(), watchdogMs: SLOW_MS });
after(() => engine.dispose());
const mechanism = { contentHash: 'a'.repeat(64), targetSha256: 'b'.repeat(64), proofSha256: null };
const HOME = { do: 'home' };
const run = async (config) => (await runAxis(engine, { stepsPerTurn: 200, speedDegPerS: 720, ...config })).trace;
const made = async (config) => { const r = await run(config); return { run: r, ...driveTrace(r, mechanism, sha) }; };

test('trace theo hợp đồng: số bước, chiều, đứng, công tắc và bước mất đều nằm đúng chỗ', async () => {
  const { trace: t, run: r, text, configText } = await made({ program: [HOME, { do: 'move', steps: 20 }, { do: 'wait', ms: 5 }, { do: 'move', steps: -30 }], fault: { kind: 'lost_steps', afterPulse: 9, count: 1 } });
  assert.equal(breaks(t), null);
  assert.deepEqual([t.drive.step, t.clock.cycleUs, t.source.configSha256, JSON.parse(text).id], [{ num: 9, den: 5 }, 500000, sha(configText), t.id]);
  assert.equal(t.clock.startUs, Math.round(r.rows.find((x) => x[1] === 1)[0] - 2500));
  const steps = t.events.filter((e) => e.kind === 'step');
  assert.deepEqual([steps.length, steps.at(-1).steps, steps.at(-1).model.steps, steps.at(-1).angleMod360Deg], [50, -10, -11, 342]);
  assert.deepEqual(t.events.filter((e) => e.kind === 'fault').map((e) => [e.steps, e.model.steps]), [[10, 9]]);
  assert.deepEqual([t.events[0].observed.active, t.events.filter((e) => e.kind === 'hold').length, t.events.filter((e) => e.kind === 'direction').length], [true, 1, 1]);
  // Công tắc đọc góc của mô hình, không phải của lệnh: bước mất ở trong vùng thì nó mở trễ đúng một bước.
  assert.deepEqual(t.events.filter((e) => e.kind === 'sensor').map((e) => [e.model.steps, e.observed.active]).slice(0, 2), [[5, false], [4, true]]);
});

test('không về gốc thì không có trace; mất gốc giữa chừng thì trace dừng ở đó', async () => {
  await assert.rejects(made({ program: [HOME], fault: { kind: 'home_stuck', afterPulse: -1, level: 0 } }), { code: 'no-home' });
  const { trace: t } = await made({ program: [HOME, { do: 'move', steps: 8 }, { do: 'restart' }] });
  assert.deepEqual([t.events.filter((e) => e.kind === 'step').length, t.events.at(-1).kind, t.events.at(-1).steps], [8, 'stop', 8]);
  await assert.rejects(made({ startDeg: -90.5 }), { code: 'off-grid' });
});

const src = process.env.CAD3D_SRC;
/** Hợp đồng vòng 11 nằm trên bản vòng 10 và không đổi byte nào của bản đó. */
const contract11 = src && join(src, 'docs/round11-contract.json');
const contract = src && join(src, 'docs/round10-contract.json');
test('đúng lược đồ và luật của CAD3D, và bắt được mọi ví dụ hỏng của họ', { skip: !(contract && existsSync(contract11)) && 'chưa đặt CAD3D_SRC tới checkout đã ghim' }, async () => {
  const Ajv = createRequire(import.meta.url)('ajv/dist/2020').default;
  const { files } = JSON.parse(readFileSync(contract, 'utf8'));
  const read = (p) => JSON.parse(readFileSync(join(src, p), 'utf8'));
  const shape = (name) => new Ajv({ strict: false }).compile(read(files.schemas[name]));
  const shape11 = (name) => new Ajv({ strict: false }).compile(read(JSON.parse(readFileSync(contract11, 'utf8')).files.schemas[name]));
  const [traceOk, reportOk] = [shape('hsa.drive-trace/v1'), shape11('hsa.path-integration/v3')];
  const at = (n) => Object.keys(files.fixtures).find((f) => f.endsWith(n));
  const good = read(at('drive.trace.json'));
  assert.deepEqual([traceOk(good), breaks(good)], [true, null]);
  for (const { name, set, nulls = [], due } of read(at('bad-traces.json')).cases) {
    const v = structuredClone(good);
    const put = (path, x, drop) => { const k = path.split('.'); const last = k.pop(); const o = k.reduce((a, b) => a[b], v); if (drop) delete o[last]; else o[last] = x; };
    for (const [path, x] of Object.entries(set)) put(path, x, x === null);
    for (const path of nulls) put(path, null);
    assert.equal(traceOk(v) ? breaks(v) : 'shape', due, name);
  }
  const target = read(at('two-strokes.target.json'));
  const { trace, run: r, text } = await made({ stepsPerTurn: 800, speedDegPerS: 360 });
  assert.ok(traceOk(trace), JSON.stringify(traceOk.errors));
  assert.ok(anglesOf(r).length >= 800);
  const told = integration(report(r, { target }), { proof: { sha256: 'c'.repeat(64), packageSha256: 'd'.repeat(64), contentHash: mechanism.contentHash, targetSha256: mechanism.targetSha256, revision: 'R1' }, programs: { cad3dCommit: 'x', labCommit: 'y', contractSha256: sha(readFileSync(contract11)) }, scope: { tool: target.tool, frame: target.frame, notJudged: [], unverifiedJoints: ['truc'], machine: 'NOT_JUDGED' }, traces: [named(trace, 'trace.json', sha(text))] });
  assert.ok(reportOk(told.doc), JSON.stringify(reportOk.errors));
  assert.deepEqual([told.doc.overall, told.doc.layers.mechanical.status], ['BLOCKED', 'BLOCKED']);
});

const NONE = !(contract && existsSync(contract11)) && 'chưa đặt CAD3D_SRC tới checkout đã ghim';
/** Tệp thử của CAD3D theo tên, của vòng 10 hay vòng 11. */
const fixture = (round, n) => { const { fixtures } = JSON.parse(readFileSync(round === 11 ? contract11 : contract, 'utf8')).files; const f = Object.keys(fixtures).find((x) => x.endsWith(n)); return JSON.parse(readFileSync(join(src, f), 'utf8')); };
/** Đặt `v` vào chỗ `path` của một bản sao; `drop` là bỏ hẳn trường đó. */
const change = (good, { set = {}, nulls = [] }) => {
  const v = structuredClone(good);
  const put = (path, x, drop) => { const k = path.split('.'); const last = k.pop(); const o = k.reduce((a, b) => a[b], v); if (drop) delete o[last]; else o[last] = x; };
  for (const [path, x] of Object.entries(set)) put(path, x, x === null);
  for (const path of nulls) put(path, null);
  return v;
};

test('chính sách ngưỡng ở đây đúng bằng tệp của CAD3D, và nêu đúng mã của tệp đó', { skip: NONE }, () => {
  const bytes = readFileSync(join(src, 'docs/timed-policy.v2.json'));
  const { id, checks, verdicts } = JSON.parse(bytes);
  assert.deepEqual([id, sha(bytes)], [POLICY, POLICY_SHA256]);
  assert.deepEqual(Object.keys(checks).toSorted(), CHECKS.toSorted());
  for (const [name, limit] of Object.entries(TIMED)) assert.equal(checks[name].limit, limit, name);
  assert.deepEqual(Object.entries(verdicts).map(([v, names]) => [v, names.toSorted()]), Object.entries(VERDICTS).map(([v, names]) => [v, names.toSorted()]));
  assert.deepEqual([checks.deadline.limit, checks.deadline.limitBy], [null, { beats: 1, clockTicks: 1 }]);
});

/** Một lần chạy theo mô tả của CAD3D thành bản ghi của Mạch Lab. null là trục rời gốc ở chỗ khác 0°, ở đây không chạy được. */
const runFrom = ({ stepsPerTurn: spt, turns, cycleUs, startUs, wholeUs = false, moved = [], missing = 0, lost, ahead = 0, zeroDeg }, phase) => {
  if (phase && zeroDeg !== 0) return null;
  const deg = (n) => (n * 360) / spt;
  const rows = Array.from({ length: spt * turns - missing }, (_, i) => {
    const n = i + 1;
    const m = ahead + (lost && n >= lost.after ? n - lost.steps : n);
    const us = startUs + (n * cycleUs) / spt;
    return [(wholeUs ? Math.floor(us + 1e-9) : us) + (moved.find((x) => n >= x.from && n <= x.to)?.byUs ?? 0), n, deg(n), deg(n % spt), deg(m), deg(((m % spt) + spt) % spt)];
  });
  const op = { do: 'turn', degrees: 360 * turns };
  return { columns: ['tUs', 'commandStep', 'commandDeg', 'commandDegMod360', 'modelDeg', 'modelDegMod360'], rows, events: [], refused: null, config: { stepsPerTurn: spt, ticks: (2 * cycleUs) / spt, startDeg: deg(((ahead % spt) + spt) % spt), program: [{ do: 'home' }, op] }, results: [{ op: { do: 'home' }, outcome: 'homed', fromUs: 0, toUs: startUs }, { op, outcome: missing ? 'failed' : 'done', fromUs: startUs, toUs: Math.max(rows.at(-1)[0], startUs + turns * cycleUs) }] };
};

test('mọi lịch chạy có đáp số của CAD3D: từng điều kiện đúng số, đúng chỗ, đúng trạng thái', { skip: NONE }, () => {
  const [before, now] = [fixture(10, 'timed-cases.json'), fixture(11, 'timed-cases.json')];
  const base = fixture(10, 'two-strokes.target.json');
  const other = [];
  for (const c of [...before.cases, ...before.since9, ...now.cases]) {
    const target = structuredClone(c.target.whole ?? base);
    const { phase = 0, xyMax } = c.target;
    const run = runFrom(c.run, phase);
    if (!run) { other.push(c.name); continue; }
    if (phase) { target.start.angle += phase; for (const s of target.segments) s.to += phase; }
    if (xyMax !== undefined) target.tolerance.xyMax = xyMax;
    const goal = readTarget(target);
    const got = report(run, { poseOf: (d) => targetAt(goal, d).at, target }).layers.total;
    for (const [name, due] of Object.entries(c.checks)) {
      const g = got.checks[name];
      const where = `${c.name}, ${name}: ${JSON.stringify(g)} chờ ${JSON.stringify(due)}`;
      assert.equal(g.status, due.status, where);
      assert.ok(due.limit === g.limit || Math.abs(g.limit - due.limit) <= 1e-9, where);
      assert.ok(due.value === null ? g.value === null : Math.abs(g.value - due.value) <= (g.unit === 'us' ? 1e-6 : 1e-9), where);
      if (due.angleDeg !== null && !(Math.abs(due.value) <= 1e-9)) { const off = Math.abs(g.angleDeg - due.angleDeg) % 360; assert.ok(Math.min(off, 360 - off) <= 1e-6, where); assert.equal(g.side, due.side, where); }
    }
    // Đáp số của vòng 10 không biết hai điều kiện mới, nên lời chung của nó không phải lời chung bây giờ.
    if (!c.turnEnds) continue;
    assert.deepEqual([got.state, got.verdicts], [c.timed, { onPath: c.onPath, onTime: c.onTime }], c.name);
    assert.equal(got.turnEnds.length, c.turnEnds.length, c.name);
    for (const [i, due] of c.turnEnds.entries()) for (const [k, v] of Object.entries(due)) {
      const g = got.turnEnds[i][k];
      assert.ok(v === null ? g === null : Math.abs(g - v) <= 1e-6, `${c.name}, turnEnds[${i}].${k}: ${g} chờ ${v}`);
    }
  }
  assert.deepEqual(other, ['anotherPhase', 'anotherPhase']);
  const twin = report(runFrom(now.unusable.find((u) => u.name === 'lastTwoStepsAtOneTime').run, 0), { poseOf: (d) => targetAt(readTarget(base), d).at, target: base });
  assert.deepEqual([twin.layers.total.state, twin.layers.total.turnEnds], ['BLOCKED', []]);
});

test('hạn từng vòng ở mọi tốc độ: micro giây cuối cùng còn kịp thì đạt, thêm một là trượt, cả hai phía', { skip: NONE }, () => {
  const { edges } = fixture(11, 'timed-cases.json');
  const target = fixture(10, 'two-strokes.target.json');
  const still = () => [-4, -2, 2.5];
  assert.ok(edges.length >= 20);
  for (const e of edges) {
    const at = (us) => {
      const run = runFrom({ stepsPerTurn: e.stepsPerTurn, turns: 3, cycleUs: e.cycleUs, startUs: e.firstStepUs - e.cycleUs / e.stepsPerTurn, wholeUs: true }, 0);
      run.rows[e.turn * e.stepsPerTurn - 1][0] = us;
      run.results[1].toUs = Math.max(us, run.results[1].toUs);
      // Chỉ xung cuối của một vòng bị dời; xung bên cạnh lùi hay tiến theo cho giờ vẫn tăng.
      for (let i = e.turn * e.stepsPerTurn; i < run.rows.length && run.rows[i][0] <= run.rows[i - 1][0]; i += 1) run.rows[i][0] = run.rows[i - 1][0] + 1;
      for (let i = e.turn * e.stepsPerTurn - 2; i > 0 && run.rows[i][0] >= run.rows[i + 1][0]; i -= 1) run.rows[i][0] = run.rows[i + 1][0] - 1;
      return report(run, { poseOf: still, target }).layers.total;
    };
    const said = [e.earliestUs - 1, e.earliestUs, e.latestUs, e.latestUs + 1].map((us) => { const t = at(us); const { offUs } = t.turnEnds[e.turn - 1]; assert.notEqual(offUs, null); return Math.abs(offUs) <= t.checks.deadline.limit; });
    assert.deepEqual(said, [false, true, true, false], JSON.stringify(e));
    assert.ok(Math.abs(deadlineUs(e.cycleUs, e.stepsPerTurn) - e.limitUs) <= 1e-9);
  }
});

test('báo cáo tích hợp: ví dụ đúng của CAD3D qua, mọi ví dụ hỏng bị bắt', { skip: NONE }, () => {
  const { good, cases } = fixture(11, 'integration.shape.json');
  const Ajv = createRequire(import.meta.url)('ajv/dist/2020').default;
  const shape = new Ajv({ strict: false }).compile(JSON.parse(readFileSync(join(src, JSON.parse(readFileSync(contract11, 'utf8')).files.schemas['hsa.path-integration/v3']), 'utf8')));
  const every = ['draw', 'travel', 'lift', 'lower', 'dwell'];
  assert.deepEqual([shape(good), contradictsWhole(good, every)], [true, null], JSON.stringify(shape.errors));
  assert.ok(cases.length >= 28);
  for (const b of cases) {
    const v = change(good, b);
    const said = contradictsWhole(v, b.kinds ?? every);
    assert.deepEqual([shape(v), said === null], [b.due !== 'shape', b.due === null], `${b.name} (${b.due}): ${said}`);
  }
});
