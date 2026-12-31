// SPDX-License-Identifier: MIT
// EngineClient của bản web, với worker và tệp lấy từ máy này. Không có bản mô
// phỏng riêng cho Node: cùng worker, cùng WASM, cùng ELF, cùng phép đối chiếu.
import { setFlagsFromString } from 'node:v8';
import { Worker } from 'node:worker_threads';
import { EngineClient } from '../src/data/engine.js';
import { readLab } from './lab-files.mjs';

// Node 22.24.0 có lỗi: V8 chép lời gọi WASM vào thẳng hàm JS đã tối ưu, và nếu hàm ấy bị bỏ tối ưu đúng lúc lời gọi đang chạy mà lời gọi
// trả về một đối tượng JS (read_logic_edges chẳng hạn) thì cả tiến trình sập, "Fatal error … unreachable code". Bộ gom rác gây ra việc đó
// bất cứ lúc nào, nên hiếm mà không đoán được. Tắt đúng phép chép ấy; kết quả mô phỏng không đổi.
// Cờ có hiệu lực cho cả tiến trình, gồm mọi worker. Phép giữ và mẫu nhỏ nhất: test/bo-toi-uu.test.mjs.
setFlagsFromString('--no-turbo-inline-js-wasm-calls');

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
