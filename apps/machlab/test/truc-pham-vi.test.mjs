// SPDX-License-Identifier: MIT
// Phần nào của máy không được chấm: tính lại từ mô hình, và đối lời của CAD3D. Mô hình ở đây là hình giả.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { movingOf, probesOf, readScope, scopeBroken, scopeOf, scopeSays } from '../truc/pham-vi.js';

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
  const told = (change = {}) => ({ schema: 'hsa.scope/v1', contentHash: 'c'.repeat(64), judged: of, notJudged: [{ part: 'co', probes: ['la'] }], otherProbes: [], support: own.unverifiedJoints.map((joint) => ({ joint, type: 'x', apartMm: joint === 'ray' ? 12.34 : 0, status: 'UNVERIFIED' })), assumptions: [{ code: 'ideal_return', joints: ['day'] }], machine: 'NOT_JUDGED', ...change });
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
  test('bản chép của mẫu lặp là ID.N: chi tiết được mang tên đó, khớp và đầu đo thì không', () => {
    const twin = structuredClone(told());
    twin.notJudged[0].part = 'co.12';
    const s = readScope(twin, { ...ask, own: undefined });
    assert.deepEqual([s.sheet.notJudged, scopeBroken(s.sheet)], [['co.12'], null]);
    for (const wrong of ['co.', 'co.1.2', '.1', 'co.123456']) assert.equal(scopeBroken({ ...s.sheet, notJudged: [wrong] }), 'scope.notJudged', wrong);
    assert.equal(scopeBroken({ ...s.sheet, unverifiedJoints: ['ray.1'] }), 'scope.unverifiedJoints');
  });
  test('đầu ra phụ cưỡi trên con trượt chính: tự tính thì sót, CAD3D kể thêm thì nhận và nói ra', () => {
    const riding = model({ ray2: slide('truot', 'co'), day2: cam('truc', 'co') });
    const mine = { own: scopeOf(riding, of), moving: movingOf(riding) };
    assert.deepEqual([mine.own.notJudged, mine.moving], [[], ['but', 'co', 'truot']]);
    const s = readScope(told({ chain: ['truc', 'truot', 'but'] }), { ...ask, ...mine });
    assert.match(scopeSays(s).join(), /CHƯA CHẤM.*co \(la\)/);
    for (const [why, change] of Object.entries({
      'không ở bên nào': { chain: ['truot'] }, 'ở cả hai bên': { chain: ['but', 'co', 'truot'] }, 'chi tiết không có thật': { chain: ['but', 'co', 'truot'], notJudged: [{ part: 'ma', probes: [] }] }, 'thiếu chain': { chain: undefined },
    })) assert.throws(() => readScope(told(change), { ...ask, ...mine }), { code: 'bad-scope' }, why);
  });
  test('đầu đo nằm trên chi tiết đưa đầu công tác đi: phải được kể đủ và nói ra', () => {
    const m = model({ ray2: slide('khung', 'co'), day2: cam('truc', 'co') }, { dau: { on: 'but' }, khuyu: { on: 'truot' }, la: { on: 'co' }, yen: { on: 'khung' } });
    const mine = { ...ask, own: scopeOf(m, of), moving: movingOf(m), probes: probesOf(m) };
    const say = (otherProbes) => readScope(told({ chain: ['truc', 'truot', 'but'], otherProbes }), mine);
    const s = say([{ probe: 'khuyu', part: 'truot' }]);
    assert.deepEqual(s.watched, [{ probe: 'khuyu', part: 'truot' }]);
    assert.match(scopeSays(s).join('\n'), /Đầu đo CHƯA CHẤM.*khuyu \(trên truot\)/);
    for (const wrong of [[], undefined, [{ probe: 'khuyu', part: 'but' }], [{ probe: 'khuyu', part: 'truot' }, { probe: 'dau', part: 'but' }]]) assert.throws(() => say(wrong), { code: 'bad-scope' });
  });
  test('điều mặc nhận có mã lạ được nêu ra, không bị bỏ', () => {
    const say = (assumptions) => scopeSays(readScope(told({ assumptions }), ask)).join('\n');
    assert.match(say([{ code: 'ideal_return', joints: ['day'] }, { code: 'dieu_moi', joints: ['ray'] }]), /còn mặc nhận thêm: dieu_moi \(ray\)$/);
    assert.doesNotMatch(say([{ code: 'homing_not_looked_at', joints: [] }]), /mặc nhận thêm/);
  });
  test('bảy ca mẫu của CAD3D: phạm vi đúng thì nhận, bớt một chi tiết hay một đầu đo chưa chấm thì từ chối', { skip: process.env.CAD3D_SRC ? false : 'cần CAD3D_SRC' }, () => {
    const file = (name) => JSON.parse(readFileSync(join(process.env.CAD3D_SRC, 'apps/parametric/tests/fixtures/round11', name), 'utf8'));
    const { model: base, cases } = file('scope-cases.json');
    assert.ok(Object.keys(cases).length >= 7);
    const seen = { sót: 0, 'đầu đo': 0 };
    for (const [name, { set, scope }] of Object.entries(cases)) {
      const m = file(base);
      for (const [at, v] of Object.entries(set)) { const way = at.split('/').slice(1); const last = way.pop(); way.reduce((o, k) => o[k], m)[last] = v; }
      const mine = { contentHash: 'c'.repeat(64), tool: m.target.tool, frame: m.target.frame, own: scopeOf(m, m.target), moving: movingOf(m), probes: probesOf(m) };
      const whole = { schema: 'hsa.scope/v1', contentHash: mine.contentHash, ...scope, support: mine.own.unverifiedJoints.map((joint) => ({ joint, type: 'x', apartMm: 0, status: 'UNVERIFIED' })), assumptions: [], machine: 'NOT_JUDGED' };
      const s = readScope(whole, mine);
      assert.deepEqual([s.sheet.notJudged.toSorted(), s.watched], [scope.notJudged.map((n) => n.part).toSorted(), scope.otherProbes], name);
      if (mine.own.notJudged.length < s.sheet.notJudged.length) seen.sót += 1;
      seen['đầu đo'] += s.watched.length;
      for (const list of ['notJudged', 'otherProbes', 'chain']) for (const i of scope[list].keys()) {
        if (list === 'chain' && scope.chain[i] === 'shaft') continue; // trục dẫn không phải chi tiết cần xếp bên
        assert.throws(() => readScope({ ...whole, [list]: whole[list].toSpliced(i, 1) }, mine), { code: 'bad-scope' }, `${name}: bớt ${list}[${i}]`);
      }
    }
    assert.ok(seen.sót >= 4 && seen['đầu đo'] >= 1, JSON.stringify(seen));
  });
  test('mô hình hai đầu ra của CAD3D: tính ở đây ra đúng ba chi tiết mà họ nói chưa ai chấm', { skip: process.env.CAD3D_SRC ? false : 'cần CAD3D_SRC' }, () => {
    const m = JSON.parse(readFileSync(join(process.env.CAD3D_SRC, 'apps/parametric/tests/fixtures/round11/two-outputs.json'), 'utf8'));
    const s = scopeOf(m, m.target);
    assert.deepEqual(s.notJudged, ['aux_cam', 'aux_roller', 'aux_slide']);
    assert.deepEqual(s.unverifiedJoints, Object.keys(m.motion.joints).filter((id) => m.motion.joints[id].type !== 'fixed').sort());
  });
});
