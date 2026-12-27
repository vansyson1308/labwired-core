// SPDX-License-Identifier: MIT
// Phần nào của máy không được chấm: tính lại từ mô hình, và đối lời của CAD3D. Mô hình ở đây là hình giả.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readScope, scopeBroken, scopeOf, scopeSays } from '../truc/pham-vi.js';

const slide = (a, b) => ({ type: 'prismatic', base: { on: a }, moving: { on: b } });
const cam = (a, b) => ({ type: 'cam_roller', cam: { on: a }, roller: { on: b } });
const fixed = (a, b) => ({ type: 'fixed', base: { on: a }, moving: { on: b } });
const PEN = { turn: { type: 'revolute', base: { on: 'khung' }, moving: { on: 'truc' } }, ray: slide('khung', 'truot'), day: cam('truc', 'truot'), gan: fixed('truot', 'but') };
const model = (joints, probes = { dau: { on: 'but' } }) => ({ motion: { ground: ['khung'], driver: { joint: 'turn' }, joints: { ...PEN, ...joints }, probes } });
const of = { tool: 'dau', frame: 'khung' };
const left = (joints) => scopeOf(model(joints), of).notJudged;

describe('tính từ mô hình', () => {
  for (const [name, joints, want] of [
    ['chỉ một đầu công tác', {}, []],
    ['con trượt thứ hai do cùng trục đẩy', { ray2: slide('khung', 'co'), day2: cam('truc', 'co') }, ['co']],
    ['vật gắn thêm vào đầu công tác thì đi theo nó nhưng không đưa nó đi', { them: fixed('but', 'kep') }, ['kep']],
    ['đường vòng cùng đưa đầu công tác thì có phần', { ray2: slide('khung', 'tay'), noi: slide('tay', 'but') }, []],
    ['đi vào ngõ cụt rồi quay lại chính chỗ cũ thì không có phần', { a: slide('truot', 'x'), b: slide('x', 'y') }, ['x', 'y']],
    ['vòng kín chỉ dính đầu công tác ở một chỗ thì không có phần', { a: slide('but', 'x'), b: slide('x', 'y'), c: slide('y', 'but') }, ['x', 'y']],
    ['chi tiết gắn cứng vào khung là đứng yên', { bu: fixed('khung', 'de'), long: fixed('de', 'nap') }, []],
  ]) test(name, () => assert.deepEqual(left(joints), want));
  test('mọi khớp có chuyển động đều được nêu là chưa kiểm, khớp cứng thì không', () => assert.deepEqual(scopeOf(model({}), of).unverifiedJoints, ['day', 'ray', 'turn']));
});

describe('lời của CAD3D', () => {
  const own = scopeOf(model({ ray2: slide('khung', 'co'), day2: cam('truc', 'co') }), of);
  const told = (change = {}) => ({ schema: 'hsa.scope/v1', contentHash: 'c'.repeat(64), judged: of, notJudged: [{ part: 'co', probes: ['la'] }], support: own.unverifiedJoints.map((joint) => ({ joint, type: 'x', apartMm: joint === 'ray' ? 12.34 : 0, status: 'UNVERIFIED' })), assumptions: [{ code: 'ideal_return', joints: ['day'] }], machine: 'NOT_JUDGED', ...change });
  const ask = { contentHash: 'c'.repeat(64), ...of, own };
  test('khớp thì đọc được, và câu nói ra nêu đủ', () => {
    const s = readScope(told(), ask);
    assert.equal(scopeBroken(s.sheet), null);
    assert.match(scopeSays(s).join('\n'), /Cả máy chưa được chấm[^]*CHƯA CHẤM[^]*co \(la\)[^]*ray 12,3 mm/);
    assert.match(scopeSays(null).join('\n'), /mọi phần khác đều chưa được chấm/);
  });
  for (const [name, change] of [
    ['giấu một đầu ra phụ', { notJudged: [] }], ['bỏ một khớp chưa kiểm', { support: told().support.slice(1) }], ['nhận cả máy là đạt', { machine: 'PASS' }], ['nhận một khớp là đã kiểm', { support: [{ ...told().support[0], status: 'PASS' }] }],
    ['của mô hình khác', { contentHash: 'd'.repeat(64) }], ['của đầu công tác khác', { judged: { tool: 'la', frame: 'khung' } }], ['bản khác', { schema: 'hsa.scope/v2' }], ['thiếu danh sách', { notJudged: undefined }],
  ]) test(`${name} thì từ chối`, () => assert.throws(() => readScope(told(change), ask), { code: 'bad-scope' }));
});
