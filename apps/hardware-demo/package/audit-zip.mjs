// SPDX-License-Identifier: MIT
// Đọc một tệp ZIP mà không giải nén ra đĩa và không chạy gì trong đó. Đọc thẳng từng byte
// thay vì dùng thư viện, vì điều cần biết chính là chỗ thư viện thường bỏ qua: hai bản mục lục
// nói khác nhau, tên thoát khỏi thư mục, hai tên Windows coi là một, dữ liệu không ai khai.
import { createHash } from 'node:crypto';
import { crc32, inflateRawSync } from 'node:zlib';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const MOST = 1 << 30; // một gói thật chỉ khoảng 160 MB
const utf8 = new TextDecoder('utf-8', { fatal: true });
const DEVICE = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³]) *(\..*)?$/i;
/** Ký tự điều khiển, đảo chiều chữ hoặc không nhìn thấy: tên hiện ra khác tên thật. */
const HIDDEN = /[\p{Cc}\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;

/** Mọi điều sai của một tên trong ZIP, theo cách Windows hiểu tên đó. */
export function nameProblems(name) {
  const out = [];
  if (name.includes('\\')) out.push('dùng dấu \\ thay cho /');
  if (/^[\\/]/.test(name) || /^[a-z]:/i.test(name)) out.push('đường dẫn tuyệt đối');
  const parts = name.replace(/\/$/, '').split(/[\\/]/);
  if (parts.includes('..')) out.push('thoát ra ngoài thư mục giải nén');
  if (parts.some((p) => p === '' || p === '.')) out.push('đoạn đường dẫn rỗng');
  if (parts.some((p) => DEVICE.test(p.trimEnd()))) out.push('tên dành riêng của Windows');
  if (parts.some((p) => p !== '..' && p !== '.' && /[. ]$/.test(p))) out.push('kết thúc bằng dấu chấm hoặc dấu cách, Windows sẽ cắt');
  if (/[<>:"|?*]/.test(name)) out.push('ký tự Windows không cho dùng, hoặc luồng dữ liệu phụ');
  if (HIDDEN.test(name)) out.push('ký tự điều khiển, đảo chiều hoặc vô hình');
  if (name !== name.normalize('NFC')) out.push('Unicode không ở dạng NFC');
  return out;
}
/** Hai tên cùng khóa là cùng một tệp trên Windows, hoặc nhìn giống hệt nhau. */
export const windowsKey = (name) => name.replace(/[\\/]+$/, '').split(/[\\/]/).map((p) => p.normalize('NFC').toUpperCase().toLowerCase().replace(/[. ]+$/, '')).join('/');

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const big = (b, at) => Number(b.readBigUInt64LE(at));

/** Các trường phụ của một mục, theo mã. */
function extras(b) {
  const out = new Map();
  for (let at = 0; at + 4 <= b.length;) {
    const size = b.readUInt16LE(at + 2);
    out.set(b.readUInt16LE(at), b.subarray(at + 4, at + 4 + size));
    at += 4 + size;
  }
  return out;
}

/**
 * @returns {{entries: {name: string, dir: boolean, size: number, packed: number, method: number, data: Buffer|null}[], problems: string[]}}
 * `data` là nội dung đã giải nén, đã kiểm CRC và độ dài; null nếu không đọc được.
 */
export function readZip(b) {
  const problems = [];
  const entries = [];
  const say = (where, text) => { problems.push(where ? `${where}: ${text}` : text); };
  let end = -1;
  for (let at = b.length - 22; at >= Math.max(0, b.length - 22 - 0xffff); at -= 1) if (b.readUInt32LE(at) === EOCD) { end = at; break; }
  if (end < 0) return { entries, problems: ['Không phải tệp ZIP, hoặc thiếu phần cuối.'] };
  const comment = b.readUInt16LE(end + 20);
  if (comment) say('', `có ghi chú ${comment} byte ở cuối tệp`);
  if (end + 22 + comment !== b.length) say('', `thừa ${b.length - end - 22 - comment} byte sau phần cuối ZIP`);
  if (b.readUInt16LE(end + 4) || b.readUInt16LE(end + 6)) say('', 'ZIP chia nhiều phần');
  let count = b.readUInt16LE(end + 10);
  let size = b.readUInt32LE(end + 12);
  let start = b.readUInt32LE(end + 16);
  let stop = end;
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff || (end >= 20 && b.readUInt32LE(end - 20) === 0x07064b50)) {
    const at = big(b, end - 12);
    if (b.readUInt32LE(end - 20) !== 0x07064b50 || at + 56 > end || b.readUInt32LE(at) !== 0x06064b50) return { entries, problems: [...problems, 'Phần ZIP64 hỏng.'] };
    count = big(b, at + 32); size = big(b, at + 40); start = big(b, at + 48); stop = at;
  }
  if (start + size !== stop) say('', `mục lục dài ${size} byte từ ${start} nhưng phần cuối bắt đầu ở ${stop}`);

  const regions = [];
  let total = 0;
  let at = start;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > stop || b.readUInt32LE(at) !== CENTRAL) { say('', `mục lục khai ${count} mục nhưng hỏng ở mục ${i + 1}`); break; }
    const [flags, method] = [b.readUInt16LE(at + 8), b.readUInt16LE(at + 10)];
    const crc = b.readUInt32LE(at + 16);
    let [packed, full] = [b.readUInt32LE(at + 20), b.readUInt32LE(at + 24)];
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((o) => b.readUInt16LE(at + o));
    const attributes = b.readUInt32LE(at + 38);
    let offset = b.readUInt32LE(at + 42);
    const raw = b.subarray(at + 46, at + 46 + nameLength);
    const extra = extras(b.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength));
    at += 46 + nameLength + extraLength + commentLength;
    const wide = extra.get(1);
    if (wide) {
      let o = 0;
      if (full === 0xffffffff) { full = big(wide, o); o += 8; }
      if (packed === 0xffffffff) { packed = big(wide, o); o += 8; }
      if (offset === 0xffffffff) offset = big(wide, o);
    }
    let name;
    try { name = utf8.decode(raw); } catch { name = raw.toString('latin1'); say(name, 'tên không phải UTF-8'); }
    if (/[^\x00-\x7f]/.test(name) && !(flags & 0x800)) say(name, 'tên có dấu nhưng không đánh dấu UTF-8, mỗi chương trình sẽ đọc một kiểu');
    if (extra.has(0x7075) && extra.get(0x7075).subarray(5).toString('utf8') !== name) say(name, 'hai tên khác nhau cho cùng một mục');
    for (const p of nameProblems(name)) say(name, p);
    if (commentLength) say(name, 'có ghi chú riêng');
    if (flags & 0x2041) say(name, 'tệp mã hóa, không kiểm được');
    const mode = (attributes >>> 16) & 0o170000;
    const dir = name.endsWith('/');
    if (mode && mode !== (dir ? 0o040000 : 0o100000)) say(name, mode === 0o120000 ? 'liên kết tượng trưng' : `loại mục lạ, mode ${mode.toString(8)}`);
    if (attributes & 0x400) say(name, 'điểm nối (reparse point) của Windows');
    const entry = { name, dir, size: full, packed, method, data: null };
    entries.push(entry);
    total += full;

    // Bản khai thứ hai, ngay trước dữ liệu. Có chương trình đọc bản này, có chương trình đọc bản kia.
    if (offset + 30 > start || b.readUInt32LE(offset) !== LOCAL) { say(name, 'không có dữ liệu ở chỗ mục lục chỉ tới'); continue; }
    const from = offset + 30 + b.readUInt16LE(offset + 26) + b.readUInt16LE(offset + 28);
    const later = Boolean(b.readUInt16LE(offset + 6) & 8);
    if (!b.subarray(offset + 30, offset + 30 + b.readUInt16LE(offset + 26)).equals(raw)) say(name, 'tên trước dữ liệu khác tên trong mục lục');
    if (b.readUInt16LE(offset + 8) !== method || (b.readUInt16LE(offset + 6) & 0x809) !== (flags & 0x809)) say(name, 'cách nén trước dữ liệu khác mục lục');
    let past = from + packed;
    if (past > start) { say(name, 'dữ liệu tràn vào mục lục'); continue; }
    if (later) {
      const signed = b.readUInt32LE(past) === 0x08074b50 ? 4 : 0;
      const short = b.readUInt32LE(past + signed) === crc && b.readUInt32LE(past + signed + 4) === packed && b.readUInt32LE(past + signed + 8) === full;
      const next = past + signed + 12;
      // Bản 64 bit có 4 byte 0 ngay sau độ dài nén; bản 32 bit thì ngay sau nó là mục kế tiếp.
      const long = b.readUInt32LE(past + signed) === crc && past + signed + 20 <= b.length && big(b, past + signed + 4) === packed && big(b, past + signed + 12) === full;
      if (long && !(short && [LOCAL, CENTRAL].includes(b.readUInt32LE(next)))) past += signed + 20;
      else if (short) past = next;
      else say(name, 'độ dài sau dữ liệu khác mục lục');
    } else {
      const local = extras(b.subarray(from - b.readUInt16LE(offset + 28), from)).get(1);
      let [lp, lf] = [b.readUInt32LE(offset + 18), b.readUInt32LE(offset + 22)];
      if (local && lf === 0xffffffff) lf = big(local, 0);
      if (local && lp === 0xffffffff) lp = big(local, 8);
      if (b.readUInt32LE(offset + 14) !== crc || lp !== packed || lf !== full) say(name, 'độ dài hoặc CRC trước dữ liệu khác mục lục');
    }
    regions.push([offset, past, name]);

    if (dir) { if (full) say(name, 'thư mục lại có dữ liệu'); continue; }
    if (flags & 0x2041) continue;
    if (full > MOST || total > MOST) { say(name, 'khai quá 1 GB, không giải nén'); continue; }
    if (full > 1 << 20 && full / packed > 200) say(name, `tỷ lệ nén bất thường, ${Math.round(full / packed)} lần`);
    const bytes = b.subarray(from, from + packed);
    try {
      if (method === 0) entry.data = bytes;
      else if (method === 8) {
        const { buffer, engine } = inflateRawSync(bytes, { info: true, maxOutputLength: full + 1 });
        if (engine.bytesWritten !== packed) say(name, `${packed - engine.bytesWritten} byte nằm sau chỗ kết thúc dữ liệu nén`);
        entry.data = buffer;
      } else { say(name, `cách nén ${method} không dùng trong gói này`); continue; }
    } catch (error) { say(name, `không giải nén được: ${error.code ?? error.message}`); continue; }
    if (entry.data.length !== full || crc32(entry.data) !== crc) { say(name, 'nội dung sai CRC hoặc sai độ dài'); entry.data = null; }
  }
  if (at !== stop && entries.length === count) say('', `mục lục còn ${stop - at} byte không thuộc mục nào`);

  regions.sort((a, z) => a[0] - z[0]);
  let reached = 0;
  for (const [from, past, name] of regions) {
    if (from > reached) say('', `${from - reached} byte không ai khai, ngay trước ${name}`);
    if (from < reached) say(name, 'dữ liệu chồng lên mục khác');
    reached = Math.max(reached, past);
  }
  if (reached !== start) say('', `${start - reached} byte không ai khai, ngay trước mục lục`);

  const seen = new Map();
  for (const e of entries) {
    const key = windowsKey(e.name);
    if (seen.has(key)) say(e.name, `trên Windows trùng với ${seen.get(key).name}`);
    else seen.set(key, e);
  }
  for (const [key, e] of seen) for (let cut = key.lastIndexOf('/'); cut > 0; cut = key.lastIndexOf('/', cut - 1)) if (seen.has(key.slice(0, cut)) && !seen.get(key.slice(0, cut)).dir) say(e.name, 'nằm trong một thứ vừa là tệp vừa là thư mục');
  return { entries, problems };
}

// ------------------------------------------------------- loại thật của tệp

const MAGIC = [
  ['wasm', [0, 0x61, 0x73, 0x6d]], ['png', [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]], ['elf', [0x7f, 0x45, 0x4c, 0x46]],
  ['zip', [0x50, 0x4b, 3, 4]], ['zip', [0x50, 0x4b, 5, 6]], ['gzip', [0x1f, 0x8b]], ['7z', [0x37, 0x7a, 0xbc, 0xaf]], ['rar', [0x52, 0x61, 0x72, 0x21]], ['cab', [0x4d, 0x53, 0x43, 0x46]],
  ['tài liệu OLE hoặc MSI', [0xd0, 0xcf, 0x11, 0xe0]], ['pdf', [0x25, 0x50, 0x44, 0x46]], ['lối tắt .lnk', [0x4c, 0, 0, 0, 1, 0x14, 2, 0]],
];
/** Mã mà một chương trình có sẵn của Windows hay Node sẽ chạy nếu bấm đúp hoặc gọi tên. */
const SCRIPTS = { cmd: 'cmd', bat: 'cmd', ps1: 'PowerShell', psm1: 'PowerShell', psd1: 'PowerShell', vbs: 'WSH', vbe: 'WSH', wsf: 'WSH', wsh: 'WSH', jse: 'WSH', hta: 'HTA', reg: 'registry', inf: 'INF', scf: 'SCF', url: 'URL', sh: 'shell', py: 'Python', js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript' };
const FITS = { pe: ['exe', 'dll', 'node'], wasm: ['wasm'], png: ['png'], elf: ['elf'] };

/** Loại theo nội dung. Đuôi tệp chỉ dùng để gọi tên loại script và để báo khi hai bên không khớp. */
export function kindOf(name, data) {
  const base = name.split('/').pop();
  const ext = base.includes('.') ? base.split('.').pop().toLowerCase() : '';
  let kind = MAGIC.find(([, m]) => data.length >= m.length && m.every((v, i) => data[i] === v))?.[0];
  if (!kind && data.length > 64 && data[0] === 0x4d && data[1] === 0x5a) { const at = data.readUInt32LE(0x3c); kind = at + 4 <= data.length && data.readUInt32LE(at) === 0x4550 ? 'pe' : 'chương trình DOS'; }
  if (!kind) {
    let text = null;
    try { text = utf8.decode(data); } catch { /* không phải chữ */ }
    if (text === null || /[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(text)) kind = 'nhị phân không rõ';
    else kind = SCRIPTS[ext] ? `script ${SCRIPTS[ext]}` : text.startsWith('#!') ? 'script có #!' : 'chữ';
  }
  const expected = Object.entries(FITS).find(([, list]) => list.includes(ext))?.[0];
  const mismatch = expected ? expected !== kind : kind in FITS;
  const known = kind in FITS || kind === 'chữ' || kind.startsWith('script');
  return { kind, problem: !known ? `loại ${kind} không được có trong gói` : mismatch ? `đuôi .${ext || '(không có)'} nhưng nội dung là ${kind}` : null };
}

/** Những điều đọc được từ một tệp PE mà không chạy nó. */
export function peFacts(b) {
  const pe = b.readUInt32LE(0x3c);
  const optional = pe + 24;
  const plus = b.readUInt16LE(optional) === 0x20b;
  const table = optional + b.readUInt16LE(pe + 20);
  const sections = Array.from({ length: b.readUInt16LE(pe + 6) }, (_, i) => {
    const s = table + i * 40;
    return { name: b.toString('latin1', s, s + 8).replace(/\0+$/, ''), size: b.readUInt32LE(s + 16), at: b.readUInt32LE(s + 20), flags: b.readUInt32LE(s + 36) };
  });
  const cert = optional + (plus ? 112 : 96) + 4 * 8;
  const [certAt, certSize] = [b.readUInt32LE(cert), b.readUInt32LE(cert + 4)];
  const last = Math.max(...sections.map((s) => s.at + s.size));
  return {
    machine: { 0x8664: 'x64', 0x14c: 'x86', 0xaa64: 'arm64' }[b.readUInt16LE(pe + 4)] ?? 'lạ',
    subsystem: { 2: 'cửa sổ', 3: 'dòng lệnh' }[b.readUInt16LE(optional + 68)] ?? 'khác',
    sections: sections.map((s) => s.name),
    // Vùng vừa ghi vừa chạy được là dấu của chương trình tự giải nén mã.
    writableCode: sections.filter((s) => (s.flags >>> 29) & (s.flags >>> 31) & 1).map((s) => s.name),
    signatureBytes: certSize,
    // Dữ liệu sau vùng cuối mà không phải chữ ký.
    overlay: Math.max(0, (certSize ? certAt : b.length) - last) + (certSize ? b.length - certAt - certSize : 0),
  };
}
