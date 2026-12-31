// SPDX-License-Identifier: MIT
// Lối tắt trong Start Menu của riêng tài khoản này. Tự viết tệp .lnk theo [MS-SHLLINK] vì cách quen dùng phải
// gọi COM qua PowerShell hay Windows Script Host, là thứ nhiều máy trường và công ty đã khóa. Bộ cài không mở khóa.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, win32 } from 'node:path';

export const NAME = 'Hardware AI Studio.lnk';
export const shortcutFile = (env = process.env) => join(env.APPDATA ?? '', 'Microsoft/Windows/Start Menu/Programs', NAME);

const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((n, i) => b.writeUInt16LE(n, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32LE(n >>> 0, i * 4)); return b; };
const wide = (text) => Buffer.from(`${text}\0`, 'utf16le');
const ansi = (text) => Buffer.from(`${text.replace(/[^\x20-\x7e]/g, '_')}\0`, 'latin1');
const guid = (text) => { const [a, b, c, d, e] = text.split('-'); return Buffer.concat([Buffer.from(a, 'hex').reverse(), Buffer.from(b, 'hex').reverse(), Buffer.from(c, 'hex').reverse(), Buffer.from(d + e, 'hex')]); };
const sized = (body) => Buffer.concat([u16(body.length + 2), body]);

/** Một đoạn của đường dẫn, dạng Explorer tự ghi: tên ngắn ANSI, rồi khối 0xBEEF0004 mang tên đầy đủ Unicode. */
function segment(name, folder) {
  let short = ansi(name);
  if (short.length % 2) short = Buffer.concat([short, Buffer.from([0])]);
  const long = wide(name);
  const more = Buffer.concat([u16(0x14 + long.length + 2, 3), u32(0xbeef0004, 0, 0), u16(0x14, 0), long, u16(0x0e + short.length)]);
  return sized(Buffer.concat([u16(folder ? 0x31 : 0x32), u32(0, 0), u16(folder ? 0x10 : 0x20), short, more]));
}

/** @param {{target: string, args: string, description: string}} options `target` là đường dẫn Windows đầy đủ. */
export function shortcut({ target, args, description }) {
  const m = /^([A-Za-z]:)\\(.+)$/.exec(target);
  if (!m) throw new Error('Lối tắt chỉ trỏ tới một tệp trên ổ đĩa của máy này');
  const parts = m[2].split('\\');
  const drive = Buffer.alloc(23);
  drive.write(`/${m[1]}\\`, 'latin1');
  const items = Buffer.concat([
    sized(Buffer.concat([Buffer.from([0x1f, 0x50]), guid('20D04FE0-3AEA-1069-A2D8-08002B30309D')])), // Máy tính này
    sized(drive),
    ...parts.map((p, i) => segment(p, i < parts.length - 1)),
    u16(0),
  ]);
  // LinkInfo: cùng đường dẫn, dạng chữ, để Windows tìm được cả khi danh sách trên không khớp.
  const volume = Buffer.concat([u32(0x11, 3, 0, 0x10), Buffer.from([0])]);
  const [path, pathWide] = [ansi(target), wide(target)];
  const [atVolume, atPath] = [0x24, 0x24 + volume.length];
  const atSuffix = atPath + path.length;
  const atWide = atSuffix + 1;
  const infoSize = atWide + pathWide.length + 2;
  const info = Buffer.concat([u32(infoSize, 0x24, 1, atVolume, atPath, 0, atSuffix, atWide, atWide + pathWide.length), volume, path, Buffer.from([0]), pathWide, u16(0)]);
  const text = (t) => Buffer.concat([u16(t.length), Buffer.from(t, 'utf16le')]);
  // 0x1 danh sách mục, 0x2 LinkInfo, 0x4 mô tả, 0x10 thư mục làm việc, 0x20 tham số, 0x80 Unicode
  const header = Buffer.concat([u32(0x4c), guid('00021401-0000-0000-C000-000000000046'), u32(0x1 | 0x2 | 0x4 | 0x10 | 0x20 | 0x80, 0x20), Buffer.alloc(24), u32(0, 0, 7), u16(0, 0), u32(0, 0)]);
  return Buffer.concat([header, u16(items.length), items, info, text(description), text(win32.dirname(target)), text(args), u32(0)]);
}

/** Lối tắt đang có là của bộ cài này: nó trỏ vào thư mục cong-cu của chính ứng dụng. */
const ours = (file, home) => { try { return readFileSync(file).includes(Buffer.from(`${win32.join(home, 'cong-cu')}\\`, 'utf16le')); } catch (error) { if (error.code === 'ENOENT') return null; return false; } };

/** Lối tắt không quan trọng bằng ứng dụng: không ghi được thì nói ra, không làm hỏng lần cài. */
export function putShortcut({ home, target, env = process.env }) {
  const file = shortcutFile(env);
  if (ours(file, home) === false) return `Đã có lối tắt cùng tên của chương trình khác, để yên: ${file}`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    const half = `${file}.moi`;
    writeFileSync(half, shortcut({ target, args: 'mo', description: 'Mở Hardware AI Studio trên máy này' }));
    renameSync(half, file);
    return 'Mở lại lần sau: Start Menu, tìm “Hardware AI Studio”.';
  } catch (error) { return `Không tạo được lối tắt trong Start Menu (${error.code}). Mở bằng: ${target}`; }
}
export function takeShortcut({ home, env = process.env }) {
  const file = shortcutFile(env);
  if (!ours(file, home)) return 'Không có lối tắt nào của ứng dụng để gỡ.';
  try { rmSync(file); return 'Đã gỡ lối tắt trong Start Menu.'; } catch (error) { return `Không gỡ được lối tắt (${error.code}): ${file}`; }
}
