// SPDX-License-Identifier: MIT
// Web Worker: giữ engine và mọi lần chạy ngoài luồng giao diện.
//
// Tin nhận:  {id, op, ...}      ops: init, open, sample, close, run, cancel
// Tin gửi:   {id, ok, result} | {id, ok: false, code, message}
import init, { WasmSimulator } from '../engine/labwired_wasm.js';
import { Bench, BenchError } from './core/bench.js';
import { sha256Hex } from './core/sha256.js';
import { MAX_SAMPLES } from './data/schema.js';

const MAX_SESSIONS = 4;

let assets = null; // {release, systemYaml, chipYaml, elfs: {presetId: Uint8Array}}
const verified = new Set();
let engineHash = null;
const sessions = new Map();
const cancelled = new Set();

/** Nhường vòng lặp sự kiện để tin "cancel" kịp tới. */
const breathe = () => new Promise((resolve) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); resolve(); };
  port2.postMessage(0);
});

function openBench(presetId) {
  const preset = assets.release.presets.find((p) => p.id === presetId);
  if (!preset) throw new BenchError('unknown-preset', `Không có cấu hình ${presetId}`);
  const elf = assets.elfs[presetId];
  if (!verified.has(presetId)) {
    if (sha256Hex(elf) !== preset.sha256) throw new BenchError('bad-elf', `ELF ${presetId} sai mã băm`);
    verified.add(presetId);
  }
  // Mỗi lần thử là một máy MỚI. Không khôi phục ảnh chụp, không mang trạng thái cũ.
  const bench = new Bench(WasmSimulator, {
    systemYaml: assets.systemYaml,
    chipYaml: assets.chipYaml,
    elf,
    preset,
    protocol: assets.release.protocol,
  });
  try {
    return { bench, boot: bench.boot() };
  } catch (error) {
    bench.dispose();
    throw error;
  }
}

/**
 * Mã băm của chính những byte đang chạy ở đây, không chép từ release. Bản web tải
 * WASM và danh mục bằng hai yêu cầu, nên hai thứ có thể lệch phiên bản.
 */
function identityOf(presetId) {
  engineHash ??= sha256Hex(new Uint8Array(assets.wasm));
  const identity = {
    presetId,
    engineSha256: engineHash,
    elfSha256: sha256Hex(assets.elfs[presetId]),
    boardSha256: sha256Hex(new TextEncoder().encode(`${assets.systemYaml}\0${assets.chipYaml}`)),
  };
  if (identity.engineSha256 !== assets.release.engine.wasmSha256 || identity.boardSha256 !== assets.release.boardSha256) {
    throw new BenchError('bad-engine', 'Engine đang chạy không khớp bộ bài. Tải lại trang rồi thử lại.');
  }
  return identity;
}

const ops = {
  async init({ id: _id, op: _op, ...rest }) {
    assets = rest;
    engineHash = null;
    verified.clear();
    const t0 = performance.now();
    await init({ module_or_path: assets.wasm });
    return { initMs: performance.now() - t0 };
  },
  async open({ presetId }) {
    if (sessions.size >= MAX_SESSIONS) throw new BenchError('too-many', 'Quá nhiều phiên đang mở');
    const { bench, boot } = openBench(presetId);
    const sessionId = `s${Math.random().toString(36).slice(2)}`;
    sessions.set(sessionId, bench);
    return { sessionId, boot };
  },
  async sample({ sessionId, pct }) {
    const bench = sessions.get(sessionId);
    if (!bench) throw new BenchError('no-session', 'Phiên chạy đã đóng');
    const t0 = performance.now();
    const record = bench.samplePct(pct);
    return { ...record, workerMs: performance.now() - t0 };
  },
  async close({ sessionId }) {
    sessions.get(sessionId)?.dispose();
    return { closed: sessions.delete(sessionId) };
  },
  /** Cả chuỗi một lượt, từ trạng thái đầu. Dùng khi giáo viên chạy lại phiếu. */
  async run({ id, presetId, samples, identify }) {
    if (samples.length > MAX_SAMPLES) throw new BenchError('too-long', `Chuỗi dài hơn ${MAX_SAMPLES} mẫu`);
    const { bench } = openBench(presetId);
    try {
      const records = [];
      for (const pct of samples) {
        await breathe();
        if (cancelled.delete(id)) throw new BenchError('cancelled', 'Đã hủy lần chạy');
        records.push(bench.samplePct(pct));
      }
      return { records, adc: records.map((r) => r.adc), outputs: records.map((r) => r.after), ...(identify && { identity: identityOf(presetId) }) };
    } finally {
      bench.dispose();
    }
  },
};

self.onmessage = async ({ data }) => {
  const { id, op } = data;
  if (op === 'cancel') {
    cancelled.add(data.target);
    return;
  }
  try {
    const result = await ops[op](data);
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    // Lỗi wasm-bindgen có thể là chuỗi trần.
    self.postMessage({ id, ok: false, code: error?.code ?? 'engine', message: String(error?.message ?? error) });
  } finally {
    cancelled.delete(id);
  }
};
