// SPDX-License-Identifier: MIT
// Worker của Node cho firmware chữ số, cùng kiểu tin với src/worker.js nên dùng lại
// được EngineClient. Tách riêng để bản web của bài học không mang theo phần này.
import { createHash } from 'node:crypto';
import { parentPort } from 'node:worker_threads';
import init, { WasmSimulator } from '../engine/labwired_wasm.js';
import { BenchError } from '../src/core/bench.js';
import { DigitBench } from './digit-bench.js';
import { MAX_DIGITS } from './segment-trace.js';

const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex');
let assets;
let identity;
const cancelled = new Set();
const breathe = () => new Promise((done) => { setImmediate(done); });

const ops = {
  async init({ id: _id, op: _op, ...rest }) {
    assets = rest;
    // Mã băm của chính những byte sẽ chạy, không chép từ release.
    identity = { engineSha256: sha256(assets.wasm), elfSha256: sha256(assets.elf), boardSha256: sha256(assets.systemYaml, '\0', assets.chipYaml) };
    await init({ module_or_path: assets.wasm });
    return { initMs: 0 };
  },
  /** Mỗi lần chạy là một máy mới, mọi đoạn tắt. */
  async run({ id, presetId, samples }) {
    if (presetId !== assets.release.program) throw new BenchError('unknown-program', `Không có chương trình ${presetId}`);
    if (!samples.length || samples.length > MAX_DIGITS) throw new BenchError('too-long', `Cần từ 1 đến ${MAX_DIGITS} chữ số`);
    const bench = new DigitBench(WasmSimulator, assets);
    try {
      bench.boot();
      const records = [];
      for (const digit of samples) {
        await breathe();
        if (cancelled.delete(id)) throw new BenchError('cancelled', 'Đã hủy lần chạy');
        records.push(bench.digit(digit));
      }
      bench.settle();
      return { records, identity };
    } finally {
      bench.dispose();
    }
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
