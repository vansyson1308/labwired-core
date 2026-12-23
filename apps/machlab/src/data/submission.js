// SPDX-License-Identifier: MIT
import { parseLesson } from '../platform/lesson.js';
import { FORMAT_VERSION, challengeBody, envelope, integer, invalid, list, prediction, record, runBody, text, token } from './schema.js';

export const SUBMISSION_SCHEMA = 'machlab.submission';

export function parseSubmission(raw) {
  const v = envelope(raw, SUBMISSION_SCHEMA, 'phiếu nộp');
  const runs = list(v.runs, 'Các lần chạy', 0, 2).map((r, i) => runBody(r, `Lần chạy ${i + 1}`));
  const marks = list(v.marks ?? [], 'Điểm đánh dấu', 0, 2).map((m, i) => {
    const mark = record(m, `Điểm đánh dấu ${i + 1}`);
    const run = integer(mark.run, `Điểm đánh dấu ${i + 1}, lần chạy`, 1, Math.max(1, runs.length));
    if (!runs[run - 1]) throw invalid(`Điểm đánh dấu ${i + 1}: không có lần chạy ${run}`);
    return { run, sample: integer(mark.sample, `Điểm đánh dấu ${i + 1}, mẫu`, 1, runs[run - 1].samples.length) };
  });
  let transfer = null;
  if (v.transfer) {
    const t = record(v.transfer, 'Thử thách nhận được');
    transfer = {
      challenge: challengeBody(t.challenge, 'Thử thách nhận được'),
      prediction: prediction(t.prediction, 'Dự đoán cho thử thách nhận được'),
      run: runBody(t.run, 'Lần chạy thử thách nhận được'),
    };
  }
  return {
    schema: SUBMISSION_SCHEMA,
    version: FORMAT_VERSION,
    id: token(v.id, 'Mã phiếu'),
    revision: integer(v.revision, 'Lần xuất phiếu', 1, 9999),
    testData: v.testData === true,
    lesson: parseLesson(v.lesson),
    alias: text(v.alias, 'Bí danh nhóm', 24, { required: true }),
    prediction: prediction(v.prediction, 'Dự đoán'),
    runs,
    marks,
    explanation: text(v.explanation, 'Câu giải thích', 1200),
    challenge: v.challenge ? challengeBody(v.challenge, 'Thử thách của nhóm') : null,
    transfer,
  };
}
