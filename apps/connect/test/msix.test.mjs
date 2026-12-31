// SPDX-License-Identifier: MIT
// Dàn gói MSIX thử: chỉ chương trình, không bao giờ mang theo kho bản vẽ hay biên nhận của hồ sơ thử.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { layout } from '../msix/dong-msix.mjs';

const at = mkdtempSync(join(tmpdir(), 'msix-'));
after(() => rmSync(at, { recursive: true, force: true }));
test('dàn gói MSIX: không có dữ liệu người dùng, có bí danh đúng tên lệnh mà plugin gọi, danh tính để trống', () => {
  const from = join(at, 'cai');
  for (const d of ['bin', 'cong-cu/0.1.0-a-b', 'versions/0.1.0-a-b', 'workspaces/v1/cad']) mkdirSync(join(from, d), { recursive: true });
  for (const f of ['bin/hardware-ai-studio-mcp.exe', 'ca-nhan.json', 'workspaces/v1/cad/ban-ve.json']) writeFileSync(join(from, f), 'x');
  const { at: folder, version } = layout(from, join(at, 'ra'));
  assert.deepEqual(readdirSync(folder).sort(), ['AppxManifest.xml', 'bin', 'cong-cu', 'hinh', 'versions']);
  assert.equal(version, '1.1.0.0');
  const xml = readFileSync(join(folder, 'AppxManifest.xml'), 'utf8');
  assert.match(xml, /Version="1\.1\.0\.0"/);
  assert.match(xml, /Alias="hardware-ai-studio-mcp\.exe"/);
  assert.match(xml, /Publisher="CN=QA chua cap"/);
  assert.ok(existsSync(join(folder, 'bin/hardware-ai-studio-mcp.exe')));
  assert.throws(() => layout(at, join(at, 'ra2')), /thiếu bin/);
});
