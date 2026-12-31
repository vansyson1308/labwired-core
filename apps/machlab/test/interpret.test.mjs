// SPDX-License-Identifier: MIT
// Bộ đọc yêu cầu tiếng Việt. Ba nhóm đầu là lỗi QC tìm thấy ở commit 41705a14,
// giữ nguyên câu chữ đã tái hiện. Không cần engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { approveDraft, readRequest, scopeOf } from '../src/platform/interpret.js';
import { curriculumStatement, findReferences } from '../src/platform/curriculum.js';

const QC1 = 'Tôi muốn dạy Bài 16 Công nghệ 8, bộ Kết nối tri thức. Hãy tạo một mạch điện sử dụng cảm biến ánh sáng để tự động bật tắt đèn khi trời tối.';
const QC2 = 'Lớp 8: đo nhiệt độ bật quạt và đo độ ẩm đất bật máy bơm';
const QC3 = 'Lớp 8 không dùng đèn, dùng cảm biến ánh sáng';

const pairOf = (d) => (d.sensorId && d.actuatorId ? `${d.sensorId}+${d.actuatorId}` : null);
const optionsOf = (r) => r.options.map(pairOf).sort();
/** Chạy một bảng câu, mỗi câu một test con để lỗi chỉ đúng câu sai. */
const each = (t, rows, check) => Promise.all(rows.map(([text, ...want]) => t.test(text.slice(0, 90), async () => check(await readRequest(text), ...want))));

// ------------------------------------------------------------------ QC 1

test('QC 1: "Bài 16 Công nghệ 8" là lớp 8, không phải lớp 16', async () => {
  const r = await readRequest(QC1);
  assert.equal(r.draft.grade, 8);
  assert.equal(r.draft.subject, 'Công nghệ');
  assert.equal(r.draft.series, 'Kết nối tri thức với cuộc sống');
  assert.equal(pairOf(r.draft), 'anh-sang+den');
  assert.equal(r.problem, null);
  assert.deepEqual(scopeOf(r, r.draft).missing, []);
  assert.deepEqual(scopeOf(r, r.draft).notes, []);
  // Nhận ra tên bài không có nghĩa là bài bám sách.
  assert.match(curriculumStatement(findReferences(r.draft)), /chưa đối chiếu/);
});

test('lớp học: chỉ nhận khi có chữ lớp, khối hoặc tên môn đứng ngay trước', async (t) => {
  await each(t, [
    ['Tin học 8, đèn tự bật khi trời tối', 8],
    ['KHTN 8: quạt chạy khi trời nóng', 8],
    ['KHTN8: quạt chạy khi trời nóng', 8],
    ['Khoa học tự nhiên 7, quạt chạy khi trời nóng', 7],
    ['lớp 8 đèn bật khi trời tối', 8],
    ['Khối 8, đèn bật khi trời tối', 8],
    ['Lớp 8A2, đèn bật khi trời tối', 8],
    ['Lớp: 8. Đèn bật khi trời tối', 8],
    ['lớp tám, đèn bật khi trời tối', 8],
    ['Vật lí 10, đèn bật khi trời tối', 10],
    ['bai 16 cong nghe 8 ket noi tri thuc, den bat khi troi toi', 8],
    ['khoi 8 tin hoc, quat chay khi troi nong', 8],
    ['Công nghệ 8 bài 14, đèn bật khi trời tối, dạy trong 45 phút', 8],
    ['Lớp 8, 2 tiết, đèn bật khi trời tối', 8],
    ['Lớp 8 và 2 tiết thực hành, đèn bật khi trời tối', 8],
    ['Không phải lớp 9 mà lớp 8, đèn bật khi trời tối', 8],
    // Những số không phải lớp.
    ['Bài 16: đèn bật khi trời tối', null],
    ['Bài 8, đèn bật khi trời tối', null],
    ['Đèn bật khi trời tối, dạy trong 10 phút', null],
    ['Công nghệ 2 tiết, đèn bật khi trời tối', null],
    ['Chia lớp 4 nhóm, đèn bật khi trời tối', null],
    ['Đèn bật khi ánh sáng dưới 8', null],
    ['Quạt bật khi nhiệt độ trên 10 độ', null],
    ['Học sinh 12 tuổi học về đèn bật khi trời tối', null],
    ['Lớp 16, đèn bật khi trời tối', null],
  ], (r, grade) => {
    assert.equal(r.draft.grade, grade);
    assert.ok(r.choices.grade.length <= 1, JSON.stringify(r.choices.grade));
  });
});

test('nhiều lớp mâu thuẫn thì hỏi, không tự chọn', async (t) => {
  await each(t, [
    ['Lớp 8 và lớp 9, đèn bật khi trời tối', [8, 9]],
    ['Lớp 8, 9: đèn bật khi trời tối', [8, 9]],
    ['Lớp 7 học Công nghệ 8, đèn bật khi trời tối', [7, 8]],
    ['Từ lớp 6 đến lớp 8, đèn bật khi trời tối', [6, 7, 8]],
    ['tu lop 6 den lop 8, quat chay khi troi nong', [6, 7, 8]],
    ['Khối 6-7, đèn bật khi trời tối', [6, 7]],
  ], (r, grades) => {
    assert.equal(r.draft.grade, null);
    assert.deepEqual(r.choices.grade, grades);
    assert.ok(scopeOf(r, r.draft).missing.some((m) => /lớp/.test(m)));
    assert.throws(() => approveDraft(r, r.draft, { accepted: true, id: 'bai-1' }), /lớp/);
    const chosen = { ...r.draft, grade: grades[0] };
    assert.equal(approveDraft(r, chosen, { accepted: true, id: 'bai-1' }).grade, grades[0]);
  });
});

test('môn và bộ sách: mâu thuẫn thì hỏi, chữ trùng ngẫu nhiên thì bỏ', async () => {
  const two = await readRequest('Môn Tin học và môn Công nghệ lớp 8, sách Cánh Diều hoặc Kết nối tri thức, đèn bật khi trời tối');
  assert.deepEqual([two.draft.subject, two.draft.series], [null, null]);
  assert.equal(two.choices.subject.length, 2);
  assert.equal(two.choices.series.length, 2);
  assert.throws(() => approveDraft(two, two.draft, { accepted: true, id: 'bai-1' }), /môn/);
  const stray = await readRequest('Môn Công nghệ 8. Học sinh học cách đèn bật khi trời tối');
  assert.equal(stray.draft.subject, 'Công nghệ');
});

// ------------------------------------------------------------------ QC 2

test('QC 2: hai thí nghiệm trong một câu phải được liệt kê, không bỏ rơi cái nào', async () => {
  const r = await readRequest(QC2);
  assert.deepEqual(optionsOf(r), ['do-am-dat+bom', 'nhiet-do+quat']);
  assert.equal(pairOf(r.draft), null, 'không tự chọn hộ');
  assert.match(r.problem, /2 thí nghiệm/);
  assert.match(r.problem, /một cảm biến và một thiết bị/);
  assert.throws(() => approveDraft(r, r.draft, { accepted: true, id: 'bai-1' }));
  for (const option of r.options) {
    const draft = { ...r.draft, ...option };
    const { notes } = scopeOf(r, draft);
    assert.equal(notes.length, 1);
    assert.match(notes[0], option.actuatorId === 'bom' ? /quạt/i : /bơm/i);
    assert.throws(() => approveDraft(r, draft, { accepted: false, id: 'bai-1' }), /xác nhận/);
    assert.equal(approveDraft(r, draft, { accepted: true, id: 'bai-1' }).experiment.actuatorId, option.actuatorId);
  }
});

test('nhiều thí nghiệm: đảo thứ tự, từ đồng nghĩa, dùng chung cảm biến', async (t) => {
  await each(t, [
    ['Lớp 8: đo độ ẩm đất bật máy bơm và đo nhiệt độ bật quạt', ['do-am-dat+bom', 'nhiet-do+quat']],
    ['Bật quạt khi trời nóng, tưới cây khi đất khô', ['do-am-dat+bom', 'nhiet-do+quat']],
    ['do nhiet do bat quat va do do am dat bat may bom', ['do-am-dat+bom', 'nhiet-do+quat']],
    ['Cảm biến nhiệt độ và cảm biến độ ẩm đất, điều khiển quạt và máy bơm', ['do-am-dat+bom', 'nhiet-do+quat']],
    ['Trời nóng thì chạy quạt, trời lạnh thì bật đèn sưởi', ['nhiet-do+quat', 'nhiet-do+suoi']],
    ['Đo nhiệt độ để bật quạt và lò sưởi', ['nhiet-do+quat', 'nhiet-do+suoi']],
    ['Trời tối bật đèn, trời lạnh bật đèn sưởi', ['anh-sang+den', 'nhiet-do+suoi']],
    ['Đèn sân trường bật khi trời tối; quạt lớp học bật khi nóng quá; bơm chạy khi đất khô', ['anh-sang+den', 'do-am-dat+bom', 'nhiet-do+quat']],
  ], (r, want) => {
    assert.deepEqual(optionsOf(r), want);
    assert.equal(pairOf(r.draft), null);
    assert.ok(r.problem);
  });
});

test('"đèn sưởi" là máy sưởi, không kéo theo đèn', async () => {
  const r = await readRequest('Đèn sưởi bật khi trời lạnh');
  assert.deepEqual(optionsOf(r), ['nhiet-do+suoi']);
  assert.deepEqual(scopeOf(r, r.draft).notes, []);
});

test('một cặp làm được cộng một phần chưa làm được: phải xác nhận mới dựng', async (t) => {
  await each(t, [
    ['Trời tối bật đèn và đo khoảng cách bằng siêu âm để kêu còi', 'anh-sang+den', [/siêu âm/i, /còi/i]],
    ['Dùng servo mở cửa, và bật quạt khi trời nóng', 'nhiet-do+quat', [/servo/i]],
    ['Bật đèn khi trời tối và quạt chạy khi trời tối', 'anh-sang+den', [/quạt/i]],
    ['Bơm chạy khi đất khô, đèn bật khi có khói', 'do-am-dat+bom', [/đèn/i]],
    ['Bật đèn khi trời tối và nhiệt độ thấp', 'anh-sang+den', [/nhiệt độ/i]],
    ['Đèn bật khi trời tối, dùng thêm cảm biến vân tay', 'anh-sang+den', [/vân tay/i]],
    ['Quạt bật khi nhiệt độ trên 30 độ', 'nhiet-do+quat', [/30/]],
  ], (r, pair, wants) => {
    assert.equal(pairOf(r.draft), pair);
    const notes = scopeOf(r, r.draft).notes.join('\n');
    for (const w of wants) assert.match(notes, w);
    assert.throws(() => approveDraft(r, r.draft, { accepted: false, id: 'bai-1' }), /xác nhận/);
  });
});

test('ghép chéo không được đổi thành hai cặp có sẵn', async () => {
  const r = await readRequest('Đo nhiệt độ bật đèn, đo ánh sáng bật quạt');
  assert.deepEqual(optionsOf(r), []);
  assert.equal(pairOf(r.draft), null);
  assert.ok(r.problem);
});

// ------------------------------------------------------------------ QC 3

test('QC 3: thiết bị bị phủ định không được chọn', async () => {
  const r = await readRequest(QC3);
  assert.equal(r.draft.sensorId, 'anh-sang');
  assert.equal(r.draft.actuatorId, null);
  assert.ok(r.problem);
  assert.match(r.problem, /không dùng đèn/i);
  assert.deepEqual(r.excluded.map((e) => e.id), ['den']);
  assert.throws(() => approveDraft(r, r.draft, { accepted: true, id: 'bai-1' }));
  // Giáo viên vẫn sửa tay được, nhưng phải xác nhận vì trái với yêu cầu gốc.
  const manual = { ...r.draft, actuatorId: 'den' };
  assert.match(scopeOf(r, manual).notes.join(), /không dùng đèn/i);
  assert.throws(() => approveDraft(r, manual, { accepted: false, id: 'bai-1' }), /xác nhận/);
});

test('phủ định thiết bị khác với phủ định hoạt động', async (t) => {
  await each(t, [
    // [câu, thiết bị được chọn, thiết bị bị loại]
    ['Không dùng quạt, dùng máy sưởi khi trời lạnh', 'suoi', ['quat']],
    ['không dùng quạt, dùng máy sưởi', 'suoi', ['quat']],
    ['Đo nhiệt độ, không dùng quạt mà dùng máy sưởi', 'suoi', ['quat']],
    ['khong dung quat, dung may suoi khi troi lanh', 'suoi', ['quat']],
    ['Thay quạt bằng máy sưởi, bật khi trời lạnh', 'suoi', ['quat']],
    ['Thay vì đèn, em muốn quạt chạy khi trời nóng', 'quat', ['den']],
    ['Đo nhiệt độ, quạt thì không cần, chỉ máy sưởi', 'suoi', ['quat']],
    ['Không dùng đèn và quạt, bơm chạy khi đất khô', 'bom', ['den', 'quat']],
    ['Không muốn học sinh dùng đèn, cho quạt chạy khi trời nóng', 'quat', ['den']],
    ['Không phải đèn mà là quạt bật khi trời nóng', 'quat', ['den']],
    ['Điều khiển quạt bằng nhiệt độ, đừng dùng đèn sưởi', 'quat', ['suoi']],
    ['lop 8 khong dung den, dung cam bien anh sang', null, ['den']],
    ['Lớp 8, dùng cảm biến ánh sáng nhưng không có đèn', null, ['den']],
    ['Không bật đèn khi trời sáng', 'den', []],
    ['khong bat den khi troi sang', 'den', []],
    ['không bật đèn khi trời sáng, dùng cảm biến ánh sáng', 'den', []],
    ['Trời sáng thì đèn không bật', 'den', []],
    ['Quạt không chạy khi trời lạnh', 'quat', []],
    ['Không chỉ dùng đèn mà còn dùng cảm biến ánh sáng', 'den', []],
    ['Bật quạt khi nhiệt độ không khí cao', 'quat', []],
    ['Khi trời sáng, không bật đèn', 'den', []],
    ['Bơm nước khi đất khô, không bơm khi đất ẩm', 'bom', []],
    ['Dùng cảm biến ánh sáng, không phải bật đèn mà là kéo rèm', null, ['den']],
    ['Lớp 8 không bật đèn. Bật quạt khi trời nóng', 'quat', ['den']],
  ], (r, chosen, excluded) => {
    assert.equal(r.draft.actuatorId, chosen);
    assert.deepEqual(r.excluded.map((e) => e.id).sort(), excluded);
  });
});

test('nói xuôi rồi nói ngược về cùng thiết bị thì hỏi lại', async () => {
  const r = await readRequest('Dùng cảm biến ánh sáng bật đèn khi trời tối. Không dùng đèn.');
  assert.equal(r.draft.actuatorId, null);
  assert.ok(r.problem);
});

test('"đến", "tuổi" không bị đọc thành đèn, tưới', async () => {
  const r = await readRequest('Từ nay đến cuối tháng, học sinh 14 tuổi làm quạt chạy khi trời nóng');
  assert.deepEqual(optionsOf(r), ['nhiet-do+quat']);
  assert.deepEqual(scopeOf(r, r.draft).notes, []);
});

test('cảm biến bị phủ định cũng không được chọn', async () => {
  const r = await readRequest('Không dùng cảm biến nhiệt độ, đèn bật khi trời tối');
  assert.equal(pairOf(r.draft), 'anh-sang+den');
  assert.deepEqual(r.excluded.map((e) => e.id), ['nhiet-do']);
  const bare = await readRequest('Lớp 8 bật quạt nhưng không dùng cảm biến nhiệt độ');
  assert.equal(bare.draft.sensorId, null);
  assert.ok(bare.problem);
});

test('quy tắc thật luôn được nêu; điều kiện ngược hoặc lạ phải xác nhận', async (t) => {
  await each(t, [
    ['Đèn bật khi trời tối', 0],
    ['Không bật đèn khi trời sáng', 0],
    ['Khi trời tối, đèn sáng. Khi trời sáng, đèn tắt.', 0],
    ['Bật đèn khi trời tối và tắt khi trời sáng', 0],
    ['Đèn không cần bật khi trời sáng', 0],
    ['Đèn bật khi trời sáng', /ngược/],
    ['Tắt đèn khi trời tối', /ngược/],
    ['Không bật đèn khi trời tối, dùng cảm biến ánh sáng', /ngược/],
    ['Dùng cảm biến ánh sáng, bật đèn khi có người đi qua', /có người đi qua/],
  ], (r, want) => {
    assert.equal(pairOf(r.draft), 'anh-sang+den');
    const { rule, notes } = scopeOf(r, r.draft);
    assert.match(rule, /Đèn bật khi trời tối, tắt khi trời sáng/);
    if (want === 0) assert.deepEqual(notes, []);
    else {
      assert.match(notes.join('\n'), want);
      assert.throws(() => approveDraft(r, r.draft, { accepted: false, id: 'bai-1' }), /xác nhận/);
    }
  });
});

// ------------------------------------------------------------- ranh giới

test('bộ đọc khác bỏ sót hay chọn bừa vẫn không qua mặt được phần xét phạm vi', async () => {
  const pick = (sensorId, actuatorId) => ({ id: 'gia-lap', label: 'giả lập', usesModel: true, interpret: async () => ({ sensorId, actuatorId, grade: 8 }) });
  const half = await readRequest(QC2, pick('do-am-dat', 'bom'));
  assert.equal(pairOf(half.draft), null);
  assert.equal(half.options.length, 2);
  const denied = await readRequest(QC3, pick('anh-sang', 'den'));
  assert.equal(denied.draft.actuatorId, null);
  const invented = await readRequest('Dạy bài phân số lớp 6', pick('anh-sang', 'den'));
  assert.ok(scopeOf(invented, invented.draft).notes.length, 'cặp không thấy trong câu thì phải xác nhận');
});

test('sửa tay từ đầu vẫn dựng được khi câu gốc không nêu gì trái ngược', async () => {
  const r = await readRequest('Dạy một bài thực hành cho lớp 8');
  assert.ok(r.problem);
  const draft = { ...r.draft, sensorId: 'nhiet-do', actuatorId: 'quat' };
  assert.equal(approveDraft(r, draft, { accepted: true, id: 'bai-1' }).experiment.sense, 1);
});

// Sinh câu có hệ thống: không câu nào được làm mất một thí nghiệm hay giữ lại
// một thiết bị đã bị loại mà không báo.
const SAYS = {
  'anh-sang+den': ['bật đèn khi trời tối', 'trời tối thì bật đèn', 'đo ánh sáng để điều khiển đèn', 'đèn led bật khi trời tối'],
  'do-am-dat+bom': ['bật máy bơm khi đất khô', 'đất khô thì bơm nước', 'đo độ ẩm đất để điều khiển máy bơm', 'tưới cây khi đất khô'],
  'nhiet-do+quat': ['bật quạt khi trời nóng', 'trời nóng thì chạy quạt', 'đo nhiệt độ để điều khiển quạt', 'quạt chạy khi nhiệt độ cao'],
  'nhiet-do+suoi': ['bật máy sưởi khi trời lạnh', 'trời lạnh thì bật đèn sưởi', 'đo nhiệt độ để điều khiển lò sưởi', 'máy sưởi chạy khi nhiệt độ thấp'],
};
const NAMES = { den: 'đèn', bom: 'máy bơm', quat: 'quạt', suoi: 'máy sưởi' };
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

test('câu sinh sẵn: hai thí nghiệm bất kì, mọi thứ tự, có dấu và không dấu', async () => {
  const bad = [];
  let n = 0;
  for (const [a, sa] of Object.entries(SAYS)) {
    for (const [b, sb] of Object.entries(SAYS)) {
      if (a === b) continue;
      for (const x of sa) for (const y of sb) for (const join of [' và ', ', ', '. ', '; ', ', còn ']) for (const f of [(s) => s, plain]) {
        const q = f(`Lớp 8: ${x}${join}${y}`);
        const r = await readRequest(q);
        n += 1;
        if (optionsOf(r).join() !== [a, b].sort().join() || pairOf(r.draft) || r.draft.grade !== 8) bad.push(`${q} => ${optionsOf(r)}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} trong ${n} câu sai`);
});

test('câu sinh sẵn: loại một thiết bị, dùng thiết bị khác', async () => {
  const bad = [];
  let n = 0;
  const deny = [(d) => `không dùng ${d}, `, (d) => `không cần ${d}, `, (d) => `đừng dùng ${d}. `, (d) => `không sử dụng ${d} mà `, (d) => `không có ${d}; `, (d) => `thay vì ${d}, `];
  for (const [pair, says] of Object.entries(SAYS)) {
    for (const [id, name] of Object.entries(NAMES)) {
      if (pair.endsWith(`+${id}`)) continue;
      for (const say of says) for (const d of deny) for (const f of [(s) => s, plain]) for (const q of [f(`Lớp 8 ${d(name)}${say}`), f(`Lớp 8 ${say}, không dùng ${name}`)]) {
        const r = await readRequest(q);
        n += 1;
        if (pairOf(r.draft) !== pair || !r.excluded.some((e) => e.id === id)) bad.push(`${q} => ${pairOf(r.draft)} loại ${r.excluded.map((e) => e.id)}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} trong ${n} câu sai`);
});
