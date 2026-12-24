#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Dịch mọi cấu hình ngưỡng từ MỘT tệp nguồn và ghi manifest có mã băm.
//
//   node firmware/build.mjs           dịch lại, ghi firmware/prebuilt/
//   node firmware/build.mjs --check   dịch vào thư mục tạm, so từng byte với bản đã lưu
//
// Toolchain ghim: xem avr.mjs. Sai phiên bản thì dừng, không dịch tiếp.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAGS, TOOLCHAIN, checkToolchain, compile, differences, sha256 } from './avr.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = 'bo_dieu_khien_nguong.c';
const LOW_PCT = [15, 30, 40, 45, 50];
const HIGH_PCT = [50, 55, 60, 70, 85];

// Mã ADC của mức p% khi 100% = 5000 mV, giống phép chia lấy phần nguyên của bộ ADC.
const pctToCode = (p) => Math.min(1023, Math.floor((p * 1024) / 100));

function buildAll(outDir) {
  mkdirSync(outDir, { recursive: true });
  const presets = [];
  // sense 0 = bật khi thấp (đèn khi tối), sense 1 = bật khi cao (quạt khi nóng).
  for (const sense of [0, 1]) {
    for (const low of LOW_PCT) {
      for (const high of HIGH_PCT) {
        const [onPct, offPct] = sense ? [high, low] : [low, high];
        const id = `${sense ? 'cao-' : ''}bat${onPct}-tat${offPct}`;
        const onCode = pctToCode(onPct);
        const offCode = pctToCode(offPct);
        const elf = compile(HERE, SOURCE, join(outDir, `${id}.elf`), [`-DSENSE=${sense}`, `-DTH_ON=${onCode}`, `-DTH_OFF=${offCode}`]);
        presets.push({ id, sense, onPct, offPct, onCode, offCode, file: `${id}.elf`, bytes: elf.length, sha256: sha256(elf) });
      }
    }
  }
  const manifest = {
    schema: 'machlab.firmware/1',
    family: 'threshold-controller',
    protocol: 3,
    source: SOURCE,
    sourceSha256: sha256(readFileSync(join(HERE, SOURCE))),
    toolchain: TOOLCHAIN,
    flags: FLAGS,
    mcu: 'atmega328p',
    cpuHz: 16000000,
    presets,
  };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

checkToolchain();
const prebuilt = join(HERE, 'prebuilt');
if (process.argv.includes('--check')) {
  const tmp = mkdtempSync(join(tmpdir(), 'machlab-fw-'));
  try {
    buildAll(tmp);
    const { names, bad } = differences(tmp, prebuilt);
    if (bad.length) {
      console.error(`Khác bản đã lưu: ${bad.join(', ')}`);
      process.exit(1);
    }
    console.log(`Giống từng byte: ${names.length} tệp.`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
} else {
  rmSync(prebuilt, { recursive: true, force: true });
  const m = buildAll(prebuilt);
  console.log(`Đã dịch ${m.presets.length} cấu hình vào firmware/prebuilt/.`);
}
