// SPDX-License-Identifier: MIT
// Đọc yêu cầu bằng tiếng Việt thành phiếu đặc tả NHÁP.
//
// Bộ đọc là một cổng thay được: {id, label, usesModel, interpret(text)}. Bản này
// chỉ có bộ đọc theo quy tắc, chạy trên máy, không gọi dịch vụ nào. Một bộ đọc
// dùng mô hình ngôn ngữ sau này cũng chỉ được trả về nháp cùng dạng; nháp vẫn
// phải qua sanitizeDraft(), danh mục năng lực và cổng kiểm chứng như mọi nháp.
import { ACTUATORS, NOT_AVAILABLE, PAIRINGS, SENSORS } from './registry.js';
import { SERIES, SUBJECTS } from './curriculum.js';

export const MAX_REQUEST = 1000;

export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const has = (folded, word) => new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(folded);
const findAll = (folded, map) => Object.values(map).filter((item) => item.match.some((w) => has(folded, w)));

const SUBJECT_WORDS = { 'Công nghệ': ['cong nghe'], 'Khoa học tự nhiên': ['khoa hoc tu nhien', 'khtn'], 'Tin học': ['tin hoc'], 'Vật lí': ['vat li', 'vat ly'], 'Hóa học': ['hoa hoc'], 'Sinh học': ['sinh hoc'], 'Toán': ['mon toan', 'toan hoc'] };
const SERIES_WORDS = { 'Kết nối tri thức với cuộc sống': ['ket noi tri thuc', 'kntt'], 'Chân trời sáng tạo': ['chan troi sang tao', 'ctst'], 'Cánh Diều': ['canh dieu'] };
const pickKey = (folded, table) => Object.keys(table).find((k) => table[k].some((w) => has(folded, w))) ?? null;

function objectivesOf(text) {
  const m = /mục\s+tiêu[^:\n]*:\s*([^\n]+(?:\n\s*[-•*].+)*)/iu.exec(text.normalize('NFC'));
  if (!m) return [];
  return m[1].split(/\n|;|(?:^|\s)[-•*]\s+/u).map((s) => s.trim().replace(/[.,]$/, '')).filter((s) => s.length > 3).slice(0, 5).map((s) => s.slice(0, 240));
}

export const ruleInterpreter = {
  id: 'quy-tac-1',
  label: 'Bộ đọc theo quy tắc, chạy trên máy này. Chưa nối mô hình AI.',
  usesModel: false,
  async interpret(text) {
    const folded = fold(text);
    const grade = /(?:lop|khoi)\s*(\d{1,2})(?!\d)/.exec(folded);
    // "độ ẩm đất" chứa tên khác ngắn hơn, nên xét linh kiện chưa hỗ trợ sau khi
    // đã bỏ các cụm đã nhận ra.
    const sensors = findAll(folded, SENSORS);
    const actuators = findAll(folded, ACTUATORS);
    let sensor = sensors[0]?.id ?? null;
    let actuator = actuators[0]?.id ?? null;
    if (sensor && !PAIRINGS.some((p) => p.sensorId === sensor && p.actuatorId === actuator)) {
      const alt = PAIRINGS.find((p) => sensors.some((s) => s.id === p.sensorId) && actuators.some((a) => a.id === p.actuatorId));
      if (alt) ({ sensorId: sensor, actuatorId: actuator } = alt);
    }
    return {
      sensorId: sensor,
      actuatorId: actuator,
      grade: grade ? Number(grade[1]) : null,
      subject: pickKey(folded, SUBJECT_WORDS),
      series: pickKey(folded, SERIES_WORDS),
      objectives: objectivesOf(text),
      title: '',
      question: '',
    };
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

/**
 * @returns {{draft: object, blocked: {name: string, status: string, reason: string}[], problem: string|null}}
 * problem: lí do chưa dựng được phần nào, null nếu có một thí nghiệm dựng được.
 */
export async function readRequest(text, interpreter = ruleInterpreter) {
  const request = text.trim().slice(0, MAX_REQUEST);
  const draft = sanitizeDraft(await interpreter.interpret(request), request);
  const folded = fold(request);
  // Danh sách chưa hỗ trợ luôn do ứng dụng xét, không giao cho bộ đọc.
  const blocked = NOT_AVAILABLE.filter((n) => n.match.some((w) => has(folded, w))).map(({ name, status, reason }) => ({ name, status, reason }));
  let problem = null;
  if (!request) problem = 'Thầy cô hãy mô tả bài muốn dạy.';
  else if (!draft.sensorId) problem = blocked.length ? 'Yêu cầu này nằm ngoài những gì Mạch Lab đã kiểm chứng.' : 'Chưa nhận ra hiện tượng cần đo. Bản này dựng được bài về ánh sáng, độ ẩm đất và nhiệt độ.';
  else {
    const usable = PAIRINGS.filter((p) => p.sensorId === draft.sensorId);
    if (!usable.some((p) => p.actuatorId === draft.actuatorId)) {
      const names = usable.map((p) => ACTUATORS[p.actuatorId].name.toLowerCase()).join(' hoặc ');
      problem = draft.actuatorId
        ? `${SENSORS[draft.sensorId].name} chưa có bài với ${ACTUATORS[draft.actuatorId].name.toLowerCase()}. Hiện có: ${names}.`
        : `Chưa rõ thiết bị cần điều khiển. Với ${SENSORS[draft.sensorId].name.toLowerCase()}, hiện có: ${names}.`;
    }
  }
  return { draft, blocked, problem, interpreter: { id: interpreter.id, label: interpreter.label, usesModel: interpreter.usesModel } };
}
