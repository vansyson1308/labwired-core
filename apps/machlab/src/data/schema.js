// SPDX-License-Identifier: MIT
// Kiểm tra dữ liệu tệp. Phiếu nộp ở submission.js, đặc tả bài ở
// platform/lesson.js. Mỗi hàm parse* trả về
// một bản sao MỚI chỉ gồm trường đã biết, nên trường lạ trong tệp không đi tiếp
// vào ứng dụng, và chuỗi chữ luôn được hiển thị dưới dạng văn bản thuần.
import { hasClearZones } from '../core/observe.js';

export const MAX_FILE_BYTES = 64 * 1024;
export const MAX_SAMPLES = 24;
export const CHALLENGE_SCHEMA = 'machlab.challenge';
export const FORMAT_VERSION = 1;

export class FileError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'FileError';
    this.code = code; // 'corrupt' | 'version' | 'invalid' | 'too-big'
  }
}

export const invalid = (message) => new FileError('invalid', message);

export function record(value, where) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw invalid(`${where}: cần một đối tượng`);
  return value;
}

export function text(value, where, max, { required = false } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw invalid(`${where}: cần chữ`);
  // Bỏ ký tự điều khiển và ký tự đảo chiều chữ; giữ xuống dòng.
  const clean = value.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (clean.length > max) throw invalid(`${where}: dài quá ${max} ký tự`);
  if (required && !clean) throw invalid(`${where}: đang để trống`);
  return clean;
}

export function integer(value, where, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw invalid(`${where}: cần số nguyên từ ${min} đến ${max}`);
  return value;
}

export function list(value, where, min, max) {
  if (!Array.isArray(value)) throw invalid(`${where}: cần một danh sách`);
  if (value.length < min || value.length > max) throw invalid(`${where}: cần từ ${min} đến ${max} phần tử, tệp có ${value.length}`);
  return value;
}

export function token(value, where, pattern = /^[a-z0-9][a-z0-9-]{0,63}$/) {
  if (typeof value !== 'string' || !pattern.test(value)) throw invalid(`${where}: mã không hợp lệ`);
  return value;
}

const hash = (value, where) => token(value, where, /^[0-9a-f]{64}$/);

export function parseSamples(value, where = 'Chuỗi đầu vào') {
  return list(value, where, 1, MAX_SAMPLES).map((v, i) => integer(v, `${where}, mẫu ${i + 1}`, 0, 100));
}

/** Chuỗi thiếu vùng thấp rõ hoặc vùng cao rõ được gắn nhãn thăm dò. */
export function challengeKind(samples) {
  const zones = hasClearZones(samples);
  return zones.low && zones.high ? 'thu-thach' : 'tham-do';
}

export function challengeBody(raw, where) {
  const v = record(raw, where);
  const samples = parseSamples(v.samples, `${where}, chuỗi đầu vào`);
  return {
    id: token(v.id, `${where}, mã`),
    author: text(v.author, `${where}, nhóm tạo`, 24, { required: true }),
    title: text(v.title, `${where}, tên`, 60, { required: true }),
    samples,
    why: text(v.why, `${where}, lí do`, 600),
    kind: challengeKind(samples), // tính lại, không tin nhãn trong tệp
  };
}

function provenance(raw, where) {
  const v = record(raw, where);
  return {
    engineCommit: token(v.engineCommit, `${where}, phiên bản engine`, /^[0-9a-f]{40}$/),
    engineSha256: hash(v.engineSha256, `${where}, mã băm engine`),
    elfSha256: hash(v.elfSha256, `${where}, mã băm ELF`),
    boardSha256: hash(v.boardSha256, `${where}, mã băm cấu hình bo`),
  };
}

export function runBody(raw, where) {
  const v = record(raw, where);
  const samples = parseSamples(v.samples, `${where}, chuỗi đầu vào`);
  const same = (name, min, max) =>
    list(v[name], `${where}, ${name}`, samples.length, samples.length).map((x, i) => integer(x, `${where}, ${name} ${i + 1}`, min, max));
  return {
    id: token(v.id, `${where}, mã`),
    presetId: token(v.presetId, `${where}, cấu hình`),
    scenarioId: token(v.scenarioId, `${where}, kịch bản`),
    scenarioVersion: integer(v.scenarioVersion, `${where}, phiên bản kịch bản`, 0, 9999),
    samples,
    adc: same('adc', 0, 1023),
    outputs: same('outputs', 0, 1),
    provenance: provenance(v.provenance, where),
  };
}

export function prediction(raw, where) {
  const v = record(raw, where);
  return {
    changes: v.changes === null ? null : integer(v.changes, `${where}, số lần đổi`, 0, MAX_SAMPLES),
    reason: text(v.reason, `${where}, lí do`, 400),
  };
}

export function parseChallenge(raw) {
  const v = envelope(raw, CHALLENGE_SCHEMA, 'thử thách');
  return { schema: CHALLENGE_SCHEMA, version: FORMAT_VERSION, ...challengeBody(v, 'Thử thách') };
}

export function envelope(raw, schema, name) {
  const v = record(raw, 'Tệp');
  if (v.schema !== schema) throw invalid(`Đây không phải tệp ${name} của Mạch Lab`);
  if (v.version !== FORMAT_VERSION) {
    throw new FileError('version', `Tệp ${name} ghi phiên bản ${JSON.stringify(v.version)?.slice(0, 20)}, ứng dụng này đọc phiên bản ${FORMAT_VERSION}`);
  }
  return v;
}

/** Byte của tệp thành chữ. Byte không phải UTF-8 thì từ chối, không thay bằng ký tự khác. */
export function readBytes(bytes) {
  if (bytes.length > MAX_FILE_BYTES) throw new FileError('too-big', `Tệp lớn hơn ${MAX_FILE_BYTES / 1024} KB`);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new FileError('corrupt', 'Tệp hỏng: không phải chữ UTF-8');
  }
}

/** Đọc chữ JSON thành dữ liệu, có giới hạn dung lượng. */
export function readJson(textContent) {
  if (new TextEncoder().encode(textContent).length > MAX_FILE_BYTES) {
    throw new FileError('too-big', `Tệp lớn hơn ${MAX_FILE_BYTES / 1024} KB`);
  }
  try {
    return JSON.parse(textContent);
  } catch {
    throw new FileError('corrupt', 'Tệp hỏng: không đọc được JSON');
  }
}

/**
 * Đọc tệp hợp đồng: một đối tượng phẳng, chỉ có số nguyên. JSON.parse đọc 80.0
 * thành 80 và lặng lẽ bỏ khóa lặp; TextDecoder bỏ dấu BOM. Bên CAD từ chối cả ba,
 * nên ở đây cũng vậy: hai bên phải hiểu một tệp như nhau.
 * @param {string | Uint8Array} content
 * @param {(raw: unknown) => object} parse kiểm trường; trả đúng một khóa cho mỗi trường
 */
export function readContract(content, parse) {
  if (typeof content !== 'string' && content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) throw invalid('Tệp có dấu BOM ở đầu. Cần UTF-8 không BOM');
  const text = typeof content === 'string' ? content : readBytes(content);
  const value = parse(readJson(text));
  const bare = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/\d[.eE]|-0/.test(bare)) throw invalid('Số phải viết dạng số nguyên: 80, không phải 80.0 hay 8e1');
  if (bare.match(/""\s*:/g).length !== Object.keys(value).length) throw invalid('Có trường bị ghi hai lần');
  return value;
}

/** Mã ngẫu nhiên. Không dùng randomUUID vì hàm đó cần HTTPS. */
export function newId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export const sameSamples = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
