// SPDX-License-Identifier: MIT
// Trước khi tự tắt: còn ai đang dùng kho qua tiến trình của ứng dụng không? Đó là một
// cad3d-mcp khác (Claude Code, Claude Desktop hay Codex đang mở) hoặc một trang CAD3D còn nối tới cổng.
// Tắt lúc đó không mất dữ liệu đã lưu, nhưng làm mất đề xuất AI đang chờ người dùng duyệt.
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync, readlinkSync } from 'node:fs';
import { basename } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const hidden = { windowsHide: true, timeout: 20000, encoding: 'latin1' };

/** Các PID trong đầu ra CSV của tasklist. */
export const fromTasklist = (text) => [...text.matchAll(/^"cad3d-mcp\.exe","(\d+)"/gim)].map((m) => Number(m[1]));
/**
 * Có tiến trình khác đang nối tới một trong các cổng không. Không đọc cột trạng thái vì
 * Windows dịch chữ đó theo ngôn ngữ; kết nối đã đóng thì mang PID 0.
 */
export function fromNetstat(text, ports, own) {
  return text.split('\n').some((line) => {
    const words = line.trim().split(/\s+/);
    const pid = Number(words.at(-1));
    return words[0] === 'TCP' && words.length >= 4 && ports.includes(Number(words[2].split(':').pop())) && pid > 0 && !own.includes(pid);
  });
}
/** /proc/net/tcp: có kết nối nào ở trạng thái 01 mà cổng của máy chủ là một trong các cổng. */
export const fromProcNet = (text, ports) => text.split('\n').slice(1).some((line) => {
  const [, here, , state] = line.trim().split(/\s+/);
  return state === '01' && ports.includes(parseInt(here.split(':')[1], 16));
});

/** @returns {Promise<string|null>} ai đang dùng, hoặc null */
export async function atWork({ own, ports }) {
  try {
    if (process.platform === 'win32') {
      const system = `${process.env.SystemRoot}\\System32\\`;
      const { stdout: tasks } = await run(`${system}tasklist.exe`, ['/FI', 'IMAGENAME eq cad3d-mcp.exe', '/FO', 'CSV', '/NH'], hidden);
      if (fromTasklist(tasks).some((pid) => !own.includes(pid))) return 'một client MCP khác đang mở';
      const { stdout: lines } = await run(`${system}netstat.exe`, ['-ano', '-p', 'TCP'], { ...hidden, maxBuffer: 1 << 26 });
      return fromNetstat(lines, ports, [...own, process.pid]) ? 'một trang CAD3D đang mở' : null;
    }
    if (process.platform === 'linux') {
      for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number)) {
        if (own.includes(pid)) continue;
        try { if (basename(readlinkSync(`/proc/${pid}/exe`)) === 'cad3d-mcp') return 'một client MCP khác đang mở'; } catch { /* vừa thoát */ }
      }
      return fromProcNet(readFileSync('/proc/net/tcp', 'utf8'), ports) ? 'một trang CAD3D đang mở' : null;
    }
  } catch (error) { return `không kiểm được: ${error.message}`; }
  return null;
}
