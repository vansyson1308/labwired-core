// SPDX-License-Identifier: MIT
// Đọc engine, ELF và cấu hình bo từ đĩa, kiểm mã băm. Bản web, dòng lệnh, MCP và
// kiểm thử Node đều lấy từ đây, nên không thể chạy trên những tệp khác nhau.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
const BOARD = 'configs/systems/arduino-nano.yaml';
const CHIP = 'configs/chips/atmega328p.yaml';

export const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex');
/** Git trên Windows có thể đổi xuống dòng; mã băm phải như nhau trên mọi máy. */
const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

export function readLab({ app = APP, repo = REPO } = {}) {
  const wasmPath = join(app, 'engine/labwired_wasm_bg.wasm');
  if (!existsSync(wasmPath)) throw new Error('Chưa có engine/. Chạy: npm run engine');
  const firmware = JSON.parse(readFileSync(join(app, 'firmware/prebuilt/manifest.json'), 'utf8'));
  const elfs = {};
  for (const preset of firmware.presets) {
    const elf = readFileSync(join(app, 'firmware/prebuilt', preset.file));
    if (sha256(elf) !== preset.sha256) throw new Error(`${preset.file} khác mã băm trong manifest. Chạy: npm run firmware`);
    elfs[preset.id] = new Uint8Array(elf);
  }
  if (sha256(readText(join(app, 'firmware', firmware.source))) !== firmware.sourceSha256) throw new Error('Nguồn firmware đã đổi nhưng ELF chưa dịch lại. Chạy: npm run firmware');

  const wasm = readFileSync(wasmPath);
  const systemYaml = readText(join(repo, BOARD));
  const chipYaml = readText(join(repo, CHIP));
  // Bản sao nhỏ này để cổng kiểm chứng đọc; phải đúng với YAML mà engine nạp.
  if (!/id: "status_led"\s+kind: "led"\s+peripheral: "portb"\s+pin: 5\b[\s\S]*?active_high: true/.test(systemYaml)) throw new Error('status_led trong manifest của bo đã đổi');

  const release = {
    app: JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version,
    engine: { ...JSON.parse(readFileSync(join(app, 'engine/engine.json'), 'utf8')), wasmSha256: sha256(wasm), wasmBytes: wasm.length },
    board: BOARD,
    chip: CHIP,
    boardSha256: sha256(systemYaml, '\0', chipYaml),
    boardIo: [{ id: 'status_led', peripheral: 'portb', pin: 5, active_high: true }],
    protocol: firmware.protocol,
    firmwareSourceSha256: firmware.sourceSha256,
    toolchain: firmware.toolchain,
    presets: firmware.presets.map(({ id, sense, onPct, offPct, onCode, offCode, sha256: hash }) => ({ id, sense, onPct, offPct, onCode, offCode, sha256: hash })),
  };
  return { release, systemYaml, chipYaml, elfs, wasm };
}
