// SPDX-License-Identifier: MIT
// ZIP tối thiểu, cùng đầu vào thì cùng từng byte: thứ tự theo tên, giờ cố định, tên UTF-8.
import { closeSync, openSync, readFileSync, readdirSync, statSync, writeSync } from 'node:fs';
import { join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const [TIME, DATE] = [0, ((2026 - 1980) << 9) | (1 << 5) | 1];

export function zipFolder(root, to, { under = '' } = {}) {
  const names = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
  const out = openSync(to, 'w');
  let at = 0;
  const put = (...parts) => { for (const p of parts) { writeSync(out, p); at += p.length; } };
  const central = [];
  try {
    for (const name of names) {
      const file = join(root, name);
      const data = readFileSync(file);
      const packed = deflateRawSync(data, { level: 9 });
      const label = Buffer.from(under ? `${under}/${name}` : name);
      const common = Buffer.alloc(26);
      common.writeUInt16LE(20, 0); common.writeUInt16LE(0x800, 2); common.writeUInt16LE(8, 4);
      common.writeUInt16LE(TIME, 6); common.writeUInt16LE(DATE, 8);
      common.writeUInt32LE(crc32(data), 10); common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(data.length, 18);
      common.writeUInt16LE(label.length, 22);
      const tail = Buffer.alloc(14); // chú thích, đĩa, thuộc tính trong, thuộc tính ngoài, vị trí
      tail.writeUInt32LE(((0o100000 | (statSync(file).mode & 0o111 ? 0o755 : 0o644)) << 16) >>> 0, 6);
      tail.writeUInt32LE(at, 10);
      central.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 3]), common, tail, label]));
      put(Buffer.from([0x50, 0x4b, 3, 4]), common, label, packed);
    }
    const from = at;
    put(...central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(names.length, 8); end.writeUInt16LE(names.length, 10);
    end.writeUInt32LE(at - from, 12); end.writeUInt32LE(from, 16);
    put(end);
  } finally { closeSync(out); }
  return names.length;
}
