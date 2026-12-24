// SPDX-License-Identifier: MIT
// Bản vẽ người dùng đưa vào, và bản vẽ nào thuộc dự án nào. Mỗi ảnh nằm một mình trong một
// thư mục, để thư mục đó đưa cho AI được mà không kèm gì khác. Liên kết ghi theo ID dự án,
// nên đổi tên dự án hay tên tệp không làm mất liên kết.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { Problem } from './problem.mjs';

/** CAD3D giữ ảnh tới 11 MB. */
export const MAX_IMAGE = 10 * 1024 * 1024;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const bad = (say) => { throw new Problem('input', say); };

/** Kích thước của ảnh PNG còn nguyên. Đi qua từng khối và kiểm mã CRC, nên tệp cụt bị bắt. */
export function readPng(bytes) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) bad('Tệp này không phải ảnh PNG. Chọn tệp .png.');
  let size = null;
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > bytes.length || crc32(bytes.subarray(at + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) break;
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (!size && type !== 'IHDR') break;
    size ??= { width: bytes.readUInt32BE(at + 8), height: bytes.readUInt32BE(at + 12) };
    if (type === 'IEND') return size;
    at = end;
  }
  return bad('Ảnh PNG bị hỏng hoặc thiếu phần cuối. Lưu lại ảnh rồi chọn lại.');
}

/** Tên tệp dùng được trên Windows, giữ chữ tiếng Việt. */
export function safeName(name) {
  const stem = String(name).normalize('NFC').replace(/^.*[\\/]/, '').replace(/\.png$/i, '').replace(/[^\p{L}\p{M}\p{N} _-]/gu, '-').slice(0, 60).trim();
  return `${/[\p{L}\p{N}]/u.test(stem) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem) ? stem : 'ban-ve'}.png`;
}

export class Drawings {
  constructor({ drawings, links }) {
    this.folder = drawings;
    this.file = links;
    this.note = '';
    mkdirSync(drawings, { recursive: true });
    let kept = { schema: 'hardware-studio.links', version: 1, drawings: [], imports: [] };
    if (existsSync(links)) {
      try {
        const read = JSON.parse(readFileSync(links, 'utf8'));
        if (read.schema !== kept.schema || read.version !== 1 || !Array.isArray(read.drawings)) throw new Error('lạ');
        kept = read;
      } catch {
        // Không ghi đè tệp không đọc được: để riêng ra, dự án CAD không bị ảnh hưởng.
        const aside = `${links}.khong-doc-duoc-${Date.now()}`;
        renameSync(links, aside);
        this.note = `Không đọc được danh sách bản vẽ. Tệp cũ được giữ ở ${aside}. Dự án CAD không bị ảnh hưởng.`;
      }
    }
    this.kept = kept;
  }

  save() {
    writeFileSync(`${this.file}.moi`, `${JSON.stringify(this.kept, null, 2)}\n`);
    renameSync(`${this.file}.moi`, this.file);
  }

  get list() { return this.kept.drawings; }
  get imports() { return this.kept.imports; }
  pathOf(d) { return join(this.folder, d.id, d.file); }
  get(id) { return this.list.find((d) => d.id === id) ?? bad('Không có bản vẽ này.'); }

  add(name, bytes) {
    if (bytes.length > MAX_IMAGE) bad('Ảnh lớn hơn 10 MB.');
    const size = readPng(bytes);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    // Chọn lại đúng ảnh đang chờ thì dùng lại; ảnh đã gắn dự án thì mở việc mới.
    const waiting = this.list.find((d) => d.sha256 === sha256 && !d.project);
    if (waiting && this.read(waiting)) return waiting;
    const d = { id: `bv-${randomBytes(4).toString('hex')}`, file: safeName(name), sha256, bytes: bytes.length, ...size, addedAt: new Date().toISOString(), project: null, linkedBy: null };
    mkdirSync(join(this.folder, d.id));
    writeFileSync(this.pathOf(d), bytes, { flag: 'wx' });
    this.list.unshift(d);
    this.save();
    return d;
  }

  /** Nội dung ảnh, hoặc null khi tệp đã mất hay không còn là ảnh đã nhận. */
  read(d) {
    try {
      const bytes = readFileSync(this.pathOf(d));
      return createHash('sha256').update(bytes).digest('hex') === d.sha256 ? bytes : null;
    } catch { return null; }
  }

  link(d, project, by) {
    // Người dùng đã gỡ thì mã trong tên dự án không được gắn lại.
    Object.assign(d, { project, linkedBy: by, ...(!project && d.project && { apart: d.project }) });
    this.save();
  }
}
