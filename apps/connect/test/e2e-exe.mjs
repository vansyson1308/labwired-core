// SPDX-License-Identifier: MIT
// Tệp cài .exe trên Windows, cài thật vào tài khoản đang chạy: node e2e-exe.mjs BỘ_CÀI.exe THƯ_MỤC_RA [BỘ_CÀI_CŨ.exe]
// Có bộ cài cũ thì cài nó trước, đặt một bản vẽ, rồi đo cả nâng cấp và quay lại.
//
// Ứng dụng và bản vẽ nằm trong một hồ sơ tạm của phép thử. Ba thứ là của tài khoản thật: mục trong Settings, Apps; lối tắt
// Start Menu; và Path. Vì vậy phép thử dừng với BLOCKED khi tài khoản đã có Studio, và cuối lượt so Path với lúc đầu.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

if (process.platform !== 'win32') { console.log('BLOCKED: tệp .exe chỉ cài trên Windows'); process.exit(3); }
const [setup, out, older] = process.argv.slice(2).map((p) => resolve(p));
const system = join(process.env.SystemRoot, 'System32');
const local = join(out, 'hồ sơ có dấu', 'AppData', 'Local');
const home = join(local, 'HardwareStudioAI');
mkdirSync(join(out, 'hồ sơ có dấu', 'AppData', 'Roaming'), { recursive: true });
mkdirSync(local, { recursive: true });
const env = { ...process.env, LOCALAPPDATA: local, HARDWARE_STUDIO_NO_OPEN: '1' };
delete env.HARDWARE_STUDIO_HOME;
const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\HardwareAIStudio';
const reg = (...a) => { const r = spawnSync(join(system, 'reg.exe'), a, { encoding: 'utf8', windowsHide: true }); return r.status ? null : r.stdout; };
/** Path của tài khoản, đúng kiểu và đúng chữ; không có thì null. Đọc qua `reg export` vì `reg query` in bằng bảng mã cũ, mất dấu. */
const userPath = () => {
  const file = join(out, 'moi-truong.reg');
  assert.notEqual(reg('export', 'HKCU\\Environment', file, '/y'), null, 'không đọc được HKCU\\Environment');
  const text = readFileSync(file, 'utf16le').replace(/\\\r?\n\s*/g, '');
  rmSync(file);
  const plain = /^"Path"="(.*)"\r?$/im.exec(text);
  if (plain) return `REG_SZ ${plain[1].replace(/\\(.)/g, '$1')}`;
  const hex = /^"Path"=hex\(2\):([0-9a-f,]*)/im.exec(text);
  return hex ? `REG_EXPAND_SZ ${Buffer.from(hex[1].replaceAll(',', ''), 'hex').toString('utf16le').replace(/\0+$/, '')}` : null;
};
const run = (file, ...args) => { const at = Date.now(); const r = spawnSync(file, args, { env, windowsHide: true, timeout: 240000 }); return { code: r.status, seconds: Math.round((Date.now() - at) / 100) / 10 }; };
const step = async (name, work) => { try { const more = await work(); console.log(`ĐẠT  ${name}${more ? `: ${more}` : ''}`); } catch (error) { console.log(`HỎNG  ${name}\n${error.message}`); const log = join(home, 'nhat-ky-cai/bo-cai-exe.txt'); if (existsSync(log)) console.log(readFileSync(log, 'utf8').slice(-2500)); process.exit(1); } };
const times = {};
const state = () => JSON.parse(readFileSync(join(home, 'ca-nhan.json'), 'utf8'));
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

if (reg('query', KEY)) { console.log('BLOCKED: tài khoản này đã cài Hardware AI Studio bằng tệp .exe. Dùng một tài khoản Windows khác.'); process.exit(3); }
const before = userPath();
writeFileSync(join(out, 'path-truoc.txt'), String(before === null ? 'không có' : before.split(';').length));

const drawing = join(home, 'workspaces/v1/cad/ghi-chu-truoc-nang-cap.txt');
if (older) await step('cài bản trước, rồi nâng cấp: im lặng thì không tự đổi', () => {
  const r = run(older, '/S');
  assert.equal(r.code, 0, `mã thoát ${r.code}`);
  times.older = r.seconds;
  mkdirSync(join(drawing, '..'), { recursive: true });
  writeFileSync(drawing, 'của tôi, từ bản trước');
  assert.equal(run(setup, '/S').code, 3);
  return `${r.seconds} giây`;
});
const first = older ? state().current.id : null;
await step('cài im lặng, kèm lệnh cho plugin', () => {
  const r = run(setup, '/S', '/PLUGIN=1', ...(older ? ['/DOIBAN=1'] : []));
  times.install = r.seconds;
  assert.equal(r.code, 0, `mã thoát ${r.code}`);
  assert.match(readFileSync(join(home, 'nhat-ky-cai/bo-cai-exe.txt'), 'utf8'), /KẾT QUẢ: PASS/);
  return `${r.seconds} giây`;
});
// Bảng của lần dựng: THANH_PHAN, THANH_PHAN_SHA (mã của chính bảng, đưa từ nơi khác) và THANH_PHAN_GOI (gói ZIP cùng lần dựng).
if (process.env.THANH_PHAN) await step('bản đã cài trùng từng byte với gói trong bảng thành phần', () => {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '../phat-hanh/thanh-phan.mjs'), 'da-cai', '--bang', process.env.THANH_PHAN, '--bang-sha', process.env.THANH_PHAN_SHA, '--goi', process.env.THANH_PHAN_GOI, '--goc', home], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  return r.stdout.trim().split('\n').at(-1);
});
else console.log('NOT_RUN  bản đã cài trùng từng byte với gói: không được đưa bảng thành phần');
await step('mục trong Settings, Apps và Path của riêng tài khoản', () => {
  const said = reg('query', KEY);
  for (const k of ['DisplayName', 'DisplayVersion', 'Publisher', 'UninstallString', 'QuietUninstallString']) assert.match(said, new RegExp(`${k}\\s+REG_SZ\\s+\\S`));
  const now = userPath();
  assert.ok(now.toLowerCase().includes(join(home, 'bin').toLowerCase()), 'Path chưa có thư mục lệnh');
  if (before) assert.ok(now.includes(before.replace(/^REG_\w+ /, '').replace(/;$/, '')), 'Path cũ bị đổi');
});
await step('lệnh cho plugin mở được đúng bộ công cụ, không cần Node của máy', async () => {
  // Windows không phân biệt hoa thường: còn sót một biến PATH kiểu khác thì phép thử lại dùng Path của máy.
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => k.toLowerCase() !== 'path'));
  const child = spawn('hardware-ai-studio-mcp', ['--from', 'claude'], { env: { ...clean, Path: `${join(home, 'bin')};${system}` }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let err = '';
  child.on('error', (e) => { err += e.code; });
  child.stderr.setEncoding('utf8').on('data', (t) => { err += t; });
  const waiting = new Map();
  let n = 0;
  createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)?.(m); });
  const ask = (method, params = {}) => new Promise((done, fail) => { n += 1; waiting.set(n, done); setTimeout(() => fail(new Error(`${method} không trả lời. ${err}`)), 60000).unref(); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'thu', version: '1' } });
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const { tools } = (await ask('tools/list')).result;
  const { result } = await ask('tools/call', { name: 'lab_run_light', arguments: { preset: 'bat40-tat60', samples: [80, 51, 20, 51, 80] } });
  child.stdin.end();
  await new Promise((done) => { child.on('exit', done); setTimeout(done, 8000).unref(); });
  child.kill();
  assert.equal(tools.length, 39);
  assert.deepEqual((result.structuredContent ?? JSON.parse(result.content[0].text)).outputs, [0, 0, 1, 1, 0]);
  return '39 công cụ';
});
if (older) await step('quay lại bản trước rồi lên lại bản này: bản vẽ nguyên từng byte', () => {
  const now = state().current.id;
  assert.notEqual(now, first);
  assert.equal(readFileSync(drawing, 'utf8'), 'của tôi, từ bản trước');
  const kit = join(home, 'cong-cu', readFileSync(join(home, 'bin/ban.txt'), 'utf8').trim());
  const back = run(join(kit, 'node.exe'), join(kit, 'bo-cai/apps/connect/installer/cai.mjs'), 'rollback');
  assert.equal(back.code, 0, `quay lại: mã ${back.code}`);
  assert.equal(state().current.id, first);
  assert.equal(readFileSync(drawing, 'utf8'), 'của tôi, từ bản trước');
  assert.equal(run(setup, '/S', '/DOIBAN=1').code, 0);
  assert.equal(state().current.id, now);
  times.rollback = back.seconds;
  return `${back.seconds} giây`;
});
await step('cài lại đúng bản này', () => { const r = run(setup, '/S'); assert.equal(r.code, 0); times.again = r.seconds; return `${r.seconds} giây`; });
await step('đang có bản khác: cài im lặng dừng lại, chỉ đổi khi được nói rõ', () => {
  const file = join(home, 'ca-nhan.json');
  const state = JSON.parse(readFileSync(file, 'utf8'));
  const real = state.current.lab;
  state.current.lab = 'f'.repeat(40);
  writeFileSync(file, JSON.stringify(state, null, 2));
  assert.equal(run(setup, '/S').code, 3);
  state.current.lab = real;
  writeFileSync(file, JSON.stringify(state, null, 2));
});
await step('gỡ: hết ứng dụng, lối tắt, Path như cũ; bản vẽ còn', async () => {
  const mine = join(home, 'workspaces/v1/cad/ghi-chu-cua-toi.txt');
  writeFileSync(mine, 'của tôi');
  const r = run(join(home, 'go/go-cai-dat.exe'), '/S');
  times.remove = r.seconds;
  // Trình gỡ của NSIS tự chép ra chỗ tạm rồi mới làm, nên tệp gốc biến mất là dấu hiệu đã xong.
  for (const until = Date.now() + 90000; Date.now() < until && (existsSync(join(home, 'go/go-cai-dat.exe')) || reg('query', KEY)); await pause(500));
  const said = join(home, 'nhat-ky-cai/go-cai-dat.txt'); // trình gỡ dừng giữa chừng thì lý do nằm ở đây, không ở nhật ký cài
  assert.equal(reg('query', KEY), null, `còn mục trong Settings, Apps. Trình gỡ nói: ${existsSync(said) ? readFileSync(said, 'utf8').slice(-1500) : 'chưa ghi gì'}`);
  for (const d of ['bin', 'cong-cu', 'go']) assert.ok(!existsSync(join(home, d)), `còn thư mục ${d}`);
  assert.equal(readFileSync(mine, 'utf8'), 'của tôi');
  assert.equal(userPath(), before, 'Path không trở lại như trước khi cài');
  return `mã ${r.code}; còn ${readdirSync(home).join(', ')}`;
});
writeFileSync(join(out, 'thoi-gian.json'), `${JSON.stringify({ on: process.env.RUNNER_NAME ? 'Windows Server trên máy CI' : 'Windows', silent: true, seconds: times }, null, 2)}\n`);
console.log(`GIÂY ${JSON.stringify(times)}`);
