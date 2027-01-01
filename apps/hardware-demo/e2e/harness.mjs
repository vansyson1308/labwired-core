// SPDX-License-Identifier: MIT
// Phần dùng chung của các phép thử trên gói đã giải nén. Chạy: node <phép thử>.mjs GÓI BẰNG_CHỨNG
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

export const windows = process.platform === 'win32';
export const root = realpathSync(process.argv[2]);
export const out = resolve(process.argv[3]);
mkdirSync(out, { recursive: true });
export const program = (name) => join(root, 'app/cad3d', name + (windows ? '.exe' : ''));
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

export const report = { status: 'failed', platform: `${process.platform}-${process.arch}`, root, startedAt: new Date().toISOString(), steps: [], startupMs: [], timings: {}, connections: [], browserRequests: [] };
const began = performance.now();
const lines = [];
export const log = (text) => { const line = `${((performance.now() - began) / 1000).toFixed(1).padStart(6)} s  ${text}`; lines.push(line); console.log(line); };
export const step = (name, detail) => { report.steps.push({ step: name, ...(detail && { detail }) }); log(`đạt  ${name}`); };
export async function until(what, check, ms = 30000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { try { const v = await check(); if (v) return v; } catch (error) { last = error; } }
  throw new Error(`Hết giờ chờ: ${what}${last ? ` (${last.message})` : ''}`);
}

// ------------------------------------------------------------- tiến trình
// exit 0: lệnh cuối không tìm thấy gì không phải là lỗi; lỗi thật đã dừng ở 'Stop'.
export const powershell = (script) => execFileSync(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}; exit 0`], { encoding: 'utf8', windowsHide: true });
export const list = (text) => (text.trim() ? [JSON.parse(text)].flat() : []);
/** Mọi tiến trình có tệp chạy nằm trong thư mục này. */
export function processes(dir = root) {
  if (windows) return list(powershell('Get-CimInstance Win32_Process | Where-Object ExecutablePath | Select-Object ProcessId,ParentProcessId,ExecutablePath | ConvertTo-Json -Compress')).filter((p) => p.ExecutablePath.toLowerCase().startsWith((dir + sep).toLowerCase())).map((p) => ({ pid: p.ProcessId, parent: p.ParentProcessId, path: relative(dir, p.ExecutablePath) }));
  return readdirSync('/proc').filter((n) => /^\d+$/.test(n)).flatMap((n) => { try { const path = readlinkSync(`/proc/${n}/exe`); return path.startsWith(dir + sep) ? [{ pid: Number(n), parent: Number(/^PPid:\s+(\d+)/m.exec(readFileSync(`/proc/${n}/status`, 'utf8'))[1]), path: relative(dir, path) }] : []; } catch { return []; } });
}
export function watchConnections() {
  if (!windows) return;
  const pids = processes().map((p) => p.pid);
  if (pids.length) report.connections.push(...list(powershell(`Get-NetTCPConnection -OwningProcess ${pids.join(',')} -ErrorAction SilentlyContinue | Select-Object LocalAddress,RemoteAddress,RemotePort,@{n='State';e={"$($_.State)"}},OwningProcess | ConvertTo-Json -Compress`)));
}
export const kill = (pid) => (windows ? execFileSync(join(process.env.SystemRoot, 'System32/taskkill.exe'), ['/F', '/PID', String(pid)]) : process.kill(pid, 'SIGKILL'));
export const gone = (dir = root) => until('mọi tiến trình của ứng dụng dừng', () => processes(dir).length === 0, 15000);

/** CAD3D không nói đường dẫn máy, chỉ nói `<exports>/TÊN`. Tệp đó nằm trong kho đã khai cho máy chủ. */
export const exported = (server, file) => {
  assert.match(file, /^<exports>\/[^/\\]+$/);
  return join(server.args[server.args.indexOf('--data-dir') + 1], 'exports', file.slice('<exports>/'.length));
};

let homes = 0;
export const newHome = () => { homes += 1; const home = join(out, 'du-lieu', `nha ${homes}`); mkdirSync(home, { recursive: true }); return home; };
/** Môi trường tối thiểu của Windows: không có gì từ toolchain của máy chạy thử. */
export function plainEnv(extra) {
  const base = Object.fromEntries(['SystemRoot', 'windir', 'SystemDrive', 'ComSpec', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'HOME', 'ProgramFiles', 'ProgramData'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  const system = windows ? `${process.env.SystemRoot}\\System32;${process.env.SystemRoot};${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0` : '/usr/bin:/bin';
  return { ...base, PATH: system, ...extra };
}
/** Mở như bấm đúp. Tệp .cmd chạy tới khi ứng dụng tắt. */
export function launch(home, { dir = root, env = {} } = {}) {
  const options = { cwd: tmpdir(), env: plainEnv({ HARDWARE_STUDIO_DATA: home, HARDWARE_STUDIO_NO_OPEN: '1', ...env }), stdio: 'ignore', windowsHide: true };
  const child = windows
    ? spawn(process.env.ComSpec, ['/d', '/s', '/c', `""${join(dir, 'Start-Hardware-Studio.cmd')}""`], { ...options, windowsVerbatimArguments: true })
    : spawn(join(dir, 'app/node/node'), [join(dir, 'app/lab/apps/hardware-demo/start.mjs')], options);
  return new Promise((done) => { child.on('exit', (code) => done(code)); });
}
export const lockOf = (home) => JSON.parse(readFileSync(join(home, 'dang-chay.json'), 'utf8'));
export const stateOf = async (port) => (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
export const settled = (state) => Object.values(state.parts).every((p) => !['waiting', 'starting'].includes(p.status));
export async function start(home, options) {
  // Tệp khóa của lần bị tắt ngang có thể còn đó cho tới khi ứng dụng mới thay nó.
  const old = existsSync(join(home, 'dang-chay.json')) ? lockOf(home).pid : null;
  const from = performance.now();
  launch(home, options);
  const port = await until('ứng dụng mở cổng', () => { const lock = lockOf(home); return lock.pid !== old && lock.port; }, 60000);
  const page = Math.round(performance.now() - from);
  const state = await until('các phần của ứng dụng sẵn sàng', async () => { const s = await stateOf(port); return settled(s) && s; }, 90000);
  const ms = Math.round(performance.now() - from);
  log(`     mở: có trang sau ${page} ms, đủ phần sau ${ms} ms (${Object.entries(state.parts).map(([k, p]) => `${k} ${p.ms ?? '-'}`).join(', ')})`);
  return { port, state, ms, page };
}

// ------------------------------------------------------------------ trang
let browser;
export let context;
export async function openBrowser() {
  const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright-core');
  // Không có locale thì Chromium trên Linux không mở được tệp có dấu trong đường dẫn.
  browser = await chromium.launch(windows ? { channel: 'msedge' } : { executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  report.browser = `${windows ? 'Edge' : 'Chromium'} ${browser.version()}`;
  context = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, reducedMotion: 'reduce' });
  // Trang nội bộ của trình duyệt (edge://…) không phải mạng: ghi riêng, không trộn với http.
  context.on('request', (request) => { const url = new URL(request.url()); if (/^(https?|wss?):$/.test(url.protocol)) report.browserRequests.push(url.host); else if (!['data:', 'blob:'].includes(url.protocol)) (report.browserInternal ??= new Set()).add(`${url.protocol}//${url.host}`); });
}
export async function openPage(port, at = '') {
  const page = await context.newPage();
  page.on('pageerror', (error) => { report.pageError = error.message; });
  await page.goto(`http://127.0.0.1:${port}/${at}`);
  return page;
}

/** Gói còn nguyên từng byte, trang chỉ gọi 127.0.0.1, ứng dụng không nối ra ngoài máy. */
export async function untouched({ connections = true } = {}) {
  const sums = readFileSync(join(root, 'SHA256SUMS'), 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]);
  for (const [name, sha] of sums) assert.equal(sha256(readFileSync(join(root, name))), sha, name);
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length;
  assert.equal(files, sums.length + 1, 'Ứng dụng đã ghi thêm tệp vào thư mục cài đặt');
  step(`Thư mục cài đặt không đổi sau mọi phép thử: ${files} tệp`);
  const local = (a) => ['127.0.0.1', '0.0.0.0', '::', '::1'].includes(a);
  report.browserRequests = Object.fromEntries(Object.entries(Object.groupBy(report.browserRequests, (h) => h)).map(([h, v]) => [h, v.length]));
  assert.deepEqual(Object.keys(report.browserRequests).filter((h) => !h.startsWith('127.0.0.1:')), []);
  assert.deepEqual(report.connections.filter((c) => !local(c.RemoteAddress) || !local(c.LocalAddress) || (c.State === 'Listen' && !['127.0.0.1', '::1'].includes(c.LocalAddress))), []);
  if (windows && connections) assert.ok(report.connections.length > 0, 'Không ghi được kết nối nào để kiểm');
  report.connectionsSeen = report.connections.length;
  if (report.browserInternal) { report.browserInternal = [...report.browserInternal]; log(`     trang nội bộ của trình duyệt: ${report.browserInternal.join(', ')}`); }
  step(`Trang chỉ gọi 127.0.0.1${windows ? `; ${report.connections.length} kết nối đã ghi của ứng dụng đều ở trong máy` : ''}`);
  assert.equal(report.pageError, undefined);
}

export const manifest = JSON.parse(readFileSync(join(root, 'release-manifest.json'), 'utf8'));

/** Chạy một phép thử, ghi report.json và log.txt dù đạt hay hỏng. */
export async function trial(work) {
  report.manifest = manifest;
  try {
    if (windows) assert.deepEqual([manifest.labwired.clean, manifest.cad3d.clean], [true, true]);
    await work();
    report.status = 'passed';
  } catch (error) {
    // Thiếu điều kiện để chạy thì là "chưa chạy", không phải hỏng và càng không phải đạt.
    report.status = error.blocked ? 'blocked' : 'failed';
    report.reason = error.stack;
    log(`${error.blocked ? 'CHƯA CHẠY' : 'HỎNG'}  ${error.stack}`);
    for (const [i, page] of (context?.pages() ?? []).entries()) { log(`     thẻ ${i}: ${page.url()}`); await page.screenshot({ path: join(out, `hong-${i}.png`), fullPage: true }).catch(() => {}); }
    process.exitCode = 1;
  } finally {
    await browser?.close();
    for (const p of processes()) try { kill(p.pid); } catch { /* đã tự dừng theo tiến trình chính */ }
    report.seconds = Math.round((performance.now() - began) / 1000);
    log(report.status);
    writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(join(out, 'log.txt'), `${lines.join('\n')}\n`);
  }
}
