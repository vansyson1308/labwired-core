// SPDX-License-Identifier: MIT
// Đọc lại tệp .lnk bằng một bộ đọc viết riêng theo [MS-SHLLINK]. Windows tự đọc và tự mở nó ở e2e-noi.mjs.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { putShortcut, shortcut, shortcutFile, takeShortcut } from '../installer/loi-tat.mjs';

function read(b) {
  assert.equal(b.readUInt32LE(0), 0x4c);
  assert.equal(b.subarray(4, 20).toString('hex'), '0114020000000000c000000000000046');
  const flags = b.readUInt32LE(20);
  assert.equal(flags & 0x80, 0x80);
  let at = 0x4c;
  const list = b.readUInt16LE(at); at += 2;
  const names = [];
  for (let i = at; ;) {
    const size = b.readUInt16LE(i);
    if (!size) { assert.equal(i + 2, at + list); break; }
    const item = b.subarray(i, i + size);
    if ([0x31, 0x32].includes(item[2])) { const more = item.readUInt16LE(size - 2); assert.equal(item.readUInt32LE(more + 4), 0xbeef0004); const from = more + item.readUInt16LE(more + 16); names.push(item.subarray(more + 0x14, size - 4).toString('utf16le')); assert.ok(from); }
    i += size;
  }
  at += list;
  const info = b.subarray(at, at + b.readUInt32LE(at));
  const wide = info.readUInt32LE(0x1c);
  let end = wide; while (info.readUInt16LE(end)) end += 2;
  const path = info.subarray(wide, end).toString('utf16le');
  at += info.length;
  const texts = [];
  for (const bit of [0x4, 0x10, 0x20]) { assert.ok(flags & bit); const n = b.readUInt16LE(at); texts.push(b.subarray(at + 2, at + 2 + n * 2).toString('utf16le')); at += 2 + n * 2; }
  assert.equal(at + 4, b.length);
  return { names, path, texts };
}

const HOME = 'C:\\Users\\Bé Ân 8\\AppData\\Local\\HardwareStudioAI';
const target = `${HOME}\\cong-cu\\0.1.0-aaaaaaaa-bbbbbbbb\\Cai-dat.cmd`;
test('đường dẫn có dấu, thư mục và tham số đọc lại đúng', () => {
  const s = read(shortcut({ target, args: 'mo', description: 'Mở' }));
  assert.equal(s.path, target);
  assert.deepEqual(s.names, target.split('\\').slice(1));
  assert.deepEqual(s.texts, ['Mở', target.slice(0, target.lastIndexOf('\\')), 'mo']);
  assert.throws(() => shortcut({ target: '\\\\may-khac\\x.cmd', args: '', description: '' }));
});
test('tạo, ghi đè lối tắt của mình, không đụng và không gỡ lối tắt lạ cùng tên', () => {
  const env = { APPDATA: mkdtempSync(join(tmpdir(), 'loi-tat-')) };
  const file = shortcutFile(env);
  assert.match(putShortcut({ home: HOME, target, env }), /Start Menu/);
  assert.match(putShortcut({ home: HOME, target, env }), /Start Menu/);
  assert.match(takeShortcut({ home: HOME, env }), /Đã gỡ/);
  assert.equal(existsSync(file), false);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'của người khác');
  assert.match(putShortcut({ home: HOME, target, env }), /để yên/);
  assert.match(takeShortcut({ home: HOME, env }), /Không có lối tắt/);
  assert.equal(readFileSync(file, 'utf8'), 'của người khác');
});
