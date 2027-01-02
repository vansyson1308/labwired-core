#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Dịch firmware một trục bằng đúng bộ dịch ghim của Mạch Lab. Chỉ dùng cho phép thử, không nằm trong gói cài đặt.
//
//   node e2e/truc-buoc/build.mjs           ghi e2e/truc-buoc/prebuilt/
//   node e2e/truc-buoc/build.mjs --check   dịch vào thư mục tạm, so từng byte
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FLAGS, TOOLCHAIN, checkToolchain, compile, differences, sha256 } from '../../../machlab/firmware/avr.mjs';

const HERE = import.meta.dirname;
const SOURCE = 'mot_truc.c';

function build(out) {
  mkdirSync(out, { recursive: true });
  const elf = compile(HERE, SOURCE, join(out, 'mot-truc.elf'));
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify({
    schema: 'hardware-studio.axis-firmware/1', program: 'mot-truc', protocol: 1, status: 'chỉ để thử, không nằm trong gói cài đặt',
    source: SOURCE, sourceSha256: sha256(readFileSync(join(HERE, SOURCE))), toolchain: TOOLCHAIN, flags: FLAGS, mcu: 'atmega328p', cpuHz: 16000000,
    file: 'mot-truc.elf', bytes: elf.length, sha256: sha256(elf),
  }, null, 2)}\n`);
}

checkToolchain();
const prebuilt = join(HERE, 'prebuilt');
if (process.argv.includes('--check')) {
  const tmp = mkdtempSync(join(tmpdir(), 'truc-fw-'));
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
  console.log('Đã dịch vào e2e/truc-buoc/prebuilt/.');
}
