#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đóng gói bản xem thử từ hai checkout đã khóa commit.
//
//   node build.mjs --cad-checkout X --out THƯ_MỤC [--cad-sha SHA] [--lab-sha SHA]
//                  [--wasm-licenses tệp do licenses.mjs tạo] [--wasm-crates tệp do sbom.mjs tạo]
//                  [--personal] [--sign CẤU_HÌNH] [--node-zip tệp ZIP chính thức đã tải]
//
// --personal: bản do bộ cài cá nhân dựng trên máy của chính người dùng (PERSONAL-SETUP.md).
// --sign: ký hai tệp .exe của CAD3D trước khi tính mã băm; xem sign.mjs. Mặc định không ký.
//
// Commit của cad3d phải là --cad-sha, mặc định là SHA trong cad-sha.txt cạnh tệp này.
// Tạo THƯ_MỤC/Hardware-Studio-AI và THƯ_MỤC/thu-ai để nén, cùng THƯ_MỤC/bao-cao để ngoài ZIP:
// danh mục mọi tệp với mã SHA-256 và nguồn (audit.mjs dùng để so), và bảng thành phần. Trên Windows: tải Node chính thức, đối chiếu mã SHA-256
// ghi trong tệp này, và kiểm các tệp .exe không cần cài thêm DLL. Trên hệ khác: dùng Node
// đang chạy, chỉ để thử chính kịch bản, không phải gói để giao.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readContract } from '../contract.mjs';
import { SCHEMA, changed } from './audit.mjs';
import { missing } from './du-tep.mjs';
import { importsOf, needsInstall } from './pe.mjs';
import { cadRust } from './rust-flags.mjs';
import { crates, sbom } from './sbom.mjs';
import { readConfig, sign } from './sign.mjs';

const NODE = { version: '22.24.0', zip: 'node-v22.24.0-win-x64', sha256: '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' };
const VERSION = '0.1.0';
const REPO = resolve(import.meta.dirname, '../../..');
const windows = process.platform === 'win32';
const EXE = windows ? '.exe' : '';
const text = { type: 'string' };
const { values } = parseArgs({ options: { 'cad-checkout': text, out: text, 'wasm-licenses': text, 'wasm-crates': text, 'cad-sha': text, 'lab-sha': text, sign: text, personal: { type: 'boolean', default: false }, 'node-zip': text } });
if (!values['cad-checkout'] || !values.out) { console.error('Cần --cad-checkout và --out.'); process.exit(2); }
// Thiếu gì để ký thì dừng ngay, không dựng xong mới biết.
const signing = values.sign === undefined ? null : readConfig(resolve(values.sign));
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

// Mỗi tệp vào gói đều qua đây, kèm nơi nó đến từ đó. Cuối cùng tệp nào không có nguồn thì dừng.
const came = new Map();
const packed = (path) => relative(out, path).replaceAll('\\', '/');
function put(source, to, from) {
  mkdirSync(dirname(to), { recursive: true });
  if (Buffer.isBuffer(source)) writeFileSync(to, source); else cpSync(source, to);
  came.set(packed(to), from);
}
/** Tệp lấy từ một checkout đã khóa commit. */
const fromRepo = (key, checkout) => (path, to, how) => put(how ? changed(readFileSync(join(checkout, path)), how) : join(checkout, path), to, { from: key, at: path, ...(how && { changed: how }) });
const fromLab = fromRepo('labwired-core', REPO);
const fromCad = fromRepo('cad3d', cad);
const made = (path) => came.set(packed(path), { from: 'build' });

// ------------------------------------------------------------------ CAD3D
const apps = join(cad, 'apps');
const { target: cadTarget, env, said: saidFlags } = cadRust(apps);
const { target_directory: target } = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--no-deps', '--locked'], { cwd: apps }));
run('cargo', ['build', '--release', '--locked', '-p', 'cad3d-mcp', '-p', 'plate-studio'], { cwd: apps, env });
for (const name of ['cad3d-mcp', 'plate-studio']) put(join(target, 'release', name + EXE), join(root, 'app/cad3d', name + EXE), { from: 'cad3d-build', at: name });
const signature = signing && sign([`cad3d-mcp${EXE}`, `plate-studio${EXE}`].map((n) => join(root, 'app/cad3d', n)), signing);
const rustc = run('rustc', ['--version'], { cwd: apps });
for (const name of ['LICENSE-MIT', 'LICENSE-APACHE']) fromCad(name, join(root, 'LICENSES', `cad3d-${name}.txt`));
const licenses = (...args) => console.log(run(process.execPath, [join(import.meta.dirname, 'licenses.mjs'), ...args]));
licenses(apps, cadTarget, join(root, 'LICENSES/rust-cad3d.txt'), 'cad3d-mcp', 'plate-studio');
made(join(root, 'LICENSES/rust-cad3d.txt'));

// --------------------------------------------------------------- Mạch Lab
// Giữ đúng đường dẫn trong repo: mã trong gói là mã đã được kiểm thử, không sửa gì.
const lab = join(root, 'app/lab');
const FILES = [
  'LICENSE', 'configs/systems/arduino-nano.yaml', 'configs/chips/atmega328p.yaml',
  'apps/machlab/package.json', 'apps/machlab/THIRD_PARTY.md', 'apps/machlab/src/core', 'apps/machlab/src/data', 'apps/machlab/src/worker.js',
  'apps/machlab/tools/lab-files.mjs', 'apps/machlab/tools/node-engine.mjs', 'apps/machlab/tools/node-worker.mjs',
  'apps/machlab/firmware/prebuilt', 'apps/machlab/firmware/bo_dieu_khien_nguong.c',
  'apps/machlab/morph-one/digit-bench.js', 'apps/machlab/morph-one/segment-trace.js', 'apps/machlab/morph-one/worker.mjs', 'apps/machlab/morph-one/files.mjs', 'apps/machlab/morph-one/firmware/prebuilt', 'apps/machlab/morph-one/firmware/chu_so_bay_doan.c',
  'apps/machlab/truc/worker.mjs', 'apps/machlab/truc/files.mjs', 'apps/machlab/truc/bo-truc.yaml', 'apps/machlab/truc/firmware/prebuilt', 'apps/machlab/truc/firmware/truc_co_goc.c',
  'apps/machlab/mcp/server.mjs', 'apps/machlab/mcp/pool.mjs', 'apps/machlab/mcp/truc.mjs', 'apps/machlab/mcp/package.json', 'apps/machlab/mcp/integration/session.mjs',
  'apps/hardware-demo/package.json', 'apps/hardware-demo/web', 'apps/hardware-demo/ho-so-mau',
];
const tracked = (...paths) => run('git', ['-C', REPO, 'ls-files', '-z', '--', ...paths]).split('\0').filter(Boolean);
const files = tracked(...FILES);
for (const path of FILES) if (!files.some((t) => t === path || t.startsWith(`${path}/`))) throw new Error(`Không có trong repo: ${path}`);
// Mã của ứng dụng: mọi tệp .mjs nằm ngay trong apps/hardware-demo, và mọi tệp .js của trục.
for (const path of [...files, ...tracked(':(glob)apps/hardware-demo/*.mjs', ':(glob)apps/machlab/truc/*.js')]) fromLab(path, join(lab, path));
for (const name of ['engine.json', 'labwired_wasm.js', 'labwired_wasm_bg.wasm']) put(join(REPO, 'apps/machlab/engine', name), join(lab, 'apps/machlab/engine', name), { from: 'engine', at: name });
const HERE = 'apps/hardware-demo/package';
fromLab('LICENSE', join(root, 'LICENSES/labwired-core.txt'));
fromLab(`${HERE}/AVR.txt`, join(root, 'LICENSES/avr-firmware.txt'));
fromLab(`${HERE}/CAN-XEM-LAI.txt`, join(root, 'LICENSES/CAN-XEM-LAI.txt'));
if (values['wasm-licenses']) cpSync(resolve(values['wasm-licenses']), join(root, 'LICENSES/rust-labwired-wasm.txt'));
else licenses(REPO, 'wasm32-unknown-unknown', join(root, 'LICENSES/rust-labwired-wasm.txt'), 'labwired-wasm');
made(join(root, 'LICENSES/rust-labwired-wasm.txt'));

// Phụ thuộc production, cài mới ngay trên hệ này từ lockfile, không chép node_modules có sẵn.
const install = join(out, 'npm');
mkdirSync(install);
for (const name of ['package.json', 'package-lock.json']) cpSync(join(REPO, 'apps/machlab/mcp', name), join(install, name));
run('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: install, shell: windows });
const modules = join(install, 'node_modules');
const UNUSED = /\.(map|d\.ts|d\.mts|d\.cts|ts)$|[\\/]dist[\\/]cjs([\\/]|$)|[\\/]node_modules[\\/]\.(bin|package-lock\.json)|[\\/]\.(github|eslintrc|nycrc|editorconfig|npmignore|gitattributes|travis\.yml)([\\/]|$)/;
const lock = JSON.parse(readFileSync(join(install, 'package-lock.json'), 'utf8')).packages;
const packages = {}; // chỉ những gói có tệp trong ZIP
for (const f of readdirSync(modules, { recursive: true, withFileTypes: true })) {
  const path = join(f.parentPath, f.name);
  if (UNUSED.test(path)) continue;
  if (f.isSymbolicLink()) throw new Error(`Liên kết lạ trong node_modules: ${path}`);
  if (!f.isFile()) continue;
  const inner = relative(install, path).replaceAll('\\', '/');
  const key = Object.keys(lock).filter((k) => k && inner.startsWith(`${k}/`)).sort((a, b) => b.length - a.length)[0];
  if (!key) throw new Error(`${inner} không thuộc gói nào trong lockfile`);
  packages[key] ??= { name: key.split('node_modules/').pop(), version: lock[key].version, resolved: lock[key].resolved, integrity: lock[key].integrity };
  put(path, join(lab, 'apps/machlab/mcp', inner), { from: 'npm', package: key, at: inner.slice(key.length + 1) });
}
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
made(join(root, 'LICENSES/npm.txt'));
rmSync(install, { recursive: true });
// Danh sách tệp ở trên viết tay. Quên một tệp thì ứng dụng không mở được, nên hỏi chính các chương trình trong gói cần gì.
const lost = missing(['apps/hardware-demo/start.mjs', 'apps/hardware-demo/personal-check.mjs', 'apps/machlab/mcp/server.mjs', 'apps/machlab/truc/worker.mjs', 'apps/machlab/morph-one/worker.mjs', 'apps/machlab/tools/node-worker.mjs'].map((p) => join(lab, p)));
if (lost.length) throw new Error(`Gói thiếu tệp mà chính nó nạp:\n${lost.join('\n')}`);

// ------------------------------------------------------------------- Node
const nodeDir = join(root, 'app/node');
mkdirSync(nodeDir);
if (windows) {
  const zip = join(out, 'node.zip');
  if (values['node-zip']) cpSync(resolve(values['node-zip']), zip);
  else {
    const answer = await fetch(`https://nodejs.org/dist/v${NODE.version}/${NODE.zip}.zip`);
    if (!answer.ok) throw new Error(`Không tải được Node: ${answer.status}`);
    writeFileSync(zip, Buffer.from(await answer.arrayBuffer()));
  }
  if (sha256(zip) !== NODE.sha256) throw new Error('Tệp Node tải về sai mã SHA-256');
  run(join(process.env.SystemRoot, 'System32/tar.exe'), ['-xf', 'node.zip', `${NODE.zip}/node.exe`, `${NODE.zip}/LICENSE`], { cwd: out }); // tên tương đối: tar.exe không mở được đường dẫn có dấu
  put(join(out, NODE.zip, 'node.exe'), join(nodeDir, 'node.exe'), { from: 'node', at: 'node.exe' });
  put(join(out, NODE.zip, 'LICENSE'), join(root, 'LICENSES/node.txt'), { from: 'node', at: 'LICENSE' });
  rmSync(join(out, NODE.zip), { recursive: true });
  rmSync(zip);
} else put(process.execPath, join(nodeDir, 'node'), { from: 'node', at: 'node của máy đang dựng, chỉ để thử kịch bản' });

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
fromLab(`${HERE}/README-VI.txt`, join(root, 'README-VI.txt'), 'bom+crlf');
fromLab(`${HERE}/Start-Hardware-Studio.cmd`, join(root, 'Start-Hardware-Studio.cmd'), 'crlf');
// Chỉ có ảnh. Đáp án và nhật ký kiểm thử không nằm trong ứng dụng, vì AI có thể đọc được nó.
// thu-ai là hướng dẫn và công cụ cho người thử AI, để cạnh ứng dụng chứ không ở trong.
for (const [dir, to] of [['Ban-ve-mau', join(root, 'Ban-ve-mau')], ['thu-ai', join(out, 'thu-ai')]]) {
  for (const path of tracked(`${HERE}/${dir}`)) fromLab(path, join(to, path.slice(`${HERE}/${dir}/`.length)), path.endsWith('.cmd') ? 'crlf' : undefined);
}

const inLab = (path) => join(lab, 'apps/machlab', path);
const lightElfs = JSON.parse(readFileSync(inLab('firmware/prebuilt/manifest.json'), 'utf8'));
const digitElf = JSON.parse(readFileSync(inLab('morph-one/firmware/prebuilt/manifest.json'), 'utf8'));
const axisElf = JSON.parse(readFileSync(inLab('truc/firmware/prebuilt/manifest.json'), 'utf8'));
const engine = JSON.parse(readFileSync(inLab('engine/engine.json'), 'utf8'));
// Hỏi chính tệp vừa dựng nó giữ được gì. Thiếu khả năng của vòng 7 thì gói vẫn dựng được để
// thử, nhưng manifest ghi rõ và cổng giao từ chối.
const { Session } = await import(pathToFileURL(inLab('mcp/integration/session.mjs')));
const probe = join(out, 'hoi-cad');
mkdirSync(probe);
const session = new Session('dong-goi', { command: programs[1], args: ['--data-dir', join(probe, 'cad')], cwd: probe }, { log: join(probe, 'mcp.txt'), timeoutMs: 30000, name: 'dong-goi' });
let designContract;
try { await session.open(); designContract = readContract(await session.call('cad_capabilities')); } finally { await session.close(); }
rmSync(probe, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

const pathContract = join(cad, 'docs/round11-contract.json');
const manifest = {
  schema: 'hardware-studio.release-manifest', version: VERSION, platform: `${process.platform}-${process.arch}`,
  kind: values.personal ? 'PERSONAL_BUILD' : 'INTERNAL_PREVIEW',
  internal: values.personal ? 'Bản cá nhân, dựng từ mã nguồn trên máy của người dùng, không để phát hành' : 'Bản nội bộ để xem thử, chưa phát hành',
  signed: Boolean(signature), signature,
  labwired, cad3d,
  build: { id: process.env.GITHUB_RUN_ID ?? 'local', attempt: process.env.GITHUB_RUN_ATTEMPT ?? null, at: new Date().toISOString(), image: process.env.ImageOS ?? null, imageVersion: process.env.ImageVersion ?? null },
  toolchain: { node: windows ? NODE.version : process.versions.node, nodeZipSha256: windows ? NODE.sha256 : null, rustForCad: rustc, rustTarget: cadTarget, rustflags: saidFlags, avr: lightElfs.toolchain },
  sha256: {
    ...Object.fromEntries(programs.map((p) => [relative(root, p).replaceAll('\\', '/'), sha256(p)])),
    wasm: sha256(inLab('engine/labwired_wasm_bg.wasm')),
    'chu-so.elf': sha256(inLab(`morph-one/firmware/prebuilt/${digitElf.file}`)),
    [axisElf.file]: sha256(inLab(`truc/firmware/prebuilt/${axisElf.file}`)),
    ...Object.fromEntries(['bat50-tat50', 'bat40-tat60'].map((id) => { const p = lightElfs.presets.find((x) => x.id === id); return [p.file, sha256(inLab(`firmware/prebuilt/${p.file}`))]; })),
  },
  engineCommit: engine.commit,
  designContract,
  // Hợp đồng đường mục tiêu của đúng commit CAD3D này; null là commit đó chưa có.
  pathContract: existsSync(pathContract) ? { file: 'docs/round11-contract.json', sha256: sha256(pathContract) } : null,
  dlls,
  components: { npm: npm.length, licenses: 'LICENSES/' },
  beforePublicRelease: 'LICENSES/CAN-XEM-LAI.txt',
};
writeFileSync(join(root, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

made(join(root, 'release-manifest.json'));
const wasm = values['wasm-crates'] ? JSON.parse(readFileSync(resolve(values['wasm-crates']), 'utf8')) : crates(REPO, 'wasm32-unknown-unknown', ['labwired-wasm']);
const licenseOf = new Map(npm.map((p) => [`${p.name}@${p.version}`, p.license]));
const parts = sbom({
  version: VERSION, labwired: labwired.sha, cad3d: cad3d.sha, rustc, node: { version: manifest.toolchain.node, sha256: manifest.toolchain.nodeZipSha256 }, avr: lightElfs.toolchain,
  npm: Object.values(packages).map((p) => ({ ...p, license: licenseOf.get(`${p.name}@${p.version}`) })), rust: [wasm, crates(apps, cadTarget, ['cad3d-mcp', 'plate-studio'])],
});
writeFileSync(join(root, 'LICENSES/sbom.cdx.json'), `${JSON.stringify(parts, null, 1)}\n`);
made(join(root, 'LICENSES/sbom.cdx.json'));

const all = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
writeFileSync(join(root, 'SHA256SUMS'), all.map((f) => `${sha256(join(root, f))}  ${f}\n`).join(''));
made(join(root, 'SHA256SUMS'));

// Danh mục mọi tệp sẽ nén, cả thu-ai. Nó và bảng thành phần nằm ngoài ZIP để so với ZIP.
const report = join(out, 'bao-cao');
mkdirSync(report);
const listed = ['Hardware-Studio-AI', 'thu-ai'].flatMap((top) => readdirSync(join(out, top), { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory()).map((f) => {
  const path = join(f.parentPath, f.name);
  const from = came.get(packed(path));
  if (!f.isFile() || !from) throw new Error(`Không rõ nguồn của ${packed(path)}`);
  return { path: packed(path), bytes: statSync(path).size, sha256: sha256(path), ...from };
})).sort((a, b) => (a.path < b.path ? -1 : 1));
writeFileSync(join(report, 'danh-muc-tep.json'), `${JSON.stringify({
  schema: SCHEMA, version: 1, at: manifest.build.at, build: manifest.build,
  sources: {
    'labwired-core': { type: 'git', repo: labwired.repo, commit: labwired.sha },
    cad3d: { type: 'git', repo: cad3d.repo, commit: cad3d.sha },
    node: windows ? { type: 'node', ...NODE } : { type: 'local' },
    npm: { type: 'npm', lockfile: 'apps/machlab/mcp/package-lock.json' },
    'cad3d-build': { type: 'cargo', repo: cad3d.repo, commit: cad3d.sha, rustc, target: cadTarget, flags: saidFlags },
    engine: { type: 'wasm-pack', repo: labwired.repo, commit: engine.commit },
    build: { type: 'generated', by: `${HERE}/build.mjs` },
  },
  packages, files: listed,
}, null, 1)}\n`);
for (const name of ['release-manifest.json', 'LICENSES/sbom.cdx.json', 'README-VI.txt']) cpSync(join(root, name), join(report, name.split('/').pop()));
const bytes = all.reduce((n, f) => n + statSync(join(root, f)).size, 0);
const longest = all.reduce((a, b) => (b.length > a.length ? b : a));
console.log(JSON.stringify({ ...manifest, files: all.length, megabytes: Math.round(bytes / 1e6), longestPath: longest.length }, null, 2));
// Người dùng có thể giải nén sâu trong Desktop; Windows Explorer dừng ở 260 ký tự.
console.log(designContract.ok ? 'CAD3D có đủ khả năng của vòng 7.' : `CAD3D THIẾU khả năng của vòng 7 (${designContract.missing.join(', ')}): gói này chỉ để thử, cổng giao sẽ từ chối.`);
if (longest.length > 150) throw new Error(`Đường dẫn quá dài: ${longest}`);
