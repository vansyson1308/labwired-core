// SPDX-License-Identifier: MIT
// Trục mô phỏng nối với cơ cấu: Mạch Lab THẬT (firmware trong engine), CAD3D GIẢ (ba phép nhân vô nghĩa).
// Đạt ở đây chỉ nói rằng ghép đúng góc với đúng tư thế; với CAD3D thật là e2e/truc.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { axisConfig, toDriver } from '../axis.mjs';
import { LAB_SERVER, workspace } from '../layout.mjs';
import { RESULT, SCHEMA } from '../motion.mjs';
import { Studio } from '../studio.mjs';
import { Workshop } from '../workshop.mjs';

const ASK = { stepsPerTurn: 200, speedDegPerS: 720, startDeg: -90, turns: 1, direction: 1, fault: null };

test('yêu cầu của trang: chỉ nhận đúng các trường đã biết', () => {
  assert.deepEqual(axisConfig(ASK), { stepsPerTurn: 200, speedDegPerS: 720, startDeg: -90, program: [{ do: 'home' }, { do: 'turn', degrees: 360 }], fault: null });
  for (const bad of [{ turns: 0 }, { turns: 1.5 }, { turns: 6 }, { direction: 0 }, { startDeg: '0' }, { stepsPerTurn: undefined }, { fault: undefined }, { fault: { kind: 'exec' } }]) assert.throws(() => axisConfig({ ...ASK, ...bad }), { code: 'input' }, JSON.stringify(bad));
});
test('góc trong vòng về khoảng của trục dẫn; không có thì null, không kẹp về biên', () => {
  assert.deepEqual([toDriver(350, { min: 0, max: 360 }), toDriver(350, { min: -180, max: 180 }), toDriver(90, { min: 0, max: 45 }), toDriver(0, { min: 0, max: 360 })], [350, -10, null, 0]);
});

describe('chạy trọn', { skip: process.platform === 'win32' && 'CAD giả là script; Windows thử với CAD3D thật' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'trục '));
  const place = workspace({ HARDWARE_STUDIO_DATA: dir });
  const H = 'c'.repeat(64);
  const base = {
    project: 'a-0123456789ab', kind: 'parametric', name: 'Giả', version: 1, contentHash: H, status: 'ready', approval: { state: 'draft' },
    draft: { model: { motion: { schema: SCHEMA, driver: { joint: 'r', from: 0, to: 360 }, probes: { A: { on: 'truotA', title: 'Đầu A' } }, joints: { r: { type: 'revolute', base: { on: 'khung' }, moving: { on: 'rotor' } } } } } },
    evaluation: { problems: [], motion: { kinematicSolved: true, placedAngle: 0, driver: { joint: 'r', from: 0, to: 360, unit: 'deg' }, freedom: { withoutDriver: 1, withDriver: 0 } } },
  };
  const put = (more) => { mkdirSync(place.cad, { recursive: true }); writeFileSync(join(place.cad, 'gia.json'), JSON.stringify({ projects: [{ ...base, ...more }], kinds: [{ kind: 'parametric', schema: 'hsa.parametric-model/v1', parameterKinds: [], notChecked: [], motion: { schema: SCHEMA, result: RESULT } }] })); };
  let studio;
  let w;
  const at = { project: base.project, contentHash: H, probe: 'A' };
  before(async () => {
    put();
    studio = new Studio({ home: join(place.root, 'phien'), servers: { lab: { command: process.execPath, args: [LAB_SERVER] }, store: { command: join(import.meta.dirname, 'cad-gia/cad3d-mcp.mjs'), args: ['--data-dir', place.cad] } }, check: null });
    await Promise.all([studio.start('lab'), studio.start('store')]);
    assert.equal(studio.parts.lab.status, 'ready', studio.parts.lab.say);
    w = new Workshop({ studio, place, verifier: '' });
    await w.refresh();
  });
  after(async () => { await studio.close(); rmSync(dir, { recursive: true, force: true }); });

  test('mỗi xung mang tư thế của đúng góc nó; mất bước chỉ đổi mô hình; số cũ không dùng cho mô hình mới', async () => {
    const a = (await w.axis({ ...at, ...ASK })).axis;
    assert.deepEqual([a.model, a.results.map((r) => r.outcome), a.counts.steps, a.physicallyMeasured], [H, ['homed', 'done'], 250, false]);
    a.rows.forEach((r, i) => {
      if (r[1] === null) { assert.deepEqual([a.tip.command[i], a.tip.model[i]], [null, null]); return; }
      assert.deepEqual([a.tip.command[i], a.tip.model[i]], [r[3], r[5]].map((g) => [g / 10, 0 - g / 20, 5]));
    });
    // Mỗi bước 1,8° của tư thế giả đi 0,2 mm, nên trễ một bước đã quá 0,1. Chưa có mục tiêu hay bằng chứng thì các tầng đó nói thiếu.
    assert.deepEqual(Object.fromEntries(Object.entries(a.report.layers).map(([k, l]) => [k, l.state])), { drive: 'PASS', mechanical: 'BLOCKED', quantization: 'FAIL', stepLoss: 'PASS', timing: 'FAIL', geometry: 'BLOCKED', total: 'BLOCKED' });
    const b = (await w.axis({ ...at, ...ASK, fault: { kind: 'lost_steps', afterPulse: 20, count: 1 } })).axis;
    assert.deepEqual([b.commandSha256, b.audit.lostSteps, b.audit.controller.noticed], [a.commandSha256, 1, false]);
    assert.notEqual(b.run, a.run);
    const { name, text } = w.axisFile(b.run);
    assert.match(name, /^truc-[0-9a-f]{12}-cccccccccccc\.csv$/);
    assert.equal(text.split('\n').length, 252);
    assert.equal(w.axisFile('0'.repeat(64)), null);
    assert.equal(createHash('sha256').update(w.axisFile(b.run).text).digest('hex').length, 64);

    await assert.rejects(w.axis({ ...at, ...ASK, probe: 'Z' }), { code: 'input' });
    await assert.rejects(w.axis({ ...at, ...ASK, stepsPerTurn: 201 }), /bội của 8/);
    const N = 'd'.repeat(64);
    put({ contentHash: N, version: 2, fake: { unsolved: [90] } });
    await w.refresh();
    await assert.rejects(w.axis({ ...at, ...ASK }), { code: 'conflict' });
    const c = (await w.axis({ ...at, contentHash: N, ...ASK })).axis;
    assert.deepEqual([c.report.angles.missing, c.tip.command[c.rows.findIndex((r) => r[3] === 90)]], [1, null], 'một góc CAD3D không giải được thì phải nói thiếu');
  });

  test('có đường mục tiêu: hỏi bằng chứng của đúng nội dung, đọc đầu công tác trong khung, lập trace trao đổi', async () => {
    const M = 'e'.repeat(64);
    const target = { schema: 'hsa.path-target/v1', frame: 'khung', tool: 'A', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345', start: { angle: 0, at: [0, 0, 5] }, segments: [{ kind: 'travel', to: 180, at: [1, 0, 5] }, { kind: 'travel', to: 360, at: [0, 0, 5] }] };
    const layer = (status, codes = []) => ({ status, why: 'giả', codes });
    const ok = { status: 'PASS', worstMm: 0.01, limitMm: 0.05, at: null };
    const proof = {
      schema: 'hsa.path-proof/v1', physicallyMeasured: false, target: { schema: target.schema, sha256: '1'.repeat(64), frame: 'khung', tool: 'A', wider: [] }, mechanism: { sha256: '2'.repeat(64) }, status: 'PASS',
      layers: { ...Object.fromEntries(['freedom', 'nominal', 'contact', 'clearance'].map((n) => [n, layer('PASS')])), ...Object.fromEntries(['quantization', 'timing', 'stepLoss'].map((n) => [n, layer('BLOCKED', ['no_drive_trace'])])) },
      checks: { ...Object.fromEntries(['xyMax', 'xyRms', 'zMax', 'zDrawing', 'xyLifting', 'closing', 'turns'].map((n) => [n, ok])), zClear: { ...ok, worstMm: 2.5, limitMm: 2 } },
      unproved: { intervals: [], degrees: 0 }, fastest: { xyMmPerDeg: 0.12 }, worst: null, assumptions: [{ id: 'x', says: 'con lăn luôn bám cam', of: [] }],
    };
    const draft = { model: { ...base.draft.model, target } };
    const kinds = { kind: 'parametric', schema: 'hsa.parametric-model/v1', parameterKinds: [], notChecked: [], motion: { schema: SCHEMA, result: RESULT }, path: { target: 'hsa.path-target/v1', proof: 'hsa.path-proof/v1' } };
    const scope = { schema: 'hsa.scope/v1', judged: { tool: 'A', frame: 'khung' }, chain: ['truotA'], notJudged: [{ part: 'co', probes: ['la'], joints: [] }], otherProbes: [], support: ['r', 'truot', 'co_truot'].map((joint) => ({ joint, type: 'prismatic', apartMm: 0, status: 'UNVERIFIED' })), assumptions: [], machine: 'NOT_JUDGED' };
    // Cờ chạy theo trục trên một thanh trượt riêng: chuyển động, có đầu đo, mà không đường mục tiêu nào nói tới.
    const motion = base.draft.model.motion;
    Object.assign(motion, { ground: ['khung'], probes: { ...motion.probes, la: { on: 'co', title: 'Lá cờ' } }, joints: { ...motion.joints, truot: { type: 'prismatic', base: { on: 'rotor' }, moving: { on: 'truotA' } }, co_truot: { type: 'prismatic', base: { on: 'rotor' }, moving: { on: 'co' } } } });
    const set = (more, fake) => writeFileSync(join(place.cad, 'gia.json'), JSON.stringify({ projects: [{ ...base, contentHash: M, version: 3, draft, fake: { proof: { ...proof, ...fake }, scope }, ...more }], kinds: [kinds] }));
    set();
    await w.refresh();
    assert.deepEqual([w.state.way.ok, w.projects[0].wanted.ok, w.projects[0].wanted.tool], [true, true, 'A']);
    const a = (await w.axis({ ...at, contentHash: M, ...ASK })).axis;
    // Tư thế giả đi tới 36 mm, mục tiêu chỉ 1 mm: CAD3D nói đạt cũng không che được số Mạch Lab tự so.
    assert.deepEqual([a.report.layers.mechanical.state, a.report.layers.geometry.state, a.report.overall, a.goal.length, a.integration], ['PASS', 'FAIL', 'FAIL', 2, null]);
    assert.deepEqual(a.tip.command.at(-1), [0, 1, 5], 'đọc trong khung, không phải tọa độ của cả cụm');
    assert.match(a.withoutIntegration.join(' '), /chưa xuất hồ sơ hành trình/);
    const { text } = w.axisFile(a.run, 'trace');
    const t = JSON.parse(text);
    assert.deepEqual([createHash('sha256').update(text).digest('hex'), t.for.contentHash, t.for.targetSha256, t.for.proofSha256, t.events.at(-1).steps], [a.trace.sha256, M, '1'.repeat(64), null, 200]);
    assert.equal(createHash('sha256').update(w.axisFile(a.run, 'config').text).digest('hex'), t.source.configSha256);
    assert.equal(w.axisFile(a.run, 'integration'), null);

    // Phần chưa chấm có trước khi chạy, tính từ mô hình, và lời của CAD3D phải khớp với nó.
    assert.deepEqual([w.projects[0].wanted.scope.outputs, a.scope.outputs], [[{ part: 'co', name: 'co', probes: ['Lá cờ'] }], [{ part: 'co', probes: ['la'] }]]);
    assert.match(a.scope.says.join(), /CHƯA CHẤM.*co \(la\)/);
    writeFileSync(join(place.cad, 'gia.json'), JSON.stringify({ projects: [{ ...base, contentHash: M, version: 3, draft, fake: { proof, scope: { ...scope, notJudged: [] } } }], kinds: [kinds] }));
    await assert.rejects(w.axis({ ...at, contentHash: M, ...ASK }), { code: 'contract', message: /notJudged là \[\].*"co"/ }, 'CAD3D giấu một đầu ra phụ thì phải lộ');

    for (const [name, wrong] of Object.entries({
      'tầng va chạm chưa xong mà vẫn ghi đạt': { layers: { ...proof.layers, clearance: layer('INCONCLUSIVE', ['x']) } },
      'thiếu số mà vẫn ghi đạt': { checks: { ...proof.checks, xyMax: { ...ok, worstMm: null } } },
      'vượt ngưỡng mà vẫn ghi đạt': { checks: { ...proof.checks, xyMax: { ...ok, worstMm: 0.2 } } },
      'nhận là đo thật': { physicallyMeasured: true }, 'tự nhận tầng của firmware': { layers: { ...proof.layers, timing: layer('PASS') } },
    })) {
      set({}, wrong);
      await assert.rejects(w.axis({ ...at, contentHash: M, ...ASK }), { code: 'contract' }, name);
    }
    set({}, { target: { ...proof.target, tool: 'B' } });
    await assert.rejects(w.axis({ ...at, contentHash: M, ...ASK }), { code: 'mismatch' });
  });
});
