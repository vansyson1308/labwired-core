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
import { CHECKS, POLICY_SHA256, TIMED } from '../truc/theo-gio.js';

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
const contract = src && join(src, 'docs/round10-contract.json');
test('đúng lược đồ và luật của CAD3D, và bắt được mọi ví dụ hỏng của họ', { skip: !(contract && existsSync(contract)) && 'chưa đặt CAD3D_SRC tới checkout đã ghim' }, async () => {
  const Ajv = createRequire(import.meta.url)('ajv/dist/2020').default;
  const { files } = JSON.parse(readFileSync(contract, 'utf8'));
  const read = (p) => JSON.parse(readFileSync(join(src, p), 'utf8'));
  const shape = (name) => new Ajv({ strict: false }).compile(read(files.schemas[name]));
  const [traceOk, reportOk] = ['hsa.drive-trace/v1', 'hsa.path-integration/v2'].map(shape);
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
  const told = integration(report(r, { target }), { proof: { sha256: 'c'.repeat(64), packageSha256: 'd'.repeat(64), contentHash: mechanism.contentHash, targetSha256: mechanism.targetSha256, revision: 'R1' }, programs: { cad3dCommit: 'x', labCommit: 'y', contractSha256: sha(readFileSync(contract)) }, traces: [named(trace, 'trace.json', sha(text))] });
  assert.ok(reportOk(told.doc), JSON.stringify(reportOk.errors));
  assert.deepEqual([told.doc.overall, told.doc.layers.mechanical.status], ['BLOCKED', 'BLOCKED']);
});

const NONE = !(contract && existsSync(contract)) && 'chưa đặt CAD3D_SRC tới checkout đã ghim';
const files10 = () => JSON.parse(readFileSync(contract, 'utf8')).files;
const fixture = (n) => { const { fixtures } = files10(); const f = Object.keys(fixtures).find((x) => x.endsWith(n)); return f && JSON.parse(readFileSync(join(src, f), 'utf8')); };
/** Đặt `v` vào chỗ `path` của một bản sao; `drop` là bỏ hẳn trường đó. */
const change = (good, { set = {}, nulls = [] }) => {
  const v = structuredClone(good);
  const put = (path, x, drop) => { const k = path.split('.'); const last = k.pop(); const o = k.reduce((a, b) => a[b], v); if (drop) delete o[last]; else o[last] = x; };
  for (const [path, x] of Object.entries(set)) put(path, x, x === null);
  for (const path of nulls) put(path, null);
  return v;
};

test('chính sách ngưỡng ở đây đúng bằng tệp của CAD3D, và nêu đúng mã của tệp đó', { skip: NONE }, () => {
  const bytes = readFileSync(join(src, 'docs/timed-policy.v1.json'));
  const { checks } = JSON.parse(bytes);
  assert.equal(sha(bytes), POLICY_SHA256);
  assert.deepEqual(Object.keys(checks).toSorted(), CHECKS.toSorted());
  for (const [name, limit] of Object.entries(TIMED)) assert.equal(checks[name].limit, limit, name);
});

test('mọi lịch chạy có đáp số của CAD3D: từng điều kiện đúng số, đúng chỗ, đúng trạng thái', { skip: NONE }, () => {
  const { cases, since9, unusable } = fixture('timed-cases.json');
  const base = fixture('two-strokes.target.json');
  assert.ok(cases.length >= 10 && since9.length >= 5);
  const other = [];
  for (const c of [...cases, ...since9]) {
    const { stepsPerTurn: spt, turns, cycleUs, startUs, moved = [], missing = 0, lost } = c.run;
    const target = structuredClone(c.target.whole ?? base);
    const { phase = 0, xyMax } = c.target;
    // Trục của Mạch Lab luôn về gốc ở 0°. Ca cho trục rời gốc ở chỗ khác thì ở đây không chạy được; ca cùng đề ấy
    // với trục rời gốc ở 0° nằm trong since9 và được chấm đủ.
    if (phase && c.run.zeroDeg !== 0) { other.push(c.name); continue; }
    if (phase) { target.start.angle += phase; for (const s of target.segments) s.to += phase; }
    if (xyMax !== undefined) target.tolerance.xyMax = xyMax;
    const goal = readTarget(target);
    const deg = (n) => (n * 360) / spt;
    const rows = Array.from({ length: spt * turns - missing }, (_, i) => {
      const n = i + 1;
      const m = lost && n >= lost.after ? n - lost.steps : n;
      return [startUs + (n * cycleUs) / spt + (moved.find((x) => n >= x.from && n <= x.to)?.byUs ?? 0), n, deg(n), deg(n % spt), deg(m), deg(m % spt)];
    });
    const op = { do: 'turn', degrees: 360 * turns };
    const run = { columns: ['tUs', 'commandStep', 'commandDeg', 'commandDegMod360', 'modelDeg', 'modelDegMod360'], rows, events: [], refused: null, config: { stepsPerTurn: spt, ticks: (2 * cycleUs) / spt, startDeg: 0, program: [{ do: 'home' }, op] }, results: [{ op: { do: 'home' }, outcome: 'homed', fromUs: 0, toUs: startUs }, { op, outcome: missing ? 'failed' : 'done', fromUs: startUs, toUs: Math.max(rows.at(-1)[0], startUs + turns * cycleUs) }] };
    const got = report(run, { poseOf: (d) => targetAt(goal, d).at, target }).layers.total;
    assert.equal(got.state, c.timed, c.name);
    for (const [name, due] of Object.entries(c.checks)) {
      const g = got.checks[name];
      const where = `${c.name}, ${name}: ${JSON.stringify(g)} chờ ${JSON.stringify(due)}`;
      assert.deepEqual([g.status, g.limit], [due.status, due.limit], where);
      assert.ok(due.value === null ? g.value === null : Math.abs(g.value - due.value) <= 1e-9, where);
      if (due.angleDeg !== null && due.value > 1e-9) { const off = Math.abs(g.angleDeg - due.angleDeg) % 360; assert.ok(Math.min(off, 360 - off) <= 1e-6, where); assert.equal(g.side, due.side, where); }
    }
  }
  assert.deepEqual(other, ['anotherPhase']);
  assert.deepEqual(unusable.map((u) => u.name), ['twoStepsAtOneTime', 'noSchedule']);
});

test('báo cáo tích hợp: ví dụ đúng của CAD3D qua, mọi ví dụ hỏng bị bắt', { skip: NONE }, () => {
  const { good, bad, since9 } = fixture('integration.shape.json');
  const Ajv = createRequire(import.meta.url)('ajv/dist/2020').default;
  const shape = new Ajv({ strict: false }).compile(JSON.parse(readFileSync(join(src, files10().schemas['hsa.path-integration/v2']), 'utf8')));
  assert.deepEqual([shape(good), contradictsWhole(good)], [true, null], JSON.stringify(shape.errors));
  assert.ok(bad.length >= 21);
  for (const b of bad) { const v = change(good, b); assert.ok(b.due === 'shape' ? !shape(v) : contradictsWhole(v), b.name); }
  // Điều kiện không áp dụng chỉ đúng khi mục tiêu thật sự không có đoạn loại đó, nên phải biết mục tiêu mới nói được.
  assert.ok(since9.length >= 5);
  for (const b of since9) { const v = change(good, b); assert.deepEqual([shape(v), contradictsWhole(v, b.kinds) === null], [true, b.due === null], `${b.name}: ${contradictsWhole(v, b.kinds)}`); }
});
