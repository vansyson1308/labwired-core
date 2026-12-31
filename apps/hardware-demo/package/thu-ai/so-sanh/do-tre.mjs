#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Cầu đo nằm giữa client AI và một máy chủ MCP của Hardware Studio AI. Client chạy tệp này
// thay cho máy chủ; mọi byte được chuyển nguyên hai chiều.
//
//   node do-tre.mjs <luot.json> cad|lab
//
// Ghi mỗi lời gọi công cụ một dòng vào nhat-ky.jsonl của lượt. Thời gian đo ở phía máy chủ
// bằng đồng hồ đơn điệu, từ lúc đưa yêu cầu vào máy chủ tới lúc nhận đủ câu trả lời; không
// có thời gian của AI hay mạng. Chỉ ghi tên công cụ, mã lỗi, ID, mã băm và các số ở FACTS:
// không ghi hội thoại, ảnh, tên, đường dẫn hay tham số nào khác.
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FIGURES, readJson } from './chung.mjs';

const now = () => performance.timeOrigin + performance.now();
const text = (pattern) => (v) => (typeof v === 'string' && pattern.test(v) ? v : undefined);
const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const numbers = (v) => (Array.isArray(v) && v.length <= 24 && v.every((n) => Number.isInteger(n)) ? v : undefined);
const ID = text(/^[\w.-]{1,40}$/);
const HASH = text(/^[0-9a-f]{64}$/);
const kept = (pairs) => { const o = Object.fromEntries(Object.entries(pairs).filter(([, v]) => v !== undefined)); return Object.keys(o).length ? o : undefined; };

/** Phần được giữ của tham số. */
export const asked = (a = {}) => kept({
  project: ID(a.project), proposal: ID(a.proposal), revision: ID(a.revision), from: ID(a.from), to: ID(a.to), version: number(a.version), contentHash: HASH(a.contentHash), sha256: HASH(a.sha256), sample: number(a.sample), digits: numbers(a.digits),
  set: a.set && typeof a.set === 'object' ? kept(Object.fromEntries(FIGURES.map((k) => [k, number(a.set[k])]))) ?? {} : undefined,
});
/** Phần được giữ của câu trả lời. */
export const answered = (r = {}) => kept({
  project: ID(r.project), proposal: ID(r.proposal), revision: ID(r.revision), version: number(r.version), contentHash: HASH(r.contentHash), sha256: HASH(r.artifact?.sha256 ?? r.sha256),
  mask: number(r.mask), masks: numbers(r.trace?.masks), match: r.status === 'match' || r.status === 'mismatch' ? r.status : undefined, firstMismatch: number(r.firstMismatch),
  defaulted: Array.isArray(r.startingValues) ? r.startingValues.map((s) => (typeof s === 'string' ? s : s?.path)).filter((s) => FIGURES.includes(s)) : undefined,
  crossed: Array.isArray(r.evaluation?.findings) ? r.evaluation.findings.filter((f) => f?.code === 'G_HOLES_CROSS').map((f) => (f.holes ?? []).map(ID).filter(Boolean)) : undefined,
});

/** Cắt luồng byte thành từng dòng JSON. */
function lines(onMessage) {
  let parts = [];
  return (chunk, when) => {
    for (let from = 0; ;) {
      const cut = chunk.indexOf(10, from);
      if (cut < 0) { if (from < chunk.length) parts.push(chunk.subarray(from)); return; }
      parts.push(chunk.subarray(from, cut));
      const whole = parts.length === 1 ? parts[0] : Buffer.concat(parts);
      parts = [];
      from = cut + 1;
      if (whole.length) try { onMessage(JSON.parse(whole.toString('utf8')), when); } catch { /* không phải JSON-RPC: vẫn được chuyển nguyên */ }
    }
  };
}

function bridge(file, part) {
  const run = readJson(file);
  const log = join(dirname(file), 'nhat-ky.jsonl');
  const session = `${part}-${process.pid}-${Math.round(performance.timeOrigin)}`;
  const note = (row) => { try { appendFileSync(log, `${JSON.stringify({ may: part, phien: session, ...row })}\n`); } catch (error) { console.error(`do-tre: không ghi được nhật ký: ${error.code}`); } };
  const { command, args } = run.servers[part];
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const open = new Map();

  // Client MCP đời mới không gửi initialize mà kèm tên trong _meta của mọi yêu cầu.
  let known = false;
  const hearClient = lines((m, when) => {
    const info = m.params?.clientInfo ?? m.params?._meta?.['io.modelcontextprotocol/clientInfo'];
    if (info && !known) {
      known = true;
      note({ mo: when, client: { name: String(info.name ?? '').slice(0, 60), version: String(info.version ?? '').slice(0, 40) } });
    }
    if (m.method === 'tools/call' && m.id !== undefined) open.set(m.id, { bat: when, tool: ID(m.params?.name) ?? '?', hoi: asked(m.params?.arguments) });
  });
  const hearServer = lines((m, when) => {
    const call = m.id !== undefined && !m.method && open.get(m.id);
    if (!call) return;
    open.delete(m.id);
    let value = m.result?.structuredContent;
    if (!value) try { value = JSON.parse(m.result?.content?.find((c) => c.type === 'text')?.text ?? ''); } catch { value = undefined; }
    const bad = m.error ? `rpc${m.error.code}` : m.result?.isError ? ID(value?.error?.code) ?? 'loi' : undefined;
    note({ ...call, het: when, ok: !bad, ...(bad ? { ma: bad } : { dap: answered(value) }) });
  });

  process.stdin.on('data', (chunk) => { const t = now(); child.stdin.write(chunk); hearClient(chunk, t); });
  process.stdin.on('end', () => child.stdin.end());
  child.stdin.on('error', () => {});
  child.stdout.on('data', (chunk) => { const t = now(); process.stdout.write(chunk); hearServer(chunk, t); });
  process.stdout.on('error', () => child.kill());
  child.on('error', (error) => { console.error(`do-tre: không mở được máy chủ ${part}: ${error.code}`); process.exitCode = 1; process.stdin.destroy(); });
  child.on('close', (code) => {
    for (const call of open.values()) note({ ...call, het: now(), ok: false, ma: 'khong-tra-loi' });
    note({ dong: now() });
    process.exitCode ||= code ?? 1;
    process.stdin.destroy();
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill());
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, part] = process.argv.slice(2);
  if (!file || !['cad', 'lab'].includes(part)) { console.error('Cần: do-tre.mjs <luot.json> cad|lab'); process.exit(2); }
  bridge(resolve(file), part);
}
