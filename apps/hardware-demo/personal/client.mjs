// SPDX-License-Identifier: MIT
// Thêm và gỡ đúng hai mục MCP của ứng dụng, bằng lệnh `mcp add`, `mcp remove` của chính
// Claude Code hoặc Codex CLI. Không tự viết vào tệp cấu hình. Mục cùng tên mà không chứng minh
// được là của ứng dụng thì để yên và dừng. Không in nội dung cấu hình: trong đó có thể có khóa.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, join } from 'node:path';
import { NAMES, TRIED, readGet, sameServer } from '../clients.mjs';
import { Stop, onlyMe, windows } from './place.mjs';

const plain = (text) => (windows ? text.toLowerCase().replaceAll('/', '\\') : text);
const inside = (path, dir) => plain(path).startsWith(`${plain(dir)}${windows ? '\\' : '/'}`);

/** Tìm lệnh trong PATH. Không tìm trong thư mục đang đứng, và không dùng bản .ps1. */
export function findClient(client, env = process.env) {
  const path = env.PATH ?? env.Path ?? '';
  for (const dir of path.split(delimiter).filter(Boolean)) {
    for (const name of windows ? [`${client}.exe`, `${client}.cmd`] : [client]) {
      const at = join(dir.replace(/^"|"$/g, ''), name);
      try { if (statSync(at).isFile()) return at; } catch { /* không có ở đây */ }
    }
  }
  return null;
}

/** Bản cài bằng npm là tệp .cmd, phải đi qua cmd.exe; mọi từ được đặt trong nháy. */
export function lineOf(program, args) {
  for (const a of [program, ...args]) if (/["%\r\n]/.test(a)) throw new Stop(`Đường dẫn có ký tự mà cmd.exe hiểu khác đi: ${a}`);
  return `"${[program, ...args].map((a) => `"${a}"`).join(' ')}"`;
}
function run(program, args, cwd) {
  const batch = windows && /\.cmd$/i.test(program);
  const [file, list] = batch ? [join(process.env.SystemRoot, 'System32/cmd.exe'), ['/d', '/s', '/c', lineOf(program, args)]] : [program, args];
  return new Promise((done) => {
    execFile(file, list, { cwd, timeout: 90000, windowsHide: true, windowsVerbatimArguments: batch, encoding: 'utf8', maxBuffer: 1 << 24 }, (error, stdout, stderr) => done({ code: error ? (error.code ?? 'dừng') : 0, stdout, stderr }));
  });
}

export class Client {
  /** @param {{name: 'claude'|'codex', cwd: string, env?: object}} options `cwd` phải nằm ngoài mọi dự án, để chỉ thấy cấu hình của người dùng */
  constructor({ name, cwd, env = process.env }) {
    Object.assign(this, { name, cwd, env, program: findClient(name, env) });
  }

  #run(...args) { return run(this.program, args, this.cwd); }

  /** Tệp cấu hình người dùng của client, để sao lưu. */
  get file() {
    if (this.name === 'codex') return join(this.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml');
    return join(this.env.CLAUDE_CONFIG_DIR || homedir(), '.claude.json');
  }

  async version() {
    if (!this.program) return null;
    const { code, stdout } = await this.#run('--version');
    return code === 0 ? (/\d+\.\d+\.\d+/.exec(stdout)?.[0] ?? null) : null;
  }

  get tried() { return TRIED[this.name]; }

  /**
   * Hai mục đang ra sao: none, same, ours (của ứng dụng nhưng trỏ bản khác), foreign, unknown.
   * `owned` là các thư mục và lệnh đã biết là của ứng dụng.
   */
  async look(servers, owned) {
    const out = {};
    for (const k of ['cad', 'lab']) {
      const { code, stdout, stderr } = await this.#run('mcp', 'get', NAMES[k], ...(this.name === 'codex' ? ['--json'] : []));
      if (code !== 0) { out[k] = /no mcp server/i.test(stdout + stderr) ? { status: 'none' } : { status: 'unknown', say: `${this.name} mcp get trả mã ${code}` }; continue; }
      let seen;
      try { seen = readGet(this.name, stdout); } catch { out[k] = { status: 'unknown', say: 'không đọc được câu trả lời' }; continue; }
      if (sameServer(seen, servers[k])) out[k] = { status: 'same' };
      else {
        const was = owned.entries?.[k];
        const mine = owned.roots.some((r) => seen.command && inside(seen.command, r)) || (was && sameServer({ ...seen, enabled: true }, was));
        out[k] = { status: mine ? 'ours' : 'foreign', command: seen.command, enabled: seen.enabled };
      }
    }
    return out;
  }

  /** Mã băm của mọi mục MCP khác, để biết việc của mình không đụng tới chúng. */
  async others() {
    const mine = Object.values(NAMES);
    let rest;
    if (this.name === 'codex') {
      const { code, stdout } = await this.#run('mcp', 'list', '--json');
      if (code !== 0) return null;
      rest = JSON.parse(stdout.slice(stdout.indexOf('['))).filter((s) => !mine.includes(s.name)).sort((a, b) => (a.name < b.name ? -1 : 1));
    } else {
      if (!existsSync(this.file)) return null;
      const all = JSON.parse(readFileSync(this.file, 'utf8')).mcpServers ?? {};
      rest = Object.entries(all).filter(([name]) => !mine.includes(name)).sort(([a], [b]) => (a < b ? -1 : 1));
    }
    return createHash('sha256').update(JSON.stringify(rest)).digest('hex');
  }

  backup(folder) {
    if (!existsSync(this.file)) return null;
    const to = join(folder, `${this.name}-${basename(this.file)}`);
    copyFileSync(this.file, to);
    onlyMe(to);
    return to;
  }

  async add(k, { command, args }) {
    const { code } = await this.#run('mcp', 'add', ...(this.name === 'claude' ? ['--scope', 'user'] : []), NAMES[k], '--', command, ...args);
    if (code !== 0) throw new Stop(`${this.name} không thêm được ${NAMES[k]} (mã ${code}).`, 'FAIL');
  }

  async remove(k) {
    const { code } = await this.#run('mcp', 'remove', ...(this.name === 'claude' ? ['--scope', 'user'] : []), NAMES[k]);
    if (code !== 0) throw new Stop(`${this.name} không gỡ được ${NAMES[k]} (mã ${code}).`, 'FAIL');
  }
}

/** Mục nào chặn việc ghi. Nói tên và chương trình, không nói tham số vì có thể có khóa. */
export function conflicts(name, seen) {
  return Object.entries(seen).filter(([, s]) => ['foreign', 'unknown'].includes(s.status)).map(([k, s]) => (s.status === 'unknown'
    ? `${NAMES[k]}: ${s.say}`
    : `${NAMES[k]} đã có trong ${name}, trỏ tới ${s.command || 'một địa chỉ mạng'}, không chứng minh được là của ứng dụng`));
}
