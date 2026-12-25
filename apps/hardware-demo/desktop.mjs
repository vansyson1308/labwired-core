// SPDX-License-Identifier: MIT
// Claude Desktop trên Windows. Nó không có lệnh `mcp add` như Claude Code hay Codex, nên nơi
// duy nhất để thêm một máy chủ MCP cục bộ là tệp claude_desktop_config.json của nó. Tệp này chỉ
// tìm và đọc; ghi là việc của bộ cài cá nhân (personal/client.mjs).
//
// Tệp nằm ở đâu, đo trên Windows bằng bản 19.39161.7 (.exe) và 20.3155.1 (.msix), tháng 12/2026:
//   %APPDATA%\Claude                                           bản .exe, hoặc .msix trên máy từng có bản .exe
//   %LOCALAPPDATA%\Claude-Data\<tên gói>                       bản .msix trên máy mới
//   %LOCALAPPDATA%\Packages\<tên gói>\LocalCache\Roaming\Claude  bản .msix cũ, theo báo cáo của người dùng
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const DESKTOP_FILE = 'claude_desktop_config.json';
const list = (dir) => { try { return readdirSync(dir); } catch { return []; } };
export const desktopPackages = (env) => list(join(env.LOCALAPPDATA ?? '', 'Packages')).filter((n) => /^Claude_[a-z0-9]+$/i.test(n));

/** Mọi tệp cấu hình đang có. Claude Desktop tạo tệp ngay lần mở đầu, nên không có tệp là chưa mở bao giờ. */
export function desktopFiles(env = process.env) {
  const data = join(env.LOCALAPPDATA ?? '', 'Claude-Data');
  const folders = [
    ...(env.APPDATA ? [join(env.APPDATA, 'Claude')] : []),
    ...(env.LOCALAPPDATA ? [...list(data).filter((n) => /^claude_/i.test(n)).map((n) => join(data, n)), ...desktopPackages(env).map((n) => join(env.LOCALAPPDATA, 'Packages', n, 'LocalCache/Roaming/Claude'))] : []),
  ];
  return folders.map((f) => join(f, DESKTOP_FILE)).filter((f) => existsSync(f));
}

/** Đọc nguyên tệp. Ném lỗi khi không phải JSON hay `mcpServers` không phải một nhóm mục. */
export function readDesktop(file) {
  const all = JSON.parse(readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  const group = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!group(all) || (all.mcpServers !== undefined && !group(all.mcpServers))) throw new Error('không đúng dạng');
  return all;
}

/** Lệnh và tham số của một mục; không lấy `env` vì trong đó có thể có khóa. */
export const desktopEntry = (all, name) => {
  const s = all.mcpServers?.[name];
  return s === undefined ? null : { command: String(s?.command ?? ''), args: Array.isArray(s?.args) ? s.args.join(' ') : '', enabled: true };
};
