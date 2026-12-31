// SPDX-License-Identifier: MIT
// Tìm thông tin riêng của chủ dự án trong lịch sử git và trong thứ sắp đưa ra ngoài:
//
//   node khong-lo.mjs --chu TỆP_RIÊNG.json [--git KHO] [THƯ_MỤC_HOẶC_ZIP …]
//
// Đọc mọi chuỗi trong `secret` của tệp riêng. Git: nội dung và lời ghi của mọi commit tới được từ mọi nhánh, cả tên và email người ghi.
// ZIP được mở cả lớp lồng nhau. Chỉ in chỗ thấy và số thứ tự của chuỗi, không in chuỗi. Thấy thì mã thoát 1; không đọc được gì thì cũng là hỏng.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inflateRawSync } from 'node:zlib';

/** Mỗi chuỗi được tìm ở các dạng thường gặp trong tệp: UTF-8, UTF-16, mã hóa trong địa chỉ, base64 ở ba vị trí lệch. */
export function forms(secret) {
  const out = [];
  for (const s of new Set([secret, secret.normalize('NFD'), encodeURIComponent(secret)])) out.push(Buffer.from(s), Buffer.from(s, 'utf16le'));
  for (const pad of [0, 1, 2]) {
    const coded = Buffer.concat([Buffer.alloc(pad), Buffer.from(secret)]).toString('base64');
    out.push(Buffer.from(coded.slice(Math.ceil(pad * 8 / 6), Math.floor((pad + Buffer.byteLength(secret)) * 8 / 6))));
  }
  return out;
}
const lower = (b) => Buffer.from(b.toString('latin1').replace(/[A-Z]/g, (c) => c.toLowerCase()), 'latin1');
export function finder(secrets) {
  const sets = secrets.map((s) => { const all = forms(s); return { plain: all.slice(0, -3).map(lower), coded: all.slice(-3) }; });
  return (bytes) => { const low = lower(bytes); return sets.flatMap((s, i) => (s.plain.some((f) => low.includes(f)) || s.coded.some((f) => bytes.includes(f)) ? [i + 1] : [])); };
}

/** Đọc ZIP từ bảng mục lục cuối tệp, trả từng mục đã giải nén. */
export function* entries(zip) {
  let end = zip.length - 22; while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('không phải ZIP');
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n -= 1) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('mục lục ZIP hỏng');
    const [size, nameLen, extra, note, head] = [zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const name = zip.subarray(at + 46, at + 46 + nameLen).toString();
    const from = head + 30 + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28); const raw = zip.subarray(from, from + size);
    yield { name, data: zip.readUInt16LE(at + 10) === 0 ? raw : inflateRawSync(raw) };
    at += 46 + nameLen + extra + note;
  }
}

export function scanFile(label, bytes, find, seen) {
  seen.count += 1;
  const hits = [...new Set([...find(bytes), ...find(Buffer.from(label))])].map((i) => `${label}: chuỗi ${i}`);
  if (bytes.length > 4 && bytes.readUInt32LE(0) === 0x04034b50) for (const e of entries(bytes)) if (!e.name.endsWith('/')) hits.push(...scanFile(`${label}!${e.name}`, e.data, find, seen));
  return hits;
}
export function scanPath(path, find, seen) {
  if (statSync(path).isFile()) return scanFile(path, readFileSync(path), find, seen);
  return readdirSync(path, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).flatMap((f) => scanPath(join(f.parentPath, f.name), find, seen));
}

/** Mọi vật thể tới được từ mọi nhánh: cat-file đưa ra cả nội dung tệp, lời ghi, tên và email người ghi. */
export function scanGit(repo, find, seen) {
  return new Promise((done, fail) => {
    const list = spawn('git', ['-C', repo, 'rev-list', '--all', '--objects', '--no-object-names'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const cat = spawn('git', ['-C', repo, 'cat-file', '--batch', '--buffer'], { stdio: ['pipe', 'pipe', 'inherit'] });
    list.stdout.pipe(cat.stdin);
    const hits = []; let parts = []; let have = 0; let want = null;
    const take = (n) => { const all = parts.length === 1 ? parts[0] : Buffer.concat(parts); parts = [all.subarray(n)]; have -= n; return all.subarray(0, n); };
    cat.stdout.on('data', (b) => {
      parts.push(b); have += b.length;
      for (;;) {
        if (!want) {
          const all = parts.length === 1 ? parts[0] : Buffer.concat(parts); parts = [all];
          const nl = all.indexOf(10); if (nl < 0) return;
          const [id, type, size] = take(nl + 1).toString().trim().split(' ');
          if (size === undefined) { fail(new Error(`git thiếu vật thể ${id}`)); return; }
          want = { id, type, size: Number(size) };
        }
        if (have < want.size + 1) return;
        const body = take(want.size + 1).subarray(0, want.size);
        seen.count += 1; for (const i of find(body)) hits.push(`git ${want.type} ${want.id}: chuỗi ${i}`);
        want = null;
      }
    });
    for (const p of [list, cat]) p.on('error', fail);
    let codes = 0; const over = (code) => { if (code) fail(new Error(`git thoát ${code}`)); else if ((codes += 1) === 2) done(hits); };
    list.on('close', over); cat.on('close', over);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { chu: { type: 'string' }, git: { type: 'string' } } });
  const { secret } = JSON.parse(readFileSync(resolve(v.chu), 'utf8'));
  if (!Array.isArray(secret) || !secret.length || secret.some((s) => typeof s !== 'string' || s.length < 6)) throw new Error('Tệp riêng cần `secret`: danh sách chuỗi từ 6 ký tự');
  const find = finder(secret); let bad = 0;
  const say = (what, hits, seen) => { bad += hits.length; if (!seen.count) { bad += 1; console.error(`${what}: không đọc được gì`); } hits.slice(0, 20).forEach((h) => console.error(h)); console.log(`${what}: đọc ${seen.count}, thấy ${hits.length}`); };
  if (v.git) { const seen = { count: 0 }; say('Lịch sử git, mọi nhánh', await scanGit(resolve(v.git), find, seen), seen); }
  for (const p of positionals) { const seen = { count: 0 }; say(p, scanPath(resolve(p), find, seen), seen); }
  process.exitCode = bad ? 1 : 0;
}
