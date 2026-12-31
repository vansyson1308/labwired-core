// SPDX-License-Identifier: MIT
// Engine của bài học, bo có công tắc gốc và firmware của trục mô phỏng.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readLab, sha256 } from '../tools/lab-files.mjs';
import { nodeEngine } from '../tools/node-engine.mjs';

const HERE = import.meta.dirname;
const text = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

export function readAxisLab(lab = readLab()) {
  const manifest = JSON.parse(readFileSync(join(HERE, 'firmware/prebuilt/manifest.json'), 'utf8'));
  const elf = readFileSync(join(HERE, 'firmware/prebuilt', manifest.file));
  if (sha256(elf) !== manifest.sha256) throw new Error(`${manifest.file} khác mã băm trong manifest. Chạy: npm run firmware:truc`);
  if (sha256(text(join(HERE, 'firmware', manifest.source))) !== manifest.sourceSha256) throw new Error('Nguồn firmware trục đã đổi nhưng ELF chưa dịch lại. Chạy: npm run firmware:truc');
  const systemYaml = text(join(HERE, 'bo-truc.yaml'));
  return {
    release: { program: manifest.program, protocol: manifest.protocol, elfSha256: manifest.sha256, sourceSha256: manifest.sourceSha256, engine: lab.release.engine, boardSha256: sha256(systemYaml, '\0', lab.chipYaml) },
    systemYaml, chipYaml: lab.chipYaml, wasm: lab.wasm, elf: new Uint8Array(elf),
  };
}

export const axisEngine = ({ lab = readAxisLab(), ...options } = {}) => nodeEngine({ lab, workerUrl: new URL('./worker.mjs', import.meta.url), ...options });
/** Chạy một cấu hình, trả về { trace, text }. */
export const runAxis = (engine, config, signal) => engine.run('truc-co-goc', config, signal);
