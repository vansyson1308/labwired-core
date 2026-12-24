// SPDX-License-Identifier: MIT
// Engine và bo của bài học, cộng firmware chữ số. Firmware này để riêng, không nằm
// trong danh mục bài học đã kiểm (firmware/prebuilt).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readLab, sha256 } from '../tools/lab-files.mjs';
import { nodeEngine } from '../tools/node-engine.mjs';

const FIRMWARE = join(import.meta.dirname, 'firmware');

export function readDigitLab(lab = readLab()) {
  const manifest = JSON.parse(readFileSync(join(FIRMWARE, 'prebuilt/manifest.json'), 'utf8'));
  const elf = readFileSync(join(FIRMWARE, 'prebuilt', manifest.file));
  if (sha256(elf) !== manifest.sha256) throw new Error(`${manifest.file} khác mã băm trong manifest. Chạy: npm run firmware:morph`);
  if (sha256(readFileSync(join(FIRMWARE, manifest.source), 'utf8').replace(/\r\n/g, '\n')) !== manifest.sourceSha256) throw new Error('Nguồn firmware chữ số đã đổi nhưng ELF chưa dịch lại. Chạy: npm run firmware:morph');
  const { engine, boardSha256, board, chip } = lab.release;
  return {
    release: { program: manifest.program, elfSha256: manifest.sha256, engine, board, chip, boardSha256 },
    systemYaml: lab.systemYaml, chipYaml: lab.chipYaml, wasm: lab.wasm, elf: new Uint8Array(elf),
  };
}

export const digitEngine = ({ lab = readDigitLab(), ...options } = {}) => nodeEngine({ lab, workerUrl: new URL('./worker.mjs', import.meta.url), ...options });
