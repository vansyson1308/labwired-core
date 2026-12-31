// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collect, inputs } from '../qa/bat-dau.mjs';
import { LAB_EN, LAB_INSTRUCTIONS } from '../mcpb/lab-en.mjs';

const dir = (t) => { const d = mkdtempSync(join(tmpdir(), 'qa-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const zip = `goi-${process.platform === 'win32' ? 'win32' : 'linux'}-x64.zip`;

test('đầu vào: đủ, đúng mã, mỗi loại một tệp', (t) => {
  const d = dir(t);
  const put = (name, text) => writeFileSync(join(d, name), text);
  put(zip, 'a'); put('X.mcpb', 'b');
  const sums = (more = '') => put('SHA256SUMS.txt', `${sha('a')}  ${zip}\r\n${sha('b')}  X.mcpb\r\n${more}`);
  sums();
  const got = inputs(d);
  assert.equal(got.goi.sha256, sha('a'));
  assert.equal(got.b, null);
  put('connect-handoff-v2.zip', 'c');
  assert.throws(() => inputs(d), /không nói gì về connect-handoff/);
  sums(`${sha('khác')}  connect-handoff-v2.zip\n`);
  assert.throws(() => inputs(d), /sai mã SHA-256/);
  sums(`${sha('c')}  connect-handoff-v2.zip\n`);
  assert.equal(inputs(d).b.sha256, sha('c'));
  put(`hai-${zip}`, 'a');
  assert.throws(() => inputs(d), /Có 2 tệp/);
});

test('kết quả đem ra: chỉ tệp được phép, không còn tên người, máy và đường dẫn riêng', (t) => {
  const d = dir(t);
  mkdirSync(join(d, 'a'));
  writeFileSync(join(d, 'TONG-KIEM.md'), 'C:\\Users\\Nguyen An\\x C:\\\\Users\\\\nguyenan\\\\y /home/nguyenan/z nguyenan@MAY-AN MAY-ANH');
  writeFileSync(join(d, 'a/x.txt'), 'nguyenan');
  writeFileSync(join(d, 'bi-mat.log'), 'nguyenan');
  const to = join(d, 'ra');
  assert.deepEqual(collect(d, to, { user: 'nguyenan', host: 'may-an', home: '/home/nguyenan' }), ['TONG-KIEM.md', join('a', 'x.txt')]);
  const said = readFileSync(join(to, 'TONG-KIEM.md'), 'utf8');
  assert.doesNotMatch(said, /nguyenan|Nguyen An|MAY-AN\b/);
  assert.match(said, /MAY-ANH/);
});

test('mô tả tiếng Anh của công cụ Lab: đủ, không lẫn tiếng Việt, không hứa đo thật', async () => {
  const code = ['server.mjs', 'truc.mjs'].map((f) => { try { return readFileSync(new URL(`../../machlab/mcp/${f}`, import.meta.url), 'utf8'); } catch { return ''; } }).join('\n');
  assert.deepEqual([...new Set(code.match(/(?<=')lab_\w+(?=',)/g))].sort(), Object.keys(LAB_EN).sort());
  for (const [name, { title, description }] of Object.entries(LAB_EN)) {
    assert.match(name, /^lab_/);
    assert.ok(title && title.length <= 60 && description.length > 40, name);
    assert.doesNotMatch(title + description, /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i, name);
  }
  assert.equal(Object.keys(LAB_EN).length, 13);
  assert.match(LAB_INSTRUCTIONS, /simulat/i);
});
