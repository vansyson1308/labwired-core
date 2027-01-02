// SPDX-License-Identifier: MIT
// Kiểm một gói cài mà không dùng bộ cài trong gói và không chạy gì trong gói.
//
//   node kiem-phat-hanh.mjs GÓI.zip --sha256 ĐỦ_64_KÝ_TỰ [--tam THƯ_MỤC_MỚI] [--nguon CLONE_LABWIRED] [--khoa MÃ_KHÓA] [--ra TỆP.json]
//   node kiem-phat-hanh.mjs THƯ_MỤC_ĐÃ_GIẢI_NÉN  [--nguon …]
//
// Mã thoát: 0 đúng, 1 sai, 3 còn điều chưa kết luận (chưa có --nguon, chưa ký).
// --nguon: từng tệp mã trong gói phải trùng với đúng commit mà gói khai, đọc bằng git từ clone của bạn.
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { embedded } from './chu-ky-pe.mjs';
import { openZip, sha256 } from './mo-zip.mjs';

/** Phần của JSON Schema mà phat-hanh.schema.json dùng. Từ khóa lạ thì dừng, không bỏ qua im lặng. */
const KNOWN = new Set(['$schema', '$id', 'title', '$defs', 'type', 'required', 'additionalProperties', 'properties', 'pattern', 'const', 'enum', 'minimum', 'minItems', 'items', '$ref']);
export function violations(schema, value, root = schema, at = '$') {
  for (const k of Object.keys(schema)) if (!KNOWN.has(k)) throw new Error(`Bộ kiểm chưa hiểu từ khóa ${k}`);
  if (schema.$ref) return violations(root.$defs[schema.$ref.replace('#/$defs/', '')], value, root, at);
  const type = Array.isArray(value) ? 'array' : value === null ? 'null' : Number.isInteger(value) ? 'integer' : typeof value;
  if (schema.type && schema.type !== type) return [`${at} phải là ${schema.type}`];
  const out = [];
  if ('const' in schema && value !== schema.const) out.push(`${at} phải là ${schema.const}`);
  if (schema.enum && !schema.enum.includes(value)) out.push(`${at} không thuộc ${schema.enum.join(', ')}`);
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) out.push(`${at} sai dạng`);
  if ('minimum' in schema && value < schema.minimum) out.push(`${at} nhỏ hơn ${schema.minimum}`);
  if (type === 'array') { if (value.length < (schema.minItems ?? 0)) out.push(`${at} thiếu mục`); if (schema.items) value.forEach((v, i) => out.push(...violations(schema.items, v, root, `${at}[${i}]`))); }
  if (type === 'object') {
    for (const k of schema.required ?? []) if (!Object.hasOwn(value, k)) out.push(`${at}.${k} thiếu`);
    for (const [k, v] of Object.entries(value)) { if (schema.properties?.[k]) out.push(...violations(schema.properties[k], v, root, `${at}.${k}`)); else if (schema.additionalProperties === false) out.push(`${at}.${k} không có trong mẫu`); }
  }
  return out;
}

const walk = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory()).map((f) => ({ path: relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/'), plain: f.isFile() }));
/** Mọi tệp trong thư mục đều có trong SHA256SUMS và ngược lại, đúng mã. */
function sumsOf(root) {
  const wrong = [];
  const said = new Map();
  for (const line of readFileSync(join(root, 'SHA256SUMS'), 'utf8').split('\n').filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (!m || said.has(m[2])) { wrong.push(`dòng lạ: ${line.slice(0, 80)}`); continue; }
    said.set(m[2], m[1]);
  }
  const have = walk(root).filter((f) => f.path !== 'SHA256SUMS');
  for (const f of have) if (!f.plain) wrong.push(`không phải tệp thường: ${f.path}`); else if (!said.has(f.path)) wrong.push(`không có trong danh mục: ${f.path}`); else if (sha256(readFileSync(join(root, f.path))) !== said.get(f.path)) wrong.push(`sai mã: ${f.path}`);
  const names = new Set(have.map((f) => f.path));
  for (const n of said.keys()) if (!names.has(n)) wrong.push(`thiếu: ${n}`);
  return { wrong, count: have.length };
}

const blob = (d) => createHash('sha1').update(`blob ${d.length}\0`).update(d).digest('hex');
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
/** Mã blob của mọi tệp ở một commit. */
function treeOf(dir, sha) {
  if (git(dir, 'rev-parse', '--verify', `${sha}^{commit}`).trim() !== sha) throw new Error(`Clone không có commit ${sha}`);
  return new Map(git(dir, '-c', 'core.quotepath=off', 'ls-tree', '-r', '-z', sha).split('\0').filter(Boolean).map((l) => { const [head, path] = l.split('\t'); return [path, head.split(' ')[2]]; }));
}
/** Tệp không lấy từ repo, mà từ một bước dựng đã khai. */
const BUILT = [
  [/^app\/node\/node(\.exe)?$/, 'Node.js'], [/^LICENSES\/node\.txt$/, 'Node.js'],
  [/^app\/cad3d\/(cad3d-mcp|plate-studio)(\.exe)?$/, 'cad3d, dịch từ commit đã khai'], [/^LICENSES\/cad3d-/, 'cad3d, chép nguyên từ repo đó'],
  [/^app\/lab\/apps\/machlab\/engine\//, 'engine LabWired, dịch sang WebAssembly'],
  [/^app\/lab\/apps\/machlab\/mcp\/node_modules\//, 'npm, theo package-lock.json'],
  [/^(release-manifest\.json|SHA256SUMS|LICENSES\/(npm|rust-[\w-]+)\.txt|LICENSES\/sbom\.cdx\.json)$/, 'sinh khi đóng gói'],
];
const COPIED = { 'LICENSES/labwired-core.txt': 'LICENSE', 'LICENSES/avr-firmware.txt': 'apps/hardware-demo/package/AVR.txt', 'LICENSES/CAN-XEM-LAI.txt': 'apps/hardware-demo/package/CAN-XEM-LAI.txt' };
const plain = (d) => Buffer.from(d.toString('utf8').replace(/^\ufeff/, '').replaceAll('\r\n', '\n'));

/** @returns {{ok: string[], wrong: string[], open: string[], facts: object}} */
export function inspectBundle(root, { source = null, key = null } = {}) {
  const [ok, wrong, open, facts] = [[], [], [], {}];
  const say = (bad, good) => { if (bad.length) wrong.push(...bad.slice(0, 20)); else ok.push(good); };
  const raw = readFileSync(join(root, 'phat-hanh.json'));
  const m = JSON.parse(raw);
  facts.id = m.id;
  say(violations(JSON.parse(readFileSync(new URL('phat-hanh.schema.json', import.meta.url), 'utf8')), m), 'phat-hanh.json đúng mẫu');
  const all = sumsOf(root);
  say(all.wrong, `${all.count} tệp đúng danh mục, không thừa, không thiếu`);
  const app = join(root, 'ung-dung');
  const inner = sumsOf(app);
  say(inner.wrong, `Ứng dụng: ${inner.count} tệp đúng danh mục riêng`);
  say([sha256(readFileSync(join(app, 'SHA256SUMS'))) !== m.payload?.sums && 'mã của danh mục ứng dụng khác phat-hanh.json'].filter(Boolean), 'Danh mục ứng dụng đúng mã đã khai');
  const own = JSON.parse(readFileSync(join(app, 'release-manifest.json'), 'utf8'));
  say([own.labwired?.sha !== m.lab?.sha && 'commit Lab trong ứng dụng khác bản khai', own.cad3d?.sha !== m.cad?.sha && 'commit CAD trong ứng dụng khác bản khai', own.kind !== m.payload?.kind && 'loại ứng dụng khác bản khai', !(own.labwired?.clean && own.cad3d?.clean) && 'dựng từ cây mã còn sửa đổi', m.installer?.dirty && 'bộ cài lấy từ cây mã còn sửa đổi'].filter(Boolean), 'Hai commit khớp giữa hai bản khai, cây mã sạch');
  const programs = walk(root).map((f) => f.path).filter((f) => /\.(exe|dll|node|wasm)$/.test(f) || /(^|\/)(cad3d-mcp|plate-studio|node|hardware-ai-studio-mcp)$/.test(f)).sort();
  const listed = (m.programs ?? []).map((p) => p.path).sort();
  say([
    ...programs.filter((p) => !listed.includes(p)).map((p) => `tệp chạy không được khai: ${p}`),
    ...(m.programs ?? []).filter((p) => { const f = join(root, p.path); if (!existsSync(f)) return true; const b = readFileSync(f); return b.length !== p.bytes || sha256(b) !== p.sha256 || embedded(b) !== p.authenticode; }).map((p) => `tệp chạy khác bản khai: ${p.path}`),
  ], `${listed.length} tệp chạy được khai đủ, đúng mã, đúng tình trạng chữ ký nhúng`);
  facts.programs = m.programs;

  const [sig, pem] = ['phat-hanh.json.sig', 'khoa-cong-khai.pem'].map((n) => (existsSync(join(root, n)) ? readFileSync(join(root, n), 'utf8') : null));
  if (sig || pem || key) {
    let print = null;
    try { const k = createPublicKey(pem); print = sha256(k.export({ type: 'spki', format: 'der' })); if (!verify(null, raw, k, Buffer.from(sig.trim(), 'base64'))) print = null; } catch { print = null; }
    if (!print) wrong.push('chữ ký Ed25519 của gói không hợp lệ'); else if (key && print !== key.toLowerCase()) wrong.push(`ký bằng khóa khác: ${print}`); else if (key) ok.push('Chữ ký Ed25519 đúng khóa đã đưa'); else open.push(`Chữ ký Ed25519 hợp lệ, nhưng chưa so mã khóa ${print} với nơi công bố khác`);
  } else open.push('Gói chưa ký: mã băm chỉ nói gói còn nguyên, không nói ai làm ra');

  const origin = {};
  const count = (k) => { origin[k] = (origin[k] ?? 0) + 1; };
  const tree = (sha) => { try { return treeOf(source, sha); } catch { wrong.push(`clone ở --nguon không có commit ${sha}`); return new Map(); } };
  const [lab, setup] = source ? [tree(m.lab?.sha), tree(m.installer?.sha)] : [null, null];
  const strange = [];
  const same = (tree, path, bytes) => { const want = tree.get(path); return want && [blob(bytes), blob(plain(bytes))].includes(want); };
  for (const { path } of walk(app)) {
    const built = BUILT.find(([re]) => re.test(path));
    if (built) { count(built[1]); continue; }
    const at = COPIED[path] ?? (path.startsWith('app/lab/') ? path.slice(8) : `apps/hardware-demo/package/${path}`);
    if (!lab) { count('labwired-core, chưa đối chiếu'); continue; }
    if (same(lab, at, readFileSync(join(app, path)))) count('labwired-core, trùng commit'); else strange.push(`ung-dung/${path}`);
  }
  for (const { path } of walk(join(root, 'bo-cai'))) if (/^bin\/hardware-ai-studio-mcp(\.exe)?$/.test(path)) count('lệnh mở cửa nối, dịch từ apps/connect/native của commit đã khai'); else if (!setup) count('bộ cài, chưa đối chiếu'); else if (same(setup, path, readFileSync(join(root, 'bo-cai', path)))) count('bộ cài, trùng commit'); else strange.push(`bo-cai/${path}`);
  const front = { 'Cai-dat.cmd': 'apps/connect/installer/Cai-dat.cmd', 'HUONG-DAN.txt': 'apps/connect/docs/HUONG-DAN.vi.md' };
  if (setup) for (const [name, at] of Object.entries(front)) if (existsSync(join(root, name)) && !same(setup, at, readFileSync(join(root, name)))) strange.push(name);
  const loose = walk(root).map((f) => f.path).filter((p) => !/^(ung-dung|bo-cai)\//.test(p) && ![...Object.keys(front), 'SHA256SUMS', 'phat-hanh.json', 'phat-hanh.json.sig', 'khoa-cong-khai.pem'].includes(p));
  if (source) say([...strange, ...loose].map((p) => `không rõ nguồn: ${p}`), 'Mọi tệp mã trùng đúng commit đã khai'); else { open.push('Chưa đối chiếu mã với git: thêm --nguon'); say(loose.map((p) => `không rõ nguồn: ${p}`), 'Không có tệp lạ ở gốc gói'); }
  facts.origin = origin;
  return { ok, wrong, open, facts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v, positionals: [what] } = parseArgs({ allowPositionals: true, options: { sha256: { type: 'string' }, tam: { type: 'string' }, nguon: { type: 'string' }, khoa: { type: 'string' }, ra: { type: 'string' } } });
  let r;
  try {
    if (!what) throw new Error('Cần đường dẫn gói');
    let root = resolve(what);
    let zip = null;
    if (statSync(root).isFile()) { if (!v.tam) throw new Error('Kiểm tệp ZIP thì cần --tam: thư mục mới để mở ra xem'); zip = openZip(root, resolve(v.tam), v.sha256); root = zip.top; }
    r = inspectBundle(root, { source: v.nguon && resolve(v.nguon), key: v.khoa });
    if (zip) r.ok.unshift(`ZIP đúng mã ${zip.sha256}, ${zip.files} tệp, mục lục sạch`);
  } catch (error) { r = { ok: [], wrong: [error.message], open: [], facts: {} }; }
  for (const [k, list] of [['ĐÚNG', r.ok], ['SAI', r.wrong], ['CHƯA RÕ', r.open]]) for (const t of list) console.log(`${k.padEnd(8)} ${t}`);
  const status = r.wrong.length ? 'FAIL' : r.open.length ? 'OPEN' : 'PASS';
  if (v.ra) writeFileSync(resolve(v.ra), `${JSON.stringify({ schema: 'hardware-studio.release-check', version: 1, at: new Date().toISOString(), status, ...r }, null, 2)}\n`);
  console.log(status);
  process.exitCode = { PASS: 0, FAIL: 1, OPEN: 3 }[status];
}
