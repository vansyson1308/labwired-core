// SPDX-License-Identifier: MIT
// Mở một ZIP vào thư mục mới, chỉ sau khi đúng mã SHA-256 đủ 64 ký tự và bộ đọc nghiêm ngặt không thấy gì sai.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { readZip } from '../../hardware-demo/package/audit-zip.mjs';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const FULL = /^[0-9a-f]{64}$/;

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
  for (const e of files) {
    const at = resolve(root, e.name);
    if (!at.startsWith(root + sep)) throw new Error(`${e.name} thoát ra ngoài thư mục`);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, e.data, { flag: 'wx', mode: 0o755 });
  }
  const tops = [...new Set(entries.map((e) => e.name.split('/')[0]))];
  return { sha256: got, files: files.length, top: tops.length === 1 && files.every((e) => e.name.includes('/')) ? join(root, tops[0]) : root };
}
