// SPDX-License-Identifier: MIT
// Hỏi SignTool từng tệp .exe trong một thư mục: gói đã giải nén, chỗ để tệp cài, hoặc bản đã cài. Không ký, không sửa gì,
// không thêm gốc tin cậy. Chuỗi chứng thư do `signtool verify /pa` xét; ở đây chỉ nhận khi chính người ký, không phải bên
// cấp chứng thư hay bên đóng dấu giờ, mang đúng tên nhà phát hành.
//
//   node kiem-chu-ky.mjs THƯ_MỤC [--signtool "C:\…\signtool.exe"] [--nha-phat-hanh "CN=…"] [--ra TỆP.json]
//
// Mã thoát: 0 mọi tệp đạt; 1 có chữ ký hỏng, sai người ký hoặc thiếu dấu thời gian; 3 SIGNING_BLOCKED: chưa ký, hoặc không phải Windows.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { embedded } from './chu-ky-pe.mjs';
import { sha256 } from './mo-zip.mjs';

/** Tệp nào do ai ký. node.exe giữ chữ ký của OpenJS Foundation và không bao giờ bị ký đè. */
const OURS = /^(cad3d-mcp|plate-studio|hardware-ai-studio-mcp|Hardware-AI-Studio-Setup-[\w.-]+|go-cai-dat)\.exe$/;
const NODE = /OpenJS Foundation/;

export function findSigntool(env = process.env) {
  const kits = join(env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Windows Kits\\10\\bin');
  if (!existsSync(kits)) return null;
  return readdirSync(kits).filter((v) => /^10\./.test(v)).sort().reverse().map((v) => join(kits, v, 'x64/signtool.exe')).find((f) => existsSync(f)) ?? null;
}
const ask = (signtool, path) => { const r = spawnSync(signtool, ['verify', '/pa', '/v', '/all', path], { encoding: 'utf8', windowsHide: true }); return { code: r.status, said: r.stdout + r.stderr }; };
/** Đọc đầu ra của signtool verify /pa /v. Trong mỗi chuỗi, chứng thư gốc đứng đầu và người ký đứng cuối. */
export function readVerify({ code, said }) {
  const chains = [...said.matchAll(/Signing Certificate Chain:([\s\S]*?)(?=The signature is timestamped|File is not timestamped|Timestamp Verified by|Signature Index|Successfully verified|SignTool Error|$)/g)].map((m) => [...m[1].matchAll(/^\s*Issued to: (.+?)\s*$/gm)].map((x) => x[1])).filter((c) => c.length);
  return { valid: code === 0, signers: [...new Set(chains.map((c) => c.at(-1)))], roots: [...new Set(chains.map((c) => c[0]))], timestamped: chains.length > 0 && (said.match(/The signature is timestamped/gi) ?? []).length >= chains.length };
}

export function judge(files, { verify, publisher }) {
  return files.map(({ name, bytes, path }) => {
    const row = { name, sha256: sha256(bytes), embedded: embedded(bytes) };
    if (row.embedded === 'không có') return { ...row, status: OURS.test(name) ? 'SIGNING_BLOCKED' : 'FAIL', why: OURS.test(name) ? 'Chưa ký: chưa có danh tính nhà phát hành' : 'Tệp của bên thứ ba mất chữ ký gốc' };
    const seen = readVerify(verify(path));
    const who = OURS.test(name) ? publisher && seen.signers.length > 0 && seen.signers.every((x) => x === publisher) : name === 'node.exe' && seen.signers.some((s) => NODE.test(s));
    const why = !seen.valid ? 'SignTool không chấp nhận chữ ký' : !seen.timestamped ? 'Không có dấu thời gian' : !who ? `Người ký không phải bên được chờ: ${seen.signers.join(', ')}` : null;
    return { ...row, ...seen, status: why ? 'FAIL' : 'PASS', ...(why && { why }) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v, positionals: [goi] } = parseArgs({ allowPositionals: true, options: { signtool: { type: 'string' }, 'nha-phat-hanh': { type: 'string' }, ra: { type: 'string' } } });
  const root = resolve(goi);
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(exe|dll|node)$/i.test(f.name)).map((f) => ({ name: f.name, path: join(f.parentPath, f.name), bytes: readFileSync(join(f.parentPath, f.name)) }));
  const signtool = process.platform === 'win32' ? v.signtool ?? findSigntool() : null;
  const rows = signtool && files.length ? judge(files, { verify: (path) => ask(signtool, path), publisher: v['nha-phat-hanh'] }) : [];
  const status = !rows.length ? 'SIGNING_BLOCKED' : rows.some((r) => r.status === 'FAIL') ? 'FAIL' : rows.some((r) => r.status === 'SIGNING_BLOCKED') ? 'SIGNING_BLOCKED' : 'PASS';
  const why = !rows.length ? (process.platform !== 'win32' ? 'Chỉ Windows mới kiểm được Authenticode' : !signtool ? 'Không thấy signtool.exe; cài Windows SDK rồi đưa --signtool' : 'Gói không có tệp .exe nào') : null;
  for (const r of rows) console.log(`${r.status.padEnd(16)} ${r.name}  ${r.why ?? r.signers.join(', ')}`);
  if (why) console.log(why);
  if (v.ra) writeFileSync(resolve(v.ra), `${JSON.stringify({ schema: 'hardware-studio.signature-check', version: 1, at: new Date().toISOString(), status, why, rows }, null, 2)}\n`);
  console.log(status);
  process.exitCode = { PASS: 0, FAIL: 1, SIGNING_BLOCKED: 3 }[status];
}
