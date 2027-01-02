// SPDX-License-Identifier: MIT
// Bảng nguồn gốc và quyền phân phối, lập từ chính các tệp trong một gói đã giải nén.
//
//   node quyen.mjs GÓI_ĐÃ_GIẢI_NÉN [--ra THƯ_MỤC]
//
// Mỗi tệp phải rơi vào đúng một thành phần có nguồn, giấy phép và nguyên văn giấy phép trong gói. Tệp lạ, giấy phép
// chưa từng xem, phông chữ, ROM hay thiếu nguyên văn là lỗi (mã thoát 1). Đây là kiểm kê, không phải ý kiến pháp lý.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const L = 'ung-dung/LICENSES';
const LAB = 'ung-dung/app/lab';
/** Thứ tự có nghĩa: luật đầu tiên khớp thì nhận tệp. */
const PARTS = [
  { id: 'node', what: 'Node.js 22.24.0, tệp chính thức, không sửa', at: /^ung-dung\/app\/node\/node(\.exe)?$/, from: 'nodejs.org, so SHA-256 khi dựng', license: 'MIT và giấy phép các thư viện nó mang theo', texts: [], windowsTexts: [`${L}/node.txt`], use: 'Được phân phối lại, giữ nguyên chữ ký của OpenJS Foundation' },
  { id: 'cad3d', what: 'cad3d-mcp và plate-studio', at: /^ung-dung\/app\/cad3d\//, from: 'Mã của dự án, repo cad3d; thư viện Rust trong sbom.cdx.json', license: 'MIT OR Apache-2.0', texts: [`${L}/cad3d-LICENSE-MIT.txt`, `${L}/cad3d-LICENSE-APACHE.txt`, `${L}/rust-cad3d.txt`], use: 'Được phân phối lại kèm nguyên văn' },
  { id: 'lenh', what: 'hardware-ai-studio-mcp, lệnh mở cửa nối cho plugin', at: /^bo-cai\/bin\/hardware-ai-studio-mcp(\.exe)?$/, from: 'Mã của dự án, apps/connect/native, chỉ dùng thư viện chuẩn của Rust', license: 'MIT; thư viện chuẩn Rust MIT OR Apache-2.0', texts: ['bo-cai/LICENSE', `${L}/rust-cad3d.txt`], use: 'Được phân phối lại kèm nguyên văn' },
  { id: 'engine', what: 'Engine mô phỏng, WebAssembly', at: new RegExp(`^${LAB}/apps/machlab/engine/`), from: 'labwired-core, dịch với --no-default-features, không có ROM ESP32', license: 'MIT; thư viện Rust trong sbom.cdx.json', texts: [`${L}/labwired-core.txt`, `${L}/rust-labwired-wasm.txt`], use: 'Được phân phối lại kèm nguyên văn' },
  { id: 'firmware', what: 'Firmware ATmega328P đã dịch', at: /\.elf$/, from: 'Dự án tự viết, mã C đi kèm trong gói; liên kết avr-libc 2.0.0 và libgcc', license: 'MIT; avr-libc BSD-3-Clause; libgcc GPL-3.0 kèm GCC Runtime Library Exception', texts: [`${L}/avr-firmware.txt`], use: 'Được phân phối lại kèm nguyên văn của avr-libc' },
  { id: 'npm', what: 'Thư viện của máy chủ MCP', at: /\/node_modules\//, from: 'npm, khóa bằng package-lock.json', license: 'xem bảng giấy phép npm', texts: [`${L}/npm.txt`], use: 'Được phân phối lại kèm nguyên văn' },
  { id: 'smol-toml', what: 'smol-toml 1.9.1, đọc config.toml', at: /\/smol-toml\//, from: 'npm smol-toml', license: 'BSD-3-Clause', texts: ['bo-cai/apps/hardware-demo/personal/smol-toml/LICENSE'], use: 'Được phân phối lại kèm nguyên văn' },
  { id: 'anh', what: 'Hình trong gói', at: /\.(png|svg)$/, from: 'Dự án tự vẽ: biểu tượng SVG và một bản vẽ kỹ thuật mẫu', license: 'MIT', texts: [`${LAB}/LICENSE`], use: 'Được phân phối lại', only: ['ung-dung/Ban-ve-mau/HS-06.png', `${LAB}/apps/hardware-demo/web/icon.svg`] },
  { id: 'mau', what: 'Mô hình STEP mẫu', at: /\.step$/, from: 'Dự án tự dựng bằng cad3d', license: 'MIT', texts: [`${LAB}/LICENSE`], use: 'Được phân phối lại' },
  { id: 'giay-phep', what: 'Nguyên văn giấy phép và danh sách thành phần', at: /^ung-dung\/LICENSES\//, from: 'Lập khi đóng gói', license: 'như từng văn bản', texts: [], use: 'Bắt buộc đi cùng gói' },
  { id: 'ma-du-an', what: 'Mã và tài liệu của dự án', at: /\.(mjs|js|cjs|json|html|css|md|txt|c|yaml|yml|cmd)$|^SHA256SUMS$|\/SHA256SUMS$|\/LICENSE$|\.sig$/, from: 'labwired-core', license: 'MIT', texts: [`${LAB}/LICENSE`, 'bo-cai/LICENSE'], use: 'Được phân phối lại, giữ thông báo bản quyền' },
];
/** Giấy phép đã xem và đi được cùng một gói MIT. Có tên mới thì phải có người xem rồi mới thêm. */
const SEEN = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'Unlicense', 'Zlib', '0BSD', 'Unicode-3.0', 'BSL-1.0', 'CC0-1.0', 'MIT-0', 'Apache-2.0 WITH LLVM-exception']);
export const unseen = (expression) => expression.replace(/[()]/g, ' ').split(/ (?:OR|AND) /).map((t) => t.trim()).filter((t) => t && !SEEN.has(t));
/** Các câu bắt buộc của giấy phép avr-libc; trả lại câu nào thiếu. */
export const avrMissing = (text) => ['Portions of avr-libc are Copyright (c) 1999-2010', 'The Regents of the University of California.', 'All rights reserved.', 'Redistribution and use in source and binary forms, with or without', 'THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS'].filter((t) => !text.includes(t));
const licenseOf = (c) => (c.licenses ?? []).map((l) => l.expression ?? l.license?.id ?? l.license?.name).filter(Boolean).join(' AND ');

export function inventory(root) {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).map((f) => ({ name: relative(root, f).replaceAll('\\', '/'), bytes: statSync(f).size })).sort((a, b) => (a.name < b.name ? -1 : 1));
  const bad = [];
  const parts = PARTS.map((p) => ({ ...p, files: [], bytes: 0 }));
  for (const f of files) {
    if (/\.(ttf|otf|woff2?|eot)$/i.test(f.name)) bad.push(`Phông chữ chưa khai: ${f.name}`);
    if (/(brom|bootrom|\brom\b).*\.(bin|elf|hex)$/i.test(f.name)) bad.push(`Có vẻ là ROM: ${f.name}`);
    const p = parts.find((x) => x.at.test(f.name));
    if (!p) { bad.push(`Tệp không thuộc thành phần nào: ${f.name}`); continue; }
    if (p.only && !p.only.includes(f.name)) bad.push(`${p.what} chưa khai nguồn: ${f.name}`);
    p.files.push(f.name);
    p.bytes += f.bytes;
  }
  const windows = files.some((f) => f.name.endsWith('node.exe'));
  for (const p of parts.filter((x) => x.files.length)) for (const t of [...p.texts, ...(windows ? p.windowsTexts ?? [] : [])]) if (!existsSync(join(root, t))) bad.push(`${p.what}: thiếu nguyên văn ${t}`);
  // Có tệp chưa đủ: giấy phép BSD đòi giữ dòng bản quyền, và một bản chép cụt đã từng thiếu đúng dòng đó.
  const avr = join(root, L, 'avr-firmware.txt');
  if (existsSync(avr)) bad.push(...avrMissing(readFileSync(avr, 'utf8')).map((t) => `Giấy phép avr-libc bị cụt, thiếu: ${t}`));
  const bom = JSON.parse(readFileSync(join(root, L, 'sbom.cdx.json'), 'utf8'));
  const groups = {};
  for (const c of bom.components) {
    const kind = c.purl?.match(/^pkg:(\w+)/)?.[1] ?? c.type;
    const license = licenseOf(c);
    if (!license && kind !== 'generic') bad.push(`${c.name} ${c.version}: không khai giấy phép`);
    for (const u of license ? unseen(license) : []) if (kind !== 'generic') bad.push(`${c.name} ${c.version}: giấy phép ${u} chưa có người xem`);
    ((groups[kind] ??= {})[license || 'nêu trong mô tả của sbom'] ??= []).push(`${c.name} ${c.version}`);
  }
  // Thư viện có thật trong node_modules phải nằm trong danh sách, và ngược lại.
  const real = new Set(files.filter((f) => /\/node_modules\/((@[^/]+\/)?[^/]+)\/package\.json$/.test(f.name)).map((f) => { const m = JSON.parse(readFileSync(join(root, f.name), 'utf8')); return m.version ? `${m.name} ${m.version}` : null; }).filter(Boolean));
  const listed = new Set(Object.values(groups.npm ?? {}).flat());
  for (const r of real) if (!listed.has(r)) bad.push(`npm ${r} có trong gói mà không có trong sbom`);
  return { bad, windows, total: { files: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0) }, parts: parts.map(({ at, only, windowsTexts, files: f, ...p }) => ({ ...p, files: f.length })), groups };
}

const mb = (n) => `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: n > 1e6 ? 1 : 3 })} MB`;
export function markdown({ parts, groups, total, bad, windows }, id) {
  return `# Nguồn gốc và quyền phân phối, gói ${id}

Lập bằng \`node apps/connect/phat-hanh/quyen.mjs\` từ ${total.files} tệp, ${mb(total.bytes)}, của gói ${windows ? 'Windows' : 'Linux (cùng nguồn; gói Windows có tệp .exe thay cho tệp ELF)'} đã giải nén. Đây là kiểm kê, **không phải ý kiến pháp lý**; người có thẩm quyền vẫn phải xem trước khi công khai.

| Thành phần | Tệp | Cỡ | Nguồn | Giấy phép | Phân phối lại |
|---|---|---|---|---|---|
${parts.filter((p) => p.files).map((p) => `| ${p.what} | ${p.files} | ${mb(p.bytes)} | ${p.from} | ${p.license} | ${p.use} |`).join('\n')}

${bad.length ? 'Còn lỗi ở cuối trang.' : 'Không có phông chữ, tệp ROM của nhà sản xuất chip hay tệp nào không xếp được vào bảng.'}

## Giấy phép của thư viện, theo sbom.cdx.json

| Loại | Giấy phép | Số thư viện |
|---|---|---|
${Object.entries(groups).flatMap(([k, g]) => Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([l, list]) => `| ${k} | ${l} | ${list.length}${list.length < 4 ? `: ${list.join(', ')}` : ''} |`)).join('\n')}

## Lỗi

${bad.length ? bad.map((b) => `- ${b}`).join('\n') : 'Không có.'}
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v, positionals: [goi] } = parseArgs({ allowPositionals: true, options: { ra: { type: 'string' } } });
  const root = resolve(goi);
  const found = inventory(root);
  const { id, platform } = JSON.parse(readFileSync(join(root, 'phat-hanh.json'), 'utf8'));
  if (v.ra) {
    mkdirSync(resolve(v.ra), { recursive: true });
    writeFileSync(join(resolve(v.ra), 'QUYEN-PHAN-PHOI.md'), markdown(found, id));
    writeFileSync(join(resolve(v.ra), 'quyen-phan-phoi.json'), `${JSON.stringify({ schema: 'hardware-studio.provenance', version: 1, id, platform, ...found }, null, 2)}\n`);
  }
  for (const p of found.parts) console.log(`${String(p.files).padStart(5)} tệp  ${p.what}: ${p.license}`);
  for (const b of found.bad) console.log(`FAIL  ${b}`);
  console.log(found.bad.length ? 'FAIL' : `PASS  ${found.total.files} tệp đều có nguồn và giấy phép`);
  process.exitCode = found.bad.length ? 1 : 0;
}
