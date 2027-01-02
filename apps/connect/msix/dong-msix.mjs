// SPDX-License-Identifier: MIT
// Đóng gói MSIX THỬ, chưa ký, để biết MakeAppx có nhận bố cục này không. Không cài, không ký, không nộp Store.
//
//   node dong-msix.mjs --da-cai THƯ_MỤC_ĐÃ_CÀI_TRONG_HỒ_SƠ_THỬ --out THƯ_MỤC_MỚI [--makeappx makeappx.exe]
//
// Chỉ lấy chương trình: bin, cong-cu, versions. Kho bản vẽ, biên nhận và nhật ký của hồ sơ thử không bao giờ vào gói.
// Mã thoát: 0 MakeAppx nhận; 1 MakeAppx từ chối; 3 không có MakeAppx (BLOCKED), khi đó vẫn để lại thư mục dàn sẵn.
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const PROGRAM = ['bin', 'cong-cu', 'versions'];

export function layout(installed, out) {
  const missing = PROGRAM.filter((d) => !existsSync(join(installed, d)));
  if (missing.length) throw new Error(`Không phải thư mục đã cài: thiếu ${missing.join(', ')}`);
  const versions = readdirSync(join(installed, 'versions'));
  if (versions.length !== 1) throw new Error('Hồ sơ thử phải có đúng một bản');
  const at = join(out, 'dan');
  mkdirSync(join(at, 'hinh'), { recursive: true });
  for (const d of PROGRAM) cpSync(join(installed, d), join(at, d), { recursive: true });
  copyFileSync(join(import.meta.dirname, '../hinh/icon.png'), join(at, 'hinh/icon.png'));
  const [, a, b, c] = /^(\d+)\.(\d+)\.(\d+)-/.exec(versions[0]) ?? [];
  if (a === undefined) throw new Error('Tên bản không mở đầu bằng số phiên bản');
  // Store giữ số thứ tư cho mình nên nó phải là 0, và không nhận số đầu bằng 0.
  const version = `${Number(a) + 1}.${b}.${c}.0`;
  writeFileSync(join(at, 'AppxManifest.xml'), readFileSync(join(import.meta.dirname, 'AppxManifest.xml'), 'utf8').replace('@VERSION@', version));
  return { at, version };
}

export function findMakeappx(env = process.env) {
  const kits = join(env['ProgramFiles(x86)'] ?? '', 'Windows Kits/10/bin');
  const found = existsSync(kits) ? readdirSync(kits).filter((n) => /^10\./.test(n)).sort().reverse().map((n) => join(kits, n, 'x64/makeappx.exe')).find((f) => existsSync(f)) : null;
  return found ?? null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = { type: 'string' };
  const { values: v } = parseArgs({ options: { 'da-cai': s, out: s, makeappx: s } });
  if (!v['da-cai'] || !v.out) throw new Error('Thiếu --da-cai hoặc --out');
  const out = resolve(v.out);
  const { at, version } = layout(resolve(v['da-cai']), out);
  const tool = v.makeappx ?? findMakeappx();
  const said = { schema: 'hardware-studio.msix-probe', version: 1, packageVersion: version, signed: false, installed: false };
  if (!tool) Object.assign(said, { status: 'BLOCKED', why: 'Máy này không có MakeAppx.exe của Windows SDK' });
  else {
    const r = spawnSync(tool, ['pack', '/d', at, '/p', join(out, 'QA-UNSIGNED.msix'), '/h', 'SHA256'], { encoding: 'utf8' });
    Object.assign(said, r.status === 0 ? { status: 'PACKED' } : { status: 'REFUSED', why: `${r.stdout}${r.stderr}`.replaceAll(out, '<ra>').trim().slice(-1500) });
  }
  writeFileSync(join(out, 'ket-qua-msix.json'), `${JSON.stringify(said, null, 2)}\n`);
  console.log(JSON.stringify(said));
  process.exitCode = { PACKED: 0, REFUSED: 1, BLOCKED: 3 }[said.status];
}
