// SPDX-License-Identifier: MIT
// hsa.segment-trace v1: bảy đoạn của một chữ số, từng mẫu, để mô hình CAD phát lại.
// Hợp đồng và tệp mẫu ở tests/contracts/segment-trace-v1/.
//
// Không có bảng chữ số ở đây: masks luôn là mức chân đọc được từ engine.
import { FileError, invalid, readContract } from '../src/data/schema.js';
import { PINS, SEGMENTS } from './digit-bench.js';

export const SEGMENT_SCHEMA = 'hsa.segment-trace';
export const SEGMENT_VERSION = 1;
export const MAX_DIGITS = 24;
const HASH = /^[0-9a-f]{64}$/;
const FIXED = { board: 'arduino-nano', timebase: 'sample-index', order: SEGMENTS, activeHigh: true };
const HASHES = ['engineSha256', 'elfSha256', 'boardSha256'];
/** Thứ tự trường của bản ghi chuẩn. */
const FIELDS = ['schema', 'version', 'source', 'board', 'timebase', 'order', 'pins', 'activeHigh', ...HASHES, 'digits', 'masks'];

/** Kiểm tra chặt theo hợp đồng: không ép kiểu, không bỏ qua trường lạ. */
export function parseSegmentTrace(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('Tín hiệu: cần một đối tượng JSON');
  if (raw.schema !== SEGMENT_SCHEMA) throw invalid(`Đây không phải tệp ${SEGMENT_SCHEMA}`);
  if (raw.version !== SEGMENT_VERSION) throw new FileError('version', `Tín hiệu ghi phiên bản ${JSON.stringify(raw.version)?.slice(0, 20)}, chỉ đọc được phiên bản ${SEGMENT_VERSION}`);
  for (const key of Object.keys(raw)) if (!FIELDS.includes(key)) throw invalid(`Trường lạ: ${key.slice(0, 40)}`);
  for (const key of FIELDS) if (!Object.hasOwn(raw, key)) throw invalid(`Thiếu trường ${key}`);
  if (raw.source !== 'fixture' && raw.source !== 'labwired-wasm') throw invalid('source: chỉ nhận fixture hoặc labwired-wasm');
  for (const [key, value] of Object.entries(FIXED)) if (raw[key] !== value) throw invalid(`${key}: phải là ${JSON.stringify(value)}`);
  if (!Array.isArray(raw.pins) || raw.pins.length !== PINS.length || raw.pins.some((pin, i) => pin !== PINS[i])) throw invalid(`pins: phải là ${PINS.join(', ')}, đúng thứ tự`);
  for (const key of HASHES) if (typeof raw[key] !== 'string' || !HASH.test(raw[key])) throw invalid(`${key}: cần SHA-256 dạng hex chữ thường`);
  for (const [key, max] of [['digits', 9], ['masks', 127]]) {
    if (!Array.isArray(raw[key]) || raw[key].length < 1 || raw[key].length > MAX_DIGITS) throw invalid(`${key}: cần từ 1 đến ${MAX_DIGITS} phần tử`);
    for (let i = 0; i < raw[key].length; i += 1) {
      const v = raw[key][i];
      if (!Number.isInteger(v) || v < 0 || v > max) throw invalid(`${key}, mẫu ${i + 1}: cần số nguyên từ 0 đến ${max}`);
    }
  }
  if (raw.digits.length !== raw.masks.length) throw invalid('digits và masks phải dài bằng nhau');
  return Object.fromEntries(FIELDS.map((key) => [key, Array.isArray(raw[key]) ? [...raw[key]] : raw[key]]));
}

/** @param {string | Uint8Array} content nội dung tệp */
export const readSegmentTrace = (content) => readContract(content, parseSegmentTrace);

/** Bản ghi chuẩn: một dòng, trường theo thứ tự cố định, xuống dòng ở cuối. */
export const formatSegmentTrace = (trace) => `${JSON.stringify(parseSegmentTrace(trace))}\n`;

const refuse = (code, message) => Object.assign(new Error(message), { name: 'TraceError', code });

/** Đóng gói MỘT lần chạy vừa xong; từ chối nếu thiếu mẫu, sai thứ tự hoặc sai phiên bản. */
export function packSegmentTrace({ digits, run, release }) {
  const id = run?.identity;
  if (!id) throw refuse('unverified', 'Lần chạy này không kèm mã băm của engine và firmware');
  if (id.elfSha256 !== release.elfSha256 || id.engineSha256 !== release.engine.wasmSha256 || id.boardSha256 !== release.boardSha256) throw refuse('wrong-version', 'Lần chạy này dùng engine hoặc firmware khác');
  const records = run.records ?? [];
  if (!digits.length || records.length !== digits.length) throw refuse('incomplete', `Mới chạy ${records.length} trên ${digits.length} mẫu`);
  records.forEach((r, i) => {
    if (r.n !== i + 1 || r.digit !== digits[i]) throw refuse('sequence', `Mẫu ${i + 1}: sai thứ tự hoặc sai chữ số`);
    if (!Number.isInteger(r.mask) || r.mask !== r.wrote || r.mask !== r.readBack) throw refuse('pin-mismatch', `Mẫu ${i + 1}: mức chân khác điều firmware ghi lại`);
  });
  return parseSegmentTrace({
    schema: SEGMENT_SCHEMA, version: SEGMENT_VERSION, source: 'labwired-wasm', ...FIXED, pins: [...PINS],
    engineSha256: id.engineSha256, elfSha256: id.elfSha256, boardSha256: id.boardSha256,
    digits: [...digits], masks: records.map((r) => r.mask),
  });
}

const facts = (run) => JSON.stringify([run.identity, run.records]);

/** Chạy firmware từ đầu hai lần trên máy mới, đòi hai lần giống hệt, rồi đóng gói. */
export async function captureSegmentTrace(engine, digits, signal) {
  await engine.init();
  const input = [...digits];
  const run = await engine.run(engine.release.program, input, signal, { identify: true });
  const again = await engine.run(engine.release.program, input, signal, { identify: true });
  signal?.throwIfAborted();
  if (facts(run) !== facts(again)) throw refuse('not-repeatable', 'Hai lần chạy cho kết quả khác nhau');
  const trace = packSegmentTrace({ digits: input, run, release: engine.release });
  return { trace, text: formatSegmentTrace(trace), run };
}

/**
 * Chạy lại firmware theo tệp rồi so từng mẫu.
 * status: match | other-engine | mismatch | unknown-firmware | fixture
 */
export async function verifySegmentTrace(engine, raw, signal) {
  const trace = parseSegmentTrace(raw);
  if (trace.source === 'fixture') return { ok: false, status: 'fixture', message: 'Tệp mẫu để thử, không phải kết quả của firmware' };
  await engine.init();
  const { release } = engine;
  if (trace.elfSha256 !== release.elfSha256) return { ok: false, status: 'unknown-firmware', message: 'Không có firmware nào mang mã băm này' };
  const run = await engine.run(release.program, trace.digits, signal, { identify: true });
  const fresh = packSegmentTrace({ digits: trace.digits, run, release });
  const at = fresh.masks.findIndex((v, i) => v !== trace.masks[i]);
  if (at >= 0) return { ok: false, status: 'mismatch', firstMismatch: at + 1, message: `Khác kết quả chạy lại từ mẫu ${at + 1}`, masks: fresh.masks };
  if (fresh.engineSha256 !== trace.engineSha256 || fresh.boardSha256 !== trace.boardSha256) {
    return { ok: true, status: 'other-engine', message: 'Khớp khi chạy lại, dù tệp ghi phiên bản engine hoặc bo khác', masks: fresh.masks };
  }
  return { ok: true, status: 'match', message: 'Khớp khi chạy lại từng mẫu', masks: fresh.masks };
}
