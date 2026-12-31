// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APP, elfOf, firmware, release, run } from './engine-node.js';
import { verifyLesson } from '../src/platform/gate.js';
import { compileLesson, draftToLesson, parseLesson, thresholdChoices } from '../src/platform/lesson.js';
import { readRequest, sanitizeDraft } from '../src/platform/interpret.js';
import { ACTUATORS, BOARDS, NOT_AVAILABLE, PAIRINGS, SENSORS } from '../src/platform/registry.js';
import { CURRICULUM, curriculumStatement, findReferences } from '../src/platform/curriculum.js';
import { buildCircuit, checkCircuit } from '../src/platform/circuit.js';
import { TEMPLATES } from '../src/templates/index.js';

test('mẫu có sẵn qua cổng kiểm chứng bằng ELF thật', async () => {
  for (const t of TEMPLATES) {
    const r = await verifyLesson(t, release, run);
    assert.ok(r.ok, JSON.stringify(r.checks.filter((c) => !c.ok)));
    assert.ok(r.solutions.includes('bat40-tat60'));
    assert.ok(r.solutions.length > 1, 'phải có nhiều hơn một cách giải');
  }
});

test('mọi cặp cảm biến và thiết bị trong danh mục đều dựng và kiểm chứng được', async () => {
  for (const p of PAIRINGS) {
    const lesson = draftToLesson({ ...p, grade: 7, subject: 'Khoa học tự nhiên', series: null, objectives: [], request: 'thử' }, 'bai-thu');
    const r = await verifyLesson(lesson, release, run);
    assert.ok(r.ok, `${p.sensorId}/${p.actuatorId}: ${JSON.stringify(r.checks.filter((c) => !c.ok))}`);
  }
});

test('firmware đảo logic không qua được cổng', async () => {
  // ELF của họ bật-khi-cao đóng giả cấu hình 50/50 của bài đèn.
  const spoof = (id, samples) => {
    const twin = id.replace(/^bat(\d+)-tat(\d+)$/, 'cao-bat$2-tat$1');
    return run(twin, samples, { elf: elfOf(twin), preset: firmware.presets.find((p) => p.id === twin) });
  };
  const r = await verifyLesson(TEMPLATES[0], release, spoof);
  assert.equal(r.ok, false);
  assert.equal(r.checks.at(-1).id, 'hai-vung');
});

test('cổng từ chối khi kết quả không lặp lại được, thiếu ELF hoặc engine lỗi', async () => {
  let n = 0;
  const flaky = async (id, s) => { const r = await run(id, s); n += 1; return id === 'bat50-tat50' && n > 60 && s.length === 11 && n % 2 ? { ...r, outputs: r.outputs.map(() => 1) } : r; };
  assert.equal((await verifyLesson(TEMPLATES[0], release, flaky)).ok, false);
  assert.equal((await verifyLesson(TEMPLATES[0], { ...release, presets: release.presets.slice(1) }, run)).ok, false);
  const broken = await verifyLesson(TEMPLATES[0], release, async () => { throw new Error('hỏng'); });
  assert.deepEqual([broken.ok, broken.checks.at(-1).id], [false, 'engine']);
  const wired = await verifyLesson(TEMPLATES[0], { ...release, boardIo: [{ id: 'status_led', peripheral: 'portb', pin: 4, active_high: true }] }, run);
  assert.deepEqual([wired.ok, wired.checks.at(-1).id], [false, 'noi-day']);
});

test('đặc tả dùng linh kiện chưa kiểm chứng bị từ chối, kể cả tên lạ của JS', () => {
  for (const sensorId of ['hc-sr04', 'constructor', '__proto__', null, 7]) {
    assert.throws(() => parseLesson({ ...TEMPLATES[0], experiment: { ...TEMPLATES[0].experiment, sensorId } }), /chưa được kiểm chứng/);
  }
  assert.throws(() => parseLesson({ ...TEMPLATES[0], experiment: { ...TEMPLATES[0].experiment, sense: 1 } }), /cặp điều khiển/);
  assert.throws(() => parseLesson({ ...TEMPLATES[0], experiment: { ...TEMPLATES[0].experiment, actuatorId: 'bom' } }), /cặp điều khiển/);
});

test('danh mục: mục verified có tệp kiểm thử thật, mục engine-only có mô hình thật', () => {
  for (const c of [...Object.values(BOARDS), ...Object.values(SENSORS), ...Object.values(ACTUATORS)]) {
    assert.equal(c.status, 'verified');
    assert.ok(c.evidence.length);
    for (const e of c.evidence) assert.ok(existsSync(join(APP, e)), e);
  }
  for (const n of NOT_AVAILABLE.filter((x) => x.model?.endsWith('.yaml'))) assert.ok(existsSync(resolve(APP, '../..', n.model)), n.model);
  for (const p of PAIRINGS) {
    const choice = thresholdChoices(p.sense);
    assert.equal(release.presets.filter((x) => x.sense === p.sense).length, choice.on.length * choice.off.length);
    assert.deepEqual(checkCircuit(buildCircuit({ boardId: 'arduino-nano', ...p }), release.boardIo), []);
  }
});

test('đọc yêu cầu tiếng Việt', async (t) => {
  const cases = [
    ['Dạy bài mạch điều khiển dùng cảm biến ánh sáng cho lớp 8, môn Công nghệ, sách Cánh Diều. Bật đèn khi tối.\nMục tiêu: giải thích vì sao đèn nhấp nháy; đọc được đồ thị',
      { sensorId: 'anh-sang', actuatorId: 'den', grade: 8, subject: 'Công nghệ', series: 'Cánh Diều', objectives: ['giải thích vì sao đèn nhấp nháy', 'đọc được đồ thị'] }, 0],
    ['tuoi cay tu dong khi dat kho, lop 8 cong nghe, ket noi tri thuc', { sensorId: 'do-am-dat', actuatorId: 'bom', grade: 8, subject: 'Công nghệ', series: 'Kết nối tri thức với cuộc sống' }, 0],
    ['Quạt tự bật khi trời nóng, KHTN lớp 7', { sensorId: 'nhiet-do', actuatorId: 'quat', grade: 7, subject: 'Khoa học tự nhiên' }, 0],
    ['Đèn sưởi bật khi nhiệt độ thấp', { sensorId: 'nhiet-do', actuatorId: 'suoi' }, 0],
  ];
  for (const [text, want, blocked] of cases) {
    await t.test(text.slice(0, 40), async () => {
      const r = await readRequest(text);
      for (const [k, v] of Object.entries(want)) assert.deepEqual(r.draft[k], v, k);
      assert.equal(r.problem, null);
      assert.equal(r.blocked.length, blocked);
    });
  }
});

test('yêu cầu ngoài khả năng được nói rõ, không dựng bừa', async () => {
  const servo = await readRequest('Cánh tay robot dùng servo và cảm biến siêu âm');
  assert.deepEqual(servo.blocked.map((b) => b.status), ['engine-only', 'engine-only']);
  assert.ok(servo.problem);
  const chem = await readRequest('Chuẩn độ axit bazơ lớp 11 môn Hóa học');
  assert.equal(chem.blocked[0].status, 'unsupported');
  assert.ok(chem.problem);
  const mixed = await readRequest('Đèn tự bật khi trời tối, hiện số lên màn hình LCD và đóng rơ le 220V');
  assert.equal(mixed.problem, null, 'phần đèn vẫn dựng được');
  assert.equal(mixed.blocked.length, 2);
  assert.ok((await readRequest('Dạy bài phân số')).problem);
  assert.ok((await readRequest('Quạt chạy khi trời tối')).problem, 'cặp chưa có thì phải hỏi lại');
  assert.ok((await readRequest('   ')).problem);
  assert.throws(() => draftToLesson({ sensorId: 'anh-sang', actuatorId: 'bom' }, 'x'), /cặp cảm biến/);
});

test('bộ đọc khác, kể cả mô hình AI trả lời bậy, vẫn bị danh mục chặn', async () => {
  const hostile = { id: 'gia-lap', label: 'giả lập', usesModel: true, interpret: async () => ({ sensorId: 'hc-sr04', actuatorId: '__proto__', grade: 99, subject: 'Phép thuật', series: 'Bộ sách bịa', objectives: [1, { a: 1 }, 'x'.repeat(999)], title: '<img src=x onerror=alert(1)>', firmware: 'while(1);', verified: true }) };
  const r = await readRequest('đo khoảng cách bằng siêu âm', hostile);
  assert.deepEqual([r.draft.sensorId, r.draft.actuatorId, r.draft.grade, r.draft.subject, r.draft.series], [null, null, null, null, null]);
  assert.equal(r.draft.objectives[0].length, 240);
  assert.ok(!('firmware' in r.draft) && !('verified' in r.draft));
  assert.equal(r.blocked.length, 1, 'ứng dụng tự xét phần chưa hỗ trợ');
  assert.ok(r.problem);
  assert.deepEqual(sanitizeDraft(null, 'a').sensorId, null);
});

test('chương trình học: không có mục nào tự nhận đã đối chiếu khi thiếu bằng chứng', () => {
  for (const c of CURRICULUM) {
    assert.match(c.source, /^https:\/\//);
    if (c.status === 'verified') assert.ok(c.checkedBy && c.checkedOn && c.quote, c.id);
  }
  const refs = findReferences({ grade: 8, subject: 'Công nghệ', series: null, sensorId: 'anh-sang' });
  assert.ok(refs.length);
  assert.match(curriculumStatement(refs), /chưa đối chiếu/);
  assert.equal(findReferences({ grade: 9, subject: 'Công nghệ', series: null, sensorId: 'anh-sang' }).length, 0);
  assert.equal(findReferences({ grade: 8, subject: 'Công nghệ', series: null, sensorId: 'nhiet-do' }).length, 0);
  assert.match(curriculumStatement([]), /Chưa có tham chiếu/);
});

test('mẫu đầu tiên giữ đúng câu chữ của đề bài', () => {
  const c = compileLesson(TEMPLATES[0]);
  assert.equal(c.question, 'Vì sao đèn sân trường nhấp nháy lúc chạng vạng?');
  assert.equal(c.predictionQuestion, 'Khi ánh sáng quanh mức 50, em nghĩ đèn đổi trạng thái mấy lần?');
  assert.deepEqual(c.hints, ['Nhìn đoạn quanh 50.', 'So sánh hai lần cùng là 51.', 'Nếu chưa đủ sáng để tắt thì sao?']);
});
