// SPDX-License-Identifier: MIT
// Một tệp của trang không phân tích được thì cả trang trắng, mà phép thử máy chủ không thấy gì.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const web = new URL('../web/', import.meta.url);

test('mọi tệp của trang phân tích được, và chỉ nhập tên có thật', () => {
  const files = readdirSync(web).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 5);
  const text = Object.fromEntries(files.map((f) => [f, readFileSync(new URL(f, web), 'utf8')]));
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: text[f], encoding: 'utf8' });
    assert.equal(r.status, 0, `${fileURLToPath(new URL(f, web))}\n${r.stderr}`);
    for (const [, names, from] of text[f].matchAll(/^import \{([^}]+)\} from '\.\/([\w-]+\.js)'/gm)) {
      for (const name of names.split(',').map((n) => n.trim().split(' as ')[0]).filter(Boolean)) assert.match(text[from] ?? '', new RegExp(`export (?:async )?(?:const|let|function\\*?|class) ${name.replace('$', '\\$')}(?![\\w$])|export \\{[^}]*\\b${name.replace('$', '\\$')}\\b`), `${f} nhập ${name} từ ${from}`);
    }
  }
});
