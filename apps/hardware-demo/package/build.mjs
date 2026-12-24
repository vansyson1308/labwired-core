#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đóng gói bản xem thử từ hai checkout đã khóa commit.
//
//   node build.mjs --cad-checkout X --out THƯ_MỤC [--cad-sha SHA] [--lab-sha SHA]
//                  [--wasm-licenses tệp do licenses.mjs tạo]
//
// Commit của cad3d phải là --cad-sha, mặc định là SHA trong cad-sha.txt cạnh tệp này.
// Tạo THƯ_MỤC/Hardware-Studio-AI. Trên Windows: tải Node chính thức, đối chiếu mã SHA-256
// ghi trong tệp này, và kiểm các tệp .exe không cần cài thêm DLL. Trên hệ khác: dùng Node
// đang chạy, chỉ để thử chính kịch bản, không phải gói để giao.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { importsOf, needsInstall } from './pe.mjs';

const NODE = { version: '22.24.0', zip: 'node-v22.24.0-win-x64', sha256: '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' };
const VERSION = '0.1.0';
const REPO = resolve(import.meta.dirname, '../../..');
const windows = process.platform === 'win32';
const EXE = windows ? '.exe' : '';
const text = { type: 'string' };
const { values } = parseArgs({ options: { 'cad-checkout': text, out: text, 'wasm-licenses': text, 'cad-sha': text, 'lab-sha': text } });
if (!values['cad-checkout'] || !values.out) { console.error('Cần --cad-checkout và --out.'); process.exit(2); }
const cad = resolve(values['cad-checkout']);
const out = resolve(values.out);
const root = join(out, 'Hardware-Studio-AI');
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'], ...options }).trim();

/** Commit lấy từ git, và cây phải sạch: SHA trong manifest phải là đúng thứ được đóng. */
function commitOf(dir, want) {
  if (want !== undefined && !/^[0-9a-f]{40}$/.test(want)) throw new Error(`Cần SHA đủ 40 ký tự, nhận "${want}"`);
  const dirty = run('git', ['-C', dir, 'status', '--porcelain']);
  if (dirty && !process.env.HARDWARE_STUDIO_DIRTY) throw new Error(`${dir} còn tệp chưa commit:\n${dirty}`);
  const sha = run('git', ['-C', dir, 'rev-parse', 'HEAD']);
  if (want && sha !== want) throw new Error(`${dir} đang ở ${sha}, không phải ${want}`);
  console.log(`${dir}: git rev-parse HEAD = ${sha}`);
  return { sha, clean: !dirty };
}

if (existsSync(root)) throw new Error(`${root} đã có. Chọn --out khác.`);
mkdirSync(join(root, 'LICENSES'), { recursive: true });
const labwired = { repo: 'vansyson1308/labwired-core', ...commitOf(REPO, values['lab-sha']) };
const cad3d = { repo: 'vansyson1308/cad3d', ...commitOf(cad, values['cad-sha'] ?? readFileSync(join(import.meta.dirname, 'cad-sha.txt'), 'utf8').trim()) };

// ------------------------------------------------------------------ CAD3D
// crt-static: tệp chạy không cần Visual C++ Redistributable.
const env = windows ? { ...process.env, RUSTFLAGS: '-C target-feature=+crt-static' } : process.env;
const apps = join(cad, 'apps');
const { target_directory: target } = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--no-deps', '--locked'], { cwd: apps }));
run('cargo', ['build', '--release', '--locked', '-p', 'cad3d-mcp', '-p', 'plate-studio'], { cwd: apps, env });
for (const name of ['cad3d-mcp', 'plate-studio']) cpSync(join(target, 'release', name + EXE), join(root, 'app/cad3d', name + EXE));
const rustc = run('rustc', ['--version'], { cwd: apps });
for (const name of ['LICENSE-MIT', 'LICENSE-APACHE']) cpSync(join(cad, name), join(root, 'LICENSES', `cad3d-${name}.txt`));
const licenses = (...args) => console.log(run(process.execPath, [join(import.meta.dirname, 'licenses.mjs'), ...args]));
licenses(apps, windows ? 'x86_64-pc-windows-msvc' : 'x86_64-unknown-linux-gnu', join(root, 'LICENSES/rust-cad3d.txt'), 'cad3d-mcp', 'plate-studio');

// --------------------------------------------------------------- Mạch Lab
// Giữ đúng đường dẫn trong repo: mã trong gói là mã đã được kiểm thử, không sửa gì.
const lab = join(root, 'app/lab');
const FILES = [
  'LICENSE', 'configs/systems/arduino-nano.yaml', 'configs/chips/atmega328p.yaml',
  'apps/machlab/package.json', 'apps/machlab/THIRD_PARTY.md', 'apps/machlab/src/core', 'apps/machlab/src/data', 'apps/machlab/src/worker.js',
  'apps/machlab/tools/lab-files.mjs', 'apps/machlab/tools/node-engine.mjs', 'apps/machlab/tools/node-worker.mjs',
  'apps/machlab/firmware/prebuilt', 'apps/machlab/firmware/bo_dieu_khien_nguong.c',
  'apps/machlab/morph-one/digit-bench.js', 'apps/machlab/morph-one/segment-trace.js', 'apps/machlab/morph-one/worker.mjs', 'apps/machlab/morph-one/files.mjs', 'apps/machlab/morph-one/firmware/prebuilt', 'apps/machlab/morph-one/firmware/chu_so_bay_doan.c',
  'apps/machlab/mcp/server.mjs', 'apps/machlab/mcp/pool.mjs', 'apps/machlab/mcp/package.json', 'apps/machlab/mcp/integration/session.mjs',
  'apps/hardware-demo/package.json', 'apps/hardware-demo/web', ...['start', 'layout', 'lock', 'studio', 'report', 'http', 'problem', 'drawings', 'workshop', 'at-work', 'clients', 'self-test', 'old-data', 'connect'].map((n) => `apps/hardware-demo/${n}.mjs`),
];
const tracked = run('git', ['-C', REPO, 'ls-files', '-z', '--', ...FILES]).split('\0').filter(Boolean);
for (const path of FILES) if (!tracked.some((t) => t === path || t.startsWith(`${path}/`))) throw new Error(`Không có trong repo: ${path}`);
for (const path of tracked) cpSync(join(REPO, path), join(lab, path));
for (const name of ['engine.json', 'labwired_wasm.js', 'labwired_wasm_bg.wasm']) cpSync(join(REPO, 'apps/machlab/engine', name), join(lab, 'apps/machlab/engine', name));
cpSync(join(REPO, 'LICENSE'), join(root, 'LICENSES/labwired-core.txt'));
cpSync(join(import.meta.dirname, 'AVR.txt'), join(root, 'LICENSES/avr-firmware.txt'));
cpSync(join(import.meta.dirname, 'CAN-XEM-LAI.txt'), join(root, 'LICENSES/CAN-XEM-LAI.txt'));
if (values['wasm-licenses']) cpSync(resolve(values['wasm-licenses']), join(root, 'LICENSES/rust-labwired-wasm.txt'));
else licenses(REPO, 'wasm32-unknown-unknown', join(root, 'LICENSES/rust-labwired-wasm.txt'), 'labwired-wasm');

// Phụ thuộc production, cài mới ngay trên hệ này từ lockfile, không chép node_modules có sẵn.
const install = join(out, 'npm');
mkdirSync(install);
for (const name of ['package.json', 'package-lock.json']) cpSync(join(REPO, 'apps/machlab/mcp', name), join(install, name));
run('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: install, shell: windows });
const modules = join(install, 'node_modules');
const UNUSED = /\.(map|d\.ts|d\.mts|d\.cts|ts)$|[\\/]dist[\\/]cjs([\\/]|$)|[\\/]node_modules[\\/]\.(bin|package-lock\.json)/;
cpSync(modules, join(lab, 'apps/machlab/mcp/node_modules'), { recursive: true, filter: (from) => !UNUSED.test(from) });
const npm = [];
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const at = join(dir, entry.name);
    if (entry.name.startsWith('@')) { walk(at); continue; }
    const { name, version, license } = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8'));
    const files = readdirSync(at).filter((f) => /^(licen[sc]e|copying|notice)/i.test(f));
    if (!license || !files.length || /GPL/.test(license)) throw new Error(`Cần xem lại giấy phép của ${name}: ${license}`);
    npm.push({ name, version, license, text: files.map((f) => readFileSync(join(at, f), 'utf8').trim()).join('\n\n') });
    if (existsSync(join(at, 'node_modules'))) walk(join(at, 'node_modules'));
  }
}(modules));
writeFileSync(join(root, 'LICENSES/npm.txt'), `${npm.map((p) => `${p.name} ${p.version}\t${p.license}`).join('\n')}\n\n${npm.map((p) => `${'='.repeat(78)}\n${p.name} ${p.version}\n${'-'.repeat(78)}\n${p.text}\n`).join('\n')}`);
rmSync(install, { recursive: true });

// ------------------------------------------------------------------- Node
const nodeDir = join(root, 'app/node');
mkdirSync(nodeDir);
if (windows) {
  const zip = join(out, 'node.zip');
  const answer = await fetch(`https://nodejs.org/dist/v${NODE.version}/${NODE.zip}.zip`);
  if (!answer.ok) throw new Error(`Không tải được Node: ${answer.status}`);
  writeFileSync(zip, Buffer.from(await answer.arrayBuffer()));
  if (sha256(zip) !== NODE.sha256) throw new Error('Tệp Node tải về sai mã SHA-256');
  run(join(process.env.SystemRoot, 'System32/tar.exe'), ['-xf', zip, '-C', out, `${NODE.zip}/node.exe`, `${NODE.zip}/LICENSE`]);
  cpSync(join(out, NODE.zip, 'node.exe'), join(nodeDir, 'node.exe'));
  cpSync(join(out, NODE.zip, 'LICENSE'), join(root, 'LICENSES/node.txt'));
  rmSync(join(out, NODE.zip), { recursive: true });
  rmSync(zip);
} else cpSync(process.execPath, join(nodeDir, 'node'));

const programs = [join(nodeDir, `node${EXE}`), ...['cad3d-mcp', 'plate-studio'].map((n) => join(root, 'app/cad3d', n + EXE))];
const dlls = {};
if (windows) {
  for (const path of programs) {
    dlls[relative(root, path).replaceAll('\\', '/')] = importsOf(readFileSync(path));
    const extra = needsInstall(importsOf(readFileSync(path)));
    if (extra.length) throw new Error(`${path} cần cài thêm ${extra.join(', ')}`);
  }
}

// ---------------------------------------------------- hướng dẫn, manifest
const crlf = (name) => readFileSync(join(import.meta.dirname, name), 'utf8').replace(/\r?\n/g, '\r\n');
writeFileSync(join(root, 'README-VI.txt'), `\ufeff${crlf('README-VI.txt')}`);
writeFileSync(join(root, 'Start-Hardware-Studio.cmd'), crlf('Start-Hardware-Studio.cmd'));
// Chỉ có ảnh. Đáp án và nhật ký kiểm thử không nằm trong gói, vì AI có thể đọc được gói.
cpSync(join(import.meta.dirname, 'Ban-ve-mau'), join(root, 'Ban-ve-mau'), { recursive: true });
// Hướng dẫn và công cụ cho người thử AI, để cạnh ứng dụng chứ không ở trong.
cpSync(join(import.meta.dirname, 'thu-ai'), join(out, 'thu-ai'), { recursive: true });
writeFileSync(join(out, 'thu-ai/Thu-Bang-Chung.cmd'), crlf('thu-ai/Thu-Bang-Chung.cmd'));

const inLab = (path) => join(lab, 'apps/machlab', path);
const lightElfs = JSON.parse(readFileSync(inLab('firmware/prebuilt/manifest.json'), 'utf8'));
const digitElf = JSON.parse(readFileSync(inLab('morph-one/firmware/prebuilt/manifest.json'), 'utf8'));
const engine = JSON.parse(readFileSync(inLab('engine/engine.json'), 'utf8'));
const manifest = {
  schema: 'hardware-studio.release-manifest', version: VERSION, platform: `${process.platform}-${process.arch}`,
  internal: 'Bản nội bộ để xem thử, chưa phát hành', signed: false,
  labwired, cad3d,
  build: { id: process.env.GITHUB_RUN_ID ?? 'local', attempt: process.env.GITHUB_RUN_ATTEMPT ?? null, at: new Date().toISOString(), image: process.env.ImageOS ?? null, imageVersion: process.env.ImageVersion ?? null },
  toolchain: { node: windows ? NODE.version : process.versions.node, nodeZipSha256: windows ? NODE.sha256 : null, rustForCad: rustc, rustflags: env.RUSTFLAGS ?? null, avr: lightElfs.toolchain },
  sha256: {
    ...Object.fromEntries(programs.map((p) => [relative(root, p).replaceAll('\\', '/'), sha256(p)])),
    wasm: sha256(inLab('engine/labwired_wasm_bg.wasm')),
    'chu-so.elf': sha256(inLab(`morph-one/firmware/prebuilt/${digitElf.file}`)),
    ...Object.fromEntries(['bat50-tat50', 'bat40-tat60'].map((id) => { const p = lightElfs.presets.find((x) => x.id === id); return [p.file, sha256(inLab(`firmware/prebuilt/${p.file}`))]; })),
  },
  engineCommit: engine.commit,
  dlls,
  components: { npm: npm.length, licenses: 'LICENSES/' },
  beforePublicRelease: 'LICENSES/CAN-XEM-LAI.txt',
};
writeFileSync(join(root, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const all = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
writeFileSync(join(root, 'SHA256SUMS'), all.map((f) => `${sha256(join(root, f))}  ${f}\n`).join(''));
const bytes = all.reduce((n, f) => n + statSync(join(root, f)).size, 0);
const longest = all.reduce((a, b) => (b.length > a.length ? b : a));
console.log(JSON.stringify({ ...manifest, files: all.length, megabytes: Math.round(bytes / 1e6), longestPath: longest.length }, null, 2));
// Người dùng có thể giải nén sâu trong Desktop; Windows Explorer dừng ở 260 ký tự.
if (longest.length > 150) throw new Error(`Đường dẫn quá dài: ${longest}`);
