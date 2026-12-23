// SPDX-License-Identifier: MIT
// Luồng MORPH ONE: firmware chữ số chạy ở Mạch Lab, CAD phát lại từng mẫu. Dạng khung
// của cad_digit_frame là đề xuất trong tests/contracts/segment-trace-v1/README.md.
import assert from 'node:assert/strict';
import { decodePng } from './png.mjs';
import { same, sha256 } from './light-flow.mjs';

export const LAB_TOOLS = ['lab_run_digit', 'lab_export_segment_trace', 'lab_verify_segment_trace'];
export const CAD_TOOLS = ['cad_capabilities', 'cad_create_digit', 'cad_open', 'cad_import_segment_trace', 'cad_digit_frame'];
/** Kỳ vọng viết tay theo hợp đồng, không lấy từ engine hay từ CAD. */
export const CASES = [
  { name: '0-9-0', digits: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0], masks: [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 63] },
  { name: '0-9-0-nguoc', digits: [0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], masks: [63, 111, 127, 7, 125, 109, 102, 79, 91, 6, 63] },
  { name: 'hai-so-8', digits: [1, 8, 8, 1], masks: [6, 127, 127, 6] },
];
const segmentsOf = (mask) => Array.from({ length: 7 }, (_, i) => ((mask >> i) & 1) === 1);

export async function run({ lab, cad, save, step }, badFiles = []) {
  const made = await cad.call('cad_create_digit', { name: 'MORPH ONE liên thông' });
  const project = { project: made.project, version: made.version, contentHash: made.contentHash };
  assert.ok(project.project && project.contentHash && Number.isInteger(project.version), 'CAD không trả project, version, contentHash');
  step('cad_create_digit', project);

  const read = (f, trace, sample, digit) => {
    const where = `Mẫu ${sample}`;
    same([f.project, f.version, f.contentHash], [project.project, project.version, project.contentHash], `${where}, dự án, phiên bản, mã nội dung`);
    same([f.trace?.trace, f.frame?.sample, f.frame?.digit], [trace, sample, digit], `${where}, tín hiệu, số mẫu, chữ số`);
    return { mask: f.frame.mask, segments: f.segments };
  };
  const cases = [];
  for (const { name, digits, masks } of CASES) {
    const ran = await lab.call('lab_run_digit', { digits });
    same([ran.digits, ran.masks], [digits, masks], `Firmware ${name}`);
    const file = await lab.call('lab_export_segment_trace', { digits });
    same(sha256(file.text), file.sha256, `SHA-256 của tệp ${name}`);
    const trace = JSON.parse(file.text);
    same([file.trace, trace.source, trace.masks], [trace, 'labwired-wasm', masks], `Nội dung tệp ${name}`);
    const verified = await lab.call('lab_verify_segment_trace', { trace });
    same([verified.ok, verified.status], [true, 'match'], `Chạy lại firmware theo ${name}`);
    save(`segment-${name}.json`, file.text);

    const kept = await cad.call('cad_import_segment_trace', { json: file.text, sha256: file.sha256 });
    assert.ok(kept.trace, 'CAD không trả mã tín hiệu');
    same(kept.sha256, file.sha256, `SHA-256 mà CAD giữ, ${name}`);
    const frames = [];
    const pictures = [];
    for (let sample = 1; sample <= digits.length; sample += 1) {
      const ask = { project: project.project, trace: kept.trace, sample };
      const want = { mask: masks[sample - 1], segments: segmentsOf(masks[sample - 1]) };
      same(read(await cad.call('cad_digit_frame', { ...ask, stateOnly: true }), kept.trace, sample, digits[sample - 1]), want, `Bảy đoạn mẫu ${sample}, ${name}`);
      const shown = await cad.call('cad_digit_frame', { ...ask, stateOnly: false });
      same(read(shown, kept.trace, sample, digits[sample - 1]), want, `Bảy đoạn mẫu ${sample} khi có ảnh, ${name}`);
      assert.ok(shown.images.length, `Mẫu ${sample}: CAD không trả ảnh`);
      decodePng(shown.images[0]);
      const png = `digit-${name}-mau-${String(sample).padStart(2, '0')}.png`;
      save(png, shown.images[0]);
      pictures.push({ sample, file: png, sha256: sha256(shown.images[0]) });
      frames.push({ sample, digit: digits[sample - 1], ...want });
    }
    cases.push({ name, preset: 'chu-so', trace: kept.trace, sha256: file.sha256, elfSha256: trace.elfSha256, engineSha256: trace.engineSha256, boardSha256: trace.boardSha256, frames, pictures });
    step(`${digits.length} khung ${name}`, { masks });
  }
  // Hình khác nhau thì ảnh phải khác nhau. Chưa đếm từng đoạn bằng điểm ảnh.
  const [first] = cases;
  assert.notEqual(first.pictures[0].sha256, first.pictures[1].sha256, 'Ảnh số 0 và số 1 giống hệt nhau');

  const { text, trace } = await lab.call('lab_export_segment_trace', { digits: CASES[0].digits });
  const negatives = [];
  const refused = async (what, tool, args) => {
    const got = await cad.refusal(tool, args);
    assert.ok(got, `${what}: CAD phải từ chối nhưng đã nhận`);
    negatives.push({ what, by: tool, result: got });
  };
  await refused('Đúng tệp, sai SHA-256', 'cad_import_segment_trace', { json: text, sha256: '0'.repeat(64) });
  const verdict = await lab.call('lab_verify_segment_trace', { trace: { ...trace, masks: trace.masks.with(6, trace.masks[6] ^ 1) } });
  same([verdict.ok, verdict.status, verdict.firstMismatch], [false, 'mismatch', 7], 'Chạy lại firmware theo tệp bị sửa mẫu 7');
  negatives.push({ what: 'Sửa một bit ở mẫu 7', by: 'lab_verify_segment_trace', result: 'mismatch ở mẫu 7' });
  for (const sample of [0, 12]) await refused(`Mẫu ${sample}`, 'cad_digit_frame', { project: project.project, trace: first.trace, sample, stateOnly: true });
  await refused('Dự án không có', 'cad_digit_frame', { project: 'khong-co', trace: first.trace, sample: 1, stateOnly: true });
  for (const { name: what, file } of badFiles) await refused(`Tệp trái hợp đồng: ${what}`, 'cad_import_segment_trace', { json: file, sha256: sha256(file) });
  step(`${negatives.length} ca phải bị từ chối`);

  const last = await cad.call('cad_open', { project: project.project });
  same([last.version, last.contentHash], [project.version, project.contentHash], 'Phiên bản và mã nội dung dự án sau khi phát');
  step('dự án không đổi sau khi phát');
  return { project: { before: project, after: { project: last.project, version: last.version, contentHash: last.contentHash } }, cases, negatives };
}
