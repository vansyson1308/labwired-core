// SPDX-License-Identifier: MIT
/**
 * Mọi tệp mà các chương trình này nạp, trực tiếp hay qua tệp khác, có ở đó không. Chỉ đọc, không chạy chúng.
 *
 *   node du-tep.mjs TỆP.mjs...
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const IMPORT = /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;

export function missing(files) {
  const queue = files.map((file) => resolve(file)), seen = new Set(queue), lost = [];
  for (const file of queue) {
    for (const [, ...found] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const name = found.find(Boolean);
      if (name.startsWith('node:')) continue;
      if (!name.startsWith('.')) {
        try { createRequire(file).resolve(name); } catch (error) { if (error.code === 'MODULE_NOT_FOUND') lost.push(`${name} cho ${file}`); }
        continue;
      }
      const target = join(dirname(file), name);
      if (!existsSync(target)) lost.push(`${target} cho ${file}`);
      else if (/\.m?js$/.test(target) && !seen.has(target)) { seen.add(target); queue.push(target); }
    }
  }
  return lost;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const files = process.argv.slice(2), lost = missing(files);
  if (!files.length) throw new Error('Thiếu tên tệp');
  for (const line of lost) console.error(`THIẾU  ${line}`);
  console.log(`${files.length} tệp, thiếu ${lost.length}`);
  process.exitCode = lost.length ? 1 : 0;
}
