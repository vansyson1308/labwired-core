// SPDX-License-Identifier: MIT
/** Đóng Hardware-AI-Studio.mcpb: node dong-goi.mjs THƯ_MỤC_RA. Chỉ có mã JavaScript, không có tệp chạy. */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { graph } from '../installer/phu-thuoc.mjs';
import { zipFolder } from '../installer/zip.mjs';

const REPO = resolve(import.meta.dirname, '../../..');
const out = resolve(process.argv[2] ?? '.');
const root = join(out, 'mcpb');
rmSync(root, { recursive: true, force: true });
for (const file of [...graph(join(import.meta.dirname, 'index.mjs')), join(REPO, 'LICENSE')]) {
  const to = join(root, relative(REPO, file));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(file, to);
}
copyFileSync(join(import.meta.dirname, 'manifest.json'), join(root, 'manifest.json'));
const file = join(out, 'Hardware-AI-Studio.mcpb');
const count = zipFolder(root, file);
console.log(`${file}: ${count} tệp, ${readFileSync(file).length} byte, sha256 ${createHash('sha256').update(readFileSync(file)).digest('hex')}`);
