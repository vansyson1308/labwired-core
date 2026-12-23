// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { release, run, sha256 } from './engine-node.js';
import { DUSK, makeSubmission } from './samples.js';
import { observe, firstDifference, sameInputDifferentOutput } from '../src/core/observe.js';
import { sha256Hex } from '../src/core/sha256.js';
import { MAX_FILE_BYTES, parseChallenge, readJson } from '../src/data/schema.js';
import { parseSubmission } from '../src/data/submission.js';
import { groupOf, mergeSubmissions, segmentOf, suggestDiscussion, verifySubmission } from '../src/data/classset.js';

const make = (n, o) => makeSubmission(run, release, n, o);
const verify = async (s) => verifySubmission({ fileName: 'x.json', submission: parseSubmission(s) }, release, run);
const clone = (v) => JSON.parse(JSON.stringify(v));
const PAIR = [{ run: 2, sample: 3 }, { run: 2, sample: 7 }];

test('nhận xét: nhấp nháy, trái vùng rõ, đèn luôn tắt, luôn bật', () => {
  const single = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0];
  const double = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0];
  assert.equal(observe(DUSK, single).changesAt.length, 10);
  assert.deepEqual(observe(DUSK, single).noisy.map((s) => [s.from, s.to, s.changes]), [[2, 6, 5], [7, 11, 5]]);
  assert.ok(observe(DUSK, double).meets);
  // Cách giải khác: bật sớm hơn một chút nhưng vẫn chỉ đổi hai lần.
  assert.ok(observe(DUSK, [0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]).meets);
  const trick = [20, 80, 20, 80];
  assert.deepEqual(observe(trick, [0, 0, 0, 0]).wrongLow, [1, 3]);
  assert.deepEqual(observe(trick, [1, 1, 1, 1]).wrongHigh, [2, 4]);
  assert.ok(!observe(trick, [1, 1, 1, 0]).meets, 'giữ quá lâu');
  assert.ok(observe(trick, [0, 1, 0, 1], 1).meets, 'chiều ngược lại');
  assert.equal(observe([50, 60], [0, 0]).conclusive, false);
  assert.deepEqual(observe([49, 51, 48, 80], [1, 0, 1, 0]).noisy.length, 1, 'nhiễu ở đầu chuỗi');
  assert.equal(observe([20, 49, 51, 48], [1, 1, 0, 1]).noisy.length, 1, 'nhiễu ở cuối chuỗi');
  assert.equal(firstDifference(single, double), 2);
  assert.ok(sameInputDifferentOutput(DUSK, double).some((p) => p.pct === 51 && p.first === 3 && p.second === 7));
});

test('SHA-256 thuần JS khớp Node', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 4096]) assert.equal(sha256Hex(Buffer.alloc(n, 0x5a)), sha256(Buffer.alloc(n, 0x5a)));
});

test('tệp thử thách: giới hạn, nhãn thăm dò tính lại, bỏ trường lạ', () => {
  const good = { schema: 'machlab.challenge', version: 1, id: 'thach-1', author: 'Nhóm Sao', title: 'Thử', samples: [80, 55, 45, 20, 80], why: 'x' };
  assert.equal(parseChallenge(good).kind, 'thu-thach');
  assert.equal(parseChallenge({ ...good, samples: [50, 51], kind: 'thu-thach' }).kind, 'tham-do');
  assert.ok(!('code' in parseChallenge({ ...good, code: 'alert(1)' })));
  for (const samples of [[], Array(25).fill(1), [101], [-1], [1.5], ['80'], 'abc', null]) assert.throws(() => parseChallenge({ ...good, samples }), { code: 'invalid' });
  assert.throws(() => parseChallenge({ ...good, version: 2 }), { code: 'version' });
  assert.throws(() => parseChallenge({ ...good, schema: 'khac' }), { code: 'invalid' });
  assert.throws(() => readJson('{"a":'), { code: 'corrupt' });
  assert.throws(() => readJson(' '.repeat(MAX_FILE_BYTES + 1)), { code: 'too-big' });
  assert.equal(parseChallenge({ ...good, author: 'Sao\u202e\u0007' }).author, 'Sao');
});

test('phiếu đi một vòng qua JSON không đổi', async () => {
  const s = parseSubmission(await make(1, { marks: PAIR, explanation: 'Đèn nhớ trạng thái trước.' }));
  assert.deepEqual(parseSubmission(clone(s)), s);
});

test('gộp phiếu: trùng, mới hơn, cũ hơn, xung đột, hỏng, phiên bản lạ', async () => {
  const s = await make(1);
  const f = (name, v) => ({ name, text: typeof v === 'string' ? v : JSON.stringify(v) });
  const { entries, report } = mergeSubmissions([], [
    f('a', s), f('b', s), f('c', { ...s, revision: 2, explanation: 'mới' }), f('d', s), f('e', { ...s, revision: 2, explanation: 'khác' }),
    f('g', '{hỏng'), f('h', { ...s, version: 9 }), f('i', []), f('k', { schema: 'machlab.challenge', version: 1 }),
  ]);
  assert.deepEqual(report.map((r) => r.status), ['added', 'duplicate', 'updated', 'duplicate', 'conflict', 'corrupt', 'version', 'invalid', 'invalid']);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].submission.explanation, 'mới');
});

test('không tin kết quả ghi trong tệp: chạy lại và đánh dấu sai lệch', async () => {
  const s = await make(1, { on: 50, off: 50, explanation: 'xong', marks: PAIR });
  s.runs[1].outputs = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]; // khai gian
  const v = await verify(s);
  assert.equal(v.checks[1].status, 'mismatch');
  assert.equal(v.checks[1].firstMismatch, 2);
  assert.equal(groupOf(v), 'sai-lech');
  assert.deepEqual(segmentOf(v), { run: 1, from: 1, to: 2, focus: [2] });
  assert.equal(suggestDiscussion([v]), null);
});

test('phiên bản firmware hoặc cấu hình lạ: không đối chiếu bừa', async () => {
  const a = await make(1);
  a.runs[1].provenance = { ...a.runs[1].provenance, elfSha256: '0'.repeat(64) };
  const v = await verify(a);
  assert.equal(v.checks[1].status, 'unknown-version');
  assert.equal(groupOf(v), 'thieu-du-lieu');
  const b = await make(2);
  b.runs[1].presetId = 'bat1-tat2';
  assert.equal((await verify(b)).checks[1].status, 'unknown-preset');
  const c = await make(3);
  c.runs[1].provenance = { ...c.runs[1].provenance, engineSha256: '1'.repeat(64) };
  assert.equal((await verify(c)).checks[1].status, 'ok-other-engine');
});

test('nhóm bài theo quan sát và đoạn phát lại', async () => {
  const want = [
    [{ on: 50, off: 50 }, 'nhap-nhay', [2, 6]],
    [{ on: 15, off: 60 }, 'sai-vung-thap', [6, 6]],
    [{ on: 40, off: 85 }, 'sai-vung-cao', [11, 11]],
    [{ explanation: '' }, 'chua-giai-thich', null],
    [{ explanation: 'vì sao', marks: [PAIR[0]] }, 'chua-giai-thich', null],
    [{ explanation: 'vì sao', marks: PAIR }, 'co-giai-thich', [3, 7]],
    [{ runs: 1 }, 'thieu-du-lieu', null],
    [{ runs: 0 }, 'thieu-du-lieu', null],
  ];
  const all = [];
  for (const [i, [options, group, range]] of want.entries()) {
    const v = await verify(await make(i + 1, options));
    all.push(v);
    assert.equal(groupOf(v), group, JSON.stringify(options));
    if (range) assert.deepEqual([segmentOf(v).from, segmentOf(v).to], range);
  }
  assert.equal(suggestDiscussion(all).entry, all[5], 'ưu tiên cặp 51 có giải thích');
  assert.equal(suggestDiscussion(all.slice(0, 3)).entry, all[0]);
  assert.equal(suggestDiscussion([all[3]]), null);
});
