#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Gói ứng dụng vào dist/: bản web (chạy offline bằng service worker) và một tệp
// HTML duy nhất mở được từ USB. Cả hai dùng cùng worker, WASM và ELF.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
const DIST = join(APP, 'dist');
const BOARD = 'configs/systems/arduino-nano.yaml';
const CHIP = 'configs/chips/atmega328p.yaml';
const read = (path) => readFileSync(path);
const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex');

if (!existsSync(join(APP, 'engine/labwired_wasm_bg.wasm'))) {
  console.error('Chưa có engine/. Chạy: npm run engine');
  process.exit(1);
}

const firmware = JSON.parse(read(join(APP, 'firmware/prebuilt/manifest.json')));
const elfs = {};
for (const preset of firmware.presets) {
  const elf = read(join(APP, 'firmware/prebuilt', preset.file));
  if (sha256(elf) !== preset.sha256) throw new Error(`${preset.file} khác mã băm trong manifest. Chạy: npm run firmware`);
  elfs[preset.id] = elf.toString('base64');
}
if (sha256(read(join(APP, 'firmware', firmware.source))) !== firmware.sourceSha256) throw new Error('Nguồn firmware đã đổi nhưng ELF chưa dịch lại. Chạy: npm run firmware');

const wasm = read(join(APP, 'engine/labwired_wasm_bg.wasm'));
const systemYaml = read(join(REPO, BOARD), 'utf8').toString();
const chipYaml = read(join(REPO, CHIP), 'utf8').toString();
const boardIo = [{ id: 'status_led', peripheral: 'portb', pin: 5, active_high: true }];
// Bản sao nhỏ này để cổng kiểm chứng đọc; phải đúng với YAML mà engine nạp.
if (!/id: "status_led"\s+kind: "led"\s+peripheral: "portb"\s+pin: 5\b[\s\S]*?active_high: true/.test(systemYaml)) throw new Error('status_led trong manifest của bo đã đổi');

const release = {
  app: JSON.parse(read(join(APP, 'package.json'))).version,
  engine: { ...JSON.parse(read(join(APP, 'engine/engine.json'))), wasmSha256: sha256(wasm), wasmBytes: wasm.length, wasmGzipBytes: gzipSync(wasm, { level: 9 }).length },
  board: BOARD,
  chip: CHIP,
  boardSha256: sha256(systemYaml, '\0', chipYaml),
  boardIo,
  protocol: firmware.protocol,
  firmwareSourceSha256: firmware.sourceSha256,
  toolchain: firmware.toolchain,
  presets: firmware.presets.map(({ id, sense, onPct, offPct, onCode, offCode, sha256: hash }) => ({ id, sense, onPct, offPct, onCode, offCode, sha256: hash })),
};
const lab = JSON.stringify({ release, systemYaml, chipYaml, elfs });

const common = { bundle: true, minify: true, write: false, absWorkingDir: APP, target: ['chrome92', 'firefox101', 'safari15.4'], jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none' };
const text = (r) => r.outputFiles[0].text;
// Đường dẫn .wasm mặc định của wasm-bindgen không được dùng: worker luôn nhận byte.
const worker = text(await build({ ...common, entryPoints: ['src/worker.js'], format: 'iife', define: { 'import.meta.url': '"about:blank"' } }));
const app = (standalone) => build({ ...common, entryPoints: ['src/main.jsx'], format: 'iife', define: { STANDALONE: String(standalone) } }).then(text);

const FONTS = [400, 700].flatMap((w) => ['vietnamese', 'latin'].map((subset) => ({ w, subset, file: `be-vietnam-pro-${subset}-${w}-normal.woff2` })));
const RANGE = {
  vietnamese: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
const fontPath = (f) => join(APP, 'node_modules/@fontsource/be-vietnam-pro/files', f.file);
const fontCss = (url) => FONTS.map((f) => `@font-face{font-family:"Be Vietnam Pro";font-weight:${f.w};font-display:swap;src:url(${url(f)}) format("woff2");unicode-range:${RANGE[f.subset]}}`).join('\n');
const css = read(join(APP, 'src/style.css')).toString();
const notices = read(join(APP, 'THIRD_PARTY.md')).toString();
const shell = read(join(APP, 'src/index.html')).toString();

rmSync(DIST, { recursive: true, force: true });
const files = {};
const put = (path, data) => {
  const buf = Buffer.from(data);
  mkdirSync(dirname(join(DIST, path)), { recursive: true });
  writeFileSync(join(DIST, path), buf);
  files[path] = { bytes: buf.length, sha256: sha256(buf) };
};

// --- Tệp mang đi ---
const escapeScript = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const standalone = shell
  .replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`)
  .replace('<!--HEAD-->', () => `<style>${fontCss((f) => `data:font/woff2;base64,${read(fontPath(f)).toString('base64')}`)}\n${css}</style>`);
const standaloneApp = await app(true);
put('mach-lab-mot-tep.html', standalone.replace('<!--BODY-->', () => [
  `<script type="application/json" id="lab-data">${escapeScript(lab)}</script>`,
  `<script type="text/plain" id="lab-worker">${escapeScript(worker)}</script>`,
  `<script type="application/octet-stream" id="lab-wasm">${gzipSync(wasm, { level: 9 }).toString('base64')}</script>`,
  `<script>${escapeScript(standaloneApp)}</script>`,
].join('\n')));

// --- Bản web ---
put('app.js', await app(false));
put('worker.js', worker);
put('lab.json', lab);
put('labwired.wasm', wasm);
for (const f of FONTS) put(`fonts/${f.file}`, read(fontPath(f)));
put('style.css', `${fontCss((f) => `fonts/${f.file}`)}\n${css}`);
put('GIAY-PHEP.txt', `${read(join(REPO, 'LICENSE'))}\n\n${notices}\n\n${read(join(APP, 'node_modules/@fontsource/be-vietnam-pro/LICENSE'))}\n\n${read(join(APP, 'node_modules/preact/LICENSE'))}`);
put('index.html', shell
  .replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'none'; base-uri 'none'">`)
  .replace('<!--HEAD-->', '<link rel="stylesheet" href="style.css">')
  .replace('<!--BODY-->', '<script src="app.js"></script>'));

const offline = Object.keys(files).filter((f) => f !== 'mach-lab-mot-tep.html');
const buildId = sha256(...Object.entries(files).map(([k, v]) => `${k}:${v.sha256}\n`)).slice(0, 16);
put('sw.js', read(join(APP, 'src/sw.js')).toString()
  .replace('__BUILD__', buildId)
  .replace('__FILES__', JSON.stringify(['./', ...offline])));
writeFileSync(join(DIST, 'release.json'), `${JSON.stringify({ buildId, ...release, files }, null, 2)}\n`);
console.log(`dist/ xong, bản ${buildId}. WASM ${(wasm.length / 1e6).toFixed(1)} MB, nén ${(release.engine.wasmGzipBytes / 1e6).toFixed(1)} MB.`);
