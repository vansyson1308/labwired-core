// SPDX-License-Identifier: MIT
// Mọi tệp mà một chương trình nạp, kể cả qua tệp khác. Gói nào ngoài node: thì báo lỗi: bộ cài và tiện ích
// phải chạy được mà không có node_modules.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const IMPORT = /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;

export function graph(entry) {
  const queue = [resolve(entry)];
  const seen = new Set(queue);
  for (const file of queue) {
    if (!file.endsWith('.mjs')) continue;
    for (const [, ...found] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const name = found.find(Boolean);
      if (name.startsWith('node:')) continue;
      if (!name.startsWith('.')) throw new Error(`${file} cần gói ngoài ${name}`);
      const target = join(dirname(file), name);
      if (!seen.has(target)) { seen.add(target); queue.push(target); }
    }
  }
  return [...seen];
}
