// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { TEXT } from '../site/chu.js';
import { publicProblems, render } from '../site/dung.mjs';

const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
const origin = 'https://ket-noi.hardware-studio.vn/connect';
const h = (s) => s.repeat(16);
/** Một bản đủ mọi điều kiện, chỉ có trong phép thử, để biết cổng mở được và từng điều kiện đều có tác dụng. */
const complete = () => {
  const r = structuredClone(release);
  const f = (name) => ({ name, url: `https://github.com/vansyson1308/labwired-core/releases/download/v0.1.0/${name}`, bytes: 1000, sha256: h('a1b2'), signature: { verified: true, subject: 'CN=x' } });
  Object.assign(r, { channel: 'public', guide: `https://github.com/vansyson1308/labwired-core/blob/${r.lab.sha}/CONNECT.md`, installer: f('a.zip'), extension: f('a.mcpb'), gate: { public: 'PASS', approvedBy: 'chủ dự án' } });
  for (const c of Object.values(r.clients)) Object.assign(c, { status: 'PASS', evidence: 'bang-chung/x.json', version: '1' });
  for (const o of Object.values(r.official)) o.read = true;
  return r;
};
const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);

test('hai ngôn ngữ có cùng khóa, cùng số bước', () => { assert.deepEqual(shape(TEXT.en), shape(TEXT.vi)); });

test('bản hiện tại không dựng được thành bản công khai và không để lại tệp nào', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'trang-')), 'ra');
  assert.throws(() => render({ out, release, kind: 'public', origin }), (e) => e.problems.length > 10);
  assert.equal(existsSync(out), false);
  assert.throws(() => render({ out, release: complete(), kind: 'public', origin: 'https://example.com/connect' }), /HTTPS thật/);
});

test('mỗi điều kiện công khai tự nó chặn được', () => {
  assert.deepEqual(publicProblems(complete(), origin), []);
  const breaks = {
    kênh: (r) => { r.channel = 'trial'; }, sha: (r) => { r.lab.sha = 'main'; }, id: (r) => { r.id = '0.1.0-latest'; }, guide: (r) => { r.guide = 'https://github.com/x/y/blob/main/A.md'; },
    'tên miền giả': (r) => { r.installer.url = 'https://goi.example.com/a.zip'; }, http: (r) => { r.installer.url = 'http://github.com/a.zip'; }, 'link có tham số': (r) => { r.installer.url += '?token=1'; }, latest: (r) => { r.extension.url = 'https://github.com/x/releases/latest/a.mcpb'; },
    'băm lặp một ký tự': (r) => { r.installer.sha256 = 'a'.repeat(64); }, bytes: (r) => { r.extension.bytes = 0; }, 'chữ ký chưa kiểm': (r) => { r.installer.signature.verified = false; }, 'thiếu chữ ký': (r) => { r.extension.signature = null; },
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
