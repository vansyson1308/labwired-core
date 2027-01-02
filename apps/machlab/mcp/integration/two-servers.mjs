#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Chạy hai máy chủ MCP thật trong cùng một lần: Mạch Lab chạy firmware và đóng gói
// tín hiệu, CAD3D nhập rồi phát lại từng mẫu trên LightDock.
//
//   node integration/two-servers.mjs --config cau-hinh.json [--out thu-muc]
//   node integration/two-servers.mjs --cad-checkout duong/dan/cad3d --require-real
//   node integration/two-servers.mjs --config cau-hinh.json --explore
//   --flow digit: chữ số bảy đoạn MORPH ONE thay cho đèn
//
// status:
//   passed    luồng đúng VÀ đủ bằng chứng hai bên là bản thật
//   unproven  luồng đúng nhưng thiếu bằng chứng, ví dụ máy chủ giả
//   skipped   chưa chạy được vì thiếu CAD
//   failed    có gì đó sai
// --require-real: mọi thứ khác passed đều thoát mã 1. Không nằm trong CI bắt buộc.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { SERVER, buildCad, labEvidence, missingEvidence } from './evidence.mjs';
import * as digit from './digit-flow.mjs';
import * as light from './light-flow.mjs';
import { Session } from './session.mjs';

const text = { type: 'string' };
const flag = { type: 'boolean', default: false };
const { values } = parseArgs({ options: { config: text, 'cad-checkout': text, out: text, timeout: { ...text, default: '120' }, 'require-real': flag, explore: flag, flow: { ...text, default: 'light' } } });
const flow = { light, digit }[values.flow];
const CONTRACTS = resolve(import.meta.dirname, '../../tests/contracts');
/** Bộ tệp trái hợp đồng của mỗi luồng: bản sao từ CAD3D, rồi của riêng Mạch Lab. */
const CONTRACT = {
  light: { name: 'light-trace-v1', cad: 'apps/lightdock/tests/contracts/light-trace-v1', own: 'rejected-text.json' },
  digit: { name: 'segment-trace-v1', cad: 'apps/morph-one/tests/contracts/segment-trace-v1', own: 'rejected.json' },
}[values.flow];

class Skip extends Error {}
const usage = (message) => { console.error(`${message}\nMẫu cấu hình: integration/config.example.json`); process.exit(2); };
if (!values.config && !values['cad-checkout']) usage('Cần --config hoặc --cad-checkout.');
if (!flow) usage('--flow: light hoặc digit.');
const timeoutMs = Number(values.timeout) * 1000;
if (!(timeoutMs > 0)) usage('--timeout: cần số giây lớn hơn 0.');

let config;
try {
  config = values.config ? JSON.parse(readFileSync(values.config, 'utf8')) : {};
} catch (error) {
  usage(`Không đọc được cấu hình: ${error.message}`);
}
const servers = config.mcpServers ?? {};
for (const [role, spec] of Object.entries(servers)) if (spec.env) usage(`mcpServers.${role}.env: không hỗ trợ. Tiến trình con chỉ nhận biến hệ thống cần thiết.`);
if (config.cad?.steps) usage('cad.steps là cấu hình cũ. Bỏ đi: luồng LightDock giờ có sẵn trong kịch bản.');
const checkout = values['cad-checkout'] ?? config.cadCheckout;

const out = resolve(values.out ?? 'out/hai-mcp');
mkdirSync(out, { recursive: true });
const logFile = join(out, 'log.txt');
writeFileSync(logFile, '');
const log = (line) => { appendFileSync(logFile, `${line}\n`); console.error(line); };
const checksums = {};
const save = (name, data) => { writeFileSync(join(out, name), data); checksums[name] = light.sha256(data); };

const report = {
  schema: 'machlab.two-servers-report', version: 2, flow: values.flow, status: 'failed', reason: null, missingEvidence: [],
  startedAt: new Date().toISOString(), platform: `${process.platform}-${process.arch}`, node: process.version,
  scope: 'Mô phỏng firmware và khung hình CAD. Không phải bo thật, không phải vỏ đã gia công.',
  lab: null, cad: null, steps: [], result: null, files: checksums,
  rerun: `node integration/two-servers.mjs ${process.argv.slice(2).map((a) => (/^[\w./:\\=-]+$/.test(a) ? a : JSON.stringify(a))).join(' ')}`,
};
const step = (name, detail = {}) => { report.steps.push({ step: name, ...detail }); log(`  đạt  ${name}`); };

const work = mkdtempSync(join(tmpdir(), 'hai-mcp-'));
const sessions = [];
const cancel = new AbortController();
const stop = () => { cancel.abort(); for (const s of sessions) s.close(); };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

async function open(role, spec, tools) {
  const session = new Session(role, spec, { log: join(out, `${role}.stderr.txt`), timeoutMs });
  sessions.push(session);
  const server = await session.open();
  report[role] = { ...report[role], server };
  const missing = tools.filter((t) => !session.tools.includes(t));
  return { session, missing };
}

/** Bản sao hợp đồng trong repo này phải giống từng byte bản của checkout CAD. */
function badFiles() {
  const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const ours = join(CONTRACTS, CONTRACT.name);
  if (checkout) {
    for (const name of ['rejected.json', 'schema.json']) {
      if (read(join(ours, 'cad3d', name)) !== read(join(checkout, CONTRACT.cad, name))) throw new Error(`Bản sao ${name} khác hợp đồng trong checkout CAD3D`);
    }
  }
  return ['cad3d/rejected.json', CONTRACT.own].flatMap((name) => JSON.parse(read(join(ours, name))));
}

const evidence = {};
const labSpec = servers.lab ?? { command: process.execPath, args: [SERVER] };
let cadSpec = servers.cad;
try {
  evidence.lab = await labEvidence();
  const { firmware: _, ...shown } = evidence.lab;
  report.lab = shown;
  if (checkout) {
    if (!existsSync(join(checkout, 'apps/cad3d-mcp/Cargo.toml'))) throw new Skip(`Checkout CAD3D không có apps/cad3d-mcp: ${checkout}`);
    log('Dựng cad3d-mcp và plate-studio bằng cargo…');
    const built = await buildCad(checkout, { log: (t) => appendFileSync(logFile, t), signal: cancel.signal });
    evidence.cad = { ...built.evidence, command: built.command };
    report.cad = built.evidence;
    cadSpec ??= { command: built.command };
  }
  const lab = await open('lab', labSpec, flow.LAB_TOOLS);
  if (lab.missing.length) throw new Error(`Mạch Lab thiếu công cụ ${lab.missing.join(', ')}`);

  if (!cadSpec?.command) throw new Skip('Chưa có CAD3D: thêm cadCheckout hoặc mcpServers.cad');
  let cad;
  try {
    cad = await open('cad', { ...cadSpec, args: [...(cadSpec.args ?? []), '--data-dir', join(work, 'cad')] }, flow.CAD_TOOLS);
  } catch (error) {
    throw new Skip(`Không mở được máy chủ CAD: ${error.message}`);
  }
  if (values.explore) {
    report.cad.tools = cad.session.tools;
    if (cad.session.tools.includes('cad_capabilities')) {
      const { images: _images, ...capabilities } = await cad.session.call('cad_capabilities');
      report.cad.capabilities = capabilities;
    }
    throw new Skip('Chế độ khám phá: chỉ liệt kê công cụ, không đối chiếu gì');
  }
  if (cad.missing.includes('cad_capabilities') || cad.missing.length > 1) throw new Skip(`Máy chủ CAD thiếu ${cad.missing.join(', ')}`);
  if (cad.missing.length) throw new Error(`Máy chủ CAD thiếu ${cad.missing.join(', ')}, không đọc được đèn`);

  report.result = await flow.run({ lab: lab.session, cad: cad.session, save, step }, badFiles());
  report.missingEvidence = missingEvidence({ ...evidence, labSpec, cadSpec, flow: report.result });
  report.status = report.missingEvidence.length ? 'unproven' : 'passed';
  report.reason = report.missingEvidence.length ? `Luồng đúng, nhưng chưa phải bằng chứng thật: ${report.missingEvidence.join('; ')}` : null;
} catch (error) {
  report.status = error instanceof Skip ? 'skipped' : 'failed';
  report.reason = error.message;
} finally {
  await Promise.allSettled(sessions.map((s) => s.close()));
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

for (const [role, s] of Object.entries({ lab: report.lab, cad: report.cad })) if (s?.commit) log(`${role}  ${s.commit}${s.clean ? '' : ' (có tệp chưa commit)'}`);
log(`${report.status}${report.reason ? `: ${report.reason}` : ''}`);
writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(out, 'SHA256SUMS'), Object.entries(checksums).map(([name, sha]) => `${sha}  ${name}\n`).join(''));
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.status === 'failed' || (values['require-real'] && report.status !== 'passed') ? 1 : 0;
