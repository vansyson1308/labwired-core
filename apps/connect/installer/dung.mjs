// SPDX-License-Identifier: MIT
// Công thức dựng gói cài và tiện ích, dành cho người phát hành. Khách hàng không chạy tệp này.
//
//   node dung.mjs --out THƯ_MỤC_MỚI [--cho-dung THƯ_MỤC] [--key KHÓA_ED25519.pem] [--lab SHA]
//
// Dựng từ đúng hai commit trong ../release.json, trên hệ điều hành đang chạy: Windows ra gói win32-x64,
// Linux ra gói linux-x64 chỉ để thử. Không nhận nhánh, không lấy artifact dựng sẵn từ đâu khác.
// --lab chỉ để thử một commit chưa ghim; bản mô tả khi đó mang mã bản khác và ghi rõ là không phải bản đã ghim.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO, build, git } from '../../hardware-demo/personal/source.mjs';
import { zipFolder } from './zip.mjs';

const { values: v } = parseArgs({ options: { out: { type: 'string' }, 'cho-dung': { type: 'string' }, key: { type: 'string' }, lab: { type: 'string' } } });
if (!v.out) throw new Error('Thiếu --out');
const out = resolve(v.out);
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
if (process.versions.node !== '22.24.0') throw new Error(`Cần Node 22.24.0 để dựng giống nhau, đang là ${process.versions.node}`);
const release = JSON.parse(readFileSync(join(import.meta.dirname, '../release.json'), 'utf8'));
const lab = v.lab ?? release.lab.sha;
if (!/^[0-9a-f]{40}$/.test(lab)) throw new Error('--lab phải đủ 40 ký tự');
const cad = git(REPO, 'show', `${lab}:apps/hardware-demo/package/cad-sha.txt`);
if (cad !== release.cad.sha) throw new Error(`Commit Lab ghim CAD ${cad}, bản phát hành ghim ${release.cad.sha}`);

mkdirSync(out, { recursive: true });
const home = resolve(v['cho-dung'] ?? join(out, 'cho-dung'));
mkdirSync(home, { recursive: true });
const log = join(home, 'nhat-ky.txt');
const times = {};
const stage = async (name, work) => { const at = Date.now(); console.log(`${name} ...`); const r = await work(); times[name] = Math.round((Date.now() - at) / 100) / 10; return r; };

const made = await build({ home, lab, cad, stage, log, personal: false });
const run = (file, ...args) => execFileSync(process.execPath, [join(import.meta.dirname, file), ...args], { encoding: 'utf8', maxBuffer: 1 << 24 }).trim().split('\n').at(-1);
const folder = await stage('Đóng bộ cài', () => run('dong-goi.mjs', '--app', made.root, '--out', out, ...(v.key ? ['--key', resolve(v.key)] : [])));
await stage('Đóng tiện ích Claude Desktop', () => run('../mcpb/dong-goi.mjs', out));
const zip = `${folder}.zip`;
await stage('Nén', () => zipFolder(folder, zip, { under: basename(folder) }));
made.clean();

const of = (path) => ({ name: basename(path), bytes: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') });
const inside = JSON.parse(readFileSync(join(folder, 'phat-hanh.json'), 'utf8'));
const pinned = lab === release.lab.sha;
const said = {
  schema: 'hardware-studio.built', version: 1, id: inside.id, pinned, channel: inside.channel, platform: inside.platform, lab, cad,
  recipe: { sha: git(REPO, 'rev-parse', 'HEAD'), dirty: Boolean(git(REPO, 'status', '--porcelain', '--', 'apps')) },
  installer: { ...of(zip), signed: Boolean(v.key) }, extension: of(join(out, 'Hardware-AI-Studio.mcpb')), seconds: times,
  note: `${pinned ? 'Đúng cặp đã ghim.' : 'Commit Lab chưa ghim, chỉ để thử.'} Byte có thể khác khi dựng ở máy khác; so theo SHA-256 của chính lần dựng này.`,
};
writeFileSync(join(out, 'da-dung.json'), `${JSON.stringify(said, null, 2)}\n`);
console.log(JSON.stringify(said, null, 2));
