#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Dịch firmware chữ số bằng cùng bộ dịch ghim với bài học.
//
//   node morph-one/firmware/build.mjs           ghi morph-one/firmware/prebuilt/
//   node morph-one/firmware/build.mjs --check   dịch vào thư mục tạm, so từng byte
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FLAGS, TOOLCHAIN, checkToolchain, compile, differences, sha256 } from '../../firmware/avr.mjs';

const HERE = import.meta.dirname;
const SOURCE = 'chu_so_bay_doan.c';

function build(out) {
  mkdirSync(out, { recursive: true });
  const elf = compile(HERE, SOURCE, join(out, 'chu-so.elf'));
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify({
    schema: 'machlab.morph-firmware/1', program: 'chu-so', protocol: 1, status: 'thử nghiệm, ngoài danh mục bài học',
    source: SOURCE, sourceSha256: sha256(readFileSync(join(HERE, SOURCE))), toolchain: TOOLCHAIN, flags: FLAGS, mcu: 'atmega328p', cpuHz: 16000000,
    file: 'chu-so.elf', bytes: elf.length, sha256: sha256(elf),
  }, null, 2)}\n`);
}

checkToolchain();
const prebuilt = join(HERE, 'prebuilt');
if (process.argv.includes('--check')) {
  const tmp = mkdtempSync(join(tmpdir(), 'morph-fw-'));
  try {
    build(tmp);
    const { names, bad } = differences(tmp, prebuilt);
    if (bad.length) {
      console.error(`Khác bản đã lưu: ${bad.join(', ')}`);
      process.exitCode = 1;
    } else console.log(`Giống từng byte: ${names.length} tệp.`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
} else {
  rmSync(prebuilt, { recursive: true, force: true });
  build(prebuilt);
  console.log('Đã dịch vào morph-one/firmware/prebuilt/.');
}
