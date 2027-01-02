// SPDX-License-Identifier: MIT
// Mở một ZIP vào thư mục mới, chỉ sau khi đúng mã SHA-256 đủ 64 ký tự và bộ đọc nghiêm ngặt không thấy gì sai.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { readZip } from '../../hardware-demo/package/audit-zip.mjs';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const FULL = /^[0-9a-f]{64}$/;

/** Tên những mục mà chính ZIP ghi là chạy được. Chỉ gọi sau khi readZip đã thấy mục lục sạch. */
function runnable(zip) {
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  const out = new Set();
  for (let at = zip.readUInt32LE(end + 16), left = zip.readUInt16LE(end + 10); left; left -= 1) {
    const name = zip.readUInt16LE(at + 28);
    if ((zip.readUInt32LE(at + 38) >>> 16) & 0o111) out.add(zip.toString('utf8', at + 46, at + 46 + name));
    at += 46 + name + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return out;
}

/** @returns {{sha256: string, files: number, top: string}} `top` là thư mục duy nhất trong ZIP, hoặc chính `to`. */
export function openZip(zip, to, want) {
  const need = String(want ?? '').trim().toLowerCase();
  if (!FULL.test(need)) throw new Error(`Cần đủ 64 ký tự SHA-256 của ${zip}. Tiền tố hay mã rút gọn không dùng được.`);
  const bytes = readFileSync(zip);
  const got = sha256(bytes);
  if (got !== need) throw new Error(`Sai mã SHA-256, không mở tệp này. Cần ${need}, tệp là ${got}.`);
  if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} đã có tệp.`);
  const { entries, problems } = readZip(bytes);
  if (problems.length) throw new Error(`ZIP không dùng được: ${problems.slice(0, 5).join('; ')}`);
  const root = resolve(to);
  mkdirSync(root, { recursive: true });
  const files = entries.filter((e) => !e.dir);
  const runs = runnable(bytes);
  for (const e of files) {
    const at = resolve(root, e.name);
    if (!at.startsWith(root + sep)) throw new Error(`${e.name} thoát ra ngoài thư mục`);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, e.data, { flag: 'wx', mode: runs.has(e.name) ? 0o755 : 0o644 });
  }
  const tops = [...new Set(entries.map((e) => e.name.split('/')[0]))];
  return { sha256: got, files: files.length, top: tops.length === 1 && files.every((e) => e.name.includes('/')) ? join(root, tops[0]) : root };
}
