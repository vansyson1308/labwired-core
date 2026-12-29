// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { zipFolder } from '../installer/zip.mjs';

/** Đọc lại theo mục lục cuối tệp, không dùng mã của bộ nén. */
function read(file) {
  const b = readFileSync(file);
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const found = {};
  for (let at = b.readUInt32LE(end + 16), n = b.readUInt16LE(end + 10); n > 0; n -= 1) {
    const [size, len, extra, note, from] = [b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
    const name = b.toString('utf8', at + 46, at + 46 + len);
    const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28);
    found[name] = inflateRawSync(b.subarray(start, start + size)).toString();
    at += 46 + len + extra + note;
  }
  return found;
}

test('ZIP có đúng một thư mục gốc, tên có dấu, cùng đầu vào cùng byte', () => {
  const root = mkdtempSync(join(tmpdir(), 'zip-'));
  mkdirSync(join(root, 'a/mã nguồn'), { recursive: true });
  writeFileSync(join(root, 'a/mã nguồn/tệp.txt'), 'một');
  writeFileSync(join(root, 'a/hai.txt'), '');
  for (const [under, start] of [['Gói 1', 'Gói 1/'], ['', '']]) {
    zipFolder(join(root, 'a'), join(root, '1.zip'), { under });
    zipFolder(join(root, 'a'), join(root, '2.zip'), { under });
    assert.deepEqual(read(join(root, '1.zip')), { [`${start}hai.txt`]: '', [`${start}mã nguồn/tệp.txt`]: 'một' });
    assert.ok(readFileSync(join(root, '1.zip')).equals(readFileSync(join(root, '2.zip'))));
  }
});
