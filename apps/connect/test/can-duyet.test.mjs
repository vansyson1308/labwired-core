// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { accepted, build, contentCode, differs } from '../phat-hanh/can-duyet.mjs';

const list = JSON.parse(readFileSync(new URL('../phat-hanh/can-duyet.json', import.meta.url), 'utf8'));
const all = (of = (c) => c) => ({ plugins: list.components.map((c) => ({ host: c.id, sha256: c.contentSha256 })).map(of) });

test('danh mục trong git đúng là bốn thành phần dựng từ checkout này', () => {
  const now = build();
  assert.deepEqual(differs(list.components, now), []);
  assert.deepEqual(now.map((c) => c.id), ['claude-plugin', 'antigravity', 'codex-plugin', 'mcpb']);
  for (const c of now) assert.equal(c.contentSha256, contentCode(c.files));
  const spoiled = structuredClone(now);
  spoiled[1].contentSha256 = '0'.repeat(64);
  assert.equal(differs(list.components, spoiled).length, 1);
  assert.equal(differs(list.components, now.slice(1)).length, 2);
});

test('danh mục không tự duyệt điều gì', () => {
  assert.doesNotMatch(JSON.stringify(list), /"(approved|verdict|approvedBy|ket-luan)"/i);
});

test('chỉ nhận mã có trong kết luận của bên CAD', () => {
  assert.equal(accepted(list.components, all()).yes.length, 4);
  assert.equal(accepted(list.components, { plugins: [] }).no.length, 4);
  assert.deepEqual(accepted(list.components, all((r) => (r.host === 'mcpb' ? { ...r, sha256: 'a'.repeat(64) } : r))).no, ['mcpb: bên CAD duyệt một mã khác']);
  assert.match(accepted(list.components, all((r) => ({ ...r, verdict: r.host === 'antigravity' ? 'REJECTED' : 'ACCEPTED' }))).no[0], /antigravity: bên CAD ghi REJECTED/);
  // Đủ bốn mã nhưng gắn nhầm nơi cũng không được.
  assert.equal(accepted(list.components, { plugins: list.components.map((c, i) => ({ host: list.components[(i + 1) % 4].id, sha256: c.contentSha256 })) }).yes.length, 0);
});
