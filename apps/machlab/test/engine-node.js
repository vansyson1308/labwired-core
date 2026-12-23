// SPDX-License-Identifier: MIT
// Nạp đúng engine/ mà bản web dùng, trong Node.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import init, { WasmSimulator } from '../engine/labwired_wasm.js';
import { Bench } from '../src/core/bench.js';

export const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
const wasm = readFileSync(join(APP, 'engine/labwired_wasm_bg.wasm'));
await init({ module_or_path: wasm });

export { WasmSimulator };
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
export const firmware = JSON.parse(readFileSync(join(APP, 'firmware/prebuilt/manifest.json'), 'utf8'));
export const elfOf = (id) => readFileSync(join(APP, 'firmware/prebuilt', `${id}.elf`));
const systemYaml = readFileSync(join(REPO, 'configs/systems/arduino-nano.yaml'), 'utf8');
const chipYaml = readFileSync(join(REPO, 'configs/chips/atmega328p.yaml'), 'utf8');

export function bench(id, { elf = elfOf(id), preset = firmware.presets.find((p) => p.id === id), Sim = WasmSimulator } = {}) {
  return new Bench(Sim, { systemYaml, chipYaml, elf, preset, protocol: firmware.protocol });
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

export const release = {
  engine: { commit: JSON.parse(readFileSync(join(APP, 'engine/engine.json'), 'utf8')).commit, wasmSha256: sha256(wasm) },
  boardSha256: sha256(`${systemYaml}\0${chipYaml}`),
  boardIo: [{ id: 'status_led', peripheral: 'portb', pin: 5, active_high: true }],
  protocol: firmware.protocol,
  presets: firmware.presets,
};
