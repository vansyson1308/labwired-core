// SPDX-License-Identifier: MIT
// Nguồn của từng chỗ trong đường mục tiêu: đúng thì hiện đúng ai cho, hỏng kiểu nào cũng phải bị thấy.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { placesOf, sourcesFault, targetOfAnswer, targetOfPackage } from '../sources.mjs';

const TARGET = {
  schema: 'hsa.path-target/v1', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
  start: { angle: 0, at: [0, 0, 2.5] },
  segments: [{ id: 'ha', kind: 'lower', to: 60, at: [0, 0, 0] }, { id: 'net', kind: 'draw', to: 120, at: [3, 0, 0] }, { id: 'nhac', kind: 'lift', to: 180, at: [3, 0, 2.5] }, { id: 've', kind: 'travel', to: 360, at: [0, 0, 2.5] }],
  levels: { drawing: 0, clear: 2 }, tolerance: { xyMax: 0.1, xyRms: 0.05, zMax: 0.1, zDrawing: 0.05, xyLifting: 0.05, closing: 0.01 },
};
const SHA = 'a'.repeat(64);
const told = (by, words) => ({ by, evidence: { kind: 'told', words } });
/** Người dùng cho điểm và nét; chương trình chia góc và tự thêm đoạn về; còn lại theo luật hoặc chưa rõ. */
const sourceOf = (place, rule) => {
  if (rule) return { by: 'derived', from: [rule], evidence: { kind: 'rule' } };
  if (/levels|tolerance|law|turn/.test(place)) return { by: 'default', evidence: { kind: 'usual' } };
  if (/net\.(kind|xy)|start\.xy/.test(place)) return told('user', 'nét từ gốc sang phải 3 mm');
  return /angle|\.to$|kind/.test(place) ? told('agent', 'chia đều góc, tự thêm đoạn về') : { by: 'unknown' };
};
const made = () => ({ schema: 'hsa.sources/v2', contentHash: 'c'.repeat(64), identityVerified: false, assumptions: [], figures: { target: { kind: 'target', how: 'direct', value: SHA, source: { by: 'unknown' } }, ...Object.fromEntries([...placesOf(TARGET)].map(([p, d]) => [p, { kind: 'x', how: 'direct', value: d.value, source: sourceOf(p, d.rule) }])) } });
const row = (t, id) => t.rows.find((r) => r.id === id);

test('từng chỗ của đường mục tiêu mang đúng người cho, chỗ không ai nói là chưa rõ', () => {
  assert.equal(sourcesFault(made(), TARGET, SHA), null);
  const t = targetOfPackage(made(), TARGET);
  assert.equal(t.detail, 'places');
  assert.deepEqual(['kind', 'xy', 'to', 'z'].map((f) => row(t, 'net')[f].by), ['user', 'user', 'agent', 'derived']);
  assert.deepEqual([row(t, 've').kind.by, row(t, 've').xy.by, row(t, 've').xy.from], ['agent', 'derived', ['target.start.xy']]);
  assert.deepEqual(t.unknown, ['target.start.z', 'target.segments.nhac.z']);
  assert.equal(Object.values(t.count).reduce((a, b) => a + b, 0), placesOf(TARGET).size);
});

test('đổi nguồn, đổi trị, thiếu chỗ, thừa chỗ, vòng tròn: mỗi kiểu hỏng ra đúng luật nó phạm', () => {
  const bad = {
    shape: [(f) => { f['target.segments.net.xy'].source = { by: 'user' }; }, (f) => { f['target.segments.net.to'].source = { by: 'agent', evidence: { kind: 'page' } }; }, (f) => { f['target.start.z'].source = { by: 'ai' }; }],
    sources_places: [(f) => { delete f['target.segments.net.to']; }, (f) => { f['target.segments.la.to'] = f['target.segments.net.to']; }, (f) => { delete f.target; }],
    sources_value: [(f) => { f['target.segments.net.xy'].value = [-3, 0]; }, (f) => { f.target.value = 'b'.repeat(64); }],
    sources_usual: [(f) => { f['target.start.angle'].source = { by: 'default', evidence: { kind: 'usual' } }; }],
    sources_from: [(f) => { f['target.start.z'].source = { by: 'derived', from: ['target.segments.nhac.z'], evidence: { kind: 'told', words: '…' } }; f['target.segments.nhac.z'].source = { by: 'derived', from: ['target.segments.ve.z'], evidence: { kind: 'told', words: '…' } }; }, (f) => { f['target.start.z'].source = { by: 'derived', from: ['target.segments.khong.z'], evidence: { kind: 'told', words: '…' } }; }],
    sources_rule: [(f) => { f['target.segments.nhac.xy'].source.from = ['target.start.xy']; }, (f) => { f['target.start.xy'].source = { by: 'derived', from: ['target.levels.drawing'], evidence: { kind: 'rule' } }; }],
  };
  for (const [due, all] of Object.entries(bad)) all.forEach((spoil, i) => { const s = made(); spoil(s.figures); assert.equal(sourcesFault(s, TARGET, SHA), due, `${due} ${i}`); });
  assert.equal(sourcesFault({ ...made(), identityVerified: true }, TARGET, SHA), 'shape', 'không ai được xác minh danh tính');
});

test('gói và kho cũ chỉ nói về cả đường: nói đúng như vậy, không chia ra từng đoạn', () => {
  const user = { source: told('user', 'đề của tôi') };
  assert.deepEqual(targetOfPackage({ schema: 'hsa.sources/v1', figures: { target: user } }, TARGET), { detail: 'whole', whole: { by: 'user', kind: 'told', words: 'đề của tôi', from: null } });
  assert.equal(targetOfPackage({ schema: 'hsa.sources/v1', figures: {} }, TARGET).detail, 'none');
  assert.equal(targetOfAnswer({ valueOrigins: { target: user } }, TARGET).detail, 'whole');
});

test('câu trả lời của công cụ: chỗ không nhắc tới là chưa rõ, chỗ lạ hay nói hai lần thì không tin', () => {
  const says = (...targetSources) => targetOfAnswer({ targetSources }, TARGET);
  const t = says({ ...told('user', 'nét'), places: ['segments.net.kind', 'segments.net.xy'] }, { ...told('agent', 'chia góc'), places: ['segments.net.to'] });
  assert.deepEqual(['kind', 'xy', 'to', 'z'].map((f) => row(t, 'net')[f].by), ['user', 'user', 'agent', 'unknown']);
  assert.equal(says({ ...told('user', 'x'), places: ['segments.la.xy'] }).detail, 'broken');
  assert.equal(says({ ...told('user', 'x'), places: ['start.xy'] }, { ...told('agent', 'y'), places: ['start.xy'] }).detail, 'broken');
  assert.equal(says({ by: 'user', places: ['start.xy'] }).detail, 'broken', 'nói của người dùng mà không có chứng cứ');
});

test('chỗ theo luật đi chung một hàng không kèm from: mỗi chỗ theo đúng chỗ mà luật chỉ', () => {
  const rule = { by: 'derived', evidence: { kind: 'rule' } };
  const t = targetOfAnswer({ targetSources: [{ ...rule, places: ['segments.net.z', 'segments.nhac.xy', 'segments.ve.xy'] }] }, TARGET);
  assert.deepEqual([row(t, 'net').z.from, row(t, 'nhac').xy.from, row(t, 've').xy.from], [['target.levels.drawing'], ['target.segments.net.xy'], ['target.start.xy']]);
  assert.equal(targetOfAnswer({ targetSources: [{ ...rule, places: ['start.xy'] }] }, TARGET).detail, 'broken', 'chỗ không có luật mà nói là theo luật');
  assert.equal(targetOfAnswer({ targetSources: [{ ...rule, from: ['target.start.z'], places: ['segments.net.z'] }] }, TARGET).rows.length, 5);
});

test('trị thường dùng của một tham số không bị xét theo bảng trị của đường mục tiêu', () => {
  const s = made();
  s.figures['parameters.pressure_max'] = { kind: 'angle', how: 'direct', value: 30, source: { by: 'default', evidence: { kind: 'usual' } } };
  assert.equal(sourcesFault(s, TARGET, SHA), null);
  s.figures['target.start.z'].source = { by: 'default', evidence: { kind: 'usual' } };
  assert.equal(sourcesFault(s, TARGET, SHA), 'sources_usual');
});

const src = process.env.CAD3D_SRC;
const mau = src && join(src, 'apps/parametric/tests/fixtures/round10-1');
test('mẫu của CAD3D: hồ sơ trộn nguồn qua, từng hồ sơ hỏng ra đúng luật mà họ ghi', { skip: !(mau && existsSync(mau)) && 'chưa đặt CAD3D_SRC tới checkout đã ghim' }, () => {
  const read = (n) => JSON.parse(readFileSync(join(mau, n), 'utf8'));
  const target = JSON.parse(readFileSync(join(mau, '../round10/two-strokes.target.json'), 'utf8'));
  const good = read('sources.mixed.json');
  const sha = good.figures.target.value;
  assert.equal(sourcesFault(good, target, sha), null);
  const { cases } = read('bad-sources.json');
  assert.ok(cases.length >= 16);
  for (const c of cases) {
    const s = structuredClone(good);
    Object.assign(s, c.top);
    if (c.copyOf) s.figures[c.figure] = structuredClone(s.figures[c.copyOf]);
    if (c.remove) delete s.figures[c.figure];
    if (c.source) s.figures[c.figure].source = c.source;
    if ('value' in c) s.figures[c.figure].value = c.value;
    assert.equal(sourcesFault(s, target, sha), c.due, c.name);
  }
});
