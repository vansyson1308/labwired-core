// SPDX-License-Identifier: MIT
// light-trace/v1: dãy bật tắt PB5 mà firmware bài đèn cho ra, để mô hình CAD phát
// lại. Hợp đồng và tệp mẫu ở tests/contracts/light-trace-v1/.
//
// Dùng chung cho trình duyệt, dòng lệnh và MCP, nên không động tới DOM hay Node.
// Tệp này KHÔNG có luật bật tắt: outputs luôn là mức PB5 đọc được từ engine.
import { expectedAdcCode, pctToMillivolts } from '../core/bench.js';
import { changesOf } from '../core/observe.js';
import { FileError, MAX_SAMPLES, invalid, readBytes, readJson } from './schema.js';

export const TRACE_SCHEMA = 'hsa.light-trace';
export const TRACE_VERSION = 1;
const HASH = /^[0-9a-f]{64}$/;
const FIXED = { board: 'arduino-nano', signal: 'PB5', input: 'ADC0', timebase: 'sample-index', initial: 0 };
/** Thứ tự trường của bản ghi chuẩn. */
const FIELDS = ['schema', 'version', 'source', 'board', 'signal', 'input', 'timebase', 'engineSha256', 'elfSha256', 'boardSha256', 'onBelow', 'offAtOrAbove', 'initial', 'samples', 'outputs'];

/** Chỉ bài đèn theo ánh sáng: PB5 của bài quạt, bơm, sưởi không phải là đèn. */
export const isLightLesson = (e) => e?.boardId === 'arduino-nano' && e.sensorId === 'anh-sang' && e.actuatorId === 'den' && e.sense === 0;
export const LIGHT_EXPERIMENT = Object.freeze({ boardId: 'arduino-nano', sensorId: 'anh-sang', actuatorId: 'den', sense: 0 });

const int = (v, where, min, max) => {
  if (!Number.isInteger(v) || v < min || v > max) throw invalid(`${where}: cần số nguyên từ ${min} đến ${max}`);
  return v;
};

/** Kiểm tra chặt theo hợp đồng: không ép kiểu, không bỏ qua trường lạ. */
export function parseLightTrace(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('Tín hiệu: cần một đối tượng JSON');
  if (raw.schema !== TRACE_SCHEMA) throw invalid('Đây không phải tệp hsa.light-trace');
  if (raw.version !== TRACE_VERSION) throw new FileError('version', `Tín hiệu ghi phiên bản ${JSON.stringify(raw.version)?.slice(0, 20)}, chỉ đọc được phiên bản ${TRACE_VERSION}`);
  for (const key of Object.keys(raw)) if (!FIELDS.includes(key)) throw invalid(`Trường lạ: ${key.slice(0, 40)}`);
  for (const key of FIELDS) if (!Object.hasOwn(raw, key)) throw invalid(`Thiếu trường ${key}`);
  if (raw.source !== 'fixture' && raw.source !== 'labwired-wasm') throw invalid('source: chỉ nhận fixture hoặc labwired-wasm');
  for (const [key, value] of Object.entries(FIXED)) if (raw[key] !== value) throw invalid(`${key}: phải là ${JSON.stringify(value)}`);
  for (const key of ['engineSha256', 'elfSha256', 'boardSha256']) if (typeof raw[key] !== 'string' || !HASH.test(raw[key])) throw invalid(`${key}: cần SHA-256 dạng hex chữ thường`);
  int(raw.onBelow, 'onBelow', 0, 100);
  int(raw.offAtOrAbove, 'offAtOrAbove', 0, 100);
  if (raw.onBelow > raw.offAtOrAbove) throw invalid('onBelow phải nhỏ hơn hoặc bằng offAtOrAbove');
  for (const [key, max] of [['samples', 100], ['outputs', 1]]) {
    if (!Array.isArray(raw[key]) || raw[key].length < 1 || raw[key].length > MAX_SAMPLES) throw invalid(`${key}: cần từ 1 đến ${MAX_SAMPLES} phần tử`);
    for (let i = 0; i < raw[key].length; i += 1) int(raw[key][i], `${key}, mẫu ${i + 1}`, 0, max);
  }
  if (raw.samples.length !== raw.outputs.length) throw invalid('samples và outputs phải dài bằng nhau');
  return Object.fromEntries(FIELDS.map((key) => [key, Array.isArray(raw[key]) ? [...raw[key]] : raw[key]]));
}

/**
 * JSON.parse đọc 80.0 thành 80 và lặng lẽ bỏ khóa lặp; TextDecoder bỏ dấu BOM. Bên
 * CAD từ chối cả ba, nên ở đây cũng vậy: hai bên phải hiểu một tệp như nhau.
 * @param {string | Uint8Array} content nội dung tệp
 */
export function readLightTrace(content) {
  if (typeof content !== 'string' && content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) throw invalid('Tệp có dấu BOM ở đầu. Cần UTF-8 không BOM');
  const text = typeof content === 'string' ? content : readBytes(content);
  const trace = parseLightTrace(readJson(text));
  const bare = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/\d[.eE]|-0/.test(bare)) throw invalid('Số phải viết dạng số nguyên: 80, không phải 80.0 hay 8e1');
  if (bare.match(/""\s*:/g).length !== FIELDS.length) throw invalid('Có trường bị ghi hai lần');
  return trace;
}

/** Bản ghi chuẩn: một dòng, trường theo thứ tự cố định, xuống dòng ở cuối. */
export const formatLightTrace = (trace) => `${JSON.stringify(parseLightTrace(trace))}\n`;

export const presetName = ({ onPct, offPct }) => (onPct === offPct ? `${onPct}` : `${onPct}-${offPct}`);
export const lightPresets = (release) => release.presets.filter((p) => p.sense === 0);

const refuse = (code, message) => Object.assign(new Error(message), { name: 'TraceError', code });

/**
 * Đóng gói MỘT lần chạy vừa xong. Từ chối nếu thiếu mẫu, sai cấu hình, sai phiên
 * bản, hoặc mức PB5 quan sát được khác quyết định firmware ghi lại.
 * @param run kết quả engine.run(..., {identify: true})
 */
export function packLightTrace({ experiment, presetId, samples, run, release }) {
  if (!isLightLesson(experiment)) throw refuse('not-light', 'Chỉ xuất được tín hiệu của bài đèn theo ánh sáng');
  const preset = lightPresets(release).find((p) => p.id === presetId);
  if (!preset) throw refuse('unknown-preset', `Không có cấu hình đèn ${presetId}`);
  const id = run?.identity;
  if (!id) throw refuse('unverified', 'Lần chạy này không kèm mã băm của engine và firmware');
  if (id.presetId !== presetId || id.elfSha256 !== preset.sha256) throw refuse('wrong-preset', 'Lần chạy này dùng cấu hình khác');
  if (id.engineSha256 !== release.engine.wasmSha256 || id.boardSha256 !== release.boardSha256) throw refuse('wrong-version', 'Lần chạy này dùng phiên bản engine khác');
  const records = run.records ?? [];
  if (!samples.length || records.length !== samples.length) throw refuse('incomplete', `Mới chạy ${records.length} trên ${samples.length} mẫu`);
  let lamp = FIXED.initial;
  records.forEach((r, i) => {
    const where = `Mẫu ${i + 1}`;
    if (r.n !== i + 1 || r.pct !== samples[i]) throw refuse('sequence', `${where}: sai thứ tự hoặc sai đầu vào`);
    if (r.adc !== expectedAdcCode(pctToMillivolts(r.pct))) throw refuse('adc', `${where}: ADC đọc ${r.adc}, không khớp mức ${r.pct}`);
    if (![0, 1].includes(r.pad)) throw refuse('unobserved', `${where}: chưa quan sát PB5`);
    if (r.before !== lamp || r.pad !== r.after || r.pad !== r.pin || r.pad !== r.led) throw refuse('pin-mismatch', `${where}: PB5 khác quyết định của firmware`);
    lamp = r.after;
  });
  return parseLightTrace({
    schema: TRACE_SCHEMA, version: TRACE_VERSION, source: 'labwired-wasm', ...FIXED,
    engineSha256: id.engineSha256, elfSha256: id.elfSha256, boardSha256: id.boardSha256,
    onBelow: preset.onPct, offAtOrAbove: preset.offPct,
    samples: [...samples], outputs: records.map((r) => r.pad),
  });
}

const facts = (run) => JSON.stringify([run.identity, run.records.map(({ workerMs, ...r }) => r)]);

/**
 * Chạy firmware từ đầu hai lần, đòi hai lần giống hệt, rồi đóng gói.
 * @param engine EngineClient
 * @param {{experiment: object, presetId: string, samples: number[], signal?: AbortSignal}} job
 */
export async function captureLightTrace(engine, { experiment, presetId, samples, signal }) {
  if (!isLightLesson(experiment)) throw refuse('not-light', 'Chỉ xuất được tín hiệu của bài đèn theo ánh sáng');
  await engine.init();
  const { release } = engine;
  const input = [...samples];
  const run = await engine.run(presetId, input, signal, { identify: true });
  const again = await engine.run(presetId, input, signal, { identify: true });
  signal?.throwIfAborted();
  if (engine.release !== release) throw refuse('wrong-version', 'Bộ bài đã đổi phiên bản trong lúc chạy. Hãy xuất lại.');
  if (facts(run) !== facts(again)) throw refuse('not-repeatable', 'Hai lần chạy cho kết quả khác nhau');
  const trace = packLightTrace({ experiment, presetId, samples: input, run, release });
  return { trace, text: formatLightTrace(trace), run, changesAt: changesOf(trace.outputs) };
}

/**
 * Chạy lại firmware theo tệp rồi so từng mẫu. Mã băm đúng không nói gì về
 * outputs, nên đây là cách duy nhất để biết tệp có bị sửa hay không.
 * status: match | other-engine | mismatch | wrong-thresholds | unknown-firmware | fixture
 */
export async function verifyLightTrace(engine, raw, signal) {
  const trace = parseLightTrace(raw);
  if (trace.source === 'fixture') return { ok: false, status: 'fixture', message: 'Tệp mẫu để thử, không phải kết quả của firmware' };
  await engine.init();
  const { release } = engine;
  const preset = lightPresets(release).find((p) => p.sha256 === trace.elfSha256);
  if (!preset) return { ok: false, status: 'unknown-firmware', message: 'Không có firmware nào mang mã băm này' };
  if (preset.onPct !== trace.onBelow || preset.offPct !== trace.offAtOrAbove) {
    return { ok: false, status: 'wrong-thresholds', presetId: preset.id, message: `Firmware này bật dưới ${preset.onPct}, tắt từ ${preset.offPct}, khác với tệp` };
  }
  const run = await engine.run(preset.id, trace.samples, signal, { identify: true });
  const fresh = packLightTrace({ experiment: LIGHT_EXPERIMENT, presetId: preset.id, samples: trace.samples, run, release });
  const at = fresh.outputs.findIndex((v, i) => v !== trace.outputs[i]);
  const base = { presetId: preset.id, outputs: fresh.outputs, changesAt: changesOf(fresh.outputs) };
  if (at >= 0) return { ok: false, status: 'mismatch', firstMismatch: at + 1, message: `Khác kết quả chạy lại từ mẫu ${at + 1}`, ...base };
  if (fresh.engineSha256 !== trace.engineSha256 || fresh.boardSha256 !== trace.boardSha256) {
    return { ok: true, status: 'other-engine', message: 'Khớp khi chạy lại, dù tệp ghi phiên bản engine hoặc bo khác', ...base };
  }
  return { ok: true, status: 'match', message: 'Khớp khi chạy lại từng mẫu', ...base };
}
