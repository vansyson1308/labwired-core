// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { TEXT } from '../site/chu.js';
import { checkDownloads } from '../site/kiem-tai.mjs';
import { publicProblems, render } from '../site/dung.mjs';

const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
const origin = 'https://ket-noi.hardware-studio.vn/connect';
const h = (s) => s.repeat(16);
/** Một bản đủ mọi điều kiện, chỉ có trong phép thử, để biết cổng mở được và từng điều kiện đều có tác dụng. */
const complete = () => {
  const r = structuredClone(release);
  for (const k of ['lab', 'cad']) delete r[k].public;
  r.sourceGuide = `${r.lab.repo}/blob/${r.lab.sha}/PERSONAL-SETUP.md`;
  const f = (name) => ({ name, url: `https://github.com/vansyson1308/labwired-core/releases/download/v0.1.0/${name}`, bytes: 1000, sha256: h('a1b2'), signature: { verified: true, subject: 'CN=x' } });
  Object.assign(r, { channel: 'public', guide: `https://github.com/vansyson1308/labwired-core/blob/${r.lab.sha}/CONNECT.md`, setup: { ...f('a.exe'), url: `https://github.com/vansyson1308/labwired-core/releases/download/v0.1.0/Setup-${r.id}.exe` }, installer: f('a.zip'), extension: f('a.mcpb'), gate: { public: 'PASS', approvedBy: 'chủ dự án' } });
  for (const c of Object.values(r.clients)) Object.assign(c, { status: 'PASS', evidence: 'bang-chung/x.json', version: '1' });
  for (const o of Object.values(r.official)) o.read = true;
  return r;
};
const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);

test('hai ngôn ngữ có cùng khóa, cùng số bước', () => { assert.deepEqual(shape(TEXT.en), shape(TEXT.vi)); });

test('dữ liệu demo ghi từ đúng hai mã đang ghim: đổi mã ghim thì phải ghi lại', () => {
  const { sources } = JSON.parse(readFileSync(new URL('../site/mau/lightdock.json', import.meta.url), 'utf8'));
  assert.deepEqual(sources, { lab: release.lab.sha, cad: release.cad.sha });
});

test('bản hiện tại không dựng được thành bản công khai và không để lại tệp nào', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'trang-')), 'ra');
  assert.throws(() => render({ out, release, kind: 'public', origin }), (e) => e.problems.length > 10);
  assert.equal(existsSync(out), false);
  assert.throws(() => render({ out, release: complete(), kind: 'public', origin: 'https://example.com/connect' }), /HTTPS thật/);
});

test('mỗi điều kiện công khai tự nó chặn được', () => {
  assert.deepEqual(publicProblems(complete(), origin), []);
  const breaks = {
    kênh: (r) => { r.channel = 'trial'; }, sha: (r) => { r.lab.sha = 'main'; }, 'commit chưa công khai': (r) => { r.cad.public = false; }, id: (r) => { r.id = '0.1.0-latest'; }, guide: (r) => { r.guide = 'https://github.com/x/y/blob/main/A.md'; },
    'tên miền giả': (r) => { r.installer.url = 'https://goi.example.com/a.zip'; }, http: (r) => { r.installer.url = 'http://github.com/a.zip'; }, 'link có tham số': (r) => { r.installer.url += '?token=1'; }, latest: (r) => { r.extension.url = 'https://github.com/x/releases/latest/a.mcpb'; },
    'băm lặp một ký tự': (r) => { r.installer.sha256 = 'a'.repeat(64); }, bytes: (r) => { r.extension.bytes = 0; }, 'chữ ký chưa kiểm': (r) => { r.installer.signature.verified = false; }, 'thiếu chữ ký': (r) => { r.extension.signature = null; },
    'bộ cài không mang mã bản': (r) => { r.setup.url = 'https://github.com/x/y/releases/download/v1/Setup.exe'; }, 'bộ cài chưa ký': (r) => { r.setup.signature = null; },
    client: (r) => { r.clients.codex.status = 'BLOCKED'; }, 'thiếu bằng chứng': (r) => { delete r.clients['claude-code'].evidence; }, official: (r) => { r.official.codex.read = false; }, duyệt: (r) => { r.gate.approvedBy = null; },
  };
  for (const [name, spoil] of Object.entries(breaks)) { const r = complete(); spoil(r); assert.equal(publicProblems(r, origin).length > 0, true, name); }
});

test('bản công khai không còn nhãn xem thử, bản xem thử không cho máy tìm kiếm lập chỉ mục', () => {
  const base = mkdtempSync(join(tmpdir(), 'trang-'));
  const read = (kind, r) => readFileSync(join(render({ out: join(base, kind), release: r, kind, origin }), 'index.html'), 'utf8');
  const [pub, pre] = [read('public', complete()), read('preview', release)];
  assert.ok(!pub.includes('id="banner"') && !pub.includes('noindex'));
  assert.ok(pre.includes('id="banner"') && pre.includes('noindex'));
  for (const html of [pub, pre]) { assert.doesNotMatch(html, /\{\{|<script>|style="|onclick/); assert.match(html, /default-src 'none'/); }
  rmSync(base, { recursive: true });
});

test('bản thử kín đặt tệp ở địa chỉ mang mã bản, và mã được kiểm lại độc lập sau khi tải', async () => {
  const base = mkdtempSync(join(tmpdir(), 'trang-'));
  const folder = join(base, 'tep');
  mkdirSync(folder);
  const build = `${release.id}-0123abcd`;
  const names = [`Hardware-AI-Studio-Setup-${build}-UNSIGNED.exe`, `Hardware-AI-Studio-${release.id}-win32-x64.zip`, 'Hardware-AI-Studio.mcpb'];
  names.forEach((n, i) => writeFileSync(join(folder, n), `tệp ${i}`));
  const sums = names.map((n) => `${createHash('sha256').update(readFileSync(join(folder, n))).digest('hex')}  ${n}`).join('\n');
  assert.throws(() => render({ out: join(base, 'x'), release, kind: 'staging', folder }), /HTTPS thật/);
  assert.throws(() => render({ out: join(base, 'x'), release, kind: 'staging', folder, origin: 'https://example.com/connect' }), /HTTPS thật/);
  const root = render({ out: join(base, 'ra'), release, kind: 'staging', folder, origin });
  assert.ok(existsSync(join(root, 'tai', build, 'SHA256SUMS.txt')));
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('chưa ký số') && html.includes('noindex'));
  // Phục vụ trang từ máy này; phép thử thay gốc HTTPS bằng cổng của nó.
  const server = createServer((q, a) => { try { a.end(readFileSync(join(root, posix.normalize(new URL(q.url, 'http://x').pathname).replace(/^\/connect/, '').replace(/\/$/, '/index.html')))); } catch { a.statusCode = 404; a.end(); } });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const to = (u) => u.replace(origin, `http://127.0.0.1:${server.address().port}/connect`);
  try {
    const good = await checkDownloads({ origin, sums, rewrite: to });
    assert.deepEqual([good.status, good.files.length], ['PASS', 3], JSON.stringify(good));
    writeFileSync(join(root, 'tai', build, names[0]), 'bị thay');
    assert.equal((await checkDownloads({ origin, sums, rewrite: to })).status, 'FAIL');
    rmSync(join(root, 'tai', build, names[0]));
    assert.equal((await checkDownloads({ origin, sums, rewrite: to })).status, 'FAIL');
    await assert.rejects(checkDownloads({ origin: 'http://ket-noi.hardware-studio.vn', sums }), /HTTPS/);
  } finally { server.close(); }
  writeFileSync(join(folder, `Hardware-AI-Studio-Setup-${build}-NHANH-UNSIGNED.exe`), 'x');
  rmSync(join(folder, names[0]));
  assert.throws(() => render({ out: join(base, 'y'), release, kind: 'staging', folder, origin }), /không phải bộ cài để giao/);
  rmSync(base, { recursive: true });
});
