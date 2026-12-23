// SPDX-License-Identifier: MIT
// EngineClient của bản web, với worker và tệp lấy từ máy này. Không có bản mô
// phỏng riêng cho Node: cùng worker, cùng WASM, cùng ELF, cùng phép đối chiếu.
import { Worker } from 'node:worker_threads';
import { EngineClient } from '../src/data/engine.js';
import { readLab } from './lab-files.mjs';

export function nodeEngine({ lab = readLab(), workerUrl = new URL('./node-worker.mjs', import.meta.url), ...options } = {}) {
  return new EngineClient({
    loadAssets: async () => lab,
    createWorker() {
      // stdout của worker đi qua stderr, để không lẫn vào kênh dữ liệu của MCP.
      const thread = new Worker(workerUrl, { stdout: true });
      thread.stdout.pipe(process.stderr, { end: false });
      const port = {
        onmessage: null,
        onerror: null,
        postMessage: (message) => thread.postMessage(message),
        terminate: () => { stopped = true; return thread.terminate(); },
      };
      let stopped = false;
      thread.on('message', (data) => port.onmessage?.({ data }));
      thread.on('error', (error) => port.onerror?.({ message: error.message }));
      thread.on('exit', () => { if (!stopped) port.onerror?.({ message: 'Worker dừng bất ngờ' }); });
      return port;
    },
  }, options);
}
