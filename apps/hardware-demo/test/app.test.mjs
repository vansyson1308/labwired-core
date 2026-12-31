// SPDX-License-Identifier: MIT
// Trang điều khiển, khóa một ứng dụng, kiểm gói. Không cần CAD3D.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { serve } from '../http.mjs';
import { checkPackage } from '../layout.mjs';
import { claim } from '../lock.mjs';
import { reportPage } from '../report.mjs';
import { Problem } from '../studio.mjs';

const dir = mkdtempSync(join(tmpdir(), 'ứng dụng '));
const closers = [];
after(() => { for (const close of closers) close(); rmSync(dir, { recursive: true, force: true }); });

async function web(more = {}) {
  const studio = Object.assign(new EventEmitter(), { state: { parts: {}, run: null }, runs: new Map([['lan-1', { folder: dir }]]), ran: [], run(body) { this.ran.push(body); if (body.bad) throw new Problem('input', 'sai'); return { id: 'lan-2' }; }, stop() {}, start(p) { this.ran.push(p); } });
  let quits = 0;
  const w = await serve({ ...more, studio, about: {}, instance: 'i', quit: () => { quits += 1; } });
  closers.push(w.close);
  const ask = (method, path, { body, ...headers } = {}) => new Promise((done, failed) => {
    const req = request({ host: '127.0.0.1', port: w.port, method, path, headers: { host: `127.0.0.1:${w.port}`, ...headers } }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; }).on('end', () => done({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', failed).end(body);
  });
  return { studio, ask, origin: `http://127.0.0.1:${w.port}`, port: w.port, quits: () => quits };
}

describe('trang điều khiển', () => {
  test('chỉ nhận lệnh từ chính trang này', async () => {
    const { studio, ask, origin, port } = await web();
    const body = '{"kind":"digit","digits":"1"}';
    assert.equal((await ask('POST', '/api/run', { origin, body })).status, 200);
    for (const headers of [{}, { origin: 'http://evil.example' }, { origin: 'null' }, { origin: `http://localhost:${port}` }, { origin, host: `evil.example:${port}` }]) assert.equal((await ask('POST', '/api/run', { body, ...headers })).status, 403);
    assert.equal((await ask('GET', '/', { host: 'evil.example' })).status, 403);
    assert.equal(studio.ran.length, 1);
    for (const bad of ['', '[]', 'null', '{']) assert.equal((await ask('POST', '/api/run', { origin, body: bad })).status, 400);
    assert.equal((await ask('POST', '/api/run', { origin, body: '{"bad":1}' })).status, 400);
    assert.equal((await ask('POST', '/api/run', { origin, body: 'x'.repeat(300000) })).status, 400);
    assert.equal((await ask('POST', '/api/restart', { origin, body: '{"part":"cmd.exe"}' })).status, 400);
    assert.equal((await ask('POST', '/api/__proto__', { origin, body: '{}' })).status, 404);
    assert.equal((await ask('DELETE', '/')).status, 405);
  });
  test('đĩa hỏng giữa một lệnh ghi thì không nói là chưa lưu gì', async () => {
    const full = () => { throw Object.assign(new Error(), { code: 'ENOSPC', path: 'lien-ket.json' }); };
    const workshop = Object.assign(new EventEmitter(), { state: {}, hold() {}, create: full, link: full, saveRevision: full, export: full, travel: full, check: full });
    const { ask, origin } = await web({ workshop });
    for (const what of ['create', 'link', 'revision', 'export', 'travel']) {
      const said = await ask('POST', `/api/${what}`, { origin, body: '{}' });
      assert.deepEqual([said.status, JSON.parse(said.text).code], [409, 'unsure'], what);
      assert.doesNotMatch(said.text, /[Cc]hưa có gì/, what);
    }
    assert.equal(JSON.parse((await ask('POST', '/api/check', { origin, body: '{}' })).text).code, 'disk');
  });
  test('không ra khỏi thư mục lần chạy', async () => {
    const { ask } = await web();
    writeFileSync(join(dir, 'a.json'), '{}');
    mkdirSync(join(dir, 'sub'), { recursive: true });
    const ok = await ask('GET', '/runs/lan-1/a.json');
    assert.deepEqual([ok.status, ok.headers['content-disposition']], [200, 'attachment; filename="a.json"']);
    for (const path of ['/runs/lan-1/../../../etc/passwd', '/runs/lan-1/%2e%2e%2fa.json', '/runs/lan-1/..%5ca.json', '/runs/khac/a.json', '/runs/lan-1/a.mjs', '/runs/lan-1/khong-co.json', '/server.mjs', '/api/run']) assert.equal((await ask('GET', path)).status, 404, path);
  });
  test('không nạp gì từ ngoài', async () => {
    const { ask } = await web();
    for (const path of ['/', '/app.js', '/style.css', '/icon.svg']) {
      const page = await ask('GET', path);
      assert.equal(page.status, 200);
      assert.match(page.headers['content-security-policy'], /default-src 'self'/);
      assert.deepEqual([...page.text.matchAll(/https?:\/\/[^\s"'`)]+/g)].map((m) => m[0]).filter((u) => u !== 'http://www.w3.org/2000/svg'), []);
    }
  });
});

describe('mỗi thư mục dữ liệu một ứng dụng', () => {
  test('lần hai thấy lần đầu; dấu cũ của lần bị tắt ngang được dọn', async () => {
    const { port } = await web();
    const home = mkdtempSync(join(dir, 'nhà '));
    const file = join(home, 'dang-chay.json');
    const first = await claim(home, 'i');
    assert.equal(first.mine, true);
    first.ready(port);
    assert.deepEqual(await claim(home, 'j'), { mine: false, port });
    writeFileSync(file, JSON.stringify({ instance: 'x', pid: process.pid, port })); // cổng đó nay thuộc ứng dụng khác
    const third = await claim(home, 'k');
    assert.equal(third.mine, true);
    first.release();
    assert.ok(existsSync(file), 'không gỡ khóa của người khác');
    third.release();
    assert.ok(!existsSync(file));
    writeFileSync(file, JSON.stringify({ instance: 'x', pid: 2 ** 30, port: null }));
    assert.equal((await claim(home, 'm')).mine, true);
  });
  test('ứng dụng đang bận mà còn sống thì giữ được khóa; không còn ai nghe thì khóa được dọn', async () => {
    const slow = createServer(() => {}); // nhận kết nối mà không trả lời
    await new Promise((done) => { slow.listen(0, '127.0.0.1', done); });
    const home = mkdtempSync(join(dir, 'nhà '));
    const mark = JSON.stringify({ instance: 'x', pid: process.pid, port: slow.address().port });
    writeFileSync(join(home, 'dang-chay.json'), mark);
    await assert.rejects(claim(home, 'n', 700, 150), /đang bận/);
    assert.equal(readFileSync(join(home, 'dang-chay.json'), 'utf8'), mark);
    slow.closeAllConnections();
    await new Promise((done) => { slow.close(done); });
    assert.equal((await claim(home, 'n', 700, 150)).mine, true);
  });
  test('hai lần mở cùng lúc: chỉ một lần được', async () => {
    const { port } = await web();
    const home = mkdtempSync(join(dir, 'nhà '));
    const both = ['i', 'i'].map((name) => claim(home, name).then((c) => { if (c.mine) c.ready(port); return c.mine; }));
    assert.deepEqual((await Promise.all(both)).sort(), [false, true]);
  });
});

test('kiểm gói: đúng, thiếu, đổi', async () => {
  const root = mkdtempSync(join(dir, 'gói '));
  const names = ['một.txt', 'app/hai.elf', 'app/ba.js'];
  mkdirSync(join(root, 'app'));
  for (const name of names) writeFileSync(join(root, name), name);
  writeFileSync(join(root, 'SHA256SUMS'), names.map((n) => `${createHash('sha256').update(n).digest('hex')}  ${n}\n`).join(''));
  assert.deepEqual(await checkPackage(root), { total: 3, missing: [], changed: [] });
  rmSync(join(root, 'app/hai.elf'));
  writeFileSync(join(root, 'app/ba.js'), 'khác');
  assert.deepEqual(await checkPackage(root), { total: 3, missing: ['app/hai.elf'], changed: ['app/ba.js'] });
});

test('báo cáo không chạy mã lấy từ dữ liệu', () => {
  const page = reportPage({ kind: 'file', status: 'failed', say: '<script>alert(1)</script>', startedAt: 'x', series: [], project: null, ms: { frameP50: null }, again: null });
  assert.doesNotMatch(page, /<script/);
  assert.match(page, /Không đạt/);
  assert.match(readFileSync(join(import.meta.dirname, '../web/index.html'), 'utf8'), /Không có bo thật/);
});
