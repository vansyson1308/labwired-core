#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Nối hai máy chủ MCP: Mạch Lab chạy firmware và đóng gói tín hiệu, CAD nhập vào.
//
//   node integration/two-servers.mjs --config cau-hinh.json [--report bao-cao.json]
//
// Kết quả: passed | skipped | failed. CAD chưa sẵn sàng là skipped, có lý do; không
// bao giờ tính là đạt. Không nằm trong CI bắt buộc.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const SAMPLES = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
const EXPECTED = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0];
const CONTRACT = 'hsa.light-trace';
const { values } = parseArgs({ options: { config: { type: 'string' }, report: { type: 'string' } } });
if (!values.config) {
  console.error('Dùng: node integration/two-servers.mjs --config cau-hinh.json [--report bao-cao.json]. Mẫu: integration/config.example.json');
  process.exit(2);
}

class Skip extends Error {}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = (condition, message) => { if (!condition) throw new Error(message); };
const clients = [];

async function connect(role, spec) {
  const client = new Client({ name: 'machlab-two-servers', version: '1' });
  clients.push(client);
  await client.connect(new StdioClientTransport({ command: spec.command, args: spec.args ?? [], env: { ...process.env, ...spec.env }, cwd: spec.cwd, stderr: 'inherit' }), { timeout: 30000 });
  report.servers[role] = client.getServerVersion();
  return client;
}

/** Kết quả có cấu trúc, hoặc JSON trong khối chữ đầu tiên. */
async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 });
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  if (result.isError) throw new Error(`${name}: ${text.slice(0, 500)}`);
  if (result.structuredContent) return result.structuredContent;
  try { return JSON.parse(text); } catch { return { text }; }
}

/** Tìm mọi giá trị của một trường, ở bất kỳ độ sâu nào. */
function* find(value, key) {
  if (value === null || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    if (k === key) yield v;
    yield* find(v, key);
  }
}

const fill = (value, vars) => {
  if (typeof value === 'string') return Object.hasOwn(vars, value) ? vars[value] : value;
  if (Array.isArray(value)) return value.map((v) => fill(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, vars)]));
  return value;
};

const report = {
  schema: 'machlab.two-servers-report', version: 1, status: 'failed', reason: null, servers: {}, steps: [],
  rerun: `node integration/two-servers.mjs --config ${values.config}${values.report ? ` --report ${values.report}` : ''}`,
};
const done = (step, detail) => { report.steps.push({ step, ...detail }); console.error(`  đạt  ${step}`); };
const work = mkdtempSync(join(tmpdir(), 'light-trace-'));

try {
  const config = JSON.parse(readFileSync(values.config, 'utf8'));
  check(config.mcpServers?.lab?.command, 'Cấu hình thiếu mcpServers.lab');

  const lab = await connect('lab', config.mcpServers.lab);
  const run = await call(lab, 'lab_run_light', { preset: 'bat40-tat60', samples: SAMPLES });
  check(same(run.outputs, EXPECTED) && same(run.changesAt, [6, 11]), `lab_run_light trả ${JSON.stringify(run.outputs)}`);
  done('lab_run_light', { outputs: run.outputs, changesAt: run.changesAt });
  const exported = await call(lab, 'lab_export_trace', { preset: 'bat40-tat60', samples: SAMPLES });
  check(exported.trace.source === 'labwired-wasm' && same(exported.trace.outputs, run.outputs), 'Tín hiệu xuất ra khác lần chạy');
  done('lab_export_trace', { sha256: exported.sha256, engineSha256: exported.trace.engineSha256 });

  const spec = config.mcpServers.cad;
  if (!spec?.command) throw new Skip('Cấu hình chưa có mcpServers.cad');
  let cad;
  try {
    cad = await connect('cad', spec);
  } catch (error) {
    throw new Skip(`Không mở được máy chủ CAD: ${error.message}`);
  }
  const names = [];
  let cursor;
  do {
    const page = await cad.listTools({ cursor });
    names.push(...page.tools.map((t) => t.name));
    cursor = page.nextCursor;
  } while (cursor);
  if (!names.includes('cad_capabilities')) throw new Skip('Máy chủ CAD chưa có cad_capabilities');
  if (!JSON.stringify(await call(cad, 'cad_capabilities', {})).includes(CONTRACT)) throw new Skip(`cad_capabilities chưa khai ${CONTRACT}`);
  const steps = config.cad?.steps;
  if (!steps?.length) throw new Skip(`CAD đã khai ${CONTRACT}. Điền cad.steps trong cấu hình; công cụ hiện có: ${names.join(', ')}`);
  const missing = steps.filter((s) => !names.includes(s.tool)).map((s) => s.tool);
  if (missing.length) throw new Skip(`Máy chủ CAD chưa có công cụ ${missing.join(', ')}`);

  const file = join(work, exported.fileName);
  writeFileSync(file, exported.text);
  const answers = [];
  for (const step of steps) {
    answers.push(await call(cad, step.tool, fill(step.arguments ?? {}, { $trace: exported.trace, $text: exported.text, $file: file })));
    done(step.tool, {});
  }
  const outputs = [...find(answers, 'outputs')];
  check(outputs.length, 'CAD đã nhận tệp nhưng không trả "outputs", nên không đối chiếu được. Thêm một bước đọc lại vào cad.steps.');
  for (const seen of outputs) check(same(seen, EXPECTED), `CAD phát lại khác firmware: ${JSON.stringify(seen)}`);
  const last = outputs.at(-1);
  const changes = last.flatMap((v, i) => (v === (i ? last[i - 1] : 0) ? [] : [i + 1]));
  check(last.length === 11 && same(changes, [6, 11]), 'CAD không đổi trạng thái ở mẫu 6 và 11');
  done('đối chiếu 11 đầu ra, mẫu 6 và 11', { outputs: last, changesAt: changes });
  report.status = 'passed';
} catch (error) {
  report.status = error instanceof Skip ? 'skipped' : 'failed';
  report.reason = error.message;
} finally {
  await Promise.allSettled(clients.map((c) => c.close()));
  rmSync(work, { recursive: true, force: true });
}

if (values.report) writeFileSync(resolve(values.report), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.status === 'failed' ? 1 : 0;
