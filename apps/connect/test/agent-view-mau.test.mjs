// SPDX-License-Identifier: MIT
// Bảng và mẫu đưa cho người kiểm độc lập phải đúng với mã đang chạy, và mẫu "sau" không còn dấu vết của hồ sơ giả.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { make } from '../xuat-agent-view.mjs';

const read = (name) => readFileSync(join(import.meta.dirname, '../docs/agent-view', name), 'utf8').replaceAll('\r\n', '\n');
test('bảng trong mã nguồn và mẫu sau đúng từng byte với bảng chung đã ghim', () => {
  for (const [name, text] of Object.entries(make())) assert.equal(readFileSync(join(import.meta.dirname, '..', name), 'utf8').replaceAll('\r\n', '\n'), text, `${name}: chạy node xuat-agent-view.mjs`);
});
test('mẫu trước có đường dẫn ở cả hai hệ, mẫu sau không còn chỗ nào', () => {
  const { before } = JSON.parse(read('samples-before.json'));
  const { after } = JSON.parse(read('samples-after.json'));
  assert.deepEqual(after.map((x) => x.id), before.map((x) => x.id));
  const trace = /Người Thử|nguoi-thu|AppData|C:\\|--data-dir \\*"/;
  for (const os of ['windows', 'linux']) assert.ok(before.filter((x) => x.profile === os && trace.test(x.line)).length >= 6, os);
  for (const x of after) assert.doesNotMatch(x.line, trace, x.id);
});
