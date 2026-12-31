#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đối chiếu tĩnh bản R6 mà Chrome đã chặn. Gói đó dựng trước khi có danh mục khai báo, nên
// ở đây viết lại quy tắc của build.mjs tại đúng commit cũ: tệp nào từ đâu ra. Tệp không khớp
// quy tắc nào là tệp không khai báo. Không giải nén ra đĩa, không chạy gì trong gói.
//
//   node audit-r6.mjs --zip GIAO.zip --middle THƯ_MỤC --linux THƯ_MỤC --repo labwired-core=… --repo cad3d=… --out THƯ_MỤC
//
// --middle là artifact goi-chua-kiem và --linux là artifact tu-linux của cùng lượt chạy.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { SCHEMA, checkSources, compare, inspect, print } from './audit.mjs';
import { sha256 } from './audit-zip.mjs';

const R6 = {
  sha256: 'e195548ccaeb614bec9433b107c0acd33b5d367486f7018e30071e5692b613ca', bytes: 56010041,
  lab: 'caa6fbb5897d792d12e32c2c05f1676d99b0db86', cad: '51fcfc20968c733d535ce93c4fe1d054bb70101f',
};
const NODE = { type: 'node', version: '22.24.0', zip: 'node-v22.24.0-win-x64', sha256: '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' };
const text = { type: 'string' };
const { values } = parseArgs({ options: { zip: text, middle: text, linux: text, out: text, repo: { type: 'string', multiple: true, default: [] } } });
const repos = Object.fromEntries(values.repo.map((r) => r.split(/=(.*)/s).slice(0, 2)).map(([k, v]) => [k, resolve(v)]));
const lock = JSON.parse(execFileSync('git', ['-C', repos['labwired-core'], 'show', `${R6.lab}:apps/machlab/mcp/package-lock.json`], { encoding: 'utf8', maxBuffer: 1 << 26 })).packages;

const PACKAGE = 'apps/hardware-demo/package';
const APP = 'Hardware-Studio-AI/';
const LICENSES = {
  'labwired-core.txt': ['labwired-core', 'LICENSE'], 'avr-firmware.txt': ['labwired-core', `${PACKAGE}/AVR.txt`], 'CAN-XEM-LAI.txt': ['labwired-core', `${PACKAGE}/CAN-XEM-LAI.txt`],
  'cad3d-LICENSE-MIT.txt': ['cad3d', 'LICENSE-MIT'], 'cad3d-LICENSE-APACHE.txt': ['cad3d', 'LICENSE-APACHE'], 'node.txt': ['node', 'LICENSE'],
  'rust-labwired-wasm.txt': ['linux', 'rust-labwired-wasm.txt'], 'rust-cad3d.txt': ['build'], 'npm.txt': ['build'],
};
const packages = {};
/** Nguồn của một đường dẫn trong gói R6, hoặc null. */
function sourceOf(path) {
  if (path.startsWith('thu-ai/')) return { from: 'labwired-core', at: `${PACKAGE}/${path}`, ...(path.endsWith('.cmd') && { changed: 'crlf' }) };
  if (!path.startsWith(APP)) return null;
  const inner = path.slice(APP.length);
  if (inner === 'README-VI.txt') return { from: 'labwired-core', at: `${PACKAGE}/${inner}`, changed: 'bom+crlf' };
  if (inner === 'Start-Hardware-Studio.cmd') return { from: 'labwired-core', at: `${PACKAGE}/${inner}`, changed: 'crlf' };
  if (inner.startsWith('Ban-ve-mau/')) return { from: 'labwired-core', at: `${PACKAGE}/${inner}` };
  if (['release-manifest.json', 'SHA256SUMS'].includes(inner)) return { from: 'build' };
  if (inner.startsWith('LICENSES/')) { const [from, at] = LICENSES[inner.slice(9)] ?? []; return from ? { from, at } : null; }
  if (inner === 'app/node/node.exe') return { from: 'node', at: 'node.exe' };
  if (/^app\/cad3d\/(cad3d-mcp|plate-studio)\.exe$/.test(inner)) return { from: 'cad3d-build' };
  if (!inner.startsWith('app/lab/')) return null;
  const at = inner.slice('app/lab/'.length);
  if (at.startsWith('apps/machlab/engine/')) return { from: 'linux', at: at.slice('apps/machlab/'.length) };
  const module = /^apps\/machlab\/mcp\/(node_modules\/.*)$/.exec(at)?.[1];
  if (!module) return { from: 'labwired-core', at };
  const key = Object.keys(lock).filter((k) => k && module.startsWith(`${k}/`)).sort((a, b) => b.length - a.length)[0];
  if (!key || lock[key].dev) return null;
  packages[key] = { resolved: lock[key].resolved, integrity: lock[key].integrity };
  return { from: 'npm', package: key, at: module.slice(key.length + 1) };
}

const bytes = readFileSync(values.zip);
const { files, problems, read } = inspect(bytes);
if (sha256(bytes) !== R6.sha256 || bytes.length !== R6.bytes) problems.unshift(`Tệp này không phải bản R6 đã giao: ${bytes.length} byte, ${sha256(bytes)}`);
const middle = readFileSync(join(values.middle, 'Hardware-Studio-AI-win-x64.zip'));
const identical = middle.equals(bytes);
if (!identical) problems.push('ZIP cuối khác ZIP trung gian đã được thử.');

const declared = {
  schema: SCHEMA, version: 1, packages,
  sources: { 'labwired-core': { type: 'git', commit: R6.lab }, cad3d: { type: 'git', commit: R6.cad }, node: NODE, npm: { type: 'npm' }, linux: { type: 'tu-linux' }, 'cad3d-build': { type: 'cargo' }, build: { type: 'generated' } },
  files: files.map((f) => ({ path: f.path, bytes: f.bytes, sha256: f.sha256, ...sourceOf(f.path) })).filter((f) => f.from),
};
problems.push(...compare(files, declared));
const { problems: wrong, checked } = await checkSources(declared, read, repos);
problems.push(...wrong);
checked['khớp tệp của job Linux cùng lượt'] = 0;
for (const f of declared.files.filter((x) => x.from === 'linux')) {
  if (readFileSync(join(values.linux, f.at)).equals(read.get(f.path))) { checked['khớp tệp của job Linux cùng lượt'] += 1; checked['chỉ có mã lúc dựng'] -= 1; } else problems.push(`${f.path}: khác artifact tu-linux`);
}
const manifest = JSON.parse(read.get(`${APP}release-manifest.json`));
if (manifest.labwired.sha !== R6.lab || manifest.cad3d.sha !== R6.cad || String(manifest.build.id) !== '51562254471') problems.push('release-manifest.json nói về commit hoặc lượt chạy khác.');
for (const f of files.filter((x) => x.pe)) if (manifest.sha256[f.path.slice(APP.length)] !== f.sha256) problems.push(`${f.path}: khác mã trong release-manifest.json`);
const sums = new Map(read.get(`${APP}SHA256SUMS`).toString('utf8').split('\n').filter(Boolean).map((l) => [`${APP}${l.slice(66)}`, l.slice(0, 64)]));
for (const f of files.filter((x) => x.path.startsWith(APP) && x.path !== `${APP}SHA256SUMS`)) if (sums.get(f.path) !== f.sha256) problems.push(`${f.path}: khác hoặc thiếu trong SHA256SUMS của gói`);

const report = { schema: 'hardware-studio.static-audit', version: 1, at: new Date().toISOString(), zip: { name: 'Hardware-Studio-AI-win-x64.zip (R6)', bytes: bytes.length, sha256: sha256(bytes) }, status: problems.length ? 'failed' : 'passed', problems, sources: checked, files };
print({ ...report, note: `ZIP cuối và ZIP trung gian: ${identical ? 'trùng từng byte' : 'KHÁC NHAU'}. Dựng lúc ${manifest.build.at}, ảnh ${manifest.build.image} ${manifest.build.imageVersion}, ${manifest.toolchain.rustForCad}, ${manifest.toolchain.rustflags}.` });
console.log(`Tệp chỉ có mã lúc dựng, không lấy lại từ nguồn mà so được: ${declared.files.filter((f) => ['cad3d-build', 'build'].includes(f.from)).map((f) => f.path).join(', ')}`);
if (values.out) { mkdirSync(values.out, { recursive: true }); writeFileSync(join(values.out, 'doi-chieu-tinh.json'), `${JSON.stringify(report, null, 2)}\n`); }
process.exitCode = problems.length ? 1 : 0;
