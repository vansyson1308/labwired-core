// SPDX-License-Identifier: MIT
// Thêm và gỡ đúng hai mục MCP của ứng dụng. Claude Code và Codex CLI: bằng lệnh `mcp add`,
// `mcp remove` của chính nó. Claude Desktop không có lệnh nào như vậy, nên bộ cài sửa đúng hai
// mục trong tệp cấu hình của nó và giữ mọi thứ khác. Mục cùng tên mà không chứng minh được là
// của ứng dụng thì để yên và dừng. Không in nội dung cấu hình: trong đó có thể có khóa.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, join } from 'node:path';
import { NAMES, TRIED, readGet, sameServer } from '../clients.mjs';
import { DESKTOP_FILE, desktopEntry, desktopFiles, desktopPackages, readDesktop } from '../desktop.mjs';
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

/** Mục mở thẳng máy chủ, không qua relay.mjs: bản trước CONNECT-04 thêm như vậy, và câu trả lời của nó còn đường dẫn của máy. */
export const bare = (seen) => !/(?:^|[\\/])relay\.mjs$/.test(seen.args?.[0] ?? '');

/** Mục đang có so với mục cần có. `owned` là các thư mục và lệnh đã biết là của ứng dụng. */
export function compare(k, seen, servers, owned) {
  if (sameServer(seen, servers[k])) return { status: 'same' };
  const was = owned.entries?.[k];
  const mine = owned.roots.some((r) => seen.command && inside(seen.command, r)) || (was && sameServer({ ...seen, enabled: true }, was));
  return { status: mine ? 'ours' : 'foreign', command: seen.command, enabled: seen.enabled, ...(mine && bare(seen) && { bare: true }) };
}
export const digest = (rest) => createHash('sha256').update(JSON.stringify(rest)).digest('hex');

export class Client {
  /**
   * @param {{name: 'claude'|'codex', cwd: string, folder?: string, env?: object}} options
   * `cwd` phải nằm ngoài mọi dự án, để chỉ thấy cấu hình của người dùng. `folder` là phạm vi hẹp
   * của Claude Code (`--scope local`): hai mục chỉ có khi mở client trong thư mục đó.
   */
  constructor({ name, cwd, folder = null, env = process.env }) {
    Object.assign(this, { name, cwd: folder ?? cwd, folder, env, program: findClient(name, env) });
    this.scope = name === 'claude' ? ['--scope', folder ? 'local' : 'user'] : [];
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
      // Trong thư mục đã chọn, client cũng kể mục dùng chung cho mọi thư mục. Đó không phải mục của phạm vi hẹp.
      if (this.folder && !/^\s*Scope: Local\b/im.test(stdout)) { out[k] = { status: 'none' }; continue; }
      try { seen = readGet(this.name, stdout); } catch { out[k] = { status: 'unknown', say: 'không đọc được câu trả lời' }; continue; }
      out[k] = compare(k, seen, servers, owned);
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
      const { mcpServers = {}, projects = {} } = JSON.parse(readFileSync(this.file, 'utf8'));
      const others = (all) => Object.entries(all ?? {}).filter(([name]) => !mine.includes(name)).sort(([a], [b]) => (a < b ? -1 : 1));
      rest = [others(mcpServers), ...Object.entries(projects).map(([at, p]) => [at, others(p.mcpServers)]).filter(([, list]) => list.length)];
    }
    return digest(rest);
  }

  backup(folder) {
    if (!existsSync(this.file)) return null;
    const to = join(folder, `${this.name}-${basename(this.file)}`);
    copyFileSync(this.file, to);
    onlyMe(to);
    return to;
  }

  async add(k, { command, args }) {
    const { code } = await this.#run('mcp', 'add', ...this.scope, NAMES[k], '--', command, ...args);
    if (code !== 0) throw new Stop(`${this.name} không thêm được ${NAMES[k]} (mã ${code}).`, 'FAIL');
  }

  async remove(k) {
    const { code } = await this.#run('mcp', 'remove', ...this.scope, NAMES[k]);
    if (code !== 0) throw new Stop(`${this.name} không gỡ được ${NAMES[k]} (mã ${code}).`, 'FAIL');
  }
}

/** Claude Desktop, cùng các việc như trên nhưng làm trên tệp cấu hình của nó. */
export class Desktop {
  constructor({ env = process.env } = {}) {
    Object.assign(this, { name: 'desktop', env, files: desktopFiles(env) });
    this.program = this.files[0] ?? null;
  }

  get tried() { return TRIED.desktop; }

  /** Vì sao chưa làm được. Có cài mà chưa mở lần nào thì chưa có tệp cấu hình để thêm vào. */
  get missing() {
    const local = this.env.LOCALAPPDATA ?? '';
    const installed = existsSync(join(local, 'AnthropicClaude')) || desktopPackages(this.env).length > 0;
    return installed ? 'Claude Desktop đã cài nhưng chưa mở lần nào, nên chưa có tệp cấu hình. Mở nó một lần, đăng nhập, rồi chạy lại.' : `Không thấy Claude Desktop trên tài khoản Windows này: không có ${DESKTOP_FILE} ở nơi nào nó dùng.`;
  }

  #read(file) {
    try { return readDesktop(file); } catch { throw new Stop(`${file} không đọc được dưới dạng cấu hình của Claude Desktop. Không đoán và không ghi đè. Mở Claude Desktop, Settings, Developer, Edit Config để xem.`); }
  }

  async look(servers, owned) {
    const out = {};
    const all = this.files.map((f) => this.#read(f));
    for (const k of ['cad', 'lab']) {
      const each = all.map((a) => { const seen = desktopEntry(a, NAMES[k]); return seen ? compare(k, seen, servers, owned) : { status: 'none' }; });
      const one = ['none', 'same'].find((s) => each.every((e) => e.status === s));
      // Nhiều tệp mà không giống nhau: ghi lại cả hai mục ở mọi tệp.
      out[k] = one ? { status: one } : each.find((e) => e.status === 'foreign') ?? each.find((e) => e.status === 'ours') ?? { status: 'ours' };
    }
    return out;
  }

  async others() {
    const mine = Object.values(NAMES);
    return digest(this.files.map((f) => Object.entries(this.#read(f).mcpServers ?? {}).filter(([name]) => !mine.includes(name))));
  }

  backup(folder) {
    const kept = this.files.map((file, i) => {
      const to = join(folder, `desktop-${i + 1}-${DESKTOP_FILE}`);
      copyFileSync(file, to);
      onlyMe(to);
      return to;
    });
    return kept.join(', ') || null;
  }

  /** Đọc ngay trước khi ghi, ghi ra tệp bên cạnh rồi đổi tên: không lúc nào có tệp dở dang. */
  #edit(change) {
    for (const link of this.files) {
      const file = realpathSync(link);
      const all = this.#read(file);
      change(all);
      const half = `${file}.hardware-studio`;
      try {
        writeFileSync(half, `${JSON.stringify(all, null, 2)}\n`);
        chmodSync(half, statSync(file).mode);
        renameSync(half, file);
      } catch (error) {
        try { rmSync(half, { force: true }); } catch { /* không phải tệp của mình */ }
        throw new Stop(`Không ghi được ${file} (${error.code}). Tệp đó còn nguyên. Thoát hẳn Claude Desktop rồi chạy lại.`);
      }
    }
  }

  async add(k, { command, args }) { this.#edit((all) => { all.mcpServers = { ...all.mcpServers, [NAMES[k]]: { command, args } }; }); }
  async remove(k) { this.#edit((all) => { delete all.mcpServers?.[NAMES[k]]; }); }
}

export const clientOf = (options) => (options.name === 'desktop' ? new Desktop(options) : new Client(options));

/** Mục nào chặn việc ghi. Nói tên và chương trình, không nói tham số vì có thể có khóa. */
export function conflicts(name, seen) {
  return Object.entries(seen).filter(([, s]) => ['foreign', 'unknown'].includes(s.status)).map(([k, s]) => (s.status === 'unknown'
    ? `${NAMES[k]}: ${s.say}`
    : `${NAMES[k]} đã có trong ${name}, trỏ tới ${s.command || 'một địa chỉ mạng'}, không chứng minh được là của ứng dụng`));
}
