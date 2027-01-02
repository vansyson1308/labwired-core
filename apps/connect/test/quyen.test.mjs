// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { avrMissing, inventory, unseen } from '../phat-hanh/quyen.mjs';

const put = (root, name, text = 'x') => { const f = join(root, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
function pack(change = () => {}, components = [{ name: 'zod', version: '4.0.0', purl: 'pkg:npm/zod@4.0.0', licenses: [{ license: { id: 'MIT' } }] }]) {
  const root = mkdtempSync(join(tmpdir(), 'quyen-'));
  for (const f of ['bo-cai/LICENSE', 'ung-dung/app/lab/LICENSE', 'ung-dung/LICENSES/npm.txt', 'phat-hanh.json']) put(root, f);
  put(root, 'ung-dung/LICENSES/sbom.cdx.json', JSON.stringify({ components }));
  put(root, 'ung-dung/app/lab/apps/machlab/mcp/node_modules/zod/package.json', '{"name":"zod","version":"4.0.0"}');
  change(root);
  try { return inventory(root).bad; } finally { rmSync(root, { recursive: true, force: true }); }
}

test('gói đủ nguồn thì không có lỗi', () => assert.deepEqual(pack(), []));
test('tệp lạ, phông chữ, ROM, hình chưa khai và thư viện ngoài danh sách đều là lỗi', () => {
  const at = (name, text) => pack((root) => put(root, name, text)).join('\n');
  assert.match(at('ung-dung/app/la.dll'), /không thuộc thành phần nào/);
  assert.match(at('ung-dung/app/lab/web/Inter.woff2'), /Phông chữ/);
  assert.match(at('ung-dung/app/lab/esp32/brom_console.bin'), /ROM/);
  assert.match(at('ung-dung/app/lab/logo-hang.png'), /chưa khai nguồn/);
  assert.match(at('ung-dung/app/lab/apps/machlab/mcp/node_modules/la/package.json', '{"name":"la","version":"1.0.0"}'), /không có trong sbom/);
});
test('giấy phép avr-libc chép cụt là lỗi, bản trong kho thì đủ', () => {
  const ours = readFileSync(new URL('../../hardware-demo/package/AVR.txt', import.meta.url), 'utf8');
  assert.deepEqual(avrMissing(ours), []);
  assert.deepEqual(pack((root) => put(root, 'ung-dung/LICENSES/avr-firmware.txt', ours)), []);
  const cut = ours.slice(ours.indexOf('modification, are permitted'));
  assert.match(pack((root) => put(root, 'ung-dung/LICENSES/avr-firmware.txt', cut)).join('\n'), /bị cụt, thiếu: Portions of avr-libc are Copyright/);
});
test('thiếu nguyên văn, giấy phép chưa xem hoặc không khai là lỗi', () => {
  assert.match(pack((root) => rmSync(join(root, 'ung-dung/LICENSES/npm.txt'))).join('\n'), /thiếu nguyên văn/);
  const c = (licenses) => [{ name: 'zod', version: '4.0.0', purl: 'pkg:npm/zod@4.0.0', licenses }];
  assert.match(pack(undefined, c([{ license: { id: 'GPL-3.0-only' } }])).join('\n'), /GPL-3.0-only chưa có người xem/);
  assert.match(pack(undefined, c([])).join('\n'), /không khai giấy phép/);
  assert.deepEqual(unseen('(MIT OR Apache-2.0) AND Unicode-3.0'), []);
  assert.deepEqual(unseen('MIT AND SSPL-1.0'), ['SSPL-1.0']);
});
