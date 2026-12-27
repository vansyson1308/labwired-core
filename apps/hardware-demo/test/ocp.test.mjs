// SPDX-License-Identifier: MIT
// Bộ đọc STEP của hai repo phải là cùng một bản, cùng mã băm, và không phải bản đã bị nơi phát hành rút.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const packages = (text) => new Map([...text.matchAll(/^([\w-]+)==(\S+)((?:[^\n]*\\\n)?(?:\s+--hash=sha256:[0-9a-f]{64}[^\n]*\n?)+)/gm)].map((m) => [m[1], { version: m[2], hashes: m[3].match(/[0-9a-f]{64}/g).sort() }]));
const ours = packages(readFileSync(new URL('../cham-hinh/requirements.txt', import.meta.url), 'utf8'));

test('ba gói, đúng bản chưa bị rút, đủ mã băm', () => {
  assert.deepEqual([...ours].map(([n, p]) => [n, p.version, p.hashes.length]), [['cadquery-ocp', '8.0.1.2.0', 2], ['cadquery-ocp-proxy', '8.0.1.2.0', 1], ['vtk', '9.6.2', 2]]);
});

test('trùng từng bản và từng mã băm với bộ kiểm của CAD3D', { skip: process.env.CAD3D_SRC ? false : 'cần CAD3D_SRC' }, () => {
  const theirs = packages(readFileSync(join(process.env.CAD3D_SRC, 'apps/cad3d-mcp/scenario/requirements.txt'), 'utf8'));
  for (const [name, p] of ours) assert.deepEqual(theirs.get(name), p, name);
});
