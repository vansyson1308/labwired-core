// SPDX-License-Identifier: MIT
// Nối và ngắt client ngay từ màn hình. Ứng dụng không tự sửa cấu hình của ai: nó gọi đúng bộ công cụ mà gói cài
// đã để lại trên máy (cong-cu/<bản>), cùng khóa, cùng sao lưu, cùng luật "mục lạ cùng tên thì dừng". Không có bộ
// công cụ của đúng bản đang chạy thì màn hình chỉ đưa lệnh cho người dùng tự chép.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installHome, packageRoot } from './layout.mjs';
import { Problem } from './problem.mjs';

const JOBS = { connect: ['--dong-y'], disconnect: [] };
const CLIENTS = ['claude', 'desktop', 'codex'];
const real = (p) => { const at = realpathSync.native(p); return process.platform === 'win32' ? at.toLowerCase() : at; };

export class Kit {
  /** @param {{home?: string, root?: string|null, data: string}} options */
  constructor({ home = installHome(), root = packageRoot, data }) { Object.assign(this, { home, root, data }); }

  /** Lệnh của bộ công cụ, chỉ khi biên nhận nói bản đang dùng chính là bản đang chạy. */
  get program() {
    if (!this.root) return null;
    try {
      const { current } = JSON.parse(readFileSync(join(this.home, 'ca-nhan.json'), 'utf8'));
      if (real(current.root) !== real(this.root)) return null;
      const kit = [current.id, current.id.replace(/-\d+$/, '')].map((id) => join(this.home, 'cong-cu', id)).find((d) => existsSync(join(d, 'bo-cai/apps/connect/installer/cai.mjs')));
      if (!kit) return null;
      const node = join(kit, process.platform === 'win32' ? 'node.exe' : 'node');
      return existsSync(node) ? { node, script: join(kit, 'bo-cai/apps/connect/installer/cai.mjs') } : null;
    } catch { return null; }
  }

  #run(args, timeout) {
    const { program } = this;
    if (!program) throw new Problem('no-kit', 'Bản này không có bộ công cụ nối. Dùng lệnh ở phần tự làm.');
    const env = { ...process.env, HARDWARE_STUDIO_DATA: this.data };
    delete env.NODE_OPTIONS;
    return new Promise((done) => {
      execFile(program.node, [program.script, ...args], { cwd: tmpdir(), env, windowsHide: true, encoding: 'utf8', timeout, maxBuffer: 1 << 22 }, (error, stdout) => done({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, said: stdout ?? '' }));
    });
  }

  /** Client đang giữ gì. Chỉ đọc. Bộ công cụ cũ chưa có việc này thì trả null. */
  async look(client) {
    const { code, said } = await this.#run(['xem', client], 60000);
    if (code !== 0) return null;
    try { return JSON.parse(said.trim().split('\n').at(-1)); } catch { return null; }
  }

  /** Thêm hoặc gỡ đúng hai mục, sau khi người dùng đồng ý. Trả lời của bộ công cụ, đã bỏ phần nhật ký. */
  async change(client, action) {
    if (!CLIENTS.includes(client) || !Object.hasOwn(JOBS, action)) throw new Problem('input', 'Không hiểu yêu cầu này.');
    const { code, said } = await this.#run([action, client, ...(client === 'codex' ? JOBS[action] : [])], 180000);
    if (code === 0) return {};
    const why = /^(?:BLOCKED|FAIL): ([\s\S]*?)(?:\r?\n\r?\n|$)/m.exec(said)?.[1].trim();
    throw new Problem(code === 3 ? 'blocked' : 'failed', why || 'Bộ công cụ dừng mà không nói lý do. Xem nhật ký trong thư mục nhat-ky-cai.');
  }
}
