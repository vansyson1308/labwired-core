// SPDX-License-Identifier: MIT
// Nạp đúng engine/ mà bản web dùng, trong Node, không qua worker.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import init, { WasmSimulator } from '../engine/labwired_wasm.js';
import { Bench } from '../src/core/bench.js';
import { APP, readLab, sha256 } from '../tools/lab-files.mjs';
import '../tools/node-engine.mjs'; // tắt phép tối ưu làm Node sập, xem tệp đó

export const lab = readLab();
export const { release } = lab;
await init({ module_or_path: lab.wasm });

export { APP, WasmSimulator, sha256 };
export const firmware = JSON.parse(readFileSync(join(APP, 'firmware/prebuilt/manifest.json'), 'utf8'));
export const elfOf = (id) => lab.elfs[id];

export function bench(id, { elf = elfOf(id), preset = firmware.presets.find((p) => p.id === id), Sim = WasmSimulator } = {}) {
  return new Bench(Sim, { systemYaml: lab.systemYaml, chipYaml: lab.chipYaml, elf, preset, protocol: firmware.protocol });
}

export async function run(id, samples, options) {
  const b = bench(id, options);
  try {
    b.boot();
    const records = samples.map((pct) => b.samplePct(pct));
    return { records, adc: records.map((r) => r.adc), outputs: records.map((r) => r.after) };
  } finally {
    b.dispose();
  }
}
