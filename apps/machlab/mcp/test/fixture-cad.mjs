// SPDX-License-Identifier: MIT
// MÁY CHỦ GIẢ, chỉ để thử kịch bản liên thông. Không phải CAD3D, không dựng hình.
// Tham số đầu chọn cách làm sai; "good" làm đúng mọi điều một máy chủ giả làm được.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { crc32, deflateSync } from 'node:zlib';
import { readSegmentTrace } from '../../morph-one/segment-trace.js';
import { readLightTrace } from '../../src/data/light-trace.js';

const mode = process.argv[2];
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const refuse = (code) => { throw Object.assign(new Error(code), { code }); };

/** PNG RGB từ một hàm cho màu của từng điểm. */
function png(width, height, color, tags) {
  const chunk = (kind, body) => {
    const data = Buffer.concat([Buffer.from(kind, 'latin1'), body]);
    const [size, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(body.length);
    crc.writeUInt32BE(crc32(data));
    return Buffer.concat([size, data, crc]);
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) rows.set(color(x, y), y * (width * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), ...Object.entries(tags).map(([k, v]) => chunk('tEXt', Buffer.from(`${k}\0${v}`, 'latin1'))), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const AMBER = [255, 176, 0];
/** Ảnh 60 × 60, một ô vuông 30 × 30 làm đèn. */
const picture = (on, tags) => png(60, 60, (x, y) => (x >= 15 && x < 45 && y >= 15 && y < 45 ? (on ? AMBER : [104, 96, 88]) : [200, 200, 200]), tags);
/** Bảy hình chữ nhật trên một khung, 3 điểm mỗi mm, ở đúng chỗ kích thước SPEC nói. */
const SPEC = { bar: { length: 40, width: 10, gap: 3.6 }, tray: { side: 1.6, wall: 2.4 } };
const BARS = [[0, 47.2, 1], [23.6, 23.6, 0], [23.6, -23.6, 0], [0, -47.2, 1], [-23.6, -23.6, 0], [-23.6, 23.6, 0], [0, 0, 1]];
const digitPicture = (mask, tags) => png(216, 358, (px, py) => {
  const [x, y] = [(px - 107.5) / 3, (178.5 - py) / 3];
  if (Math.abs(x) > 32.6 || Math.abs(y) > 56.2) return [255, 255, 255];
  const i = BARS.findIndex(([bx, by, flat]) => Math.abs(x - bx) < (flat ? 18 : 5) && Math.abs(y - by) < (flat ? 5 : 18));
  if (i < 0) return [122, 133, 145];
  return (mask >> i) & 1 ? AMBER : [56, 64, 75];
}, tags);

const project = 'd-gia';
const contentHash = 'f'.repeat(64);
let version = 1;
let played = 0;
const traces = new Map();
const codes = new Map(['light', 'segment'].flatMap((kind) => JSON.parse(readFileSync(new URL(`../../tests/contracts/${kind}-trace-v1/cad3d/rejected.json`, import.meta.url), 'utf8'))).map((r) => [r.file, r.code]));

const tools = {
  cad_capabilities: () => (mode === 'no-contract' ? {} : { lightTrace: { schema: 'hsa.light-trace', version: 1 } }),
  cad_create_lightdock: () => ({ project, version, contentHash, status: 'meetsRules' }),
  cad_open: () => ({ project, version, contentHash }),
  cad_list_projects: () => ({ projects: [] }),
  cad_import_light_trace({ json, sha256: given }) {
    if (mode !== 'accepts-altered' && given !== sha256(json)) refuse('traceAltered');
    let content;
    try { content = readLightTrace(json); } catch { if (mode !== 'accepts-bad') refuse(codes.get(json) ?? 'traceValue'); content = { samples: [], outputs: [] }; }
    const id = `t-${sha256(json).slice(0, 16)}`;
    traces.set(id, content);
    return { trace: id, sha256: mode === 'wrong-sha' ? '0'.repeat(64) : given, content };
  },
  cad_light_frame({ project: wanted, trace: id, sample, stateOnly, compareWith }) {
    if (wanted !== project) refuse('notFound');
    const trace = traces.get(id) ?? refuse('traceNotFound');
    if (!Number.isInteger(sample) || sample < 0) refuse('invalid');
    if (sample < 1 || sample > trace.samples.length) refuse('noSample');
    played += 1;
    if (mode === 'exit' && played === 5) process.exit(3);
    if (mode === 'hang' && played === 5) return null;
    if (mode === 'bump') version += 1;
    const two = trace.onBelow !== trace.offAtOrAbove;
    const at = mode === 'stale' && sample > 1 ? sample - 1 : sample;
    let on = trace.outputs[at - 1] === 1;
    if (mode === 'led7' && two && sample === 7) on = !on;
    if (mode === 'led-number') on = Number(on);
    const other = traces.get(compareWith);
    return {
      project, version, contentHash: mode === 'other-dock' ? 'e'.repeat(64) : contentHash, trace: { trace: id }, frame: { sample: at }, sensor: { reading: trace.samples[at - 1] }, led: { element: 'status_led', on }, page: `http://127.0.0.1:1/dock.html#project=${project}&trace=${id}&sample=${sample}`,
      ...(other && { comparedWith: { frame: { on: other.outputs[sample - 1] === 1 }, differ: trace.outputs.flatMap((v, i) => (v === other.outputs[i] ? [] : [i + 1])) } }),
      ...(!stateOnly && { image: picture(mode === 'picture7' && two && sample === 7 ? !on : on, { trace: id, sample: String(mode === 'old-picture' ? 1 : sample), contentHash }) }),
    };
  },
};
if (mode.startsWith('digit')) {
  tools.cad_capabilities = () => ({ lightTrace: { schema: 'hsa.light-trace', version: 1 }, segmentTrace: { schema: 'hsa.segment-trace', version: 1 } });
  tools.cad_create_digit = () => ({ project, version, contentHash, status: 'meetsRules', draft: { spec: SPEC } });
  tools.cad_import_segment_trace = ({ json, sha256: given }) => {
    if (given !== sha256(json)) refuse('traceAltered');
    let content;
    try { content = readSegmentTrace(json); } catch { refuse(codes.get(json) ?? 'traceValue'); }
    const id = `s-${given.slice(0, 16)}`;
    traces.set(id, content);
    // Chỉ biết đúng ca bị sửa của kịch bản; bên thật so với hình quen thuộc của chữ số.
    return { trace: id, sha256: given, unlikeDigits: mode !== 'digit-no-warning' && content.masks[6] === 61 ? [7] : [] };
  };
  tools.cad_digit_frame = ({ project: wanted, trace: id, sample, stateOnly }) => {
    const trace = traces.get(id) ?? refuse('traceNotFound');
    if (wanted !== project) refuse('notFound');
    if (!(sample >= 1 && sample <= trace.digits.length)) refuse('noSample');
    // digit-torn: từ mẫu 2, đoạn g còn của mẫu trước.
    const mask = mode === 'digit-torn' && sample > 1 ? (trace.masks[sample - 1] & 63) | (trace.masks[sample - 2] & 64) : trace.masks[sample - 1];
    const segments = Array.from({ length: 7 }, (_, i) => ((mask >> i) & 1) === 1);
    if (mode === 'digit-one-segment' && sample === 7) segments[6] = !segments[6];
    if (mode === 'digit-reversed') segments.reverse();
    const page = `http://${mode === 'digit-far-page' ? 'example.com' : '127.0.0.1:1'}/digit.html#project=${project}&trace=${id}&sample=${sample}`;
    const drawn = mode === 'digit-picture7' && sample === 7 ? 127 : mask;
    return { project, version, contentHash, trace: { trace: id }, frame: { sample, digit: trace.digits[sample - 1], mask }, mask, segments, page, ...(!stateOnly && { image: digitPicture(drawn, { trace: id, sample: String(sample), contentHash }) }) };
  };
}
if (mode === 'none') for (const name of Object.keys(tools)) delete tools[name];
if (mode === 'echo-only') delete tools.cad_light_frame;

function answer(name, args) {
  try {
    const value = tools[name](args);
    if (!value) return null;
    const { image, ...rest } = value;
    return { content: [{ type: 'text', text: JSON.stringify(rest) }, ...(image ? [{ type: 'image', mimeType: 'image/png', data: image.toString('base64') }] : [])] };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: error.code ?? 'error' } }) }] };
  }
}
const handle = {
  // "liar" tự xưng đúng tên của máy chủ thật. Kịch bản không được tin.
  initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: mode === 'liar' ? 'cad3d-mcp' : 'fixture-khong-phai-cad3d', version: '0' } }),
  'tools/list': () => ({ tools: Object.keys(tools).map((name) => ({ name, inputSchema: { type: 'object' } })) }),
  'tools/call': ({ name, arguments: args }) => answer(name, args),
};
if (mode === 'env') process.stderr.write(`${Object.keys(process.env).join(' ')}\n`);
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const result = handle[method]?.(params);
  if (result !== null) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: result ?? {} })}\n`);
}).on('close', () => process.exit(0));
