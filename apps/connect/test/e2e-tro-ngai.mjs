// SPDX-License-Identifier: MIT
// Những trở ngại trên máy người dùng, qua gói thật và trong hồ sơ tạm: cổng quen bị chương trình khác giữ, bấm mở hai
// lần cùng lúc, trang cũ trong bộ nhớ đệm, và tệp cấu hình của client bị cấm ghi.
//
//   node e2e-tro-ngai.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, base, step, state, lock } = p;
const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
const run = (...args) => new Promise((done) => {
  const child = spawn(node, [cai, ...args], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
  child.on('close', (code) => { p.log(`>>> ${args.join(' ')}: mã ${code}\n${said.trimEnd().replace(/^/gm, '    ')}`); done({ code, said }); });
});
const ok = async (...args) => { const r = await run(...args); assert.equal(r.code, 0, r.said); return r; };
const url = () => `http://127.0.0.1:${lock().port}`;
const api = async () => (await fetch(`${url()}/api/state`)).json();
const wait = async (what, test, ms = 30000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await test()) return; await new Promise((r) => { setTimeout(r, 200); }); } throw new Error(`Quá ${ms / 1000} giây: ${what}`); };

// Cấm ghi thật bằng quyền của hệ, không giả lỗi. Quyền của hồ sơ tạm này, trả lại khi xong.
const who = windows ? execFileSync(join(process.env.SystemRoot, 'System32/whoami.exe'), { encoding: 'utf8' }).trim() : null;
const icacls = (...args) => execFileSync(join(process.env.SystemRoot, 'System32/icacls.exe'), args, { stdio: 'ignore' });
const deny = (dir) => (windows ? icacls(dir, '/deny', `${who}:(OI)(CI)(WD,AD,DE,DC)`) : execFileSync('chattr', ['-R', '+i', dir], { stdio: 'ignore' }));
const allow = (dir) => (windows ? icacls(dir, '/remove:d', who, '/t') : execFileSync('chattr', ['-R', '-i', dir], { stdio: 'ignore' }));

const squatter = createServer((_, res) => res.end('chương trình khác'));
let denied = null;
try {
  // 1. Cổng quen của bàn làm việc CAD3D đã có chủ.
  const mine = await new Promise((done) => { squatter.once('error', () => done(false)); squatter.listen(7414, '127.0.0.1', () => done(true)); });
  await ok('install');
  await wait('mọi phần sẵn sàng', async () => Object.values((await api()).parts).every((x) => x.status === 'ready'));
  const { workshop } = await api();
  assert.notEqual(new URL(workshop.url).port, '7414');
  if (mine) assert.equal(await (await fetch('http://127.0.0.1:7414/')).text(), 'chương trình khác');
  step('Cổng 7414 bận: ứng dụng dùng cổng khác, chương trình kia không bị đụng');

  // 2. Trình duyệt không được giữ trang của bản cũ.
  for (const path of ['/', '/ket-noi.js', '/api/state']) assert.equal((await fetch(url() + path)).headers.get('cache-control'), 'no-store', path);
  step('Trang, mã và trạng thái đều no-store: đổi bản thì không còn trang cũ trong bộ nhớ đệm');

  // 3. Bấm lối tắt hai lần.
  await fetch(`${url()}/api/quit`, { method: 'POST', headers: { origin: url(), 'content-type': 'application/json' }, body: '{}' });
  await wait('ứng dụng tắt', () => !existsSync(join(base, 'dang-chay.json')));
  const both = await Promise.all([run('mo'), run('mo')]);
  assert.ok(both.some((r) => r.code === 0), 'Không lần mở nào được');
  const { pid, port } = lock();
  assert.ok(p.alive(pid));
  await wait('mọi phần sẵn sàng', async () => Object.values((await api()).parts).every((x) => x.status === 'ready'));
  await ok('mo');
  assert.deepEqual([lock().pid, lock().port], [pid, port]);
  step('Mở hai lần cùng lúc: chỉ một ứng dụng chạy, mở thêm thì về đúng nó', `mã ${both.map((r) => r.code).join(' và ')}`);

  // 4. Tệp cấu hình bị cấm ghi: dừng, nói rõ, không đổi gì. Trả quyền thì nối được.
  const { configFile } = p.handsOf('codex');
  const dir = dirname(configFile);
  mkdirSync(dir, { recursive: true });
  const theirs = '# của tôi\nmodel = "x"\n';
  writeFileSync(configFile, theirs);
  denied = dir;
  try { deny(dir); } catch (error) { denied = null; p.log(`KHÔNG CHẠY  Cấm ghi: máy này không đặt được quyền (${error.code ?? error.status})`); }
  if (denied) {
    const no = await run('connect', 'codex', '--dong-y');
    assert.notEqual(no.code, 0);
    assert.doesNotMatch(no.said, /^\s+at .*:\d+:\d+/m, 'Lộ dấu vết lỗi nội bộ');
    assert.ok(no.said.includes(configFile) || no.said.includes(dir), 'Không nói tệp nào bị cấm');
    assert.equal(readFileSync(configFile, 'utf8'), theirs);
    assert.deepEqual(readdirSync(dir), ['config.toml']);
    assert.ok(!state().clients?.codex);
    allow(dir); denied = null;
    await ok('connect', 'codex', '--dong-y');
    assert.ok(readFileSync(configFile, 'utf8').startsWith(theirs.trimEnd()));
    step('Tệp cấu hình bị cấm ghi: dừng, chỉ đúng tệp, không đổi và không để rác; trả quyền thì nối được');
  }
  p.finish();
} catch (error) { p.finish(error); } finally { if (denied) try { allow(denied); } catch { /* hồ sơ tạm */ } squatter.close(); }
if (process.exitCode) process.exit();
