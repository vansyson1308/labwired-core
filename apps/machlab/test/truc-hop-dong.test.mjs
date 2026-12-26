// SPDX-License-Identifier: MIT
// Trace trao đổi với CAD3D. Lược đồ và ví dụ hỏng là của CAD3D, đọc thẳng từ một checkout của commit đã ghim
// (CAD3D_SRC); không có checkout thì phần đó bỏ qua và nói rõ, không có bản chép riêng nào ở đây.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { anglesOf, integration, report } from '../truc/bao-cao.js';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';
import { breaks, driveTrace, named } from '../truc/hsa-trace.js';

const sha = (x) => createHash('sha256').update(x).digest('hex');
const engine = axisEngine({ lab: readAxisLab(), watchdogMs: 60000 });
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
