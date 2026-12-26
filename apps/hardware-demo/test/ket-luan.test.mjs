// SPDX-License-Identifier: MIT
// Duyệt là lời của người, kết luận kỹ thuật là điều phép quét chứng minh được. Mỗi phép thử ở đây lấy một
// câu trả lời đạt thật của CAD3D rồi bỏ hay sửa đúng một chỗ: không chỗ nào được còn mang nhãn đạt.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { conclude, levels, readAnswer, verdict } from '../evidence.mjs';
import { readSeen, readSweep } from '../motion.mjs';
import { readConclusion, wayVerdict } from '../web/way.js';

const HOP_DONG = JSON.parse(readFileSync(process.env.HOP_DONG_R9 || new URL('./cad-gia/hop-dong-r9.json', import.meta.url), 'utf8'));
const whole = () => {
  const a = structuredClone(HOP_DONG.examples.find((e) => e.name === 'scan').answer);
  Object.assign(a.result, { from: 0, to: 360, wholeRange: true, coverage: 'continuous' });
  Object.assign(a.scan, { from: 0, to: 360 });
  return a;
};
const read = (change = () => {}) => { const a = whole(); change(a.result, a.scan); return readSweep(a, { from: 0, to: 360, model: a.contentHash }); };
const pair = (more) => ({ a: 'frame', b: 'slide', status: 'clear', overlaps: [], intervals: [], touches: null, gapAtLeastMm: 0.1, unproved: { degrees: 0, intervals: 0 }, ...more });

describe('phép quét cả hành trình', () => {
  test('đủ mọi cặp, mọi góc thì đạt', () => { assert.deepEqual(wayVerdict(read()), { state: 'PASS', why: [] }); });

  for (const [name, change, state, why] of [
    ['hết ngân sách giữa hai mẫu sạch', (r) => { r.pairs = [pair({ status: 'inconclusive', intervals: [{ from: 10, to: 11, status: 'inconclusive' }], unproved: { degrees: 1, intervals: 1 } })]; r.unproved = { degrees: 1, intervals: 1 }; r.counts.inconclusive = 1; r.counts.clear = 2; r.verdict = 'inconclusive'; r.coverage = 'partial'; r.work.ranOutOfTime = true; }, 'INCONCLUSIVE', /chưa chứng minh|xác minh/],
    ['hết giờ mà quên khai khoảng bỏ ngỏ', (r) => { r.work.ranOutOfTime = true; }, 'INCONCLUSIVE', /ngân sách/],
    ['tổng các cặp không khớp số cặp', (r) => { r.counts.clear = 2; }, 'INCONCLUSIVE', /thiếu cặp/],
    ['bảng cặp nói có lấn nhưng danh sách rỗng', (r) => { r.counts.clear = 2; r.counts.overlap = 1; }, 'FAIL', /lấn/],
    ['kết luận chung nói lấn, số đếm nói sạch', (r) => { r.verdict = 'overlap'; }, 'FAIL', /lấn/],
    ['chi tiết không có khối', (r) => { r.withoutSolid = ['slide']; }, 'INCONCLUSIVE', /thiếu/],
    ['góc không có tư thế', (r) => { r.noPose = [[1, 2]]; }, 'INCONCLUSIVE', /chưa chứng minh/],
    ['khớp chưa chứng minh nằm trong giới hạn', (r) => { r.joints[1].bounds = 'inconclusive'; }, 'INCONCLUSIVE', /giới hạn/],
    ['khớp có trạng thái lạ', (r) => { r.joints[1].bounds = 'moi-la'; }, 'INCONCLUSIVE', /giới hạn/],
    ['khớp vượt giới hạn', (r) => { r.joints[1].bounds = 'past'; r.joints[1].detail = { at: 40 }; }, 'FAIL', /vượt/],
    ['mới một phần hành trình', (r) => { r.wholeRange = false; }, 'INCONCLUSIVE', /một phần/],
    ['bị hủy', (r, s) => { s.state = 'canceled'; }, 'INCONCLUSIVE', /bị dừng/],
  ]) test(`${name}: ${state}`, () => {
    const v = wayVerdict(read(change));
    assert.equal(v.state, state);
    assert.match(v.why.join('; '), why);
  });

  test('chưa quét là chưa kết luận; không quét được là bị chặn; thiếu trường không phải 0 lỗi', () => {
    assert.equal(wayVerdict(null).state, 'INCONCLUSIVE');
    assert.equal(wayVerdict(null, false).state, 'BLOCKED');
    assert.equal(wayVerdict({}).state, 'INCONCLUSIVE');
    const full = read();
    for (const k of ['wholeRange', 'coverage', 'unverified', 'verdict']) assert.equal(wayVerdict({ ...full, [k]: undefined }).state, 'INCONCLUSIVE', k);
  });
});

describe('lời duyệt', () => {
  const path = { from: 0, to: 360, coverage: 'continuous', verdict: 'clear', unprovedIntervals: 0 };
  const seen = (more, state = 'approved') => readSeen({ contentHash: 'a', evaluation: { motion: { driver: { from: 0, to: 360 } } }, approval: { state, contentHash: 'a', path: { ...path, ...more } } });
  test('duyệt rồi mà còn khoảng bỏ ngỏ thì vẫn là đã duyệt, nhưng chưa kết luận', () => {
    assert.equal(wayVerdict(seen({})).state, 'PASS');
    assert.equal(wayVerdict(seen({ coverage: 'partial', verdict: 'inconclusive', unprovedIntervals: 3 })).state, 'INCONCLUSIVE');
    assert.equal(wayVerdict(seen({ to: 90 })).state, 'INCONCLUSIVE');
    // Quét đủ cả khoảng mà còn chỗ bỏ ngỏ thì không được nói là mới quét một phần.
    assert.doesNotMatch(wayVerdict(seen({ coverage: 'partial', verdict: 'inconclusive', unprovedIntervals: 3 })).why.join(), /một phần/);
    assert.match(wayVerdict(seen({ to: 90 })).why.join(), /một phần/);
  });
  test('đổi pha, tức là mã nội dung khác, thì phép quét cũ không còn là bằng chứng', () => {
    assert.equal(seen({}, 'stale'), null);
    assert.equal(readSeen({ contentHash: 'b', approval: { state: 'approved', contentHash: 'a', path } }), null);
  });
});

describe('gói hồ sơ hành trình', () => {
  const sha = 'c'.repeat(64);
  const scan = { from: 0, to: 360, coverage: 'continuous', verdict: 'clear', wholeRange: true, unproved: { intervals: 0, degrees: 0 } };
  const said = (more = {}, scanMore = {}, top = {}) => {
    const j = { schema: 'cad3d.verify/v1', kind: 'motion', exitCode: 0, verdict: 'PASS', geometryVerified: true, traceVerified: null, traceState: 'not-supported', package: { sha256: sha }, problems: [], holds: { motion: { approved: true, angles: 361, poses: [0, 90], scan: { ...scan, ...scanMore }, ...more } }, ...top };
    return readAnswer(JSON.stringify(j), j.exitCode, [sha]);
  };
  const made = (a) => ({ kind: 'motion', revision: 'R1', cad: 'none', traceStatus: 'moving', geometryVerified: a.answer.geometryVerified, motion: a.motion });
  test('đủ bằng chứng thì đạt', () => {
    const r = made(said());
    assert.equal(conclude(r).verdict, 'PASS');
    assert.equal(verdict(r)[0], 'good');
  });
  // Bộ kiểm gói nói PASS nhưng chính số của nó không đủ: ứng dụng không được nhắc lại chữ PASS đó.
  for (const [name, more, scanMore] of [
    ['không có phép quét', { scan: null }, {}],
    ['còn khoảng bỏ ngỏ', {}, { unproved: { intervals: 2, degrees: 1 } }],
    ['không khai số khoảng', {}, { unproved: undefined }],
    ['mới một phần', {}, { coverage: 'partial' }],
    ['chưa kết luận', {}, { verdict: 'inconclusive' }],
    ['chạm chưa khai', {}, { verdict: 'touching' }],
  ]) test(`${name}: không có nhãn đạt ở đâu cả`, () => {
    const r = made(said(more, scanMore));
    assert.notEqual(conclude(r).verdict, 'PASS');
    assert.notEqual(verdict(r)[0], 'good');
    assert.doesNotMatch(verdict(r)[1], /đã chứng minh cả đoạn/);
    assert.notEqual(levels(r).find(([k]) => k === 'Cả hành trình')[1], 'good');
  });
  test('đã duyệt mà chưa chứng minh: dòng Duyệt đạt, dòng Cả hành trình thì không', () => {
    const r = made(said({}, { coverage: 'partial', verdict: 'inconclusive', unproved: { intervals: 1, degrees: 0.2 } }, { verdict: 'INCOMPLETE', exitCode: 3, geometryVerified: false }));
    const rows = Object.fromEntries(levels(r).map(([k, tone]) => [k, tone]));
    assert.deepEqual([rows['Duyệt'], rows['Cả hành trình'] === 'good', conclude(r).verdict], ['good', false, 'INCOMPLETE']);
  });
});

describe('kết luận của CAD3D vòng 10', () => {
  const told = (state, codes = [], more = {}) => ({ status: state, of: 'wholeRange', layers: { freedom: { status: 'PASS', codes: [] }, clearance: { status: state, codes } }, ...more });
  const withTold = (c) => { const a = whole(); a.conclusion = c; return wayVerdict(readSweep(a, { from: 0, to: 360, model: a.contentHash })); };
  test('lấy bên xấu hơn, nêu lý do bằng tiếng Việt', () => {
    assert.deepEqual(withTold(told('PASS')), { state: 'PASS', why: [] });
    assert.deepEqual(withTold(told('INCONCLUSIVE', ['bounds_unproven'])), { state: 'INCONCLUSIVE', why: ['có khớp chưa chứng minh nằm trong giới hạn'] });
    assert.deepEqual(withTold(told('FAIL', ['ma_moi'])), { state: 'FAIL', why: ['CAD3D báo ma_moi'] });
    assert.equal(withTold(told('BLOCKED', ['path_unchecked'])).state, 'BLOCKED');
    // CAD3D nói PASS cũng không kéo được số của phép quét lên thành đạt.
    const a = whole(); a.conclusion = told('PASS'); a.result.unproved = { intervals: 1, degrees: 0.1 };
    assert.equal(wayVerdict(readSweep(a, { from: 0, to: 360, model: a.contentHash })).state, 'INCONCLUSIVE');
  });
  for (const [name, c] of [
    ['null', null], ['PASS mà một tầng không PASS', told('PASS', [], { layers: { freedom: { status: 'PASS', codes: [] }, clearance: { status: 'INCONCLUSIVE', codes: ['x'] } } })],
    ['thiếu tầng', told('PASS', [], { layers: { freedom: { status: 'PASS', codes: [] } } })], ['không đạt mà không có mã', told('INCONCLUSIVE')], ['trạng thái lạ', told('OK')], ['nói về một phần', told('PASS', [], { of: 'part' })],
  ]) test(`${name}: sai dạng, không thành đạt`, () => {
    assert.equal(readConclusion(c), null);
    assert.equal(withTold(c).state, 'INCONCLUSIVE');
  });
  test('bản cũ không có trường này thì như trước', () => { assert.equal(readConclusion(undefined), undefined); });
  test('ghi cùng lời duyệt: chỉ một chữ', () => {
    const path = { from: 0, to: 360, coverage: 'continuous', verdict: 'clear', unprovedIntervals: 0 };
    const seen = (conclusion) => wayVerdict(readSeen({ contentHash: 'a', evaluation: { motion: { driver: { from: 0, to: 360 } } }, approval: { state: 'approved', contentHash: 'a', path: { ...path, conclusion } } })).state;
    assert.deepEqual(['PASS', 'INCONCLUSIVE', 'FAIL', 'la'].map(seen), ['PASS', 'INCONCLUSIVE', 'FAIL', 'INCONCLUSIVE']);
  });
  test('trong gói: kết luận của bộ kiểm không đạt thì không nhãn nào là đạt', () => {
    const sha = 'c'.repeat(64);
    const scan = { from: 0, to: 360, coverage: 'continuous', verdict: 'clear', wholeRange: true, unproved: { intervals: 0, degrees: 0 } };
    const a = readAnswer(JSON.stringify({ schema: 'cad3d.verify/v1', kind: 'motion', exitCode: 3, verdict: 'INCOMPLETE', geometryVerified: false, traceVerified: null, traceState: 'not-supported', package: { sha256: sha }, problems: [{ code: 'path_not_proven', message: 'x' }], holds: { motion: { approved: true, angles: 361, poses: [], conclusion: told('INCONCLUSIVE', ['bounds_unproven']), scan } } }), 3, [sha]);
    const r = { kind: 'motion', revision: 'R1', cad: 'none', traceStatus: 'moving', geometryVerified: false, motion: a.motion };
    assert.equal(conclude(r).verdict, 'INCOMPLETE');
    assert.match(levels(r).find(([k]) => k === 'Cả hành trình')[2], /giới hạn/);
  });
  test('trong gói có đường mục tiêu: nói riêng đường đạt hay không; gói không có thì không có dòng đó', () => {
    const sha = 'c'.repeat(64);
    const line = (path) => {
      const scan = { from: 0, to: 360, coverage: 'continuous', verdict: 'clear', wholeRange: true, unproved: { intervals: 0, degrees: 0 } };
      const a = readAnswer(JSON.stringify({ schema: 'cad3d.verify/v1', kind: 'motion', exitCode: 0, verdict: 'PASS', geometryVerified: true, traceVerified: null, traceState: 'not-supported', package: { sha256: sha }, problems: [], holds: { motion: { approved: true, angles: 361, poses: [], conclusion: told('PASS'), scan, ...path } } }), 0, [sha]);
      return levels({ kind: 'motion', revision: 'R1', cad: 'none', traceStatus: 'moving', geometryVerified: true, motion: a.motion }).find(([k]) => k.startsWith('Đường'))?.slice(1, 2)[0];
    };
    assert.deepEqual([line({}), line({ path: { status: 'PASS' } }), line({ path: { status: 'FAIL' } }), line({ path: { status: 'xong' } }), line({ path: null })], [undefined, 'good', 'bad', 'notice', 'notice']);
  });
});
