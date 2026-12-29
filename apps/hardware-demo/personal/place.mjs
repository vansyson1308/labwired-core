// SPDX-License-Identifier: MIT
// Bộ cài cá nhân ghi gì ở đâu. Mọi thứ nằm trong hồ sơ của người dùng, ngoài repo, không cần
// quyền quản trị:
//
//   <gốc>\versions\<build-id>   ứng dụng đã dựng và đã thử
//   <gốc>\ca-nhan.json          đang dùng bản nào, bản trước, biên nhận, mục MCP do bộ cài thêm
//   <gốc>\sao-luu\<lúc>         bản sao cấu hình client và kho trước mỗi lần đổi
//   <gốc>\nhat-ky-cai           nhật ký, không có nội dung cấu hình client
//   <gốc>\tools\…               Node, Rust và mã nguồn để dựng, xóa được
//
// Dữ liệu của người dùng (workspaces) nằm ở nơi layout.mjs nói, bộ cài không xóa.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUN_FILE, dataHome, installHome } from '../layout.mjs';

export const windows = process.platform === 'win32';
export const EXE = windows ? '.exe' : '';
/** Các chương trình bên trong một bản ứng dụng. */
export const programs = (root) => ({ node: join(root, 'app/node', `node${EXE}`), cad: join(root, 'app/cad3d', `cad3d-mcp${EXE}`), studio: join(root, 'app/cad3d', `plate-studio${EXE}`), code: join(root, 'app/lab/apps/hardware-demo') });
export const SCHEMA = 'hardware-studio.personal';

/** Dừng có chủ ý. `level` là FAIL (hỏng) hoặc BLOCKED (thiếu điều kiện, chưa đổi gì sai). */
export class Stop extends Error {
  constructor(message, level = 'BLOCKED') { super(message); this.level = level; }
}

const system = (name) => join(process.env.SystemRoot, 'System32', name);

/**
 * Chép cả cây thư mục rồi soát lại đủ tệp, đủ cỡ. Không dùng cpSync: của Node 22 trên Windows
 * nó không chép được tới đường dẫn có dấu mà cũng không báo lỗi.
 */
export function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  let files = 0;
  const items = readdirSync(from, { withFileTypes: true }).filter((f) => !RUN_FILE.test(f.name));
  for (const item of items) {
    const [a, b] = [join(from, item.name), join(to, item.name)];
    if (item.isDirectory()) { files += copyTree(a, b); continue; }
    if (!item.isFile()) throw new Stop(`${a} không phải tệp thường, không chép.`, 'FAIL');
    // Khóa của CAD3D luôn rỗng, và Windows không cho đọc nó khi một phiên Claude hay Codex còn mở kho.
    if (item.name === 'app.lock' && statSync(a).size === 0) writeFileSync(b, ''); else copyFileSync(a, b);
    if (!existsSync(b) || statSync(b).size !== statSync(a).size) throw new Stop(`Chép ${a} không đủ. Đĩa có thể đã đầy.`, 'FAIL');
    files += 1;
  }
  if (readdirSync(to).length !== items.length) throw new Stop(`Chép ${from} không đủ tệp.`, 'FAIL');
  return files;
}

/** Hai kho CAD cùng tệp, cùng byte. Tệp phiên của bàn làm việc, mới mỗi lần mở, không tính. */
export function sameTree(a, b) {
  const list = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []).filter((f) => f.isFile() && !/^app\.(lock|port|key)$/.test(f.name) && !RUN_FILE.test(f.name)).map((f) => join(f.parentPath, f.name).slice(dir.length)).sort();
  const names = list(a);
  return names.join('\0') === list(b).join('\0') && names.every((n) => readFileSync(join(a, n)).equals(readFileSync(join(b, n))));
}

let sid;
/** Chỉ tài khoản này đọc được. Chỉ dùng cho tệp và thư mục do bộ cài vừa tạo. */
export function onlyMe(path, folder = false) {
  if (!windows) { chmodSync(path, folder ? 0o700 : 0o600); return; }
  sid ??= /S-1-[\d-]+/.exec(execFileSync(system('whoami.exe'), ['/user', '/fo', 'csv', '/nh'], { encoding: 'latin1', windowsHide: true }))[0];
  execFileSync(system('icacls.exe'), [path, '/inheritance:r', '/grant:r', `*${sid}:${folder ? '(OI)(CI)' : ''}F`], { stdio: 'ignore', windowsHide: true });
}

export class Place {
  constructor(env = process.env) {
    this.env = env;
    this.home = installHome(env);
    this.file = join(this.home, 'ca-nhan.json');
    this.versions = join(this.home, 'versions');
  }

  get state() {
    let text;
    try { text = readFileSync(this.file, 'utf8'); } catch (error) {
      if (error.code === 'ENOENT') return { schema: SCHEMA, version: 1, current: null, previous: null, receipts: {}, clients: {}, buildHome: null };
      throw error;
    }
    let state;
    try { state = JSON.parse(text); } catch { throw new Stop(`${this.file} không đọc được. Không đoán: giữ tệp đó lại, đổi tên nó rồi chạy Setup.`, 'FAIL'); }
    if (state.schema !== SCHEMA || state.version !== 1) throw new Stop(`${this.file} do bản khác của bộ cài ghi.`);
    return state;
  }

  save(changes) {
    const state = { ...this.state, ...changes };
    mkdirSync(this.home, { recursive: true });
    writeFileSync(`${this.file}.moi`, `${JSON.stringify(state, null, 2)}\n`);
    renameSync(`${this.file}.moi`, this.file);
    return state;
  }

  /** Dữ liệu ở đâu: biến môi trường nếu có, rồi tới nơi đã ghi lúc cài, rồi tới mặc định. */
  data(state = this.state) { return this.env.HARDWARE_STUDIO_DATA ? dataHome(this.env) : (state.data ?? dataHome(this.env)); }

  folder(...names) {
    const path = join(this.home, ...names);
    mkdirSync(path, { recursive: true });
    return path;
  }

  /** Thư mục sao lưu mới, chỉ tài khoản này đọc được. */
  backup() {
    const path = this.folder('sao-luu', new Date().toISOString().replace(/\D/g, '').slice(0, 17));
    onlyMe(path, true);
    return path;
  }

  /**
   * Chỗ dựng. Trình liên kết của Rust GNU không đọc được đường dẫn có dấu, nên hồ sơ người
   * dùng có dấu thì chỗ dựng nằm trong ProgramData, ở một thư mục riêng chỉ tài khoản này vào được.
   * Chỉ công cụ và mã nguồn ở đó; ứng dụng và dữ liệu vẫn trong hồ sơ.
   */
  buildHome() {
    const known = this.state.buildHome;
    if (known && existsSync(known)) return known;
    let path = join(this.home, 'tools');
    if (windows && !/^[\x20-\x7e]+$/.test(path)) {
      path = join(process.env.ProgramData, `HardwareStudioAI-build-${randomBytes(4).toString('hex')}`);
      mkdirSync(path);
      onlyMe(path, true);
    } else mkdirSync(path, { recursive: true });
    this.save({ buildHome: path });
    return path;
  }

  /** Mỗi lúc chỉ một lần cài. Trả hàm nhả khóa. */
  lock() {
    mkdirSync(this.home, { recursive: true });
    const file = join(this.home, 'dang-cai.json');
    for (let turn = 0; ; turn += 1) {
      try { writeFileSync(file, JSON.stringify({ pid: process.pid }), { flag: 'wx' }); break; } catch (error) {
        if (error.code !== 'EEXIST' || turn) throw error.code === 'EEXIST' ? new Stop('Một lần cài khác đang chạy.') : error;
        let pid = 0;
        try { ({ pid } = JSON.parse(readFileSync(file, 'utf8'))); } catch { /* tệp ghi dở của lần bị tắt ngang */ }
        let alive = false;
        try { alive = pid > 0 && process.kill(pid, 0); } catch (e) { alive = e.code === 'EPERM'; }
        if (alive) throw new Stop(`Một lần cài khác đang chạy (PID ${pid}). Đợi nó xong rồi chạy lại.`);
        rmSync(file, { force: true });
      }
    }
    const free = () => rmSync(file, { force: true });
    process.once('exit', free);
    return free;
  }
}
