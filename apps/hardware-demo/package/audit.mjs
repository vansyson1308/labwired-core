#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đối chiếu tĩnh một tệp ZIP đã đóng: không giải nén ra đĩa, không chạy tệp nào trong đó.
//
//   node audit.mjs gói.zip [--manifest danh-muc-tep.json] [--out THƯ_MỤC]
//                  [--sources] [--repo labwired-core=THƯ_MỤC] [--repo cad3d=THƯ_MỤC]
//
// Có --manifest thì mọi tệp trong ZIP phải được khai với đúng độ dài, SHA-256 và nguồn; thừa
// hay thiếu một tệp đều là lỗi. Có --sources thì lấy lại từng nguồn mà so từng byte: commit
// git, bản Node trên nodejs.org, gói npm theo mã trong lockfile. Tệp do chính lượt dựng sinh
// ra (crate Rust, engine, danh sách giấy phép) không so được như vậy và được đếm riêng.
//
// Đạt ở đây nghĩa là ZIP có đúng những gì lượt dựng khai. Nó không nói gói an toàn, và không
// nói trình duyệt hay phần mềm diệt virus sẽ đánh giá thế nào.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { kindOf, peFacts, readZip, sha256 } from './audit-zip.mjs';
import { importsOf } from './pe.mjs';

export const SCHEMA = 'hardware-studio.payload-manifest';

/** Đọc ZIP, xếp loại từng tệp theo nội dung. */
export function inspect(bytes) {
  const { entries, problems } = readZip(bytes);
  const files = [];
  for (const { name, dir, size, data } of entries) {
    if (dir) continue;
    if (!data) { files.push({ path: name, bytes: size, sha256: null, kind: 'không đọc được' }); continue; }
    const { kind, problem } = kindOf(name, data);
    if (problem) problems.push(`${name}: ${problem}`);
    const file = { path: name, bytes: data.length, sha256: sha256(data), kind };
    if (kind === 'pe') {
      try { file.pe = { ...peFacts(data), imports: importsOf(data) }; } catch (error) { problems.push(`${name}: không đọc được cấu trúc PE: ${error.message}`); }
      if (file.pe?.overlay) problems.push(`${name}: ${file.pe.overlay} byte thừa sau vùng cuối của tệp chạy`);
      if (file.pe?.writableCode.length) problems.push(`${name}: vùng ${file.pe.writableCode.join(', ')} vừa ghi vừa chạy được`);
    }
    files.push(file);
  }
  return { files, problems, read: new Map(entries.map((e) => [e.name, e.data])) };
}

/** So danh sách thật với danh mục đã khai. */
export function compare(files, declared) {
  if (declared.schema !== SCHEMA || declared.version !== 1) return ['Danh mục không đúng định dạng.'];
  const problems = [];
  const want = new Map(declared.files.map((f) => [f.path, f]));
  if (want.size !== declared.files.length) problems.push('Danh mục khai một đường dẫn hai lần.');
  for (const f of files) {
    const w = want.get(f.path);
    want.delete(f.path);
    if (!w) problems.push(`${f.path}: không được khai báo`);
    else if (w.sha256 !== f.sha256 || w.bytes !== f.bytes) problems.push(`${f.path}: khác bản đã khai`);
    else if (!w.from || (declared.sources && !Object.hasOwn(declared.sources, w.from))) problems.push(`${f.path}: không khai nguồn`);
  }
  for (const path of want.keys()) problems.push(`${path}: đã khai mà không có trong ZIP`);
  return problems;
}

// --------------------------------------------------------------- lấy lại nguồn

export const crlf = (bytes) => Buffer.from(bytes.toString('utf8').replace(/\r?\n/g, '\r\n'));
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
/** Vài tệp chữ được đổi xuống dòng cho Windows; phép đổi ghi trong danh mục nên lặp lại được. */
export const changed = (bytes, how) => (how === 'crlf' ? crlf(bytes) : how === 'bom+crlf' ? Buffer.concat([BOM, crlf(bytes)]) : bytes);

async function get(url) {
  for (let n = 1; ; n += 1) {
    try {
      const said = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (said.ok) return Buffer.from(await said.arrayBuffer());
      throw Object.assign(new Error(`${url} trả ${said.status}`), { final: said.status < 500 });
    } catch (error) { if (error.final || n === 3) throw error; }
  }
}

/** Các tệp trong một gói .tgz của npm, đã bỏ thư mục đầu. */
export function untar(tgz) {
  const b = gunzipSync(tgz);
  const out = new Map();
  let long = null;
  for (let at = 0; at + 512 <= b.length && b[at];) {
    const field = (o, n) => b.toString('utf8', at + o, at + o + n).replace(/\0.*$/s, '');
    const size = parseInt(field(124, 12), 8) || 0;
    const type = field(156, 1);
    const data = b.subarray(at + 512, at + 512 + size);
    if (type === 'x') long = /^\d+ path=(.*)$/m.exec(data.toString('utf8'))?.[1] ?? null;
    else {
      const prefix = field(345, 155);
      const name = long ?? (prefix ? `${prefix}/` : '') + field(0, 100);
      if (type === '0' || type === '') out.set(name.replace(/^[^/]*\//, ''), data);
      long = null;
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** Bản Node chính thức: mã trong SHASUMS256.txt, mã đã ghim khi dựng, rồi từng tệp bên trong. */
export async function officialNode({ version, zip, sha256: pinned }) {
  const base = `https://nodejs.org/dist/v${version}`;
  const sums = (await get(`${base}/SHASUMS256.txt`)).toString('utf8');
  const listed = new RegExp(`^([0-9a-f]{64})  ${zip.replaceAll('.', '\\.')}\\.zip$`, 'm').exec(sums)?.[1];
  if (listed !== pinned) throw new Error(`nodejs.org ghi ${listed} cho ${zip}.zip, danh mục ghi ${pinned}`);
  const bytes = await get(`${base}/${zip}.zip`);
  if (sha256(bytes) !== listed) throw new Error(`${zip}.zip tải về sai mã`);
  const { entries, problems } = readZip(bytes);
  if (problems.length) throw new Error(`${zip}.zip: ${problems[0]}`);
  return new Map(entries.map((e) => [e.name.slice(zip.length + 1), e.data]));
}

/** So từng byte với nguồn đã khai. Trả lỗi và số tệp theo cách kiểm. */
export async function checkSources(declared, read, repos = {}) {
  const problems = [];
  const checked = { 'khớp commit git': 0, 'khớp bản Node chính thức': 0, 'khớp gói npm': 0, 'chỉ có mã lúc dựng': 0 };
  const same = (f, bytes, tally) => {
    if (!bytes) problems.push(`${f.path}: nguồn không có ${f.at}`);
    else if (changed(bytes, f.changed).equals(read.get(f.path) ?? Buffer.alloc(0))) checked[tally] += 1;
    else problems.push(`${f.path}: khác nguồn ${f.at}`);
  };
  const packages = new Map();
  let node;
  for (const f of declared.files) {
    const s = declared.sources[f.from];
    if (s.type === 'git') {
      if (!repos[f.from]) { problems.push(`${f.path}: không có bản checkout của ${f.from} để so`); continue; }
      let bytes = null;
      try { bytes = execFileSync('git', ['-C', repos[f.from], 'show', `${s.commit}:${f.at}`], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* báo ở same */ }
      same(f, bytes, 'khớp commit git');
    } else if (s.type === 'node') {
      node ??= await officialNode(s).catch((error) => { problems.push(error.message); return new Map(); });
      same(f, node.get(f.at), 'khớp bản Node chính thức');
    } else if (s.type === 'npm') packages.set(f.package, [...(packages.get(f.package) ?? []), f]);
    else checked['chỉ có mã lúc dựng'] += 1;
  }
  const list = [...packages];
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let one = list.pop(); one; one = list.pop()) {
      const [name, files] = one;
      const known = declared.packages[name];
      try {
        if (!/^https:\/\/registry\.npmjs\.org\//.test(known.resolved)) throw new Error(`không lấy từ registry.npmjs.org: ${known.resolved}`);
        const tgz = await get(known.resolved);
        const [algorithm, want] = known.integrity.split(/-(.*)/s);
        if (createHash(algorithm).update(tgz).digest('base64') !== want) throw new Error('gói tải về sai mã trong lockfile');
        const inside = untar(tgz);
        for (const f of files) same(f, inside.get(f.at), 'khớp gói npm');
      } catch (error) { problems.push(`${name}: ${error.message}`); }
    }
  }));
  return { problems, checked };
}

// ----------------------------------------------------------------------- lệnh

/** Bản tóm tắt đọc được trong nhật ký, không cần mở tệp JSON. */
export function print({ zip, files, problems, sources, note = '' }) {
  const count = (key) => Object.entries(Object.groupBy(files, key)).map(([k, v]) => `${k} ${v.length}`).sort().join(', ');
  console.log(`\n${zip.name}: ${zip.bytes} byte, SHA-256 ${zip.sha256}${note && `\n${note}`}`);
  console.log(`${files.length} tệp, ${files.reduce((n, f) => n + f.bytes, 0)} byte sau khi giải nén. Loại thật: ${count((f) => f.kind)}`);
  for (const f of files.filter((x) => x.pe)) console.log(`PE ${f.path}\n   ${f.bytes} byte, ${f.sha256}\n   ${f.pe.machine}, ${f.pe.subsystem}; vùng ${f.pe.sections.join(' ')}; chữ ký ${f.pe.signatureBytes} byte; thừa ${f.pe.overlay} byte\n   DLL: ${f.pe.imports.join(' ')}`);
  for (const f of files.filter((x) => x.kind.startsWith('script') && !x.kind.endsWith('JavaScript'))) console.log(`Script ${f.kind.slice(7)}: ${f.path} ${f.sha256}`);
  if (sources) console.log(`Nguồn: ${Object.entries(sources).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  console.log(problems.length ? `HỎNG, ${problems.length} điều:\n${problems.slice(0, 200).map((p) => `  - ${p}`).join('\n')}` : 'Đối chiếu tĩnh: không thấy điều gì lệch. Đây không phải kết luận an toàn.');
}

export async function audit(path, { manifest, sources, repos }) {
  const bytes = readFileSync(path);
  const { files, problems, read } = inspect(bytes);
  let checked = null;
  if (manifest) {
    problems.push(...compare(files, manifest));
    if (sources) { const s = await checkSources(manifest, read, repos); problems.push(...s.problems); checked = s.checked; }
  } else if (files.length) problems.push('Không có danh mục khai báo để so.');
  return { schema: 'hardware-studio.static-audit', version: 1, at: new Date().toISOString(), zip: { name: path.split(/[\\/]/).pop(), bytes: bytes.length, sha256: sha256(bytes) }, status: problems.length ? 'failed' : 'passed', problems, sources: checked, files };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { manifest: { type: 'string' }, out: { type: 'string' }, sources: { type: 'boolean' }, repo: { type: 'string', multiple: true, default: [] } } });
  if (positionals.length !== 1) { console.error('Cần đúng một tệp ZIP.'); process.exit(2); }
  const repos = Object.fromEntries(values.repo.map((r) => r.split(/=(.*)/s).slice(0, 2)).map(([k, v]) => [k, resolve(v)]));
  const report = await audit(resolve(positionals[0]), { manifest: values.manifest && JSON.parse(readFileSync(values.manifest, 'utf8')), sources: values.sources, repos });
  print(report);
  if (values.out) { mkdirSync(values.out, { recursive: true }); writeFileSync(join(values.out, 'doi-chieu-tinh.json'), `${JSON.stringify(report, null, 2)}\n`); }
  process.exitCode = report.status === 'passed' ? 0 : 1;
}
