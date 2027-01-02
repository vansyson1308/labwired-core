// SPDX-License-Identifier: MIT
// Từ yêu cầu bằng lời tới bài học, qua ba bước:
//
//   readRequest()   đọc thành phiếu NHÁP và liệt kê điều phải hỏi lại
//   scopeOf()       so phiếu đang sửa với yêu cầu gốc: còn thiếu gì, khác gì
//   approveDraft()  cửa duy nhất để thành bài; từ chối khi còn thiếu, hoặc khi
//                   bài khác yêu cầu mà giáo viên chưa xác nhận
//
// Bộ đọc là một cổng thay được: {id, label, usesModel, interpret(text)}. Bản này
// chỉ có bộ đọc theo quy tắc, chạy trên máy, không gọi dịch vụ nào. Bộ đọc khác
// chỉ được trả về nháp cùng dạng. Việc xét phạm vi (reading.js) luôn do ứng dụng
// làm trên câu gốc, nên bộ đọc nào bỏ sót hay chọn bừa cũng không giấu được.
import { FileError } from '../data/schema.js';
import { ACTUATORS, PAIRINGS, SENSORS, pairing, wordsFor } from './registry.js';
import { SERIES, SUBJECTS } from './curriculum.js';
import { draftToLesson } from './lesson.js';
import { goalSpan, readText } from './reading.js';

export const MAX_REQUEST = 1000;

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const nameOf = (id) => lower((SENSORS[id] ?? ACTUATORS[id]).name);
export const pairName = ({ sensorId, actuatorId }) => `${ACTUATORS[actuatorId].name} theo ${lower(SENSORS[sensorId].quantity)}`;
const samePair = (a, b) => a.sensorId === b.sensorId && a.actuatorId === b.actuatorId;
const only = (list) => (list.length === 1 ? list[0] : null);

function objectivesOf(text) {
  const goal = goalSpan(text.normalize('NFC'));
  if (!goal) return [];
  return goal.body.split(/\n|;|(?:^|\s)[-•*]\s+/u).map((s) => s.trim().replace(/[.,]$/, '')).filter((s) => s.length > 3).slice(0, 5).map((s) => s.slice(0, 240));
}

export const ruleInterpreter = {
  id: 'quy-tac-2',
  label: 'Bộ đọc theo quy tắc, chạy trên máy này. Chưa nối mô hình AI.',
  usesModel: false,
  async interpret(text) {
    const r = readText(text);
    return { ...only(r.options), grade: only(r.grades), subject: only(r.subjects), series: only(r.series), objectives: objectivesOf(text), title: '', question: '' };
  },
};

/** Chỉ giữ giá trị nằm trong danh mục. Áp dụng cho MỌI bộ đọc. */
export function sanitizeDraft(raw, request) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const known = (map, id) => (typeof id === 'string' && Object.hasOwn(map, id) && map[id].status === 'verified' ? id : null);
  return {
    sensorId: known(SENSORS, d.sensorId),
    actuatorId: known(ACTUATORS, d.actuatorId),
    grade: Number.isInteger(d.grade) && d.grade >= 1 && d.grade <= 12 ? d.grade : null,
    subject: SUBJECTS.includes(d.subject) ? d.subject : null,
    series: SERIES.includes(d.series) ? d.series : null,
    objectives: Array.isArray(d.objectives) ? d.objectives.map((o) => str(o, 240)).filter(Boolean).slice(0, 5) : [],
    title: str(d.title, 90),
    question: str(d.question, 160),
    request: str(request, MAX_REQUEST),
  };
}

const deniedText = (e) => (e.both ? `Yêu cầu vừa nói dùng, vừa nói không dùng ${nameOf(e.id)}.` : e.sure ? `Yêu cầu ghi không dùng ${nameOf(e.id)}.` : `Chưa rõ yêu cầu có muốn dùng ${nameOf(e.id)} hay không.`);
const devicesFor = (sensorId) => PAIRINGS.filter((p) => p.sensorId === sensorId).map((p) => nameOf(p.actuatorId)).join(' hoặc ');

/** Câu hỏi cho giáo viên khi chưa xác định được đúng một thí nghiệm. */
function problemOf(request, r, draft) {
  if (!request) return 'Thầy cô hãy mô tả bài muốn dạy.';
  if (r.options.length > 1) return `Yêu cầu này có ${r.options.length} thí nghiệm. Mỗi mô phỏng chỉ có một cảm biến và một thiết bị. Thầy cô chọn một, hoặc tách thành ${r.options.length} phiếu riêng.`;
  if (draft.sensorId && draft.actuatorId) return null;
  const said = r.excluded.map(deniedText);
  if (r.crossed.length) {
    return [...said, ...r.crossed.map((c) => `${SENSORS[c.sensorId].name} chưa có bài với ${nameOf(c.actuatorId)}. Hiện có: ${devicesFor(c.sensorId)}.`)].join(' ');
  }
  if (draft.sensorId) return [...said, `Thầy cô muốn điều khiển thiết bị nào? ${SENSORS[draft.sensorId].name} hiện chỉ có bài với ${devicesFor(draft.sensorId)}.`].join(' ');
  if (draft.actuatorId) {
    const sensors = PAIRINGS.filter((p) => p.actuatorId === draft.actuatorId).map((p) => nameOf(p.sensorId)).join(' hoặc ');
    return [...said, `Yêu cầu chưa nói đo gì. ${ACTUATORS[draft.actuatorId].name} hiện đi với ${sensors}. Thầy cô chọn cảm biến để xác nhận.`].join(' ');
  }
  if (r.sensors.length > 1 || r.actuators.length > 1) return [...said, 'Chưa rõ cảm biến nào điều khiển thiết bị nào. Thầy cô chọn trong phiếu bên dưới.'].join(' ');
  if (r.blocked.length) return [...said, 'Yêu cầu này nằm ngoài những gì Mạch Lab đã kiểm chứng.'].join(' ');
  return [...said, 'Chưa nhận ra hiện tượng cần đo. Bản này dựng được bài về ánh sáng, độ ẩm đất và nhiệt độ.'].join(' ');
}

/**
 * problem: câu hỏi khi chưa có đúng một thí nghiệm, null nếu đã có.
 * options: mọi thí nghiệm dựng được mà yêu cầu nêu. choices: các lớp, môn, bộ
 * sách được nhắc tới; hơn một thì giáo viên phải chọn.
 */
export async function readRequest(text, interpreter = ruleInterpreter) {
  const request = text.trim().slice(0, MAX_REQUEST);
  const draft = sanitizeDraft(await interpreter.interpret(request), request);
  const reading = readText(request);
  const { options, excluded, blocked } = reading;
  const choices = { grade: reading.grades, subject: reading.subjects, series: reading.series };
  for (const [key, found] of Object.entries(choices)) if (found.length) draft[key] = only(found);

  const denied = (id) => excluded.some((e) => e.id === id);
  let guessed = null;
  if (options.length === 1) Object.assign(draft, options[0]);
  else if (options.length > 1 || reading.crossed.length) Object.assign(draft, { sensorId: null, actuatorId: null });
  else {
    if (denied(draft.sensorId)) draft.sensorId = null;
    if (denied(draft.actuatorId)) draft.actuatorId = null;
    if (pairing(draft.sensorId, draft.actuatorId)) guessed = { sensorId: draft.sensorId, actuatorId: draft.actuatorId };
    else Object.assign(draft, { sensorId: only(reading.sensors), actuatorId: reading.sensors.length ? null : only(reading.actuators) });
  }
  if (reading.crossed.length === 1 && !options.length) draft.sensorId = reading.crossed[0].sensorId;

  return {
    draft, blocked, options, choices, excluded, guessed, reading,
    ambiguous: reading.ambiguous,
    problem: problemOf(request, reading, draft),
    interpreter: { id: interpreter.id, label: interpreter.label, usesModel: interpreter.usesModel },
  };
}

/** Quy tắc mà bài thật sự chạy, viết bằng lời. */
export function ruleOf(draft) {
  const pair = pairing(draft.sensorId, draft.actuatorId);
  if (!pair) return null;
  const w = wordsFor(pair);
  const [on, off] = pair.sense ? [w.high, w.low] : [w.low, w.high];
  return `${w.device} bật khi ${lower(on)}, tắt khi ${lower(off)}.`;
}

/** Giáo viên trả lời "8 đèn", không phải lớp 8. */
export const chooseCount = (draft) => ({ ...draft, grade: null, countNotGrade: true });

const NO_TIMING = 'Mạch Lab chưa mô phỏng thời gian: firmware quyết định ngay ở từng mẫu, không chờ, không giữ, không bật tắt theo nhịp.';
const quoted = (list) => `"${list.join('", "')}"`;

/**
 * So phiếu đang có trên màn hình với yêu cầu gốc. Mỗi điều cần giáo viên để ý là
 * một issue {topic, must, text}:
 *   topic 'lop-mon'   chưa nhận chắc lớp, môn, bộ sách
 *         'thi-nghiem' chọn cảm biến và thiết bị, phần bị bỏ, quy tắc khác
 *         'nang-luc'  điều Mạch Lab chưa mô phỏng được
 *   must  true: phải chọn xong mới dựng được. false: phải xác nhận.
 * missing và notes là hai danh sách chữ theo must.
 */
export function scopeOf(result, draft) {
  const { reading, options, choices, blocked, excluded, guessed } = result;
  const rule = ruleOf(draft);
  const issues = [];
  const push = (topic, must) => (...texts) => { for (const text of texts) if (!issues.some((i) => i.text === text)) issues.push({ topic, must, text }); };
  const finish = () => ({ rule, issues, missing: issues.filter((i) => i.must).map((i) => i.text), notes: issues.filter((i) => !i.must).map((i) => i.text) });
  const missing = { push: push('thi-nghiem', true) };
  const identity = { push: push('lop-mon', true) };
  const notes = { push: push('thi-nghiem', false) };
  const limits = { push: push('nang-luc', false) };
  const { ambiguous } = reading;
  if (!rule) missing.push('Chọn một cảm biến và một thiết bị.');
  if (choices.grade.length > 1 && !draft.grade) identity.push(`Yêu cầu nhắc tới lớp ${choices.grade.join(', ')}. Chọn một lớp.`);
  if (choices.subject.length > 1 && !draft.subject) identity.push(`Yêu cầu nhắc tới nhiều môn: ${choices.subject.join(', ')}. Chọn một môn.`);
  if (choices.series.length > 1 && !draft.series) identity.push(`Yêu cầu nhắc tới nhiều bộ sách: ${choices.series.join(', ')}. Chọn một bộ.`);
  if (ambiguous && !draft.grade && !draft.countNotGrade) identity.push(`Yêu cầu ghi "${ambiguous.text}". Thầy cô muốn nói lớp ${ambiguous.value} hay ${ambiguous.text}?`);
  if (!rule) return finish();

  const used = [draft.sensorId, draft.actuatorId];
  for (const o of options) if (!samePair(o, draft)) notes.push(`Không có trong bài: ${lower(pairName(o))}.`);
  for (const c of reading.crossed) if (!samePair(c, draft)) notes.push(`Không có trong bài: ${nameOf(c.actuatorId)} theo ${lower(SENSORS[c.sensorId].quantity)}. Chưa có cặp này.`);
  for (const id of [...reading.loose.sensors, ...reading.loose.actuators]) if (!used.includes(id)) notes.push(`Không có trong bài: ${nameOf(id)}.`);
  for (const b of blocked) limits.push(`Không có trong bài: ${lower(b.name)}. ${b.reason}`);
  for (const e of excluded) if (used.includes(e.id)) notes.push(`${deniedText(e)} Phiếu này đang dùng ${nameOf(e.id)}.`);
  if (guessed && samePair(guessed, draft)) notes.push(`Câu gốc không nêu rõ ${lower(pairName(draft))}. Bộ đọc tự suy ra.`);
  const { sense } = pairing(...used);
  for (const r of reading.rules) {
    if (r.sensorId === draft.sensorId && (!r.actuatorId || r.actuatorId === draft.actuatorId) && r.sense !== sense) notes.push(`Yêu cầu ghi "${r.text}", ngược với quy tắc của bài.`);
  }
  for (const u of reading.unclear) notes.push(`Bộ đọc chưa hiểu điều kiện "${u}". Bài chỉ chạy theo quy tắc ở trên.`);
  const levels = reading.levels.filter((l) => !/(^|\D)50\s*%?$/.test(l));
  if (levels.length) limits.push(`Yêu cầu nêu mức "${levels.join('", "')}". Bài không dùng mức này: mọi bài bắt đầu ở mốc 50 trên thang quy ước 0 đến 100.`);
  const counts = [...(ambiguous?.device && draft.countNotGrade ? [ambiguous.text] : []), ...reading.counts];
  if (counts.length) limits.push(`Yêu cầu nêu ${quoted(counts)}. Bài chỉ có một cảm biến và một thiết bị, với một tín hiệu bật tắt.`);
  const said = (kind) => [...new Set(reading.timing.filter((x) => x.kind === kind).map((x) => x.text))];
  if (said('device').length) limits.push(`Yêu cầu có ${quoted(said('device'))}. ${NO_TIMING}`);
  if (said('unsure').length) limits.push(`Chưa rõ ${quoted(said('unsure'))} là thời gian dạy học hay thời gian của thiết bị. Nếu là của thiết bị: ${NO_TIMING}`);
  return finish();
}

/** Thành bài học, chưa kiểm chứng. Cổng kiểm chứng vẫn phải chạy sau bước này. */
export function approveDraft(result, draft, { accepted, id }) {
  const { missing, notes } = scopeOf(result, draft);
  if (missing.length) throw new FileError('invalid', missing.join(' '));
  if (notes.length && !accepted) throw new FileError('invalid', 'Bài khác với yêu cầu. Thầy cô cần xác nhận trước khi dựng.');
  return draftToLesson({ ...draft, objectives: draft.objectives.map((o) => o.trim()).filter(Boolean) }, id);
}
