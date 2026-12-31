// SPDX-License-Identifier: MIT
// Worker của Node cho trục mô phỏng, cùng kiểu tin với src/worker.js nên dùng lại được EngineClient.
import { createHash } from 'node:crypto';
import { parentPort } from 'node:worker_threads';
import init, { WasmSimulator } from '../engine/labwired_wasm.js';
import { BenchError } from '../src/core/bench.js';
import { drive, plan } from './drive-trace.js';
import { AxisBench } from './truc-bench.js';

const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex');
let assets;
let identity;
const cancelled = new Set();

const ops = {
  async init({ id: _id, op: _op, ...rest }) {
    assets = rest;
    // Mã băm của chính những byte sẽ chạy, không chép từ release.
    identity = { engineSha256: sha256(assets.wasm), elfSha256: sha256(assets.elf), boardSha256: sha256(assets.systemYaml, '\0', assets.chipYaml) };
    await init({ module_or_path: assets.wasm });
    return { initMs: 0 };
  },
  async run({ id, presetId, samples: config }) {
    if (presetId !== assets.release.program) throw new BenchError('unknown-program', `Không có chương trình ${presetId}`);
    const steps = plan(config);
    const breathe = async () => {
      await new Promise((done) => { setImmediate(done); });
      if (cancelled.delete(id)) throw new BenchError('cancelled', 'Đã hủy lần chạy');
    };
    const bench = new AxisBench(WasmSimulator, assets, steps.axis, breathe);
    try { return await drive(bench, steps, identity, (text) => sha256(text)); } finally { bench.dispose(); }
  },
};

parentPort.on('message', async (data) => {
  const { id, op } = data;
  if (op === 'cancel') { cancelled.add(data.target); return; }
  try {
    parentPort.postMessage({ id, ok: true, result: await ops[op](data) });
  } catch (error) {
    parentPort.postMessage({ id, ok: false, code: error?.code ?? 'engine', message: String(error?.message ?? error) });
  } finally {
    cancelled.delete(id);
  }
});
