// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLIENTS, CONNECT_PAGE, KINDS, openLink, prompt } from '../../hardware-demo/web/loi-nhac.js';

const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
const open = { lab: { ...release.lab, public: true }, cad: { ...release.cad, public: true } };
const ready = { ...release, ...open, installer: { ...release.installer, sha256: 'ab'.repeat(32), url: 'https://phat-hanh.test/a%20b.zip?x=1&y=2#z' } };
const all = ['vi', 'en'].flatMap((lang) => KINDS.flatMap((kind) => Object.keys(CLIENTS).map((client) => [lang, kind, client, prompt(kind, { lang, client, release: ready })])));

test('liên kết mã hóa đúng một lần, đọc lại đúng nguyên văn', () => {
  const hard = 'Đèn “51”\nxuống dòng\r\n100% & #thẻ + dấu cộng ? = %20 \\ " \' 🔆';
  for (const client of ['codex', 'claude-code', 'claude-chat']) {
    for (const text of [hard, ...all.map((a) => a[3])]) {
      const url = new URL(openLink(client, text));
      assert.deepEqual([[...url.searchParams.keys()], url.hash], [[client === 'codex' ? 'prompt' : 'q'], '']);
      assert.equal([...url.searchParams.values()][0], text);
    }
  }
  assert.match(openLink('codex', 'a b'), /^codex:\/\/new\?prompt=a%20b$/);
  assert.match(openLink('claude-code', 'a'), /^claude:\/\/code\/new\?q=a$/);
  assert.match(openLink('claude-chat', 'a'), /^claude:\/\/claude\.ai\/new\?q=a$/);
  for (const client of ['codex-cli', 'claude-cli']) assert.equal(openLink(client, 'a'), null);
});

test('lời nhắc cài ghim đúng gói, đúng bản; dựng từ nguồn ghim đủ hai SHA', () => {
  for (const [lang, kind, , text] of all) {
    if (kind === 'install') for (const want of [ready.id, ready.installer.sha256, ready.installer.url]) assert.ok(text.includes(want));
    if (kind === 'source') for (const want of [release.lab.sha, release.cad.sha, release.lab.repo]) assert.ok(text.includes(want));
    assert.ok(!/undefined|null|\{|\}|TODO|main\b/.test(text), `${lang}/${kind}: ${text}`);
    assert.ok(text.length < 5000);
  }
  assert.equal(prompt('install', { client: 'codex', release }), null, 'Chưa có mã băm của gói thì không được sinh lời nhắc cài');
  for (const k of ['lab', 'cad']) assert.equal(prompt('source', { client: 'codex', release: { ...ready, [k]: { ...ready[k], public: false } } }), null, 'Commit chưa công khai thì không được bảo ai clone');
});

test('không lời nhắc nào xin khóa, bỏ qua bảo vệ hay chạy mã tải về qua ống', () => {
  for (const [, , , text] of all) {
    assert.doesNotMatch(text, /Bypass|iex|Invoke-Expression|\|\s*(sh|bash|powershell)|Set-ExecutionPolicy|bỏ qua cảnh báo|ignore (the )?warning/i);
    assert.doesNotMatch(text, /C:\\Users/i);
  }
});

test('mỗi client gọi đúng đích của nó', () => {
  assert.ok(prompt('connect', { client: 'claude-code', release: ready }).includes('connect desktop'));
  assert.ok(prompt('connect', { client: 'claude-cli', release: ready }).includes('connect claude'));
  assert.ok(prompt('connect', { client: 'codex-cli', release: ready }).includes('connect codex'));
  assert.throws(() => prompt('connect', { client: 'chatgpt-web', release: ready }), /Không biết client/);
});

test('câu kiểm và câu thử đúng nguyên văn đã chốt', () => {
  assert.equal(prompt('check'), 'Kiểm tra kết nối Hardware AI Studio bằng lab_capabilities và cad_capabilities. Cho tôi mã kho CAD và các khả năng thực sự có. Không sửa dự án.');
  assert.equal(prompt('tryout'), 'Tạo một bản nháp đèn LightDock riêng. Thử dãy 80, 51, 20, 51, 80 với ngưỡng 40/60. Kiểm chứng tín hiệu rồi mở mô hình 3D và giải thích tại sao hai lần 51 khác nhau.');
});

test('Studio và trang dùng một nguồn: cùng địa chỉ trang, cùng tệp lời nhắc', () => {
  assert.equal(CONNECT_PAGE, release.page);
  const studio = readFileSync(new URL('../../hardware-demo/web/connect.js', import.meta.url), 'utf8');
  assert.match(studio, /from '\.\/loi-nhac\.js'/);
  assert.match(readFileSync(new URL('../../hardware-demo/http.mjs', import.meta.url), 'utf8'), /'loi-nhac\.js'/);
});
