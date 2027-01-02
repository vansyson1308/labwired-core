// SPDX-License-Identifier: MIT
// Phần chuẩn bị của buổi thử, gọi từ Thu-Windows.cmd khi máy chưa có gói:
//
//   node dung-tu-nguon.mjs --commit SHA40 --bo THƯ_MỤC_BỘ_KIỂM --cho-dung THƯ_MỤC_NGẮN
//
// Dựng gói, tiện ích, tệp .exe chưa ký và ba plugin đúng một lần từ commit đã ghim, ghi bảng thành phần, cho máy tự kiểm
// đúng các tệp đó, rồi xếp tất cả vào CHO_DUNG/san-sang. Chạy lại thì dùng lại phần đã xong; không gì được cài vào máy.
// Rust, MinGW, Node và NSIS tải từ nơi phát hành chính thức và so SHA-256 đã ghim; mọi thứ nằm trong --cho-dung.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { copyTree } from '../../hardware-demo/personal/place.mjs';

const { values: v } = parseArgs({ options: { commit: { type: 'string' }, bo: { type: 'string' }, 'cho-dung': { type: 'string' } } });
if (!/^[0-9a-f]{40}$/.test(v.commit ?? '') || !v.bo || !v['cho-dung']) throw new Error('Cần --commit đủ 40 ký tự, --bo và --cho-dung');
const HERE = import.meta.dirname;
const [kit, home] = [resolve(v.bo), resolve(v['cho-dung'])];
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const json = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
const git = (...a) => execFileSync('git', ['-C', HERE, ...a], { encoding: 'utf8' }).trim();
const script = (file) => join(HERE, '..', file);
const run = (file, ...a) => execFileSync(process.execPath, [script(file), ...a], { stdio: 'inherit' });
const stop = (what) => { console.error(`\nDỪNG: ${what}`); process.exit(1); };
const minutes = (from) => Math.round((Date.now() - from) / 6000) / 10;

if (git('rev-parse', 'HEAD') !== v.commit) stop(`Mã trong ${home} không đứng ở commit ${v.commit}. Đổi tên thư mục đó rồi chạy lại.`);
if (git('status', '--porcelain')) stop(`Mã trong ${home} đã bị sửa. Đổi tên thư mục đó rồi chạy lại.`);

const ra = join(home, 'ra');
const note = join(home, 'chuan-bi.json');
const done = json(note) ?? { schema: 'hardware-studio.qa-prepare', version: 1, commit: v.commit, minutes: {} };
const keep = (more) => { Object.assign(done, more); writeFileSync(note, `${JSON.stringify(done, null, 2)}\n`); };
const table = () => join(ra, 'thanh-phan.json');
const exeOf = () => { const f = existsSync(ra) && readdirSync(ra).find((n) => /^Hardware-AI-Studio-Setup-.*\.exe$/.test(n)); return f ? join(ra, f) : null; };
const right = () => done.table && existsSync(table()) && spawnSync(process.execPath, [script('phat-hanh/thanh-phan.mjs'), 'kiem', '--bang', table(), '--bang-sha', done.table, '--tu', ra, '--plugin', join(ra, 'plugin'), ...(exeOf() ? ['--exe', exeOf()] : [])], { stdio: 'inherit' }).status === 0;

// Commit CAD chưa có trên GitHub thì bộ kiểm mang theo cad.bundle. Lấy kho công khai rồi thêm đúng các commit trong bundle.
// Phải là nhánh thường: bước dựng lấy mã từ clone này và chỉ đi theo refs/heads.
const cadBundle = join(kit, 'cad.bundle');
const cadFrom = () => {
  if (!existsSync(cadBundle)) return [];
  const at = join(home, 'cad'); const { cad } = json(script('release.json'));
  const has = () => spawnSync('git', ['-C', at, 'cat-file', '-e', `${cad.sha}^{commit}`], { stdio: 'ignore' }).status === 0;
  if (!existsSync(join(at, '.git'))) {
    rmSync(`${at}.tam`, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    execFileSync('git', ['clone', '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', '--no-checkout', '--quiet', cad.repo, `${at}.tam`], { stdio: 'inherit' });
    renameSync(`${at}.tam`, at);
  }
  if (!has()) execFileSync('git', ['-C', at, 'fetch', '--quiet', cadBundle, '+refs/heads/*:refs/heads/bundle/*'], { stdio: 'inherit' });
  if (!has()) stop(`cad.bundle không có commit CAD đã ghim ${cad.sha}.`);
  return ['--cad-tu', at];
};

// 1. Dựng một lần. Bản dựng dở, hoặc không còn đúng bảng, thì bỏ và dựng lại trong chính thư mục này.
if (!right()) {
  const { bavail, bsize } = statfsSync(home);
  if (bavail * bsize < 6e9) stop(`Ổ chứa ${home} chỉ còn ${Math.round(bavail * bsize / 1e9)} GB, cần chừng 8 GB.`);
  const from = Date.now();
  rmSync(ra, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  run('phat-hanh/ban-qa.mjs', '--out', ra, '--cho-dung', join(home, 'd'), ...cadFrom());
  const { build, table: made } = json(join(ra, 'ban.json'));
  keep({ table: made, build, minutes: { ...done.minutes, build: minutes(from) }, check: null });
  if (!right()) stop('Bản vừa dựng không khớp bảng thành phần của chính nó.');
} else console.log('Dùng lại bản đã dựng, đã so từng byte với bảng thành phần.');

// 2. Bộ sẵn sàng: đúng những tệp trên, cùng mã kiểm. Dựng ở thư mục tạm rồi đổi tên một lần, nên không có bản dở.
const ready = join(home, 'san-sang');
const half = `${ready}.tam`;
rmSync(half, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
mkdirSync(join(half, 'dau-vao'), { recursive: true });
copyTree(join(kit, 'ma'), join(half, 'ma'));
for (const f of ['Thu-Windows.cmd', 'Bat-dau.cmd', 'THE-10-PHUT.md', 'The-thu-tay.md', 'commit.txt']) copyFileSync(join(kit, f), join(half, f));
const into = join(half, 'dau-vao');
const files = readdirSync(ra).filter((f) => /-x64\.zip$|\.mcpb$|^Hardware-AI-Studio-Setup-.*\.exe$|^(ban|da-dung|bo-cai-exe|thanh-phan)\.json$/.test(f));
for (const f of files) copyFileSync(join(ra, f), join(into, f));
copyTree(join(ra, 'plugin'), join(half, 'plugin'));
const partner = existsSync(join(kit, 'dau-vao')) ? readdirSync(join(kit, 'dau-vao')).filter((f) => /^connect-handoff.*\.zip$/.test(f)) : [];
for (const f of partner) copyFileSync(join(kit, 'dau-vao', f), join(into, f));
writeFileSync(join(into, 'SHA256SUMS.txt'), [...files, ...partner].map((f) => `${sha(join(into, f))}  ${f}\n`).join(''));

// 3. Máy tự kiểm đúng các tệp đó trong hồ sơ tạm. Đã kiểm gói này rồi thì không kiểm lại.
const zip = json(table()).package.sha256;
if (done.check?.package !== zip || done.check.status === 'FAIL') {
  const from = Date.now();
  mkdirSync(join(half, 'ket-qua-may'));
  const { status } = spawnSync(process.execPath, [join(half, 'ma/apps/connect/qa/bat-dau.mjs'), '--vao', into, '--ra', join(half, 'ket-qua-may')], { stdio: 'inherit' });
  keep({ check: { package: zip, status: { 0: 'PASS', 3: 'BLOCKED' }[status] ?? 'FAIL', exitCode: status }, minutes: { ...done.minutes, check: minutes(from) } });
}
writeFileSync(join(into, 'chuan-bi.json'), readFileSync(note));
if (done.check.status === 'FAIL') stop(`Máy tự kiểm có ca hỏng. Kết quả đã lọc nằm trong ${join(half, 'ket-qua-may')}. Chưa mở buổi thử.`);
rmSync(ready, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
renameSync(half, ready);
console.log(`\nĐã chuẩn bị ${done.build}. Dựng ${done.minutes.build} phút, máy tự kiểm ${done.minutes.check} phút.${done.check.status === 'BLOCKED' ? ' Phần tự kiểm còn mục thiếu điều kiện, lý do nằm trong ket-qua-may.' : ''}`);
