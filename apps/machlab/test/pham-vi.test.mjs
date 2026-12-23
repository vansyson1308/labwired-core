// SPDX-License-Identifier: MIT
// Lỗi QC vòng 2, tìm thấy ở commit ccbe880d: số đứng sau tên môn bị bỏ qua khi
// theo sau là "đèn", và thời gian trễ không được báo. Không cần engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { approveDraft, chooseCount, readRequest, scopeOf } from '../src/platform/interpret.js';

const pairOf = (d) => (d.sensorId && d.actuatorId ? `${d.sensorId}+${d.actuatorId}` : null);
const each = (t, rows, check) => Promise.all(rows.map(([text, ...want]) => t.test(text.slice(0, 90), async () => check(await readRequest(text), ...want))));
const approve = (r, draft, accepted) => approveDraft(r, draft, { accepted, id: 'bai-1' });
const topics = (r, draft = r.draft) => [...new Set(scopeOf(r, draft).issues.map((i) => i.topic))].sort();
const texts = (r, topic, draft = r.draft) => scopeOf(r, draft).issues.filter((i) => i.topic === topic).map((i) => i.text).join('\n');

// ------------------------------------------------------- lớp hay số lượng

test('"Công nghệ 8 đèn" có hai cách hiểu: hỏi, không gán, không im lặng', async (t) => {
  await each(t, [
    ['Công nghệ 8 đèn tự bật khi trời tối', 8, 'đèn'],
    ['cong nghe 8 den tu bat khi troi toi', 8, 'den'],
    ['KHTN 8 quạt chạy khi trời nóng', 8, 'quạt'],
    ['KHTN 8 quạt', 8, 'quạt'],
    ['Tin học 7 máy bơm chạy khi đất khô', 7, 'máy bơm'],
    ['Công nghệ 8 cảm biến ánh sáng bật đèn', 8, 'cảm biến'],
    ['Công nghệ 8 mạch đèn tự bật khi trời tối', 8, 'mạch'],
    ['Công nghệ 8 led sáng khi trời tối', 8, 'led'],
    ['Công nghệ 8 bài đèn tự bật khi trời tối', 8, 'bài'],
  ], (r, value, noun) => {
    assert.equal(r.draft.grade, null);
    assert.deepEqual(r.ambiguous && [r.ambiguous.value, r.ambiguous.noun], [value, noun]);
    const ask = `Thầy cô muốn nói lớp ${value} hay ${value} ${noun}?`;
    assert.ok(scopeOf(r, r.draft).missing.some((m) => m.includes(ask)), scopeOf(r, r.draft).missing.join());
    assert.equal(topics(r).includes('lop-mon'), true);
    assert.throws(() => approve(r, r.draft, true), /lớp/);
  });
});

test('trả lời câu hỏi: lớp 8 thì thành lớp 8, 8 đèn thì lớp trống và phải nhận phạm vi một đèn', async () => {
  const r = await readRequest('Công nghệ 8 đèn tự bật khi trời tối');
  const grade = { ...r.draft, grade: 8 };
  assert.deepEqual(scopeOf(r, grade).missing, []);
  assert.deepEqual(scopeOf(r, grade).notes, []);
  assert.equal(approve(r, grade, false).grade, 8);

  const count = chooseCount(r.draft);
  assert.deepEqual(scopeOf(r, count).missing, []);
  assert.match(texts(r, 'nang-luc', count), /8 đèn/);
  assert.throws(() => approve(r, count, false), /xác nhận/);
  assert.equal(approve(r, count, true).grade, null);
});

test('chỗ không mơ hồ thì không hỏi', async (t) => {
  await each(t, [
    ['Công nghệ 8, đèn tự bật khi trời tối', 8],
    ['Công nghệ 8: đèn tự bật khi trời tối', 8],
    ['Công nghệ 8 - đèn tự bật khi trời tối', 8],
    ['Công nghệ 8 bài 16 đèn tự bật khi trời tối', 8],
    ['Công nghệ 8 bài 16', 8],
    ['Lớp 8 đèn tự bật khi trời tối', 8],
    ['Lớp 8, Công nghệ 8 đèn tự bật khi trời tối', 8],
    ['Lớp 8 máy bơm chạy khi đất khô', 8],
    ['lop 8 may bom chay khi dat kho', 8],
    ['Khối 7 máy sưởi bật khi trời lạnh', 7],
    ['Công nghệ 8 bơm nước khi đất khô', 8],
    ['KHTN 8 tưới cây khi đất khô', 8],
    ['Công nghệ 8 bật đèn khi trời tối', 8],
    ['Công nghệ 2 tiết, đèn bật khi trời tối', null],
    ['Công nghệ, dạy 8 phút, đèn bật khi trời tối', null],
    ['Chia lớp 4 nhóm, đèn bật khi trời tối', null],
  ], (r, grade) => {
    assert.equal(r.ambiguous, null);
    assert.equal(r.draft.grade, grade);
    assert.deepEqual(topics(r).filter((x) => x === 'lop-mon'), []);
  });
});

test('nhiều thiết bị trong khi bài chỉ có một tín hiệu: nêu phạm vi', async (t) => {
  await each(t, [
    ['lớp 7 lắp 8 đèn, bật khi trời tối', 7, /8 đèn/],
    ['lop 7 lap 8 den, bat khi troi toi', 7, /8 den/],
    ['Lớp 7 dùng 8 cảm biến ánh sáng bật đèn', 7, /8 cảm biến/],
    ['Lớp 8, hai đèn bật khi trời tối', 8, /hai đèn/],
    ['Lớp 8, 3 chiếc quạt chạy khi trời nóng', 8, /3 chiếc quạt/],
    ['Lớp 8, nhiều đèn bật khi trời tối', 8, /nhiều đèn/],
    ['Lớp 8, đèn 1 và đèn 2 bật khi trời tối', 8, /đèn 1.*đèn 2/],
    ['Lớp 8, dãy đèn bật khi trời tối', 8, /dãy đèn/],
    ['Lớp 7 học Công nghệ, 8 bóng đèn bật khi trời tối', 7, /8 bóng đèn/],
  ], (r, grade, want) => {
    assert.equal(r.draft.grade, grade);
    assert.match(texts(r, 'nang-luc'), want);
    assert.match(texts(r, 'nang-luc'), /một cảm biến và một thiết bị/);
    assert.throws(() => approve(r, r.draft, false), /xác nhận/);
    assert.ok(approve(r, r.draft, true));
  });
  await each(t, [
    ['Lớp 8, một đèn bật khi trời tối'], ['Bài 8 đèn tự bật khi trời tối'], ['Lớp 8 đèn bật khi trời tối, chia 6 nhóm'],
  ], (r) => assert.deepEqual(topics(r), []));
});

// -------------------------------------------------------------- thời gian

test('thời gian của thiết bị: báo chưa mô phỏng, chặn tới khi xác nhận', async (t) => {
  await each(t, [
    ['Lớp 8 đèn tự bật khi trời tối sau 5 giây', /sau 5 giây/],
    ['lop 8 den tu bat khi troi toi sau 5 giay', /sau 5 giay/],
    ['Đèn bật khi trời tối và giữ sáng 10 giây', /10 giây/],
    ['Đèn bật khi trời tối, sau 500 ms thì tắt', /500 ms/],
    ['Đèn bật khi trời tối, sau 500ms thì tắt', /500ms/],
    ['Đèn bật khi trời tối, mỗi 2 giây đo một lần', /mỗi 2 giây/],
    ['Đèn bật khi trời tối, trễ 1,5 giây', /1,5 giây/],
    ['Đèn bật khi trời tối, 10 phút sau thì tắt', /10 phút/],
    ['Đèn bật khi trời tối trong 5 phút', /5 phút/],
    ['Đèn bật khi trời tối, sau vài giây mới tắt', /vài giây/],
    ['Đèn bật khi trời tối, sau nửa phút thì tắt', /nửa phút/],
    ['Đèn bật lúc 18 giờ khi trời tối', /18 giờ/],
    ['Đèn nhấp nháy khi trời tối', /nhấp nháy/],
    ['Đèn chớp tắt theo chu kỳ khi trời tối', /chớp tắt|chu kỳ/],
    ['Đèn bật khi trời tối, có hẹn giờ', /hẹn giờ/],
    ['Đèn sáng dần khi trời tối', /sáng dần/],
    ['Quạt chạy khi trời nóng, giữ chạy thêm 30 s', /30 s/],
    ['Đèn bật khi trời tối, đợi một lát rồi tắt', /một lát/],
    ['Lớp 8 đèn chậm tắt khi trời sáng', /chậm tắt/],
    ['Không dùng quạt, đèn nhấp nháy khi trời tối', /nhấp nháy/],
    ['Đèn bật khi trời tối, tắt sau 1.5 giây', /sau 1\.5 giây/],
    ['Tiết học 45 phút, đèn bật khi trời tối sau 5 giây', /sau 5 giây/],
  ], (r, want) => {
    const { issues, rule } = scopeOf(r, r.draft);
    assert.ok(rule);
    const found = issues.filter((i) => i.topic === 'nang-luc' && want.test(i.text));
    assert.equal(found.length, 1, issues.map((i) => i.text).join('\n'));
    assert.match(found[0].text, /chưa mô phỏng thời gian/);
    assert.throws(() => approve(r, r.draft, false), /xác nhận/);
    assert.ok(approve(r, r.draft, true));
  });
});

test('thời gian dạy học không bị báo là thời gian của thiết bị', async (t) => {
  await each(t, [
    ['Tiết học 45 phút, đèn bật khi trời tối'],
    ['Đèn bật khi trời tối, để học sinh thảo luận 5 phút'],
    ['Đèn bật khi trời tối, dạy trong 45 phút'],
    ['den bat khi troi toi, day trong 45 phut'],
    ['Lớp 8, 45 phút, đèn bật khi trời tối'],
    ['Học sinh có 30 giây để dự đoán. Đèn bật khi trời tối'],
    ['Dạy bài đèn bật khi trời tối trong 45 phút'],
    ['Mỗi nhóm 5 phút, đèn bật khi trời tối'],
    ['Lớp 8 học 2 giờ, đèn bật khi trời tối'],
    ['Đèn bật khi trời tối. Mục tiêu: giải thích vì sao đèn nhấp nháy'],
    ['Đèn bật khi trời tối, tìm cách để đèn không nhấp nháy'],
    ['Vì sao đèn nhấp nháy khi trời tối?'],
    ['Đèn bật khi trời tối. Mục tiêu: học sinh trình bày trong 3 phút'],
  ], (r) => {
    assert.equal(pairOf(r.draft), 'anh-sang+den');
    assert.deepEqual(topics(r), []);
  });
});

test('không chắc thời gian của ai thì hỏi rõ', async (t) => {
  await each(t, [['Đèn bật khi trời tối, 5 phút'], ['Đèn bật khi trời tối, khoảng 20 giây']], (r) => {
    assert.match(texts(r, 'nang-luc'), /Chưa rõ .* thời gian dạy học hay thời gian của thiết bị/);
    assert.throws(() => approve(r, r.draft, false), /xác nhận/);
  });
});

test('thiếu năng lực mô phỏng và chưa rõ lớp là hai chuyện riêng', async () => {
  const r = await readRequest('Công nghệ 8 đèn tự bật khi trời tối sau 5 giây, kêu còi');
  assert.deepEqual(topics(r), ['lop-mon', 'nang-luc']);
  assert.doesNotMatch(texts(r, 'lop-mon'), /giây|còi/);
  assert.match(texts(r, 'nang-luc'), /còi/i);
  assert.doesNotMatch(texts(r, 'nang-luc'), /lớp/);
  // Trả lời xong phần lớp thì phần năng lực vẫn còn phải xác nhận.
  assert.throws(() => approve(r, { ...r.draft, grade: 8 }, false), /xác nhận/);
});
