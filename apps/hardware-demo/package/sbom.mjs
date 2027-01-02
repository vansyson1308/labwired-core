#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Bảng thành phần phần mềm (SBOM), định dạng CycloneDX 1.6.
//
//   node sbom.mjs THƯ_MỤC_WORKSPACE TARGET TỆP_RA CRATE...
//
// Lệnh trên ghi danh sách crate Rust của một tệp chạy; build.mjs gộp các danh sách đó với gói
// npm, Node và thư viện AVR. Mã băm của crate lấy từ Cargo.lock, của npm từ package-lock.json.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const spdx = (license) => (license ? [{ expression: license.replace(/\s*\/\s*/g, ' OR ') }] : []);

/** Mọi crate thật sự đi vào các crate gốc, cùng quan hệ phụ thuộc giữa chúng. */
export function crates(workspace, target, roots) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', target], { cwd: workspace, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }));
  const checksums = new Map(readFileSync(join(meta.workspace_root, 'Cargo.lock'), 'utf8').split('[[package]]').map((block) => {
    const field = (name) => new RegExp(`^${name} = "(.*)"$`, 'm').exec(block)?.[1];
    return [`${field('name')}@${field('version')}`, field('checksum')];
  }));
  const packages = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const next = (id) => nodes.get(id).deps.filter((d) => d.dep_kinds.some((k) => k.kind === null)).map((d) => d.pkg);
  const used = new Set(meta.packages.filter((p) => roots.includes(p.name) && meta.workspace_members.includes(p.id)).map((p) => p.id));
  if (used.size !== roots.length) throw new Error(`Không thấy đủ ${roots.join(', ')}`);
  for (const id of used) for (const d of next(id)) used.add(d); // Set duyệt cả phần tử vừa thêm
  const ref = (id) => `pkg:cargo/${packages.get(id).name}@${packages.get(id).version}`;
  return {
    components: [...used].map((id) => {
      const { name, version, license, source } = packages.get(id);
      const checksum = checksums.get(`${name}@${version}`);
      return { type: 'library', 'bom-ref': ref(id), name, version, purl: ref(id), licenses: spdx(license), ...(checksum && { hashes: [{ alg: 'SHA-256', content: checksum }] }), ...(!source && { properties: [{ name: 'nguon', value: 'trong repo, xem commit' }] }) };
    }),
    dependencies: [...used].map((id) => ({ ref: ref(id), dependsOn: [...new Set(next(id).map(ref))] })),
  };
}

const library = (name, version, license, hash, extra) => ({ type: 'library', 'bom-ref': `pkg:generic/${name}@${version}`, name, version, purl: `pkg:generic/${name}@${version}`, ...(license && { licenses: spdx(license) }), ...(hash && { hashes: [{ alg: 'SHA-256', content: hash }] }), ...extra });

/** @param {{version: string, labwired: string, cad3d: string, rustc: string, node: {version: string, sha256: string|null}, avr: Record<string, string>, npm: {name: string, version: string, license: string, integrity: string}[], rust: {components: object[], dependencies: object[]}[]}} parts */
export function sbom({ version, labwired, cad3d, rustc, node, avr, npm, rust }) {
  const app = 'hardware-studio-ai';
  const components = [
    library('node', node.version, 'MIT', node.sha256, { type: 'platform', description: 'Tệp node.exe trong bản chính thức của nodejs.org; mã băm là của tệp ZIP chính thức. Các thư viện Node mang theo được liệt kê trong LICENSES/node.txt.' }),
    library('rust-std', /\d+\.\d+\.\d+\S*/.exec(rustc)?.[0] ?? rustc, 'MIT OR Apache-2.0', null, { description: `Thư viện chuẩn liên kết tĩnh trong hai tệp chạy của CAD3D. ${rustc}` }),
    ...Object.entries(avr).map(([name, v]) => library(name, v, null, null, { description: 'Bộ công cụ đã dịch firmware .elf; phần thư viện liên kết vào firmware xem LICENSES/avr-firmware.txt.' })),
    ...npm.map((p) => ({ type: 'library', 'bom-ref': `pkg:npm/${p.name.replace('@', '%40')}@${p.version}`, name: p.name, version: p.version, purl: `pkg:npm/${p.name.replace('@', '%40')}@${p.version}`, licenses: spdx(p.license), hashes: [{ alg: 'SHA-512', content: Buffer.from(p.integrity.replace(/^sha512-/, ''), 'base64').toString('hex') }] })),
    ...rust.flatMap((r) => r.components),
  ];
  const once = (list, key) => [...new Map(list.map((x) => [x[key], x])).values()];
  const parts = new Map();
  for (const { ref, dependsOn } of rust.flatMap((r) => r.dependencies)) parts.set(ref, [...new Set([...(parts.get(ref) ?? []), ...dependsOn])]);
  const unique = once(components, 'bom-ref');
  return {
    bomFormat: 'CycloneDX', specVersion: '1.6', serialNumber: `urn:uuid:${randomUUID()}`, version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      component: { type: 'application', 'bom-ref': app, name: 'Hardware Studio AI', version, licenses: spdx('MIT') },
      properties: [{ name: 'commit:labwired-core', value: labwired }, { name: 'commit:cad3d', value: cad3d }],
    },
    components: unique,
    dependencies: [{ ref: app, dependsOn: unique.map((c) => c['bom-ref']) }, ...[...parts].map(([ref, dependsOn]) => ({ ref, dependsOn }))],
  };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const [workspace, target, out, ...roots] = process.argv.slice(2);
  const found = crates(workspace, target, roots);
  writeFileSync(out, JSON.stringify(found));
  console.log(`${out}: ${found.components.length} crate`);
}
