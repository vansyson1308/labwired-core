// SPDX-License-Identifier: MIT
// Đóng một gói Windows đã dựng thành một tệp cài .exe:
//
//   node dung-exe.mjs --goi THƯ_MỤC_GÓI_WINDOWS --out THƯ_MỤC [--makensis ĐƯỜNG_DẪN] [--ky-exe CẤU_HÌNH_KÝ.json]
//
// --nhanh nén nhanh để thử chính bộ cài; tên tệp có chữ NHANH, không dùng để giao.
//
// Không đổi một byte của gói. Tên tệp mang chữ UNSIGNED khi chưa ký. --ky-exe ký chương trình gỡ rồi ký bộ cài, cùng
// cấu hình và cùng cách kiểm với hai tệp của CAD; xem ../phat-hanh/KY-SO.md. node.exe giữ chữ ký của OpenJS.
//
// makensis: trên Windows dùng bản NSIS di động chính thức, tải từ SourceForge của dự án và so SHA-256 trước khi mở.
// Trên hệ khác dùng lệnh makensis có sẵn, chỉ để thử.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readConfig, sign } from '../../hardware-demo/package/sign.mjs';
import { git, download } from '../../hardware-demo/personal/source.mjs';
import { embedded } from '../phat-hanh/chu-ky-pe.mjs';
import { inspectBundle } from '../phat-hanh/kiem-phat-hanh.mjs';
import { openZip } from '../phat-hanh/mo-zip.mjs';

export const NSIS = { version: '3.11', url: 'https://downloads.sourceforge.net/project/nsis/NSIS%203/3.11/nsis-3.11.zip', sha256: 'c7d27f780ddb6cffb4730138cd1591e841f4b7edb155856901cdf5f214394fa1' };
const REPO = resolve(import.meta.dirname, '../../..');
const { values: v } = parseArgs({ options: { goi: { type: 'string' }, out: { type: 'string' }, makensis: { type: 'string' }, 'ky-exe': { type: 'string' }, 'cho-dung': { type: 'string' }, nhanh: { type: 'boolean' }, nha: { type: 'string', default: 'vansyson1308' } } });
if (!v.goi || !v.out) throw new Error('Cần --goi và --out');
const [bundle, out] = [resolve(v.goi), resolve(v.out)];
const phat = JSON.parse(readFileSync(join(bundle, 'phat-hanh.json'), 'utf8'));
if (phat.platform !== 'win32-x64') throw new Error(`Gói này cho ${phat.platform}; chỉ đóng .exe từ gói win32-x64`);
const r = inspectBundle(bundle);
if (r.wrong.length) throw new Error(`Gói không còn nguyên: ${r.wrong.slice(0, 3).join('; ')}`);
const config = v['ky-exe'] ? readConfig(resolve(v['ky-exe'])) : null;
// Bộ cài ký mà ruột chưa ký thì người dùng tin nhầm: dừng.
const OURS = /(cad3d-mcp|plate-studio|hardware-ai-studio-mcp)\.exe$/;
if (config && phat.programs.some((p) => OURS.test(p.path) && p.authenticode !== 'có chữ ký nhúng')) throw new Error('Chương trình trong gói chưa ký. Dựng gói bằng dung.mjs --ky-exe trước.');

async function makensis() {
  if (v.makensis) return resolve(v.makensis);
  if (process.platform !== 'win32') return 'makensis';
  const home = resolve(v['cho-dung'] ?? join(out, 'cho-dung'));
  const to = join(home, `nsis-${NSIS.version}`);
  const zip = `${to}.zip`;
  mkdirSync(home, { recursive: true });
  await download(NSIS.url, zip, NSIS.sha256);
  const exe = join(to, `nsis-${NSIS.version}`, 'makensis.exe');
  if (!existsSync(exe)) { rmSync(to, { recursive: true, force: true }); openZip(zip, to, NSIS.sha256); }
  return exe;
}

mkdirSync(out, { recursive: true });
const name = `Hardware-AI-Studio-Setup-${phat.build}${v.nhanh ? '-NHANH' : ''}${config ? '' : '-UNSIGNED'}.exe`;
const file = join(out, name);
const nsis = await makensis();
const define = { RA: file, GOI: bundle, HINH: join(import.meta.dirname, '../hinh/icon.ico'), BEN: join(import.meta.dirname, '../hinh/ben.bmp'), SO: phat.appVersion, BAN: phat.build, KENH: phat.channel, NHA: v.nha, ...(v.nhanh && { NHANH: 1 }) };
const dash = process.platform === 'win32' ? '/' : '-';
const version = execFileSync(nsis, [`${dash}VERSION`], { encoding: 'utf8' }).trim();
// Giờ của commit, để dựng lại cùng nguồn thì tệp gỡ và phần đầu không khác vì đồng hồ.
const env = { ...process.env, ...(process.platform !== 'win32' && { LC_ALL: 'C.UTF-8' }), SOURCE_DATE_EPOCH: git(REPO, 'show', '-s', '--format=%ct', phat.installer.sha) };
const uninstaller = config ? [`${dash}DKY="${process.execPath}" "${join(import.meta.dirname, 'ky-go.mjs')}" "${resolve(v['ky-exe'])}"`] : [];
execFileSync(nsis, [`${dash}V2`, `${dash}WX`, `${dash}INPUTCHARSET`, 'UTF8', ...Object.entries(define).map(([k, x]) => `${dash}D${k}=${x}`), ...uninstaller, join(import.meta.dirname, 'bo-cai.nsi')], { env, stdio: ['ignore', 'inherit', 'inherit'] });
if (config) sign([file], config);
const bytes = readFileSync(file);
const made = {
  schema: 'hardware-studio.setup-exe', version: 1, build: phat.build, channel: phat.channel, name: basename(file), bytes: statSync(file).size,
  sha256: createHash('sha256').update(bytes).digest('hex'), authenticode: embedded(bytes), nsis: version, builtOn: process.platform,
  recipe: { sha: phat.installer.sha, dirty: Boolean(phat.installer.dirty || git(REPO, 'status', '--porcelain', '--', 'apps')) || git(REPO, 'rev-parse', 'HEAD') !== phat.installer.sha }, bundle: { sums: createHash('sha256').update(readFileSync(join(bundle, 'SHA256SUMS'))).digest('hex') },
};
writeFileSync(join(out, 'bo-cai-exe.json'), `${JSON.stringify(made, null, 2)}\n`);
console.log(JSON.stringify(made, null, 2));
