// SPDX-License-Identifier: MIT
// Đặc tả bài học: dữ liệu khai báo, không chứa mã. Mẫu có sẵn, bài soạn từ yêu
// cầu và tệp giao bài đều đi qua parseLesson().
import { FileError, FORMAT_VERSION, envelope, integer, list, parseSamples, record, text, token } from '../data/schema.js';
import { ACTUATORS, BOARDS, SENSORS, pairing, wordsFor } from './registry.js';
import { SERIES, SUBJECTS } from './curriculum.js';

export const LESSON_SCHEMA = 'machlab.lesson';

/** Bộ một ngưỡng 50 là điểm xuất phát của mọi bài trong họ này. */
export const FIRST_ON = 50;
export const FIRST_OFF = 50;
/** Các ngưỡng đã biên dịch. Chiều 1 đổi vai hai cột. */
export const LOW_STEPS = [15, 30, 40, 45, 50];
export const HIGH_STEPS = [50, 55, 60, 70, 85];
export const thresholdChoices = (sense) => (sense ? { on: HIGH_STEPS, off: LOW_STEPS } : { on: LOW_STEPS, off: HIGH_STEPS });

const BASE_CASES = [
  { id: 'chang-vang', title: 'Dao động quanh mốc 50', samples: [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80] },
  { id: 'co-ban', title: 'Hai vùng rõ', samples: [80, 20, 80] },
  { id: 'cung-muc', title: 'Hai lần cùng mức 51', samples: [80, 51, 20, 51, 80] },
  { id: 'chong-meo', title: 'Bắt đầu ở vùng ngược lại', samples: [20, 80, 20, 80] },
];

/** Bài bật-khi-cao dùng chuỗi đối xứng qua 50 để có cùng tình huống. */
export function casesFor(sense) {
  return BASE_CASES.map((c) => ({
    ...c,
    version: 1,
    title: sense ? c.title.replace('51', '49') : c.title,
    samples: sense ? c.samples.map((v) => 100 - v) : [...c.samples],
  }));
}

const oneOf = (value, where, allowed) => {
  if (!allowed.includes(value)) throw new FileError('invalid', `${where}: không hỗ trợ giá trị này`);
  return value;
};
const optional = (value, parse) => (value === null || value === undefined ? null : parse(value));

/** Kiểm tra và chuẩn hóa. Từ chối mọi linh kiện chưa ở mức verified. */
export function parseLesson(raw) {
  const v = envelope(raw, LESSON_SCHEMA, 'bài học');
  const e = record(v.experiment, 'Thí nghiệm');
  oneOf(e.family, 'Họ thí nghiệm', ['threshold-controller']);
  const verified = (map, where) => (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(map, id) || map[id].status !== 'verified') throw new FileError('invalid', `${where}: chưa được kiểm chứng trong Mạch Lab`);
    return id;
  };
  const experiment = {
    family: 'threshold-controller',
    boardId: verified(BOARDS, 'Bo mạch')(e.boardId),
    sensorId: verified(SENSORS, 'Cảm biến')(e.sensorId),
    actuatorId: verified(ACTUATORS, 'Thiết bị')(e.actuatorId),
    sense: integer(e.sense, 'Chiều điều khiển', 0, 1),
  };
  if (pairing(experiment.sensorId, experiment.actuatorId)?.sense !== experiment.sense) {
    throw new FileError('invalid', 'Cảm biến và thiết bị này chưa có cặp điều khiển được kiểm chứng');
  }
  return {
    schema: LESSON_SCHEMA,
    version: FORMAT_VERSION,
    id: token(v.id, 'Mã bài'),
    title: text(v.title, 'Tên bài', 90, { required: true }),
    question: text(v.question, 'Câu hỏi mở đầu', 160, { required: true }),
    grade: optional(v.grade, (g) => integer(g, 'Lớp', 1, 12)),
    subject: optional(v.subject, (s) => oneOf(s, 'Môn', SUBJECTS)),
    series: optional(v.series, (s) => oneOf(s, 'Bộ sách', SERIES)),
    objectives: list(v.objectives ?? [], 'Mục tiêu', 0, 5).map((o, i) => text(o, `Mục tiêu ${i + 1}`, 240, { required: true })),
    request: text(v.request, 'Yêu cầu gốc', 1000),
    setting: oneOf(v.setting ?? 'ban-thi-nghiem', 'Bối cảnh', ['san-truong', 'ban-thi-nghiem']),
    experiment,
    main: { title: text(v.main?.title, 'Tên chuỗi chính', 60, { required: true }), samples: parseSamples(v.main?.samples, 'Chuỗi chính') },
  };
}

/** Phần suy ra từ đặc tả: từ ngữ, ca kiểm, câu hỏi, gợi ý. Không lưu vào tệp. */
export function compileLesson(raw) {
  const lesson = parseLesson(raw);
  const { sense } = lesson.experiment;
  const words = wordsFor(lesson.experiment);
  const repeated = sense ? 49 : 51;
  const cases = casesFor(sense);
  return {
    ...lesson,
    words,
    cases,
    scenario: { id: 'chinh', version: 1, title: lesson.main.title, samples: lesson.main.samples },
    predictionQuestion: `Khi ${words.quantityLower} quanh mức 50, em nghĩ ${words.deviceLower} đổi trạng thái mấy lần?`,
    hints: [
      'Nhìn đoạn quanh 50.',
      `So sánh hai lần cùng là ${repeated}.`,
      lesson.setting === 'san-truong' ? 'Nếu chưa đủ sáng để tắt thì sao?' : `Nếu chưa đủ ${sense ? 'thấp' : 'cao'} để tắt thì sao?`,
    ],
  };
}

/** Dựng đặc tả từ phiếu yêu cầu giáo viên đã xem lại. */
export function draftToLesson(draft, id) {
  const pair = pairing(draft.sensorId, draft.actuatorId);
  if (!pair) throw new FileError('invalid', 'Hãy chọn một cặp cảm biến và thiết bị đã được kiểm chứng');
  const words = wordsFor(pair);
  return parseLesson({
    schema: LESSON_SCHEMA,
    version: FORMAT_VERSION,
    id,
    title: draft.title || `${words.device} tự động theo ${words.quantityLower}`,
    question: draft.question || `Vì sao ${words.deviceLower} bật tắt liên tục khi ${words.quantityLower} dao động quanh một mốc?`,
    grade: draft.grade,
    subject: draft.subject,
    series: draft.series,
    objectives: draft.objectives,
    request: draft.request,
    setting: 'ban-thi-nghiem',
    experiment: { family: 'threshold-controller', boardId: 'arduino-nano', ...pair },
    main: { title: casesFor(pair.sense)[0].title, samples: casesFor(pair.sense)[0].samples },
  });
}
