// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { romWindows } from '../tools/rom-scan.mjs';

const REPO = resolve(import.meta.dirname, '../../..');
const rom = readFileSync(join(REPO, 'crates/core/roms/esp32/brom_console.bin'));

test('phép dò ROM thấy cả tệp lẫn một mẩu 16 byte, và không báo nhầm', () => {
  const noise = Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 167 + (i >> 8)) & 255));
  assert.deepEqual(romWindows(rom, noise), []);
  assert.ok(romWindows(rom, Buffer.concat([noise, rom, noise])).length > 1400);
  assert.deepEqual(romWindows(rom, Buffer.concat([noise, rom.subarray(100, 116), noise])), [100]);
  assert.deepEqual(romWindows(rom, Buffer.concat([noise, Buffer.from('\x000123456789abcdef\x000123456789ABCDEF\0'), noise])), []);
  // Đoạn toàn số 0 không tính.
  assert.deepEqual(romWindows(Buffer.alloc(64), Buffer.alloc(256)), []);
});
