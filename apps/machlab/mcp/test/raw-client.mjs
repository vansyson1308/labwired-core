// SPDX-License-Identifier: MIT
// Client MCP viết tay, JSON-RPC từng dòng. Cố ý không dùng SDK của máy chủ, để
// một lỗi chung của SDK không tự che mình.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const SERVER = join(import.meta.dirname, '../server.mjs');

export class RawClient {
  constructor(command = process.execPath, args = [SERVER], options = {}) {
    this.child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], ...options });
    this.lines = []; // mọi dòng stdout, để kiểm không có log lẫn vào
    this.stderr = '';
    this.answers = new Map();
    this.next = 1;
    this.exited = new Promise((done) => this.child.once('exit', (code, signal) => done({ code, signal })));
    this.child.stderr.on('data', (d) => { this.stderr += d; });
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      this.lines.push(line);
      const message = JSON.parse(line);
      this.answers.get(message.id)?.(message);
      this.answers.delete(message.id);
    });
  }

  /** Gửi nhiều tin trong một lần ghi. */
  write(...messages) { this.child.stdin.write(messages.map((m) => `${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`).join('')); }

  prepare(method, params = {}) {
    const id = this.next++;
    return { id, message: { id, method, params }, answer: new Promise((done) => this.answers.set(id, done)) };
  }

  request(method, params) {
    const { message, answer } = this.prepare(method, params);
    this.write(message);
    return answer;
  }

  async start() {
    const { result } = await this.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw-test', version: '1' } });
    this.write({ method: 'notifications/initialized' });
    return result;
  }

  async call(name, args = {}) { return (await this.request('tools/call', { name, arguments: args })).result; }

  stop() { this.child.stdin.end(); return this.exited; }
}
