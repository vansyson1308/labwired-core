// SPDX-License-Identifier: MIT
// Đường nối thẳng của một ứng dụng AI vào Studio: Claude Code, Claude Desktop và Codex chạy tệp này thay cho chính máy chủ.
//
//   node relay.mjs cad --data-dir THƯ_MỤC     máy chủ CAD3D trên đúng kho đó
//   node relay.mjs lab                        máy chủ Mạch Lab
//
// Nó mở đúng một máy chủ nằm trong bản đã cài, chuyển nguyên từng dòng đi vào, và áp hsa.agent-view.v1 cho từng dòng đi
// ra (agent-view.mjs). Không nhận chương trình, địa chỉ hay cờ nào khác. stdout chỉ có giao thức.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { AgentView, lines } from './agent-view.mjs';
import { LAB_SERVER, cadProgram, installHome, packageRoot, workspace } from './layout.mjs';

/** `[command, args, workspace]` hoặc null khi tham số không đúng một trong hai dạng trên. */
export function target(args, env = process.env) {
  const [what, flag, folder, dev, program, ...more] = args;
  if (what === 'lab' && args.length === 1) return [process.execPath, [LAB_SERVER], workspace(env).cad];
  // Chạy từ mã nguồn thì phải nói CAD ở đâu; trong bản đã cài thì không ai được đổi chương trình.
  const source = !packageRoot && dev === '--cad' && program && !more.length;
  if (what === 'cad' && flag === '--data-dir' && folder && (args.length === 3 || source)) return [cadProgram(source ? program : null), ['--data-dir', folder], folder];
  return null;
}

export function relay([command, args, folder], { input = process.stdin, output = process.stdout, errors = process.stderr } = {}) {
  const view = new AgentView({ workspace: folder, app: [packageRoot, installHome()] });
  const say = (text) => errors.write(`${view.log(text)}\n`);
  // id -> params của lời gọi công cụ chưa có trả lời. Lệnh hủy đi qua nguyên vẹn và không xóa mục nào ở đây: lệnh ghi có thể
  // đã xong trước khi lệnh hủy tới, và câu trả lời muộn vẫn phải được che đúng theo công cụ của nó.
  const calls = new Map();
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  const child = spawn(command, args, { cwd: tmpdir(), env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.on('error', () => {}); // máy chủ đã dừng: 'close' lo phần còn lại
  output.on('error', () => child.stdin.end());
  lines(input, (line) => {
    try { const m = JSON.parse(line); if (m?.method === 'tools/call') calls.set(m.id, m.params); } catch { /* máy chủ trả lời dòng hỏng theo cách của nó */ }
    child.stdin.write(`${line}\n`);
  });
  input.on('end', () => child.stdin.end());
  lines(child.stdout, (line) => {
    if (!line.trim()) return;
    let out;
    try {
      const m = JSON.parse(line);
      if (Array.isArray(m)) throw new Error(); // lô JSON-RPC: MCP đã bỏ, và lớp che chỉ đọc từng câu một
      const call = m.method === undefined ? calls.get(m.id) : null;
      if (m.method === undefined) calls.delete(m.id);
      out = view.line(line, call ?? null);
    } catch { say('hardware-studio: máy chủ ghi một dòng không phải một câu JSON-RPC, đã bỏ'); return; }
    // Ứng dụng đọc chậm thì chờ: một câu trả lời có ảnh dài hàng triệu chữ.
    if (!output.write(`${out}\n`)) { child.stdout.pause(); output.once('drain', () => child.stdout.resume()); }
  });
  lines(child.stderr, say);
  return new Promise((done) => {
    child.on('error', (error) => { say(`hardware-studio: không mở được máy chủ (${error.code})`); done(3); });
    child.on('close', (code) => done(code ?? 1));
  });
}

if (process.argv[1] && import.meta.filename === (await import('node:path')).resolve(process.argv[1])) {
  const to = target(process.argv.slice(2));
  if (!to) { process.stderr.write('Chỉ nhận: cad --data-dir THƯ_MỤC, hoặc lab\n'); process.exit(2); }
  // Bị dừng thì máy chủ thấy đầu vào đóng và tự dừng, không ở lại giữ kho.
  const code = await relay(to);
  process.exitCode = code;
  process.stdin.destroy();
}
