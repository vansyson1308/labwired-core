// SPDX-License-Identifier: MIT
// Codex trên máy không có lệnh `codex`: chỉ có ứng dụng desktop. Ứng dụng, dòng lệnh và phần mở rộng
// IDE trên cùng một máy đọc chung config.toml, nên bộ cài thêm đúng hai bảng vào tệp đó.
//
// Tệp là của người dùng: chú thích, thứ tự, dấu xuống dòng và mọi bảng khác giữ nguyên từng byte.
// Vì thế không viết lại từ cây đã đọc. Chỉ nối thêm hoặc cắt đúng đoạn của mình, rồi đọc lại cả tệp và
// so với điều phải có. Lệch một chỗ thì không ghi. Lần đầu phải có lời đồng ý (--dong-y) sau khi xem trước.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { NAMES, TRIED, commands, toml } from '../clients.mjs';
import toolkit from './smol-toml/index.cjs';
import { compare, digest } from './client.mjs';
import { Stop, onlyMe, windows } from './place.mjs';

const HEAD = /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(#.*)?$/;
const MINE = (k) => new RegExp(`^mcp_servers\\s*\\.\\s*(["']?)${NAMES[k]}\\1\\s*(\\..*)?$`);
/** smol-toml trả đối tượng không có nguyên mẫu; đổi về đối tượng thường để so được. Ngày giờ giữ nguyên. */
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' && Object.getPrototypeOf(v) === null ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, plain(b)])) : v);
const block = (k, { command, args }) => [`[mcp_servers.${NAMES[k]}]`, `command = ${toml(command)}`, `args = [${args.map(toml).join(', ')}]`, 'tool_timeout_sec = 180'];

/** Nơi quản trị viên đặt yêu cầu cho Codex trên Windows và Linux (codex-rs/config/src/loader/mod.rs). */
export const policyFile = (env = process.env) => (windows ? join(env.ProgramData ?? 'C:\\ProgramData', 'OpenAI\\Codex\\requirements.toml') : '/etc/codex/requirements.toml');

export class CodexFile {
  constructor({ env = process.env, policy = policyFile(env) } = {}) {
    Object.assign(this, { name: 'codex', env, policy, folder: null, byFile: true });
    this.home = env.CODEX_HOME || join(homedir(), '.codex');
    this.file = join(this.home, 'config.toml');
    // Không có thư mục này là Codex chưa từng chạy với tài khoản này trên chính Windows này. Không tự tạo hồ sơ cho nó.
    this.program = existsSync(this.home) ? this.file : null;
  }

  get tried() { return TRIED.codex; }
  get files() { return this.program ? [this.file] : []; }

  get missing() { return `Không thấy ${this.home}. Mở Codex trên chính máy Windows này một lần, đăng nhập, rồi chạy lại. Codex chạy trong WSL hoặc trên máy chủ từ xa dùng cấu hình khác và chưa được hỗ trợ.`; }

  #text() { return existsSync(this.file) ? readFileSync(this.file, 'utf8') : ''; }

  #parse(text) {
    try { return plain(toolkit.parse(text.replace(/^\ufeff/, ''))); } catch (error) { throw new Stop(`${this.file} không đọc được dưới dạng TOML (${error.message.split('\n')[0]}). Không đoán và không ghi đè. Mở Codex, Settings, MCP servers để xem.`); }
  }

  /** Quản trị viên giới hạn MCP mà không cho hai mục này thì dừng; Codex sẽ tắt chúng dù có ghi. */
  allowed() {
    if (!existsSync(this.policy)) return;
    let all;
    try { all = toolkit.parse(readFileSync(this.policy, 'utf8')); } catch { throw new Stop(`Máy có chính sách Codex ở ${this.policy} nhưng không đọc được. Dừng và hỏi quản trị viên.`); }
    if (all.mcp_servers === undefined) return;
    const lacks = Object.values(NAMES).filter((n) => !Object.hasOwn(all.mcp_servers, n));
    if (lacks.length) throw new Stop(`Chính sách của máy này (${this.policy}) chỉ cho một số MCP, không có ${lacks.join(', ')}. Dừng ở đây. Hãy nhờ quản trị viên duyệt hai mục này.`);
  }

  async look(servers, owned) {
    const all = this.#parse(this.#text()).mcp_servers ?? {};
    const out = {};
    for (const k of ['cad', 'lab']) {
      const s = all[NAMES[k]];
      out[k] = s === undefined ? { status: 'none' } : compare(k, { command: String(s?.command ?? ''), args: Array.isArray(s?.args) ? s.args.join(' ') : '', enabled: s?.enabled !== false }, servers, owned);
    }
    return out;
  }

  /** Mọi thứ khác trong tệp, không chỉ các mục MCP. */
  async others() { return digest(JSON.parse(JSON.stringify(this.#rest(this.#parse(this.#text())), (_, v) => (typeof v === 'bigint' ? `${v}n` : v)))); }

  #rest(all, only = Object.values(NAMES)) {
    const { mcp_servers: group, ...rest } = all;
    const kept = Object.entries(group ?? {}).filter(([name]) => !only.includes(name));
    // Nhóm rỗng và không có nhóm là một: gỡ hai mục cuối cùng thì nhóm cũng mất.
    return { ...rest, ...(kept.length && { mcp_servers: Object.fromEntries(kept) }) };
  }

  backup(folder) {
    if (!existsSync(this.file)) return null;
    const to = join(folder, 'codex-config.toml');
    copyFileSync(this.file, to);
    onlyMe(to);
    return to;
  }

  preview(servers) {
    return [`Sẽ thêm vào cuối ${this.file}, giữ nguyên mọi dòng khác:`, '', ...commands(servers).codex.toml.trimEnd().split('\n').map((l) => `    ${l}`), ''].join('\n');
  }

  /** `cut` là mục phải bỏ, `lines` là các dòng nối vào cuối. */
  #write(k, lines, want) {
    const was = this.#text();
    const before = this.#parse(was);
    const eol = was.includes('\r\n') ? '\r\n' : '\n';
    // Bỏ từ tiêu đề bảng tới dòng cuối cùng có nội dung của nó. Chú thích đứng sau đó là của phần tiếp theo.
    const kept = [];
    let mine = null;
    const close = () => {
      if (!mine) return;
      const last = mine.findLastIndex((l) => !/^\s*(#.*)?$/.test(l.trimEnd()));
      if (kept.length && /^\s*$/.test(kept.at(-1))) kept.pop(); // dòng trống ngăn cách do bộ cài thêm
      kept.push(...mine.slice(last + 1));
      mine = null;
    };
    for (const line of was.split(/(?<=\n)/)) {
      const head = HEAD.exec(line.replace(/^\ufeff/, '').trimEnd())?.[1];
      if (head) { const own = MINE(k).test(head); if (!own) close(); else mine ??= []; }
      (mine ?? kept).push(line);
    }
    close();
    let now = kept.join('');
    if (lines) now = `${now}${now && !now.endsWith('\n') ? eol : ''}${now.trim() ? eol : ''}${lines.join(eol)}${eol}`;
    const after = this.#parse(now);
    const only = [NAMES[k]];
    if (!isDeepStrictEqual(this.#rest(after, only), this.#rest(before, only)) || !isDeepStrictEqual(after.mcp_servers?.[NAMES[k]], want)) throw new Stop(`${this.file} viết mục MCP theo dạng mà bộ cài không sửa an toàn được. Chưa ghi gì. Dùng Settings, MCP servers trong Codex.`);
    const file = existsSync(this.file) ? realpathSync(this.file) : this.file;
    const half = `${file}.hardware-studio`;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(half, now);
      if (existsSync(file)) chmodSync(half, statSync(file).mode);
      if (this.#text() !== was) throw Object.assign(new Error(), { code: 'vừa có chương trình khác sửa tệp' });
      renameSync(half, file);
    } catch (error) {
      try { rmSync(half, { force: true }); } catch { /* không phải tệp của mình */ }
      throw new Stop(`Không ghi được ${file} (${error.code}). Tệp đó còn nguyên. Thoát hẳn Codex rồi chạy lại.`);
    }
  }

  async add(k, server) { this.#write(k, block(k, server), { command: server.command, args: [...server.args], tool_timeout_sec: 180 }); }
  async remove(k) { this.#write(k, null, undefined); }
}
