// SPDX-License-Identifier: MIT
// Đọc hợp đồng mô hình tham số, và luật của ứng dụng quanh nó. Máy chủ ở đây là giả (cad-gia, TEST
// ONLY) và trả lời bằng ví dụ trong hợp đồng của CAD3D; đạt ở đây không nói gì về hình học.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { conclude, levels, readAnswer } from '../evidence.mjs';
import { SCHEMA, formula, readAbility, readDifference, readModel, readPlacement } from '../parametric.mjs';
import { Studio } from '../studio.mjs';
import { Workshop } from '../workshop.mjs';
import { workspace } from '../layout.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tham số của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));
const SAID = JSON.parse(readFileSync(new URL('./cad-gia/hop-dong-r8.json', import.meta.url), 'utf8'));
const KIND = { kind: 'parametric', schema: SCHEMA, parameterKinds: [{ kind: 'length', unit: 'mm' }, { kind: 'angle', unit: 'deg' }, { kind: 'count', unit: '1' }], notChecked: ['Độ bền'] };
const UNITS = { length: 'mm', angle: '°', count: '' };
const CAN = { workbench: { url: 'http://127.0.0.1:1/', modelUrl: 'http://127.0.0.1:1/model.html' }, tools: [{ name: 'cad_create_model' }], projectKinds: [{ kind: 'plate' }, KIND] };
/** Như cad_open: câu trả lời của lần tạo, kèm cả mô hình. */
const MODEL = { ...SAID.create.answer, project: 'a-0123456789ab', draft: { ...SAID.create.answer.draft, model: SAID.create.arguments.model } };
const { contentHash: HASH } = MODEL;

test('khả năng đọc từ lời khai của CAD3D, không suy từ phiên bản hay tên', () => {
  for (const can of [{}, { ...CAN, projectKinds: [{ kind: 'plate' }] }, { ...CAN, projectKinds: true }, { version: '99' }]) assert.deepEqual([readAbility(can).there, readAbility(can).ok], [false, false]);
  assert.deepEqual(readAbility(CAN), { there: true, ok: true, missing: [], units: UNITS, notChecked: ['Độ bền'] });
  for (const [k, can] of Object.entries({ schema: { ...CAN, projectKinds: [{ ...KIND, schema: 'hsa.parametric-model/v2' }] }, create: { ...CAN, tools: [] }, page: { ...CAN, workbench: { ...CAN.workbench, modelUrl: 'http://ngoai.example/model.html' } } })) {
    assert.deepEqual([readAbility(can).there, readAbility(can).ok, readAbility(can).missing], [true, false, [k]]);
  }
});

test('công thức viết lại đúng thứ tự, chỗ lạ thì để nguyên', () => {
  assert.equal(formula({ div: [{ deg: 360 }, { param: 'pins' }] }), '360° / pins');
  assert.equal(formula({ mul: [{ sub: [{ param: 'a' }, { param: 'b' }] }, 0.5] }), '(a − b) × 0.5');
  assert.equal(formula({ sub: [{ param: 'a' }, { sub: [{ param: 'b' }, { mm: 2 }] }] }), 'a − (b − 2 mm)');
  assert.equal(formula({ neg: { add: [1, 2] } }), '−(1 + 2)');
  assert.equal(formula({ max: [{ param: 'a' }, { cos: { param: 'g' } }] }), 'max(a; cos(g))');
  assert.equal(formula({ a: 1, b: 2 }), '{"a":1,"b":2}');
});

test('mô hình của CAD3D: thiếu hay sai dạng thì là chưa rõ, không điền thay', () => {
  const m = readModel(MODEL, UNITS);
  assert.deepEqual(m.parameters.map((p) => [p.id, p.value, p.unit, p.formula, p.origin]).toSorted(), [
    ['bore', 10, 'mm', null, 'stated'], ['clearance', 0.4, 'mm', null, 'stated'], ['pins', 2, '', null, 'stated'], ['pitch', 180, '°', '360° / pins', 'derived'], ['width', 60, 'mm', null, 'stated']]);
  assert.deepEqual(m.definitions.map((d) => [d.id, d.count, d.holes]), [['base', 1, 2], ['flag', 1, 0], ['pin', 2, 0]]);
  assert.deepEqual(m.occurrences.map((o) => [o.id, o.of, o.placement.at[0], o.placement.turned]), [['base', 'Đế', 0, false], ['flag', 'Tay chữ L', 50, true], ['pin.1', 'Chốt', 15, false], ['pin.2', 'Chốt', 31, true]]);
  assert.deepEqual([m.status, m.solids, m.contacts, m.problems], ['ready', 4, { apart: 2, touching: 1, overlapping: 0 }, []]);
  const none = readModel({ status: 'chắc là đạt', figures: { a: '5' }, draft: { model: { parameters: { a: {} } } }, evaluation: { parts: [{ id: 'z', quantity: '2' }], occurrences: 'x' } });
  assert.deepEqual([none.status, none.parameters[0].value, none.parameters[0].origin, none.definitions[0].count, none.occurrences, none.size], ['unknown', null, 'unknown', null, [], null]);
  assert.deepEqual([readPlacement({ origin: [1, 2] }), readPlacement({ origin: [1, 2, 3], rotation: 'xoay' }), readPlacement({ origin: [1, 2, 3] })], [null, null, { at: [1, 2, 3], turned: false }]);
});

test('lấn vào nhau: giữ mã, chỗ, lý do và cách sửa của CAD3D', () => {
  const { evaluation, status } = SAID.interference.answer;
  const m = readModel({ evaluation, status });
  assert.deepEqual([m.status, m.contacts.overlapping, m.problems[0].code, m.problems[0].path], ['interference', 1, 'interference', 'occurrences.pin']);
  assert.match(m.problems[0].reason, /22,994983/);
  assert.ok(m.problems[0].remedy);
});

test('khác nhau giữa hai mốc: số, chi tiết, số khối', () => {
  const d = SAID.interference.answer.difference;
  const said = readDifference({ from: d.before, to: d.after, changes: { ...d, values: [{ id: 'pitch', before: 180, after: 120, unit: 'deg' }] } });
  assert.deepEqual([said.places, said.solids, said.values[0], said.same], [1, [5, 5], { id: 'pitch', before: 180, after: 120, unit: '°' }, ['base', 'flag', 'pin']]);
  // Chỉ dời lỗ: mọi số đo như cũ mà hình đã khác, nên vẫn là chi tiết đổi.
  const base = { quantity: 1, throughHoles: 2, volumeMm3: 13143.36 };
  const moved = readDifference({ changes: { parts: [{ id: 'base', same: false, sameShape: false, before: base, after: base }], unchangedParts: ['pin'] } });
  assert.deepEqual([moved.parts.map((p) => p.id), moved.same], [['base'], ['pin']]);
});

test('câu trả lời của verifier: chỉ nhận khi nói về đúng tệp, đúng mã thoát, đủ trường', () => {
  const sha = 'c'.repeat(64);
  const good = { ...SAID.verify.answer, package: { bytes: 1, sha256: sha } };
  const read = (j, code, shas = [sha]) => readAnswer(typeof j === 'string' ? j : JSON.stringify(j), code, shas);
  assert.equal(read(good, 0).ok, true);
  assert.deepEqual(read(good, 0).answer, { verdict: 'PASS', geometryVerified: true, traceVerified: null, traceState: 'not-supported' });
  for (const [j, code, shas] of [[good, 1], [good, 0, ['d'.repeat(64)]], [{ ...good, verdict: 'FAIL' }, 0], [{ ...good, geometryVerified: null }, 0], [{ ...good, schema: 'khac/v1' }, 0], [good, 0, [sha, 'e'.repeat(64)]], ['Đạt.', 0], ['', 0]]) assert.equal(read(j, code, shas), null);
  // Hình học đạt nhưng trace bị từ chối hay chưa đưa thì không phải trace đạt.
  const trace = 'e'.repeat(64);
  assert.equal(read({ ...good, verdict: 'INCOMPLETE', exitCode: 3, trace: { sha256: trace } }, 3, [sha, trace]).ok, false);
  const r = { kind: 'parametric', geometryVerified: true, traceStatus: 'still', trace: null, cad: 'none' };
  assert.deepEqual([conclude(r).verdict, conclude(r).traceVerified, conclude(r).traceState], ['PASS', null, 'not-supported']);
  assert.match(levels(r).find(([k]) => k === 'Trace')[2], /Không áp dụng/);
});

describe('kho có mô hình tham số, máy chủ giả', { skip: process.platform === 'win32' && 'máy chủ giả là script; Windows thử với CAD3D thật' }, () => {
  let count = 0;
  async function open(state) {
    const place = workspace({ HARDWARE_STUDIO_DATA: join(dir, `nhà ${count += 1}`) });
    mkdirSync(place.cad, { recursive: true });
    const file = join(place.cad, 'gia.json');
    const put = (v) => writeFileSync(file, JSON.stringify(v));
    put(state);
    const studio = new Studio({ home: join(place.root, 'phien'), servers: { store: { command: join(import.meta.dirname, 'cad-gia/cad3d-mcp.mjs'), args: ['--data-dir', place.cad] } }, check: null });
    studio.roles = ['store'];
    await studio.start('store');
    assert.equal(studio.parts.store.status, 'ready', studio.parts.store.say);
    const w = new Workshop({ studio, place, verifier: '' });
    await w.refresh();
    return { w, put, file, close: () => studio.close() };
  }
  const approved = { ...MODEL, approval: { state: 'approved', contentHash: HASH } };
  test('CAD3D cũ: màn mới nói là chưa có, việc cũ vẫn đọc được', async (t) => {
    const { w, close } = await open({ projects: [] });
    t.after(close);
    assert.deepEqual([w.state.trouble, w.state.contract.ok, w.state.parametric.there], ['', true, false]);
  });
  test('duyệt không đổi phiên bản vẫn thấy ngay; chưa duyệt thì không lưu, không xuất', async (t) => {
    const { w, put, file, close } = await open({ projects: [MODEL], kinds: [KIND] });
    t.after(close);
    const card = () => w.state.projects[0];
    assert.deepEqual([card().approval.status, card().parametric.definitions.length, card().parametric.notChecked], ['pending', 3, ['Độ bền']]);
    assert.match(card().page, /\/model\.html#project=a-0123456789ab$/);
    assert.match(card().approval.page, /\/model\.html#project=.*approve=draft$/);
    const save = () => w.saveRevision({ project: MODEL.project, contentHash: HASH, name: 'Bản đầu' });
    await assert.rejects(save(), { code: 'approval_required' });
    // Duyệt cho nội dung khác thì là duyệt cũ.
    put({ projects: [{ ...MODEL, approval: { state: 'approved', contentHash: 'b'.repeat(64) } }], kinds: [KIND] });
    await assert.rejects(save(), { code: 'stale_approval' });
    // CAD3D bảo còn chi tiết lấn nhau, hoặc nói trạng thái lạ, thì không lưu dù có chữ "đã duyệt".
    for (const status of ['interference', 'gì đó mới']) {
      put({ projects: [{ ...approved, status }], kinds: [KIND] });
      await assert.rejects(save(), { code: 'blocked' });
    }
    put({ projects: [approved], kinds: [KIND] });
    await w.refresh();
    assert.equal(card().approval.status, 'approved');
    assert.deepEqual(await save(), { revision: 'R1' });
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).projects[0].revisions.length, 1);
    // Schema đổi phiên bản thì khóa việc ghi, dù tấm vẫn dùng được.
    put({ projects: [approved], kinds: [{ ...KIND, schema: 'hsa.parametric-model/v2' }] });
    await assert.rejects(save(), { code: 'outdated', message: /hsa\.parametric-model\/v1/ });
  });
});
