// SPDX-License-Identifier: MIT
// Phần dùng chung của bộ đo hai client: tệp của một lượt, đồng hồ, thống kê, đọc hồ sơ ZIP.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

export const HERE = import.meta.dirname;
export const FIGURES = ['plate.width', 'plate.height', 'plate.thickness', 'a.diameter', 'a.pitchX', 'a.pitchY', 'a.centerX', 'a.centerY', 'b.diameter', 'b.pitchX', 'b.pitchY', 'b.centerX', 'b.centerY'];
/** sdk: chương trình viết sẵn, chỉ để kiểm phần mềm. Không bao giờ được tính là AI. */
export const CLIENTS = { claude: 'Claude Code', codex: 'Codex CLI', sdk: 'SDK, không phải AI' };
const SAYS = { claude: /^claude/i, codex: /^codex/i };
/** Tên client tự khai lúc mở MCP có đúng là client của lượt không. */
export const isClient = (client, name) => Boolean(SAYS[client]?.test(name ?? ''));

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
export function writeJson(file, value) {
  writeFileSync(`${file}.moi`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${file}.moi`, file);
}
export const readLines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
export const fail = (say) => { console.error(say); process.exit(2); };

/** Mã đã có sẵn trong gói. --app trỏ tới gói hoặc tới gốc của mã nguồn. */
export async function appCode(app) {
  const root = resolve(app ?? join(HERE, '../../Hardware-Studio-AI'));
  const code = [join(root, 'app/lab/apps'), join(root, 'apps')].find((d) => existsSync(join(d, 'hardware-demo/layout.mjs')));
  if (!code) fail(`Không thấy Hardware Studio AI ở ${root}. Đặt thư mục thu-ai cạnh Hardware-Studio-AI, hoặc thêm --app.`);
  const load = (path) => import(pathToFileURL(join(code, path)));
  const layout = await load('hardware-demo/layout.mjs');
  const contract = existsSync(join(code, 'hardware-demo/contract.mjs')) ? await load('hardware-demo/contract.mjs') : null;
  return { root, code, layout, contract, Session: (await load('machlab/mcp/integration/session.mjs')).Session };
}

// ------------------------------------------------------------- thống kê

/** Tổng thời gian có ít nhất một lời gọi đang chạy. Hai lời gọi song song không cộng dồn. */
export function covered(spans) {
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b > end) { total += b - Math.max(a, end); end = b; }
  }
  return total;
}
export function median(list) {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
}
export const spread = (list) => (list.length ? { n: list.length, median: median(list), min: Math.min(...list), max: Math.max(...list) } : { n: 0, median: null, min: null, max: null });

/** Lượt lẻ chạy Claude trước, lượt chẵn chạy Codex trước. */
export const plan = (times, drawings = ['HS-06', 'HS-07']) => Array.from({ length: times }, (_, i) => drawings.flatMap((anh) => (i % 2 ? ['codex', 'claude'] : ['claude', 'codex']).map((client) => ({ lan: i + 1, anh, client })))).flat();

// ------------------------------------------------------------- hình học

export const at = (spec, path) => path.split('.').reduce((v, k) => v?.[k], spec);
export function expected(so) {
  const holes = ['a', 'b'].flatMap((c) => [['NE', 1, 1], ['NW', -1, 1], ['SW', -1, -1], ['SE', 1, -1]].map(([n, i, j]) => ({
    id: `${c.toUpperCase()}.${n}`, x: so[`${c}.centerX`] + (i * so[`${c}.pitchX`]) / 2, y: so[`${c}.centerY`] + (j * so[`${c}.pitchY`]) / 2, d: so[`${c}.diameter`],
  })));
  // Bốn lỗ mỗi cụm: 4·π·d²/4.
  return { holes, volume: (so['plate.width'] * so['plate.height'] - Math.PI * (so['a.diameter'] ** 2 + so['b.diameter'] ** 2)) * so['plate.thickness'] };
}
const near = (a, b, eps = 0.0005) => Math.abs(a - b) <= eps;
export function sameHoles(got, want) {
  return got.length === want.length && want.every((w) => got.some((g) => (g.id === undefined || g.id === w.id) && near(g.x, w.x) && near(g.y, w.y) && near(g.d, w.d)));
}
export const sameVolume = (got, want) => typeof got === 'number' && near(got, want, 0.01);

/** Các tệp trong một ZIP nhỏ, đọc theo mục lục ở cuối. */
export function unzip(bytes) {
  const files = new Map();
  const end = bytes.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('không phải tệp ZIP');
  let p = bytes.readUInt32LE(end + 16);
  for (let i = bytes.readUInt16LE(end + 10); i > 0; i -= 1) {
    const [method, packed, name, extra, comment, start] = [bytes.readUInt16LE(p + 10), bytes.readUInt32LE(p + 20), bytes.readUInt16LE(p + 28), bytes.readUInt16LE(p + 30), bytes.readUInt16LE(p + 32), bytes.readUInt32LE(p + 42)];
    const data = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
    const raw = bytes.subarray(data, data + packed);
    files.set(bytes.toString('utf8', p + 46, p + 46 + name), method === 8 ? inflateRawSync(raw, { maxOutputLength: 1 << 26 }) : raw);
    p += 46 + name + extra + comment;
  }
  return files;
}
export const holesOfCsv = (text) => text.trim().split(/\r?\n/).slice(1).map((l) => l.replaceAll('"', '').split(',')).map(([id, , x, y, d]) => ({ id, x: Number(x), y: Number(y), d: Number(d) }));
/** Tâm và đường kính của mọi vòng tròn trong một tệp DXF dạng chữ. */
export function circlesOfDxf(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const out = [];
  let now = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const [code, value] = [lines[i], lines[i + 1]];
    if (code === '0') { now = value === 'CIRCLE' ? {} : null; if (now) out.push(now); }
    else if (now && code === '10') now.x = Number(value);
    else if (now && code === '20') now.y = Number(value);
    else if (now && code === '40') now.d = 2 * Number(value);
  }
  return out;
}
