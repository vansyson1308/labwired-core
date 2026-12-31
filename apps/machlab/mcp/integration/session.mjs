// SPDX-License-Identifier: MIT
// Một tiến trình MCP qua STDIO: mở, gọi có hạn giờ, đóng. Dùng cho phép thử hai máy chủ.
import { createWriteStream } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

/**
 * Chỉ các biến hệ thống mà tiến trình cần để chạy. Không chuyển nguyên process.env:
 * trong đó có thể có khóa và thông tin riêng.
 */
export function childEnvironment() {
  const env = getDefaultEnvironment();
  for (const key of ['TMPDIR', 'TEMP', 'TMP', 'WINDIR', 'PATHEXT', 'LANG']) if (process.env[key]) env[key] = process.env[key];
  return env;
}

export class Refused extends Error {}

export class Session {
  constructor(role, { command, args = [], cwd }, { log, timeoutMs, name = 'machlab-two-servers' }) {
    this.role = role;
    this.timeoutMs = timeoutMs;
    this.client = new Client({ name, version: '2' });
    this.transport = new StdioClientTransport({ command, args, cwd, env: childEnvironment(), stderr: 'pipe' });
    this.log = createWriteStream(log);
    this.transport.stderr.pipe(this.log);
  }

  async open() {
    await this.client.connect(this.transport, { timeout: this.timeoutMs });
    this.pid = this.transport.pid;
    this.tools = [];
    this.writes = new Set(); // công cụ không tự khai là chỉ đọc
    let cursor;
    do {
      const page = await this.client.listTools({ cursor }, { timeout: this.timeoutMs });
      this.tools.push(...page.tools.map((t) => t.name));
      for (const t of page.tools) if (t.annotations?.readOnlyHint !== true) this.writes.add(t.name);
      cursor = page.nextCursor;
    } while (cursor);
    return this.client.getServerVersion();
  }

  async #ask(name, args) {
    try {
      return await this.client.callTool({ name, arguments: args }, undefined, { timeout: this.timeoutMs, maxTotalTimeout: this.timeoutMs });
    } catch (error) {
      throw new Error(`${name}: ${error.message}`);
    }
  }

  /** Kết quả JSON của công cụ, kèm các ảnh. Công cụ báo lỗi thì ném Refused. */
  async call(name, args = {}) {
    const result = await this.#ask(name, args);
    const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
    if (result.isError) throw Object.assign(new Refused(`${name}: ${text.slice(0, 300)}`), { body: text });
    let value = result.structuredContent;
    if (!value) {
      try { value = JSON.parse(text); } catch { throw new Error(`${name}: trả lời không phải JSON`); }
    }
    return { ...value, images: (result.content ?? []).filter((c) => c.type === 'image').map((c) => Buffer.from(c.data, 'base64')) };
  }

  /** Phải bị từ chối. Trả mã lỗi; nhận lời thì là lỗi của phép thử. */
  async refusal(name, args) {
    const result = await this.#ask(name, args);
    if (!result.isError) return null;
    const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
    try { return JSON.parse(text).error.code; } catch { return `invalid-arguments: ${text.slice(0, 80)}`; }
  }

  async close() {
    await this.client.close().catch(() => {});
    await new Promise((done) => { this.log.end(done); });
  }
}
