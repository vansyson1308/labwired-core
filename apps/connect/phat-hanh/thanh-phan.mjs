// SPDX-License-Identifier: MIT
// Bảng thành phần của một lần dựng. Dựng một lần trên mỗi hệ, ghi bảng này một lần, rồi mọi bước sau chỉ dùng đúng các tệp đã
// ghi. Không có lệnh nào ở đây dựng, sửa hay ký lại thứ gì.
//
//   node thanh-phan.mjs ghi    --tu THƯ_MỤC_DỰNG --ra thanh-phan.json [--plugin THƯ_MỤC] [--exe TỆP.exe] [--chu-ky KẾT_QUẢ_SIGNTOOL.json]
//   node thanh-phan.mjs kiem   --bang thanh-phan.json --bang-sha HEX64 --tu THƯ_MỤC [--plugin THƯ_MỤC] [--exe TỆP.exe]
//   node thanh-phan.mjs da-cai --bang thanh-phan.json --bang-sha HEX64 --goi GÓI.zip --goc THƯ_MỤC_CÀI
//
// kiem:   tệp trên đĩa đúng là tệp đã ghi, từng byte. Chạy trước mỗi bước dùng lại gói.
// da-cai: sau khi cài, ứng dụng, bộ công cụ và lệnh cho plugin trùng từng byte với gói; thứ do máy sinh khi cài được kể riêng.
// Mã của chính bảng phải được đưa từ nơi khác (đầu ra của bước dựng, hoặc tệp cạnh bản giao), không đọc từ cạnh bảng.
// Mã thoát: 0 đúng, 1 sai, 2 gọi sai.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readZip } from '../../hardware-demo/package/audit-zip.mjs';
import { embedded } from './chu-ky-pe.mjs';
import { FULL, sha256 } from './mo-zip.mjs';

const SCHEMA = 'hardware-studio.components';
const EXT = 'Hardware-AI-Studio.mcpb';
const ROUTES = ['claude', 'antigravity', 'openai'];
const of = (path) => { const bytes = readFileSync(path); return { name: basename(path), bytes: bytes.length, sha256: sha256(bytes) }; };
const walk = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
/** Một thư mục thành một mã: danh mục đường dẫn và mã từng tệp, đã xếp thứ tự. */
export const treeOf = (root) => { const files = walk(root).map((f) => `${sha256(readFileSync(join(root, f)))}  ${f}\n`); return { files: files.length, sha256: sha256(files.join('')) }; };
/** Tệp trong ZIP, bỏ thư mục gốc: đường dẫn -> byte. ZIP lạ thì ném lỗi. */
function inside(zip) {
  const { entries, problems } = readZip(readFileSync(zip));
  if (problems.length) throw new Error(`ZIP không dùng được: ${problems.slice(0, 3).join('; ')}`);
  return new Map(entries.filter((e) => !e.dir).map((e) => [e.name.split('/').slice(1).join('/'), e.data]));
}
const only = (folder, test, what) => { const found = readdirSync(folder).filter((f) => test.test(f)); if (found.length !== 1) throw new Error(`Cần đúng một ${what} trong ${folder}, thấy ${found.length}`); return join(folder, found[0]); };

/** Bảng cho đúng các tệp đang có. `exe` và `plugins` không bắt buộc; thiếu thì ghi null, không ghi mã giả. */
export function describe({ from, plugins = null, exe = null, signature = null }) {
  const zip = only(from, /^Hardware-AI-Studio-.*-(win32|linux)-x64\.zip$/, 'gói ZIP');
  const files = inside(zip);
  const text = (name) => { const b = files.get(name); if (!b) throw new Error(`Gói thiếu ${name}`); return b; };
  const m = JSON.parse(text('phat-hanh.json'));
  const own = JSON.parse(text('ung-dung/release-manifest.json'));
  const launcher = m.programs.find((p) => /^bo-cai\/bin\/hardware-ai-studio-mcp/.test(p.path));
  let setup = null;
  if (exe) {
    const note = JSON.parse(readFileSync(join(exe, '../bo-cai-exe.json'), 'utf8'));
    setup = { ...of(exe), authenticode: embedded(readFileSync(exe)), nsis: note.nsis, from: { sums: note.bundle.sums } };
    if (note.sha256 !== setup.sha256) throw new Error('bo-cai-exe.json không nói về tệp .exe này');
    if (setup.from.sums !== sha256(text('SHA256SUMS'))) throw new Error('Tệp .exe đóng từ một gói khác với gói ZIP đang ghi');
  }
  return {
    schema: SCHEMA, version: 1, at: new Date().toISOString(), id: m.id, build: m.build, platform: m.platform, channel: m.channel,
    // Hai việc khác nhau: bản nội bộ chưa ký thì nói UNSIGNED; đã ký thì chỉ ghi khi SignTool đã nhận.
    signing: signature?.status === 'PASS' ? { state: 'SIGNED', checked: signature.at, rows: signature.rows.map(({ name, sha256: s, signers, timestamped }) => ({ name, sha256: s, signers, timestamped })) } : { state: 'UNSIGNED' },
    sources: { lab: m.lab.sha, cad: m.cad.sha, cadPublic: m.cad.public !== false, recipe: m.installer.sha, dirty: Boolean(m.installer.dirty || !own.labwired.clean || !own.cad3d.clean) },
    toolchain: { ...own.toolchain, nsis: setup?.nsis ?? null, builtOn: process.platform },
    package: { ...of(zip), files: files.size, sums: sha256(text('SHA256SUMS')), manifest: sha256(text('phat-hanh.json')) },
    payload: m.payload, // danh mục riêng của ứng dụng: chính là biên nhận mà bộ cài ghi lại
    programs: m.programs,
    launcher: { path: launcher.path, bytes: launcher.bytes, sha256: launcher.sha256 },
    extension: of(join(from, EXT)),
    plugins: plugins ? Object.fromEntries(ROUTES.map((r) => [r, treeOf(join(plugins, r, 'hardware-ai-studio'))])) : null,
    setup,
  };
}

/** Đọc bảng, chỉ khi đúng mã đã báo từ nơi khác. */
export function readTable(path, want) {
  if (!FULL.test(want ?? '')) throw new Error('Cần đủ 64 ký tự SHA-256 của bảng thành phần.');
  const raw = readFileSync(path);
  if (sha256(raw) !== want) throw new Error('Bảng thành phần không đúng mã đã báo. Không dùng bảng này.');
  const t = JSON.parse(raw);
  if (t.schema !== SCHEMA || t.version !== 1) throw new Error('Bảng thành phần thuộc phiên bản khác.');
  return t;
}

/** @returns {string[]} mọi chỗ khác với bảng; rỗng là đúng. */
export function differences(table, { from, plugins = null, exe = null }) {
  let now;
  try { now = describe({ from, plugins, exe }); } catch (error) { return [error.message]; }
  const out = [];
  const same = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${what}: cần ${typeof b === 'string' ? b : JSON.stringify(b)}, thấy ${typeof a === 'string' ? a : JSON.stringify(a)}`); };
  // Tên và phiên bản giống nhau không nói lên gì: hai lần dựng cùng nguồn vẫn ra hai ZIP khác mã.
  same('gói ZIP', now.package, table.package);
  same('nguồn', now.sources, table.sources);
  same('tệp chạy', now.programs, table.programs);
  same('ứng dụng', now.payload, table.payload);
  same('tiện ích .mcpb', now.extension, table.extension);
  if (plugins) same('plugin', now.plugins, table.plugins);
  if (exe) same('tệp cài .exe', now.setup, table.setup);
  return out;
}

/** Tệp do máy sinh lúc cài hay lúc chạy. Kể ra, không so: chúng khác nhau trên mỗi máy và không phải là mã chạy của gói. */
const MADE_HERE = [/^ca-nhan\.json$/, /^dang-(cai|chay)\.json$/, /^phien-\d+\//, /^(nhat-ky-cai|sao-luu|workspaces|home|cua-noi|logs|runs|tools)\//, /^bin\/(ban|bien-nhan)\.txt$/, /^cong-cu\/[^/]+\/ban-dung\.txt$/, /^go\/go-cai-dat\.exe$/];
/** So bản đã cài ở `home` với đúng gói ZIP đã ghi trong bảng. */
export function installed(table, { zip, home }) {
  const wrong = [];
  const got = of(zip);
  if (got.sha256 !== table.package.sha256) return { wrong: [`gói đưa ra để so không phải gói trong bảng: ${got.sha256}`], checked: 0, madeHere: [], programs: 0 };
  const files = inside(zip);
  const state = JSON.parse(readFileSync(join(home, 'ca-nhan.json'), 'utf8'));
  const { current, receipts } = state;
  if (current?.lab !== table.sources.lab || current?.cad !== table.sources.cad) wrong.push('ca-nhan.json chỉ tới một cặp commit khác');
  if (current?.sums !== table.payload.sums) wrong.push('bản đang dùng có danh mục khác với gói');
  if (!receipts?.[table.payload.sums]) wrong.push('biên nhận của bộ cài không nói về danh mục này');
  const want = new Map();
  const root = relative(home, current?.root ?? '').replaceAll('\\', '/');
  const kit = `cong-cu/${table.id}`;
  for (const [name, bytes] of files) {
    if (name.startsWith('ung-dung/')) want.set(`${root}/${name.slice(9)}`, bytes);
    if (name.startsWith('bo-cai/')) want.set(`${kit}/${name}`, bytes);
  }
  const node = [...files.keys()].find((f) => /^ung-dung\/app\/node\/node(\.exe)?$/.test(f));
  want.set(`${kit}/${basename(node)}`, files.get(node));
  want.set(`${kit}/Cai-dat.cmd`, files.get('Cai-dat.cmd'));
  want.set(`bin/${basename(table.launcher.path)}`, files.get(table.launcher.path));
  for (const [path, bytes] of want) {
    const at = join(home, path);
    if (!existsSync(at)) wrong.push(`thiếu: ${path}`); else if (!readFileSync(at).equals(bytes)) wrong.push(`khác byte: ${path}`);
  }
  const rest = walk(home).filter((f) => !want.has(f));
  const madeHere = rest.filter((f) => MADE_HERE.some((r) => r.test(f)));
  // Bản trước còn giữ để quay lại thì nằm trong versions/ khác hoặc cong-cu/ khác, và biên nhận của nó là của lần dựng trước.
  const older = rest.filter((f) => !madeHere.includes(f) && /^(versions|cong-cu)\//.test(f) && !f.startsWith(`${root}/`) && !f.startsWith(`${kit}/`));
  for (const f of rest) if (!madeHere.includes(f) && !older.includes(f)) wrong.push(`tệp không thuộc gói: ${f}`);
  return { wrong, checked: want.size, programs: table.programs.length, madeHere: [...new Set(madeHere.map((f) => f.split('/').slice(0, 1)[0]))], olderFiles: older.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = { type: 'string' };
  const { values: v, positionals: [job] } = parseArgs({ allowPositionals: true, options: { tu: s, ra: s, plugin: s, exe: s, 'chu-ky': s, bang: s, 'bang-sha': s, goi: s, goc: s } });
  const at = (k) => (v[k] ? resolve(v[k]) : null);
  try {
    if (job === 'ghi' && v.tu && v.ra) {
      if (existsSync(at('ra'))) throw new Error(`${v.ra} đã có. Mỗi lần dựng chỉ ghi bảng một lần.`);
      const t = describe({ from: at('tu'), plugins: at('plugin'), exe: at('exe'), signature: v['chu-ky'] ? JSON.parse(readFileSync(at('chu-ky'), 'utf8')) : null });
      const text = `${JSON.stringify(t, null, 2)}\n`;
      writeFileSync(at('ra'), text);
      console.log(`${t.build} ${t.platform} ${t.signing.state}\nBANG-SHA256 ${sha256(Buffer.from(text))}`);
    } else if (job === 'kiem' && v.bang && v.tu) {
      const t = readTable(at('bang'), v['bang-sha']);
      const bad = differences(t, { from: at('tu'), plugins: at('plugin'), exe: at('exe') });
      for (const b of bad) console.log(`SAI  ${b}`);
      console.log(bad.length ? 'KHÔNG DÙNG: tệp không phải tệp đã ghi' : `ĐÚNG ${t.build}: ZIP ${t.package.sha256}${v.exe ? `, EXE ${t.setup.sha256}` : ''}`);
      process.exitCode = bad.length ? 1 : 0;
    } else if (job === 'da-cai' && v.bang && v.goi && v.goc) {
      const r = installed(readTable(at('bang'), v['bang-sha']), { zip: at('goi'), home: at('goc') });
      for (const b of r.wrong.slice(0, 30)) console.log(`SAI  ${b}`);
      console.log(r.wrong.length ? `KHÔNG KHỚP: ${r.wrong.length} chỗ` : `ĐÚNG: ${r.checked} tệp đã cài trùng từng byte với gói, có ${r.programs} tệp chạy. Sinh tại máy, không so: ${r.madeHere.join(', ') || 'không có'}${r.olderFiles ? `. Của bản trước: ${r.olderFiles} tệp` : ''}`);
      process.exitCode = r.wrong.length ? 1 : 0;
    } else { console.error('Xem cách gọi ở đầu tệp.'); process.exitCode = 2; }
  } catch (error) { console.error(`SAI  ${error.message}`); process.exitCode = 1; }
}
