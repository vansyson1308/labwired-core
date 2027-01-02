// SPDX-License-Identifier: MIT
// Một phiên MCP mở đúng như ứng dụng AI mở: một lệnh, tham số, môi trường và thư mục đứng. Không đăng nhập, không có AI.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/** `{ failed }` khi không mở được; nếu mở được thì có tools, call và end. */
export async function phien({ command, args = [], env, cwd, client = 'claude-code' }) {
  const began = performance.now();
  const child = spawn(command, args, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let said = '';
  child.stderr.setEncoding('utf8').on('data', (t) => { said += t; });
  child.stdin.on('error', () => {});
  const waiting = new Map();
  const over = new Promise((done) => { child.on('error', (e) => done({ failed: e.code })); child.on('close', (code) => done({ failed: `mã ${code}`, code })); });
  createInterface({ input: child.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } waiting.get(m.id)?.(m); waiting.delete(m.id); });
  let n = 0;
  const ask = (method, params = {}) => { n += 1; const id = n; const got = new Promise((done) => { waiting.set(id, done); }); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); return Promise.race([got, over]); };
  const hello = await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: client, version: '1' } });
  if (hello.failed) return { failed: hello.failed, code: hello.code, said };
  const readyMs = Math.round(performance.now() - began);
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  // Đọc hết các trang: máy chủ được phép chia danh sách.
  const tools = [];
  let pages = 0;
  for (let cursor; ;) { const { result } = await ask('tools/list', cursor ? { cursor } : {}); tools.push(...result.tools); pages += 1; cursor = result.nextCursor; if (!cursor) break; }
  return {
    child, tools, pages, readyMs, said: () => said,
    call: async (name, input = {}) => { const m = await ask('tools/call', { name, arguments: input }); const text = m.result?.content?.find((c) => c.type === 'text')?.text; return { ok: Boolean(m.result && !m.result.isError), text: text ?? m.error?.message ?? m.failed, value: m.result?.structuredContent ?? (() => { try { return JSON.parse(text); } catch { return null; } })() }; },
    end: async () => { child.stdin.end(); await over; },
  };
}
