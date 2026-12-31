#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Gom giấy phép của mọi crate Rust thật sự đi vào một tệp chạy.
//
//   node licenses.mjs THƯ_MỤC_WORKSPACE TARGET TỆP_RA CRATE...
//
// Tệp ra có bảng SPDX rồi nguyên văn các tệp giấy phép mà crate mang theo. Crate không có
// tệp nào thì được liệt kê riêng, không bị bỏ qua im lặng.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [workspace, target, out, ...roots] = process.argv.slice(2);
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', target], { cwd: workspace, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }));
const packages = new Map(meta.packages.map((p) => [p.id, p]));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const todo = meta.packages.filter((p) => roots.includes(p.name) && meta.workspace_members.includes(p.id)).map((p) => p.id);
if (todo.length !== roots.length) throw new Error(`Không thấy đủ ${roots.join(', ')}`);
const used = new Set(todo);
// Chỉ theo phụ thuộc thường: phụ thuộc lúc dịch và lúc thử không nằm trong tệp chạy.
for (const id of todo) for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null) && !used.has(d.pkg)) { used.add(d.pkg); todo.push(d.pkg); }

const crates = [...used].map((id) => packages.get(id)).filter((p) => p.source).sort((a, b) => a.name.localeCompare(b.name));
const texts = new Map(); // nguyên văn → các crate dùng chung
const without = [];
for (const p of crates) {
  const dir = dirname(p.manifest_path);
  const files = readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && /^(licen[sc]e|copying|copyright|notice|unlicense)/i.test(f.name)).map((f) => f.name);
  if (!files.length) without.push(p);
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim();
    texts.set(text, [...(texts.get(text) ?? []), `${p.name} ${p.version} (${f})`]);
  }
}
const row = (p) => `${p.name} ${p.version}\t${p.license ?? 'KHÔNG GHI'}\t${p.repository ?? ''}`;
writeFileSync(out, [
  `Crate Rust trong ${roots.join(', ')} (${target}): ${crates.length}`, '', ...crates.map(row), '',
  ...(without.length ? ['Các crate sau không kèm tệp giấy phép trong gói mà tác giả phát hành; giấy phép SPDX ghi ở bảng trên:', ...without.map(row), ''] : []),
  ...[...texts].flatMap(([text, who]) => ['='.repeat(78), who.join('\n'), '-'.repeat(78), text, '']),
].join('\n'));
const spdx = Object.entries(Object.groupBy(crates, (p) => p.license ?? 'KHÔNG GHI')).map(([l, ps]) => `${ps.length} × ${l}`);
console.log(`${out}: ${crates.length} crate, ${without.length} không kèm tệp giấy phép\n  ${spdx.join('\n  ')}`);
const unknown = crates.filter((p) => !p.license && !p.license_file);
const copyleft = crates.filter((p) => /GPL/.test(p.license ?? '') && !/\bOR\b/.test(p.license));
if (unknown.length || copyleft.length) { console.error(`Cần người xem lại: ${[...unknown, ...copyleft].map((p) => `${p.name} (${p.license})`).join(', ')}`); process.exit(1); }
