// SPDX-License-Identifier: MIT
// Đọc hợp đồng mô hình tham số, và luật của ứng dụng quanh nó. Máy chủ ở đây là giả (cad-gia,
// TEST ONLY); mô hình dưới đây là dữ liệu bịa để thử màn hình, không phải kết quả của kernel nào.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { SCHEMA, readAbility, readModel, readPlacement } from '../parametric.mjs';
import { Studio } from '../studio.mjs';
import { Workshop } from '../workshop.mjs';
import { workspace } from '../layout.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tham số của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));
const FULL = { schema: SCHEMA, version: 1, kind: 'parametric', staticAssembly: true, parameterOrigins: true, approvalInWorkbench: true, exportsApprovedOnly: true };
const HASH = 'a'.repeat(64);
export const MODEL = {
  project: 'x-0123456789ab', kind: 'parametric', name: 'TEST ONLY kệ hai chốt', version: 3, contentHash: HASH, approval: { state: 'pending' },
  parameters: [{ id: 'w', name: 'Rộng', value: 40, unit: 'mm', origin: 'provided' }, { id: 'half', name: 'Nửa rộng', value: 20, unit: 'mm', expression: 'w / 2', origin: 'derived' }, { id: 't', name: 'Dày', value: 5, unit: 'mm', origin: 'defaulted' }],
  definitions: [{ id: 'base', name: 'Đế' }, { id: 'pin', name: 'Chốt' }],
  occurrences: [{ id: 'base-1', definition: 'base', transform: { matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] } }, { id: 'pin-1', definition: 'pin', transform: { matrix: [[0, -1, 0, -10], [1, 0, 0, 0], [0, 0, 1, 5], [0, 0, 0, 1]] } }, { id: 'pin-2', definition: 'pin', transform: { rows: 'lạ' } }],
  bom: [{ definition: 'base', count: 1 }, { definition: 'pin', count: 2 }],
  evaluation: { passes: true, findings: [{ severity: 'caution', title: 'Hai mặt chạm nhau', message: 'Đế và chốt tiếp xúc.' }] }, notChecked: ['Độ bền'],
  recentChanges: [{ at: '2026-12-26T00:00:00Z', what: 'Tạo', by: 'mcp:claude-code' }],
};

test('khả năng đọc từ khối của CAD3D, không suy từ phiên bản hay tên', () => {
  for (const can of [{}, { parametric: true }, { parametric: { ...FULL, schema: 'khac/v1' } }, { version: '99' }]) assert.deepEqual(readAbility(can), { there: false, ok: false, kind: null, version: null, missing: [] });
  assert.ok(readAbility({ parametric: { ...FULL, version: 2, moi: 1 } }).ok);
  const less = readAbility({ parametric: { ...FULL, exportsApprovedOnly: 'true' } });
  assert.deepEqual([less.there, less.ok, less.missing], [true, false, ['exportsApprovedOnly']]);
});
test('thiếu hay sai dạng thì là chưa rõ, không điền thay', () => {
  const m = readModel(MODEL);
  assert.deepEqual(m.occurrences.map((o) => o.placement), [{ at: [0, 0, 0], turned: false }, { at: [-10, 0, 5], turned: true }, null]);
  assert.deepEqual(m.bom, [{ definition: 'base', name: 'Đế', count: 1 }, { definition: 'pin', name: 'Chốt', count: 2 }]);
  assert.deepEqual(m.parameters.map((p) => [p.formula, p.origin]), [[null, 'provided'], ['w / 2', 'derived'], [null, 'defaulted']]);
  const none = readModel({ parameters: [{ id: 'a', value: '5', origin: 'chắc' }], bom: [{ definition: 'z', count: '2' }], occurrences: 'x' });
  assert.deepEqual([none.parameters[0].value, none.parameters[0].origin, none.bom[0].count, none.occurrences, none.passes], [null, 'unknown', null, [], null]);
  // Ma trận viết theo cột, hay hàng cuối lạ, không được đọc nhầm thành vị trí.
  assert.equal(readPlacement({ matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [10, 0, 5, 1]] }), null);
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
  test('CAD3D cũ: màn mới nói là chưa có, việc cũ vẫn đọc được', async (t) => {
    const { w, close } = await open({ projects: [] });
    t.after(close);
    assert.deepEqual([w.state.trouble, w.state.contract.ok, w.state.parametric.there], ['', true, false]);
  });
  test('duyệt không đổi phiên bản vẫn thấy ngay; chưa duyệt thì không lưu, không xuất', async (t) => {
    const { w, put, file, close } = await open({ projects: [MODEL], parametric: FULL });
    t.after(close);
    const card = () => w.state.projects[0];
    assert.deepEqual([card().approval.status, card().parametric.definitions.length], ['pending', 2]);
    const save = () => w.saveRevision({ project: MODEL.project, contentHash: HASH, name: 'Bản đầu' });
    await assert.rejects(save(), { code: 'approval_required' });
    // Duyệt cho nội dung khác thì là duyệt cũ.
    put({ projects: [{ ...MODEL, approval: { state: 'approved', contentHash: 'b'.repeat(64) } }], parametric: FULL });
    await assert.rejects(save(), { code: 'stale_approval' });
    put({ projects: [{ ...MODEL, approval: { state: 'approved', contentHash: HASH } }], parametric: FULL });
    await w.refresh();
    assert.equal(card().approval.status, 'approved');
    assert.deepEqual(await save(), { revision: 'R1' });
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).projects[0].revisions.length, 1);
    // Khối khả năng thiếu một điều thì khóa, dù tấm vẫn dùng được.
    put({ projects: [{ ...MODEL, approval: { state: 'approved', contentHash: HASH } }], parametric: { ...FULL, approvalInWorkbench: false } });
    await assert.rejects(save(), { code: 'outdated', message: /duyệt trên trang CAD3D/ });
  });
});
