// SPDX-License-Identifier: MIT
// Chạy đúng src/worker.js của bản web trong worker_threads của Node.
import { parentPort } from 'node:worker_threads';

globalThis.self = { postMessage: (message) => parentPort.postMessage(message) };
await import('../src/worker.js');
parentPort.on('message', (data) => self.onmessage({ data }));
