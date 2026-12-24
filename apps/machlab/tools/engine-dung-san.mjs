#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Engine đã dịch sẵn, để máy Windows không cần wasm-pack, wasm-opt và hơn hai mươi phút chờ.
//
//   node tools/engine-dung-san.mjs dong --giay-phep TỆP --crate TỆP   chép engine/ vừa dịch vào engine-dung-san/
//   node tools/engine-dung-san.mjs mo                 đặt lại engine/ từ engine-dung-san/
//   node tools/engine-dung-san.mjs so                 engine/ vừa dịch có đúng từng byte bản dựng sẵn không
//
// nguon-goc.json ghi mã git của đúng những gì engine được dịch từ đó. Nguồn trong checkout
// khác đi, dù một byte, thì "mo" từ chối. CI dịch lại từ nguồn rồi chạy "so".
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
export const FROM = ['crates', 'configs', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml'];
const FILES = ['engine.json', 'labwired_wasm.js', 'labwired_wasm_bg.wasm'];
const LISTS = { 'rust-labwired-wasm.txt': 'giay-phep', 'rust-labwired-wasm.json': 'crate' };
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
export const treesOf = (repo, at = 'HEAD') => Object.fromEntries(FROM.map((f) => [f, git(repo, 'rev-parse', `${at}:${f}`)]));

/** Đọc bản dựng sẵn, kiểm mã băm từng tệp và nguồn của nó. Lệch thì ném lỗi. */
export function readPrebuilt({ app = APP, repo = REPO } = {}) {
  const place = join(app, 'engine-dung-san');
  const origin = JSON.parse(readFileSync(join(place, 'nguon-goc.json'), 'utf8'));
  const trees = treesOf(repo);
  const other = FROM.filter((f) => trees[f] !== origin.trees[f]);
  if (other.length) throw new Error(`Engine dựng sẵn được dịch từ nguồn khác với commit này (${other.join(', ')}). Dịch lại bằng npm run engine.`);
  const files = {};
  for (const [name, sha] of Object.entries(origin.sha256)) {
    const packed = join(place, `${name}.br`);
    const bytes = existsSync(packed) ? brotliDecompressSync(readFileSync(packed)) : readFileSync(join(place, name));
    // Git trên Windows có thể đổi xuống dòng của tệp chữ; mã băm tính trên bản xuống dòng LF.
    const plain = name.endsWith('.wasm') ? bytes : Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'));
    if (sha256(plain) !== sha) throw new Error(`Engine dựng sẵn hỏng: ${name} sai mã SHA-256`);
    files[name] = plain;
  }
  return { origin, files };
}

/** Đặt engine/ đúng như bản dựng sẵn. Danh sách giấy phép và crate vào `lists`. */
export function unpack({ app = APP, repo = REPO, lists } = {}) {
  const { origin, files } = readPrebuilt({ app, repo });
  const out = join(app, 'engine');
  const fresh = `${out}.moi`;
  rmSync(fresh, { recursive: true, force: true });
  mkdirSync(fresh);
  for (const name of FILES) writeFileSync(join(fresh, name), files[name]);
  rmSync(out, { recursive: true, force: true });
  renameSync(fresh, out);
  if (lists) for (const name of Object.keys(LISTS)) writeFileSync(join(lists, name), files[name]);
  return origin;
}

function pack(values) {
  const place = join(APP, 'engine-dung-san');
  const dirty = git(REPO, 'status', '--porcelain', '--', ...FROM);
  if (dirty) throw new Error(`Nguồn engine có thay đổi chưa commit:\n${dirty}`);
  const files = Object.fromEntries(FILES.map((name) => [name, readFileSync(join(APP, 'engine', name))]));
  for (const [name, option] of Object.entries(LISTS)) files[name] = readFileSync(resolve(values[option]));
  const lock = readFileSync(join(REPO, 'Cargo.lock'), 'utf8');
  const tool = (command, ...args) => execFileSync(command, args, { cwd: REPO, encoding: 'utf8' }).trim();
  mkdirSync(place, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) {
    if (name.endsWith('.wasm')) writeFileSync(join(place, `${name}.br`), brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }));
    else writeFileSync(join(place, name), bytes);
  }
  writeFileSync(join(place, 'nguon-goc.json'), `${JSON.stringify({
    schema: 'machlab.engine-prebuilt', version: 1, repo: 'vansyson1308/labwired-core',
    commit: JSON.parse(files['engine.json']).commit, trees: treesOf(REPO),
    toolchain: { rustc: tool('rustc', '--version'), wasmPack: tool('wasm-pack', '--version'), wasmBindgen: /name = "wasm-bindgen"\nversion = "([^"]+)"/.exec(lock)[1], binaryen: JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).devDependencies.binaryen },
    how: 'npm run engine, trên Linux x64. CI dịch lại từ nguồn và so từng byte bằng tools/engine-dung-san.mjs so.',
    sha256: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha256(bytes)])),
  }, null, 2)}\n`);
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals: [what] } = parseArgs({ allowPositionals: true, options: { 'giay-phep': { type: 'string' }, crate: { type: 'string' } } });
  if (what === 'dong') pack(values);
  else if (what === 'mo') unpack();
  else if (what === 'so') {
    const { origin } = readPrebuilt();
    const other = FILES.filter((name) => sha256(readFileSync(join(APP, 'engine', name))) !== origin.sha256[name]);
    for (const name of FILES) console.log(`${name}\n  dựng sẵn ${origin.sha256[name]}\n  vừa dịch ${sha256(readFileSync(join(APP, 'engine', name)))}`);
    if (other.length) { console.error(`Khác nhau: ${other.join(', ')}`); process.exit(1); }
  } else { console.error('Cần một trong: dong, mo, so'); process.exit(2); }
  console.log(`${what}: xong`);
}
