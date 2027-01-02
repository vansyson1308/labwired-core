// SPDX-License-Identifier: MIT
// Công thức dựng gói cài và tiện ích, dành cho người phát hành. Khách hàng không chạy tệp này.
//
//   node dung.mjs --out THƯ_MỤC_MỚI [--cho-dung THƯ_MỤC] [--key KHÓA_ED25519.pem] [--ky-exe CẤU_HÌNH_KÝ.json] [--lab SHA] [--cad-tu CLONE_CAD3D]
//
// Dựng từ đúng hai commit trong ../release.json, trên hệ điều hành đang chạy: Windows ra gói win32-x64,
// Linux ra gói linux-x64 chỉ để thử. Không nhận nhánh, không lấy artifact dựng sẵn từ đâu khác.
// --cad-tu lấy đúng commit CAD đã ghim từ một clone ở máy này (ví dụ mở từ git bundle của CAD) khi GitHub chưa có commit đó.
// Gói khi đó ghi cad.public = false, và không trang nào được đưa lệnh clone cho commit mà người ngoài không lấy được.
// --ky-exe ký Authenticode hai tệp .exe của CAD trước khi tính mã băm, xem ../phat-hanh/KY-SO.md.
// --lab chỉ để thử một commit chưa ghim; bản mô tả khi đó mang mã bản khác và ghi rõ là không phải bản đã ghim.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cadRust } from '../../hardware-demo/package/rust-flags.mjs';
import { REPO, build, git, long, rust } from '../../hardware-demo/personal/source.mjs';
import { readConfig, sign } from '../../hardware-demo/package/sign.mjs';
import { zipFolder } from './zip.mjs';

const { values: v } = parseArgs({ options: { out: { type: 'string' }, 'cho-dung': { type: 'string' }, key: { type: 'string' }, lab: { type: 'string' }, 'cad-tu': { type: 'string' }, 'ky-exe': { type: 'string' } } });
if (!v.out) throw new Error('Thiếu --out');
const out = resolve(v.out);
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
if (process.versions.node !== '22.24.0') throw new Error(`Cần Node 22.24.0 để dựng giống nhau, đang là ${process.versions.node}`);
const release = JSON.parse(readFileSync(join(import.meta.dirname, '../release.json'), 'utf8'));
const lab = v.lab ?? release.lab.sha;
if (!/^[0-9a-f]{40}$/.test(lab)) throw new Error('--lab phải đủ 40 ký tự');
const cad = git(REPO, 'show', `${lab}:apps/hardware-demo/package/cad-sha.txt`);
// Dựng một commit Lab khác, như bản trước để thử nâng cấp, thì lấy đúng commit CAD mà commit đó ghim.
if (lab === release.lab.sha && cad !== release.cad.sha) throw new Error(`Commit Lab ghim CAD ${cad}, bản phát hành ghim ${release.cad.sha}`);

mkdirSync(out, { recursive: true });
const home = resolve(v['cho-dung'] ?? join(out, 'cho-dung'));
mkdirSync(home, { recursive: true });
const log = join(home, 'nhat-ky.txt');
const times = {};
const stage = async (name, work) => { const at = Date.now(); console.log(`${name} ...`); const r = await work(); times[name] = Math.round((Date.now() - at) / 100) / 10; return r; };

const made = await build({ home, lab, cad, stage, log, personal: false, cadFrom: v['cad-tu'] && resolve(v['cad-tu']), signing: v['ky-exe'] && resolve(v['ky-exe']) });
const run = (file, ...args) => execFileSync(process.execPath, [join(import.meta.dirname, file), ...args], { encoding: 'utf8', maxBuffer: 1 << 24 }).trim().split('\n').at(-1);
// Lệnh gốc cho plugin: mã Rust ở ../native, không thư viện ngoài, dịch bằng đúng bộ Rust mà CAD ghim. Ký cùng lúc với hai tệp của CAD.
const launcher = await stage('Dịch lệnh mở cửa nối', async () => {
  const native = join(import.meta.dirname, '../native');
  const channel = made.channel;
  const { env } = await rust(home, channel, log);
  // Chỗ dịch mang mã của nguồn. Dùng chung một chỗ cho hai bản nguồn thì cargo, vốn so theo giờ tệp, trả lại lệnh của bản kia.
  const source = createHash('sha256');
  for (const f of readdirSync(native, { recursive: true }).map((x) => x.replaceAll('\\', '/')).filter((x) => /^(Cargo\.(toml|lock)|build\.rs|src\/.+)$/.test(x) && statSync(join(native, x)).isFile()).sort()) source.update(`${f}\0`).update(readFileSync(join(native, f)));
  const target = join(home, `target-native-${source.digest('hex').slice(0, 16)}`);
  const how = cadRust(native, { ...env, RUSTUP_TOOLCHAIN: env.RUSTUP_TOOLCHAIN ?? channel, CARGO_TARGET_DIR: target });
  await long('cargo', ['build', '--release', '--locked', '--manifest-path', join(native, 'Cargo.toml')], { env: how.env, log });
  const file = join(target, 'release', `hardware-ai-studio-mcp${process.platform === 'win32' ? '.exe' : ''}`);
  if (v['ky-exe']) sign([file], readConfig(resolve(v['ky-exe'])));
  return file;
});
const folder = await stage('Đóng bộ cài', () => run('dong-goi.mjs', '--app', made.root, '--lenh', launcher, '--out', out, ...(v.key ? ['--key', resolve(v.key)] : []), ...(v['cad-tu'] ? ['--cad-chua-cong-khai'] : [])));
await stage('Đóng tiện ích Claude Desktop', () => run('../mcpb/dong-goi.mjs', out));
const zip = `${folder}.zip`;
await stage('Nén', () => zipFolder(folder, zip, { under: basename(folder) }));
made.clean();

const of = (path) => ({ name: basename(path), bytes: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') });
const inside = JSON.parse(readFileSync(join(folder, 'phat-hanh.json'), 'utf8'));
const pinned = lab === release.lab.sha;
const said = {
  schema: 'hardware-studio.built', version: 1, id: inside.id, build: inside.build, pinned, channel: inside.channel, platform: inside.platform, lab, cad, cadPublic: !v['cad-tu'],
  recipe: { sha: git(REPO, 'rev-parse', 'HEAD'), dirty: Boolean(git(REPO, 'status', '--porcelain', '--', 'apps')) },
  installer: { ...of(zip), signed: Boolean(v.key), authenticode: inside.authenticode }, programs: inside.programs, extension: of(join(out, 'Hardware-AI-Studio.mcpb')), seconds: times,
  note: `${pinned ? 'Đúng cặp đã ghim.' : 'Commit Lab chưa ghim, chỉ để thử.'} Byte có thể khác khi dựng ở máy khác; so theo SHA-256 của chính lần dựng này.`,
};
writeFileSync(join(out, 'da-dung.json'), `${JSON.stringify(said, null, 2)}\n`);
console.log(JSON.stringify(said, null, 2));
