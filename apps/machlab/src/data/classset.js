// SPDX-License-Identifier: MIT
// Phía giáo viên: gộp phiếu, chạy lại bằng engine rồi mới nhóm bài.
import { observe, sameInputDifferentOutput } from '../core/observe.js';
import { wordsFor } from '../platform/registry.js';
import { FileError, readJson } from './schema.js';
import { parseSubmission } from './submission.js';

/**
 * Đọc nhiều tệp. files: [{name, text}]. existing: phiếu đã có.
 * Phiếu trùng mã: giữ lần xuất mới nhất. Trùng cả mã lẫn lần xuất nhưng khác
 * nội dung thì không tự chọn thay giáo viên: giữ bản đang có và báo.
 */
export function mergeSubmissions(existing, files) {
  const byId = new Map(existing.map((e) => [e.submission.id, e]));
  const report = [];
  for (const { name, text } of files) {
    try {
      const submission = parseSubmission(readJson(text));
      const old = byId.get(submission.id);
      const entry = { fileName: name, submission };
      if (!old) {
        byId.set(submission.id, entry);
        report.push({ name, status: 'added', message: 'Đã nhận' });
      } else if (JSON.stringify(old.submission) === JSON.stringify(submission)) {
        report.push({ name, status: 'duplicate', message: `Trùng hoàn toàn với ${old.fileName}, bỏ qua` });
      } else if (submission.revision > old.submission.revision) {
        byId.set(submission.id, entry);
        report.push({ name, status: 'updated', message: `Mới hơn ${old.fileName} (lần xuất ${submission.revision}), đã thay` });
      } else if (submission.revision < old.submission.revision) {
        report.push({ name, status: 'duplicate', message: `Cũ hơn ${old.fileName}, giữ bản mới` });
      } else {
        report.push({ name, status: 'conflict', message: `Cùng mã phiếu với ${old.fileName} nhưng khác nội dung, chưa nhận` });
      }
    } catch (error) {
      if (!(error instanceof FileError)) throw error;
      report.push({ name, status: error.code, message: error.message });
    }
  }
  return { entries: [...byId.values()], report };
}

/**
 * Chạy lại một lần chạy từ cấu hình và đầu vào. Kết quả ghi trong tệp chỉ
 * dùng để đối chiếu.
 * @param rerun (presetId, samples) => Promise<{adc: number[], outputs: number[]}>
 */
export async function verifyRun(run, release, rerun) {
  const preset = release.presets.find((p) => p.id === run.presetId);
  if (!preset) return { status: 'unknown-preset', message: `Cấu hình ${run.presetId} không có trong bộ bài này`, fresh: null };
  if (run.provenance.elfSha256 !== preset.sha256) {
    return { status: 'unknown-version', message: 'Phiếu dùng bản firmware khác, chưa đối chiếu được', fresh: null };
  }
  const fresh = await rerun(run.presetId, run.samples);
  const diff = run.samples.findIndex((_, i) => fresh.outputs[i] !== run.outputs[i] || fresh.adc[i] !== run.adc[i]);
  if (diff >= 0) return { status: 'mismatch', message: `Khác kết quả chạy lại từ mẫu ${diff + 1}`, firstMismatch: diff + 1, fresh };
  if (run.provenance.engineSha256 !== release.engine.wasmSha256 || run.provenance.boardSha256 !== release.boardSha256) {
    return { status: 'ok-other-engine', message: 'Khớp khi chạy lại, dù phiếu ghi phiên bản engine khác', fresh };
  }
  return { status: 'ok', message: 'Khớp khi chạy lại', fresh };
}

export async function verifySubmission(entry, release, rerun) {
  const checks = [];
  for (const run of entry.submission.runs) checks.push(await verifyRun(run, release, rerun));
  const transfer = entry.submission.transfer ? await verifyRun(entry.submission.transfer.run, release, rerun) : null;
  return { ...entry, checks, transfer };
}

/** Nhóm bài của MỘT bài học, gọi tên bằng điều quan sát được. */
export function groupsFor(lesson) {
  const w = wordsFor(lesson.experiment);
  return [
    { id: 'sai-lech', title: 'Kết quả trong tệp khác khi chạy lại', note: 'Xem lại tệp cùng nhóm trước khi thảo luận.' },
    { id: 'nhap-nhay', title: 'Đổi trạng thái nhiều trong vùng nhiễu', note: `${w.device} đổi nhiều lần trong khi ${w.quantityLower} chỉ dao động quanh một mức.` },
    { id: 'sai-vung-thap', title: w.wrongLow, note: 'Tính ở các mẫu từ 20 trở xuống.' },
    { id: 'sai-vung-cao', title: w.wrongHigh, note: 'Tính ở các mẫu từ 80 trở lên.' },
    { id: 'chua-giai-thich', title: 'Qua ca chuẩn nhưng chưa giải thích', note: 'Thiếu câu giải thích hoặc chưa đánh dấu đủ hai điểm.' },
    { id: 'co-giai-thich', title: 'Qua ca chuẩn và có giải thích', note: 'Ứng dụng không chấm lập luận. Thầy cô đọc và đánh giá.' },
    { id: 'thieu-du-lieu', title: 'Thiếu dữ liệu', note: 'Chưa đủ hai lần chạy, hoặc chưa đối chiếu được phiên bản.' },
  ];
}

/** Nhóm theo lần chạy CUỐI, dùng kết quả chạy lại chứ không dùng kết quả trong tệp. */
export function groupOf(verified) {
  const { submission, checks } = verified;
  if (checks.some((c) => c.status === 'mismatch')) return 'sai-lech';
  if (submission.runs.length < 2 || checks.some((c) => !c.fresh)) return 'thieu-du-lieu';
  const last = submission.runs.length - 1;
  const seen = observe(submission.runs[last].samples, checks[last].fresh.outputs, submission.lesson.experiment.sense);
  if (!seen.conclusive) return 'thieu-du-lieu';
  if (seen.wrongLow.length) return 'sai-vung-thap';
  if (seen.wrongHigh.length) return 'sai-vung-cao';
  if (seen.noisy.length) return 'nhap-nhay';
  return submission.explanation && submission.marks.length === 2 ? 'co-giai-thich' : 'chua-giai-thich';
}

/** Đoạn cần phát lại: {run, from, to, focus: số mẫu cần nhìn}. Tính từ kết quả chạy lại. */
export function segmentOf(verified, group = groupOf(verified)) {
  const { submission, checks } = verified;
  if (!submission.runs.length) return null;
  let run = submission.runs.length - 1;
  if (group === 'sai-lech') {
    run = checks.findIndex((c) => c.status === 'mismatch');
    const n = checks[run].firstMismatch;
    return { run, from: Math.max(1, n - 1), to: n, focus: [n] };
  }
  const samples = submission.runs[run].samples;
  const outputs = checks[run].fresh?.outputs;
  if (!outputs) return null;
  const seen = observe(samples, outputs, submission.lesson.experiment.sense);
  if (group === 'nhap-nhay') return { run, from: seen.noisy[0].from, to: seen.noisy[0].to, focus: seen.changesAt.filter((n) => n >= seen.noisy[0].from && n <= seen.noisy[0].to) };
  if (group === 'sai-vung-thap') return { run, from: seen.wrongLow[0], to: seen.wrongLow[0], focus: [seen.wrongLow[0]] };
  if (group === 'sai-vung-cao') return { run, from: seen.wrongHigh[0], to: seen.wrongHigh[0], focus: [seen.wrongHigh[0]] };
  const pair = markedPair(verified) ?? sameInputDifferentOutput(samples, outputs)[0];
  if (pair) return { run: pair.run ?? run, from: pair.first, to: pair.second, focus: [pair.first, pair.second] };
  return { run, from: 1, to: samples.length, focus: [] };
}

/** Hai điểm nhóm đánh dấu trong cùng một lần chạy, cùng mức vào, đầu ra khác nhau. */
export function markedPair({ submission, checks }) {
  if (submission.marks.length !== 2) return null;
  const [a, b] = [...submission.marks].sort((x, y) => x.sample - y.sample);
  if (a.run !== b.run) return null;
  const run = a.run - 1;
  const outputs = checks[run]?.fresh?.outputs;
  if (!outputs) return null;
  const { samples } = submission.runs[run];
  if (samples[a.sample - 1] !== samples[b.sample - 1] || outputs[a.sample - 1] === outputs[b.sample - 1]) return null;
  return { run, pct: samples[a.sample - 1], first: a.sample, second: b.sample };
}

/**
 * Ca nên mở trước, theo một luật nói ra được:
 *   1. nhóm tự đánh dấu hai điểm cùng mức vào, đầu ra khác nhau, có giải thích;
 *   2. nếu không có, một bài đang nhấp nháy;
 *   3. nếu không có, một bài có kết quả trái với vùng thấp rõ hoặc cao rõ.
 */
export function suggestDiscussion(all) {
  const pick = (test, reason) => {
    const found = all.find(test);
    return found ? { entry: found, reason } : null;
  };
  return (
    pick((v) => groupOf(v) !== 'sai-lech' && v.submission.explanation && markedPair(v), 'Nhóm đánh dấu hai điểm cùng mức vào mà kết quả khác nhau, có câu giải thích.') ??
    pick((v) => groupOf(v) === 'nhap-nhay', 'Thiết bị còn đổi nhiều lần trong vùng nhiễu.') ??
    pick((v) => ['sai-vung-thap', 'sai-vung-cao'].includes(groupOf(v)), 'Kết quả trái với vùng thấp rõ hoặc cao rõ.')
  );
}
