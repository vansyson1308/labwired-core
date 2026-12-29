#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// MCP qua STDIO cho bài đèn của Mạch Lab, và firmware chữ số thử nghiệm. Không có logic bật tắt ở đây: mọi kết
// quả đến từ tools/node-engine.mjs, tức đúng worker, WASM và ELF của bản web.
//
// Không nhận mã, đường dẫn hay lệnh từ client. Chỉ chạy ELF có trong danh mục.
// stdout chỉ dành cho giao thức; mọi log ra stderr.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as z from 'zod/v4';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { changesOf } from '../src/core/observe.js';
import { LIGHT_EXPERIMENT, TRACE_SCHEMA, TRACE_VERSION, captureLightTrace, lightPresets, parseLightTrace, presetName, verifyLightTrace } from '../src/data/light-trace.js';
import { MAX_SAMPLES } from '../src/data/schema.js';
import { readLab, sha256 } from '../tools/lab-files.mjs';
import { nodeEngine } from '../tools/node-engine.mjs';
import { MAX_DIGITS, SEGMENT_SCHEMA, SEGMENT_VERSION, captureSegmentTrace, parseSegmentTrace, verifySegmentTrace } from '../morph-one/segment-trace.js';
import { PINS, SEGMENTS } from '../morph-one/digit-bench.js';
import { digitEngine, readDigitLab } from '../morph-one/files.mjs';
import { EnginePool } from './pool.mjs';
import { AXIS_TOOLS, TIMED_TEXT, axisTools } from './truc.mjs';

console.log = console.info = console.debug = console.error;

export const API_VERSION = 1;
const LIMITS = { maxSamples: MAX_SAMPLES, maxParallelRuns: 2, maxWaitingRuns: 8, timeoutSeconds: 20 };
const SCALE = 'Mức 0 đến 100 là thang quy ước, đưa vào A0 thành 0 đến 5000 mV. Không phải lux.';

let lab;
let digitLab;
try {
  lab = readLab();
  digitLab = readDigitLab(lab);
} catch (error) {
  console.error(`machlab-mcp: ${error.message}`);
  process.exit(1);
}
const { release } = lab;
const presets = lightPresets(release);
const pool = new EnginePool(() => nodeEngine({ lab, watchdogMs: 15000 }), { size: LIMITS.maxParallelRuns, maxWaiting: LIMITS.maxWaitingRuns, timeoutMs: LIMITS.timeoutSeconds * 1000 });

// Firmware chữ số: thử nghiệm, worker riêng, chỉ mở khi có người gọi.
const digitPool = new EnginePool(() => digitEngine({ lab: digitLab, watchdogMs: 15000 }), { size: 1, maxWaiting: LIMITS.maxWaitingRuns, timeoutMs: LIMITS.timeoutSeconds * 1000 });
const DIGIT_STATUS = 'Thử nghiệm MORPH ONE, ngoài danh mục bài học. Logic bảy đoạn trong mô phỏng; không mô phỏng điện, không phải bo thật.';

// ------------------------------------------------------------------ lược đồ
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const bit = z.union([z.literal(0), z.literal(1)]);
const version = z.literal(API_VERSION);
const presetId = z.string().max(40).describe('id lấy từ lab_list_presets, ví dụ bat40-tat60');
const samples = z.array(z.number().int().min(0).max(100)).min(1).max(MAX_SAMPLES).describe('Mức ánh sáng theo thứ tự, thang quy ước 0 đến 100');
const preset = z.strictObject({ id: z.string(), onBelow: z.number().int(), offAtOrAbove: z.number().int(), onBelowAdc: z.number().int(), offAtOrAboveAdc: z.number().int(), elfSha256: hash });
const runShape = {
  preset, samples: z.array(z.number().int()), adc: z.array(z.number().int()), outputs: z.array(bit).describe('Mức PB5 sau từng mẫu, 1 là đèn sáng'),
  changesAt: z.array(z.number().int()).describe('Số thứ tự các mẫu làm đèn đổi trạng thái, bắt đầu từ 1'),
};
const identity = { engineSha256: hash, boardSha256: hash };
const trace = z.strictObject({
  schema: z.literal(TRACE_SCHEMA), version: z.literal(TRACE_VERSION), source: z.enum(['fixture', 'labwired-wasm']), board: z.literal('arduino-nano'), signal: z.literal('PB5'), input: z.literal('ADC0'), timebase: z.literal('sample-index'),
  engineSha256: hash, elfSha256: hash, boardSha256: hash, onBelow: z.number().int(), offAtOrAbove: z.number().int(), initial: z.literal(0), samples: z.array(z.number().int()), outputs: z.array(bit),
});

const digits = z.array(z.number().int().min(0).max(9)).min(1).max(MAX_DIGITS).describe('Các chữ số theo thứ tự hiện, 0 đến 9');
const masks = z.array(z.number().int().min(0).max(127));
const segmentTrace = z.strictObject({
  schema: z.literal(SEGMENT_SCHEMA), version: z.literal(SEGMENT_VERSION), source: z.enum(['fixture', 'labwired-wasm']), board: z.literal('arduino-nano'), timebase: z.literal('sample-index'),
  order: z.literal(SEGMENTS), pins: z.array(z.string()), activeHigh: z.literal(true), engineSha256: hash, elfSha256: hash, boardSha256: hash, digits: z.array(z.number().int()), masks,
});

const publicPreset = (p) => ({ id: p.id, onBelow: p.onPct, offAtOrAbove: p.offPct, onBelowAdc: p.onCode, offAtOrAboveAdc: p.offCode, elfSha256: p.sha256 });
const wanted = (id) => {
  const found = presets.find((p) => p.id === id);
  if (!found) throw Object.assign(new Error(`Không có cấu hình đèn "${id}". Gọi lab_list_presets để xem danh sách.`), { code: 'unknown-preset' });
  return found;
};
const capture = (id, input, signal) => {
  wanted(id);
  return pool.run((engine, s) => captureLightTrace(engine, { experiment: LIGHT_EXPERIMENT, presetId: id, samples: input, signal: s }), signal);
};
const summary = (id, { trace: t, run }) => ({ preset: publicPreset(wanted(id)), samples: t.samples, adc: run.adc, outputs: t.outputs, changesAt: changesOf(t.outputs) });
const identityOf = ({ trace: t }) => ({ engineSha256: t.engineSha256, boardSha256: t.boardSha256 });

// ------------------------------------------------------------------ công cụ
const server = new McpServer(
  { name: 'machlab-light', version: '0.1.0' },
  { instructions: 'Chạy firmware ATmega328P thật trong engine LabWired. Mọi kết quả là mô phỏng, chưa đối chiếu với bo hay động cơ thật.\n\nBài đèn: lab_run_light và các công cụ cùng nhóm. Mốc thời gian ở đó là số thứ tự mẫu, không phải giây.\n\nTrục động cơ bước: ba lần gọi cho một lần chạy: lab_run_axis trả mã run và angles.grid; cad_path_check nhận grid đó và trả atGrid, proof, scope; lab_report_axis_run nhận atGrid (vào grid), đường mục tiêu, proof và scope, rồi tách sai số từng tầng. Chạy lại cùng cơ cấu với tốc độ hay lỗi khác thì không phải gửi lại tư thế. Mạch Lab không tự tính đầu công tác.\n\nĐạt là nói về một trục và một đầu công tác. Mục outside của báo cáo ghi phần chuyển động CHƯA CHẤM và khớp chưa kiểm: phải nói lại cho người dùng, không gọi cả máy là đạt.\n\nMuốn có kết luận theo thời gian thì sau home phải là đúng một lượt turn liền, theo chiều dương, ít nhất ba vòng: {do: "turn", degrees: 1080}, và cả chương trình không quá 8 giây mô phỏng. Chia thành nhiều lượt hoặc quay một vòng thì không kết luận được. Ngưỡng là của chính sách, đề chỉ được chặt hơn: ' + TIMED_TEXT + '. Đề khai rộng hơn thì CAD có thể nói đạt mà ở đây vẫn trượt. Mức cao khi chuyển (levels.clear) là ngưỡng dưới cứng, không có dung sai: đặt bằng đúng độ cao đi chuyển thì chỉ lệch một phần nghìn mm cũng không đạt.' },
);

/** Tên cho người đọc ở hộp hỏi phép của client. Thiếu một tên là lỗi, không phải để trống. */
const TITLES = {
  lab_capabilities: 'Mạch Lab hỗ trợ gì', lab_list_presets: 'Các cặp ngưỡng có sẵn',
  lab_run_light: 'Chạy firmware bài đèn', lab_compare_light: 'So hai cặp ngưỡng', lab_export_trace: 'Xuất tín hiệu đèn cho CAD3D', lab_verify_trace: 'Kiểm lại tín hiệu đèn',
  lab_run_digit: 'Chạy firmware chữ số', lab_export_segment_trace: 'Xuất tín hiệu chữ số cho CAD3D', lab_verify_segment_trace: 'Kiểm lại tín hiệu chữ số',
  lab_run_axis: 'Chạy trục mô phỏng', lab_read_axis_run: 'Đọc lần chạy trục', lab_report_axis_run: 'Báo cáo lần chạy trục', lab_verify_axis_run: 'Kiểm lại lần chạy trục',
};
function tool(name, description, input, output, run) {
  if (!TITLES[name]) throw new Error(`${name} chưa có tên cho người đọc`);
  server.registerTool(name, {
    title: TITLES[name],
    description,
    inputSchema: z.strictObject(input),
    outputSchema: z.strictObject({ apiVersion: version, ...output }),
    annotations: { title: TITLES[name], readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args, { signal }) => {
    try {
      const structuredContent = { apiVersion: API_VERSION, ...await run(args, signal) };
      return { structuredContent, content: [{ type: 'text', text: JSON.stringify(structuredContent) }] };
    } catch (error) {
      if (!signal.aborted) console.error(`machlab-mcp: ${name}: ${error.message}`);
      return { isError: true, content: [{ type: 'text', text: `${error.code ?? 'error'}: ${error.message}` }] };
    }
  });
}

/** Mã của hai phần mềm, đọc từ bản kê của gói đang chạy; null là chạy từ mã nguồn. */
function buildOf() {
  const file = join(resolve(import.meta.dirname, '../../../../..'), 'release-manifest.json');
  if (!existsSync(file)) return null;
  const { cad3d, labwired, pathContract } = JSON.parse(readFileSync(file, 'utf8'));
  return pathContract ? { cad3dCommit: cad3d.sha, labCommit: labwired.sha, contractSha256: pathContract.sha256 } : null;
}

const TOOLS = ['lab_capabilities', 'lab_list_presets', 'lab_run_light', 'lab_compare_light', 'lab_export_trace', 'lab_verify_trace', 'lab_run_digit', 'lab_export_segment_trace', 'lab_verify_segment_trace', ...AXIS_TOOLS];
const axis = axisTools(tool, lab, { build: buildOf() });

tool('lab_capabilities', 'Bo, firmware, giới hạn và phiên bản hợp đồng mà máy chủ này hỗ trợ.', {}, {
  board: z.literal('arduino-nano'), signal: z.literal('PB5'), input: z.literal('ADC0'), tools: z.array(z.string()),
  contracts: z.array(z.strictObject({ schema: z.string(), version: z.number().int(), produces: z.boolean() })),
  limits: z.strictObject({ maxSamples: z.number(), maxParallelRuns: z.number(), maxWaitingRuns: z.number(), timeoutSeconds: z.number() }),
  engine: z.strictObject({ commit: z.string(), sha256: hash }), boardSha256: hash, scale: z.string(),
  digit: z.strictObject({ status: z.string(), order: z.string(), pins: z.array(z.string()), activeHigh: z.boolean(), maxDigits: z.number().int(), elfSha256: hash }),
  axis: z.strictObject({ status: z.string(), contract: z.string(), exchange: z.array(z.string()), stepsPerTurn: z.array(z.number()), maxStepsPerSecond: z.number(), maxSimulatedSeconds: z.number(), timeoutSeconds: z.number(), keptRuns: z.number(), elfSha256: hash, boardSha256: hash }), notSupported: z.array(z.string()),
}, async () => ({
  board: 'arduino-nano', signal: 'PB5', input: 'ADC0', tools: TOOLS,
  contracts: [{ schema: TRACE_SCHEMA, version: TRACE_VERSION, produces: true }, { schema: SEGMENT_SCHEMA, version: SEGMENT_VERSION, produces: true }, ...axis.contracts],
  axis: axis.about,
  digit: { status: DIGIT_STATUS, order: SEGMENTS, pins: [...PINS], activeHigh: true, maxDigits: MAX_DIGITS, elfSha256: digitLab.release.elfSha256 },
  limits: LIMITS, engine: { commit: release.engine.commit, sha256: release.engine.wasmSha256 }, boardSha256: release.boardSha256, scale: SCALE,
  notSupported: ['Nạp mã hoặc firmware từ ngoài', 'Cổng nối tiếp, động cơ hay driver thật', 'Thời gian thực, độ trễ, nhấp nháy theo nhịp', 'Đối chiếu với bo thật'],
}));

tool('lab_list_presets', 'Các cặp ngưỡng có firmware biên dịch sẵn cho bài đèn: bật khi mức nhỏ hơn onBelow, tắt khi mức từ offAtOrAbove trở lên, ở giữa thì giữ nguyên.', {}, { presets: z.array(preset) },
  async () => ({ presets: presets.map(publicPreset) }));

tool('lab_run_light', 'Chạy firmware với một dãy mức ánh sáng, trả về ADC và mức PB5 đọc từ engine ở từng mẫu. Mỗi lần gọi là một máy mới, đèn tắt.', { preset: presetId, samples }, { ...runShape, ...identity }, async (args, signal) => {
  const result = await capture(args.preset, args.samples, signal);
  return { ...summary(args.preset, result), ...identityOf(result) };
});

tool('lab_compare_light', 'Chạy cùng một dãy trên hai cấu hình rồi chỉ ra những mẫu mà đèn khác nhau.', { presetA: presetId, presetB: presetId, samples }, { a: z.strictObject(runShape), b: z.strictObject(runShape), differsAt: z.array(z.number().int()), ...identity }, async (args, signal) => {
  wanted(args.presetB);
  const a = await capture(args.presetA, args.samples, signal);
  const b = await capture(args.presetB, args.samples, signal);
  return { a: summary(args.presetA, a), b: summary(args.presetB, b), differsAt: a.trace.outputs.flatMap((v, i) => (v === b.trace.outputs[i] ? [] : [i + 1])), ...identityOf(a) };
});

tool('lab_export_trace', 'Chạy firmware rồi đóng gói thành tín hiệu hsa.light-trace v1 cho CAD. Ghi nguyên văn "text" ra tệp UTF-8 thì sha256 khớp với tệp của dòng lệnh.', { preset: presetId, samples }, { fileName: z.string(), trace, text: z.string(), sha256: hash }, async (args, signal) => {
  const result = await capture(args.preset, args.samples, signal);
  return { fileName: `light-${presetName(wanted(args.preset))}.json`, trace: result.trace, text: result.text, sha256: sha256(result.text) };
});

tool('lab_verify_trace', 'Chạy lại firmware theo một tín hiệu hsa.light-trace v1 và so từng mẫu. Tệp mẫu (source: fixture) luôn bị từ chối.', { trace: z.record(z.string(), z.unknown()).describe('Nội dung tệp JSON, dạng đối tượng') }, {
  ok: z.boolean(), status: z.enum(['match', 'other-engine', 'mismatch', 'wrong-thresholds', 'unknown-firmware', 'fixture', 'invalid']), message: z.string(),
  presetId: z.string().optional(), outputs: z.array(bit).optional().describe('Kết quả chạy lại'), changesAt: z.array(z.number().int()).optional(), firstMismatch: z.number().int().optional(),
}, async (args, signal) => {
  let parsed;
  try {
    parsed = parseLightTrace(args.trace);
  } catch (error) {
    return { ok: false, status: 'invalid', message: error.message };
  }
  return pool.run((engine, s) => verifyLightTrace(engine, parsed, s), signal);
});

// ---------------------------------------------------------- chữ số bảy đoạn
const captureDigits = (input, signal) => digitPool.run((engine, s) => captureSegmentTrace(engine, input, s), signal);

tool('lab_run_digit', 'Thử nghiệm: chạy firmware một chữ số bảy đoạn, trả mức bảy chân đọc từ engine sau khi firmware xác nhận từng mẫu. Bit 0 là đoạn a, bit 6 là g. Mỗi lần gọi là một máy mới, mọi đoạn tắt.', { digits }, {
  digits: z.array(z.number().int()), masks, segments: z.array(z.string()).describe('Các đoạn đang bật ở từng mẫu, ví dụ bc'), order: z.literal(SEGMENTS), status: z.string(), engineSha256: hash, boardSha256: hash, elfSha256: hash,
}, async (args, signal) => {
  const { trace: t } = await captureDigits(args.digits, signal);
  return {
    digits: t.digits, masks: t.masks, segments: t.masks.map((mask) => [...SEGMENTS].filter((_, i) => (mask >> i) & 1).join('')),
    order: SEGMENTS, status: DIGIT_STATUS, engineSha256: t.engineSha256, boardSha256: t.boardSha256, elfSha256: t.elfSha256,
  };
});

tool('lab_export_segment_trace', 'Thử nghiệm: chạy firmware chữ số rồi đóng gói thành tín hiệu hsa.segment-trace v1 cho CAD. Ghi nguyên văn "text" ra tệp UTF-8.', { digits }, { fileName: z.string(), trace: segmentTrace, text: z.string(), sha256: hash }, async (args, signal) => {
  const { trace: t, text } = await captureDigits(args.digits, signal);
  return { fileName: `segment-${t.digits.join('')}.json`, trace: t, text, sha256: sha256(text) };
});

tool('lab_verify_segment_trace', 'Thử nghiệm: chạy lại firmware chữ số theo một tín hiệu hsa.segment-trace v1 và so từng mẫu. Tệp mẫu (source: fixture) luôn bị từ chối.', { trace: z.record(z.string(), z.unknown()).describe('Nội dung tệp JSON, dạng đối tượng') }, {
  ok: z.boolean(), status: z.enum(['match', 'other-engine', 'mismatch', 'unknown-firmware', 'fixture', 'invalid']), message: z.string(), masks: masks.optional().describe('Kết quả chạy lại'), firstMismatch: z.number().int().optional(),
}, async (args, signal) => {
  let parsed;
  try {
    parsed = parseSegmentTrace(args.trace);
  } catch (error) {
    return { ok: false, status: 'invalid', message: error.message };
  }
  return digitPool.run((engine, s) => verifySegmentTrace(engine, parsed, s), signal);
});

// ------------------------------------------------------------------- vòng đời
const stop = () => { pool.dispose(); digitPool.dispose(); axis.dispose(); process.exit(0); };
process.stdin.on('end', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
const transport = new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 1024 * 1024 });
server.server.onerror = (error) => console.error(`machlab-mcp: ${error.message}`);
server.server.onclose = stop;
await server.connect(transport);
console.error(`machlab-mcp: sẵn sàng, ${presets.length} cấu hình, engine ${release.engine.wasmSha256.slice(0, 12)}`);
