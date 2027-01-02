// SPDX-License-Identifier: MIT
// Dựng ứng dụng từ một commit của repo này và commit cad3d ghi trong package/cad-sha.txt của
// chính commit đó. Trên Windows chỉ cần Git có sẵn: Node và Rust là bản chính thức, tải về chỗ
// dựng riêng, so mã SHA-256 trước khi chạy; không đụng PATH, registry hay bản cài khác trên máy.
//
// Rust dùng host x86_64-pc-windows-gnu vì nó mang theo trình liên kết, không cần Visual Studio.
// Thiếu duy nhất dlltool; llvm-ar trong thành phần llvm-tools chính thức làm việc đó khi được
// gọi bằng tên dlltool.exe. Liên kết bằng lld kèm theo Rust, xem package/build.mjs.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { unpack } from '../../machlab/tools/engine-dung-san.mjs';
import { EXE, Stop, windows } from './place.mjs';

export const REPO = resolve(import.meta.dirname, '../../..');
export const REPOS = { lab: 'vansyson1308/labwired-core', cad: 'vansyson1308/cad3d' };
const CAD_URL = `https://github.com/${REPOS.cad}.git`;
export const RUSTUP = { version: '1.29.4', host: 'x86_64-pc-windows-gnu', sha256: '3363f8d4543cb7fc4fccd01acfd3cab48d17d6c2243e4fd8e8cc82db71ad5def' };
const RUSTUP_URL = `https://static.rust-lang.org/rustup/archive/${RUSTUP.version}/${RUSTUP.host}/rustup-init.exe`;
const FULL = /^[0-9a-f]{40}$/;
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

export const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export function hasGit() { try { return execFileSync('git', ['--version'], { encoding: 'utf8', windowsHide: true }).trim(); } catch { return null; } }

/** Cặp commit sẽ dựng. Chỉ đọc. */
export function pair(repo = REPO) {
  let lab;
  try { lab = git(repo, 'rev-parse', 'HEAD'); } catch { throw new Stop(`${repo} không phải bản clone bằng git, nên không biết đây là commit nào. Clone lại bằng git.`); }
  const cad = git(repo, 'show', 'HEAD:apps/hardware-demo/package/cad-sha.txt');
  if (!FULL.test(lab) || !FULL.test(cad)) throw new Stop('Cần SHA đủ 40 ký tự cho cả hai repo.');
  let origin = null;
  try { origin = git(repo, 'remote', 'get-url', 'origin').replace(/\/\/[^/@]*@/, '//'); } catch { /* không có origin */ }
  return { lab, cad, origin, known: new RegExp(`[/:]${REPOS.lab}(\\.git)?/?$`, 'i').test(origin ?? ''), dirty: git(repo, 'status', '--porcelain').split('\n').filter(Boolean).length };
}

/** Chạy một lệnh dài, đầu ra vào nhật ký. Hỏng thì nói vài dòng cuối. */
export function long(command, args, { log, ...options }) {
  return new Promise((done, failed) => {
    const child = spawn(command, args, { windowsHide: true, ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    const file = createWriteStream(log, { flags: 'a' });
    let last = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { file.write(t); last = (last + t).slice(-3000); });
    child.on('error', (error) => { file.end(); failed(new Stop(`Không chạy được ${command}: ${error.message}`, 'FAIL')); });
    child.on('close', (code) => { file.end(); if (code === 0) done(last); else failed(new Stop(`${command.split(/[\\/]/).pop()} dừng với mã ${code}. Nhật ký: ${log}\n${last.trim().split('\n').slice(-12).join('\n')}`, 'FAIL')); });
  });
}

/** Tải một tệp rồi so mã. Mạng hoặc máy chủ trục trặc thì thử lại vài lần; sai mã thì dừng ngay, không thử lại. */
export async function download(url, to, want, waits = [5, 15, 30]) {
  if (existsSync(to) && sha256(to) === want) return;
  let bytes;
  for (let turn = 0; !bytes; turn++) {
    let why;
    try {
      const answer = await fetch(url);
      if (answer.ok) bytes = Buffer.from(await answer.arrayBuffer());
      else why = { say: `máy chủ trả ${answer.status}`, again: answer.status >= 500 || answer.status === 429 };
    } catch (error) { why = { say: `${error.cause?.code ?? error.message}. Kiểm tra mạng hoặc proxy.`, again: true }; }
    if (why && (!why.again || turn >= waits.length)) throw new Stop(`Không tải được ${url}: ${why.say}`);
    if (why) await new Promise((done) => setTimeout(done, waits[turn] * 1000));
  }
  const got = createHash('sha256').update(bytes).digest('hex');
  if (got !== want) throw new Stop(`${url} có mã ${got}, không phải ${want}. Không chạy tệp này.`, 'FAIL');
  writeFileSync(to, bytes);
}

/** cad3d ở đúng commit, trong thư mục riêng của bộ cài. */
async function cadAt(home, sha, log, from = CAD_URL) {
  const to = join(home, `cad3d-${sha.slice(0, 12)}`);
  const right = () => git(to, 'rev-parse', 'HEAD') === sha && !git(to, 'status', '--porcelain');
  if (existsSync(to)) {
    if (right()) return to;
    throw new Stop(`${to} không còn đúng commit ${sha} hoặc đã bị sửa. Đổi tên thư mục đó rồi chạy lại.`);
  }
  const half = `${to}.tam`;
  rmSync(half, { recursive: true, force: true, maxRetries: 5 });
  mkdirSync(half);
  const keep = ['-c', 'core.autocrlf=false', '-c', 'core.longpaths=true'];
  git(half, 'init', '-q');
  git(half, 'config', 'core.autocrlf', 'false');
  git(half, 'config', 'core.longpaths', 'true');
  git(half, 'remote', 'add', 'origin', from);
  // Cần cả nhánh, không chỉ SHA: GitHub trả được cả commit của bản fork khi hỏi bằng SHA.
  await long('git', ['-C', half, ...keep, 'fetch', '-q', ...(from === CAD_URL ? ['--filter=blob:none'] : []), 'origin', '+refs/heads/*:refs/remotes/origin/*'], { log });
  let branches = '';
  try { branches = git(half, 'branch', '-r', '--contains', sha); } catch { /* không có commit này */ }
  if (!branches) rmSync(half, { recursive: true, force: true, maxRetries: 5 });
  if (!branches) throw new Stop(`${from === CAD_URL ? REPOS.cad : from} không có nhánh nào chứa commit ${sha}.`, 'FAIL');
  await long('git', ['-C', half, ...keep, 'checkout', '-q', '--detach', sha], { log });
  if (git(half, 'rev-parse', 'HEAD') !== sha) throw new Stop(`Checkout cad3d không ra đúng ${sha}.`, 'FAIL');
  renameSync(half, to);
  return to;
}

/** Bản checkout riêng của repo này. Sửa đổi chưa commit của người dùng ở yên chỗ cũ, không vào bản dựng. */
async function labAt(home, sha, log) {
  const to = join(home, `lab-${sha.slice(0, 12)}`);
  if (existsSync(to)) {
    let right = false;
    try { right = git(to, 'rev-parse', 'HEAD') === sha && !git(to, 'status', '--porcelain'); } catch { /* bản checkout dở */ }
    if (right) return to;
    try { git(REPO, 'worktree', 'remove', '--force', to); } catch { rmSync(to, { recursive: true, force: true, maxRetries: 5 }); git(REPO, 'worktree', 'prune'); }
  }
  await long('git', ['-C', REPO, '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', 'worktree', 'add', '--detach', to, sha], { log });
  if (git(to, 'rev-parse', 'HEAD') !== sha) throw new Stop(`Checkout không ra đúng ${sha}.`, 'FAIL');
  return to;
}
export function dropLab(home, sha) {
  try { git(REPO, 'worktree', 'remove', '--force', join(home, `lab-${sha.slice(0, 12)}`)); } catch { /* lần sau dùng lại hoặc dọn */ }
}

/** Môi trường để gọi cargo, rustc. Trên hệ khác Windows thì dùng Rust có sẵn, chỉ để thử kịch bản. */
export async function rust(home, channel, log) {
  if (!/^\d+\.\d+\.\d+$/.test(channel)) throw new Stop(`cad3d ghi kênh Rust lạ: ${channel}`);
  if (!windows) return { env: process.env };
  const place = join(home, 'rust');
  const env = { ...process.env, RUSTUP_HOME: join(place, 'rustup'), CARGO_HOME: join(place, 'cargo'), RUSTUP_TOOLCHAIN: `${channel}-${RUSTUP.host}`, TEMP: join(home, 'tam'), TMP: join(home, 'tam') };
  for (const key of ['RUSTFLAGS', 'CARGO_ENCODED_RUSTFLAGS', 'CARGO_BUILD_TARGET', 'RUSTC', 'RUSTC_WRAPPER']) delete env[key];
  for (const dir of [place, env.TEMP]) mkdirSync(dir, { recursive: true });
  const cargoBin = join(env.CARGO_HOME, 'bin');
  const init = join(place, `rustup-init-${RUSTUP.version}.exe`);
  await download(RUSTUP_URL, init, RUSTUP.sha256);
  if (!existsSync(join(cargoBin, 'rustup.exe'))) await long(init, ['-y', '--no-modify-path', '--profile', 'minimal', '--default-host', RUSTUP.host, '--default-toolchain', 'none'], { env: { ...env, RUSTUP_TOOLCHAIN: '' }, log });
  await long(join(cargoBin, 'rustup.exe'), ['toolchain', 'install', env.RUSTUP_TOOLCHAIN, '--profile', 'minimal', '-c', 'llvm-tools', '--no-self-update'], { env: { ...env, RUSTUP_TOOLCHAIN: '' }, log });
  const tools = join(env.RUSTUP_HOME, 'toolchains', env.RUSTUP_TOOLCHAIN, 'lib/rustlib', RUSTUP.host, 'bin');
  const dlltool = join(place, 'dlltool');
  mkdirSync(dlltool, { recursive: true });
  copyFileSync(join(tools, 'llvm-ar.exe'), join(dlltool, 'dlltool.exe'));
  for (const name of readdirSync(tools).filter((f) => f.endsWith('.dll'))) copyFileSync(join(tools, name), join(dlltool, name));
  const path = Object.keys(env).filter((k) => k.toUpperCase() === 'PATH');
  const old = env[path[0]] ?? '';
  for (const key of path) delete env[key];
  env.PATH = [cargoBin, dlltool, old].join(delimiter);
  return { env };
}

/**
 * Dựng ra một thư mục ứng dụng ở chỗ dựng, chưa cài.
 * @returns {Promise<{root: string, engine: object, clean: () => void}>}
 */
export async function build(options) {
  // Hỏng giữa chừng thì gỡ checkout tạm khỏi repo của người dùng; phần đã dịch vẫn giữ để chạy lại nhanh.
  try { return await make(options); } catch (error) { dropLab(options.home, options.lab); throw error; }
}
/** `personal: false` chỉ dành cho người đóng gói ở apps/connect/installer/dung.mjs; bộ cài cá nhân luôn để mặc định. */
async function make({ home, lab, cad, stage, log, personal = true, cadFrom, signing }) {
  const [labDir, cadDir] = [await stage('Checkout riêng của labwired-core', () => labAt(home, lab, log)), await stage('Mã nguồn cad3d', () => cadAt(home, cad, log, cadFrom))];
  const channel = /^channel = "(.*)"/m.exec(readFileSync(join(cadDir, 'rust-toolchain.toml'), 'utf8'))?.[1] ?? '';
  const { env } = await stage(`Rust ${channel}`, () => rust(home, channel, log));
  const lists = join(home, 'danh-sach');
  mkdirSync(lists, { recursive: true });
  const engine = await stage('Engine Mạch Lab dựng sẵn, đối chiếu nguồn và mã băm', () => unpack({ app: join(labDir, 'apps/machlab'), repo: labDir, lists }));
  const out = join(home, 'goi');
  rmSync(out, { recursive: true, force: true, maxRetries: 5 });
  // npm nằm cạnh node.exe đang chạy; đặt nó lên đầu PATH để không lấy nhầm bản khác.
  const path = [dirname(process.execPath), env.PATH ?? process.env.PATH].join(delimiter);
  const zip = `${dirname(process.execPath)}.zip`; // personal.ps1 để tệp nó đã tải ở đó
  await stage('Dịch CAD3D, gom phụ thuộc, đóng thành thư mục ứng dụng', () => long(process.execPath, [
    join(labDir, 'apps/hardware-demo/package/build.mjs'), ...(personal ? ['--personal'] : []), '--lab-sha', lab, '--cad-sha', cad, '--cad-checkout', cadDir, '--out', out,
    ...(signing ? ['--sign', signing] : []), '--wasm-licenses', join(lists, 'rust-labwired-wasm.txt'), '--wasm-crates', join(lists, 'rust-labwired-wasm.json'), ...(windows && existsSync(zip) ? ['--node-zip', zip] : []),
  ], { env: { ...env, PATH: path, CARGO_TARGET_DIR: join(home, 'target') }, log }));
  return { root: join(out, 'Hardware-Studio-AI'), engine, channel, clean: () => { rmSync(out, { recursive: true, force: true, maxRetries: 5 }); dropLab(home, lab); } };
}
