// SPDX-License-Identifier: MIT
// Lệnh và cấu hình để người dùng tự dán vào Claude Code, Claude Desktop hoặc Codex CLI. Ứng dụng không
// ghi vào cấu hình của client nào; nó chỉ viết ra lệnh, và khi được bấm thì hỏi client đang
// giữ cấu hình gì. Đường dẫn là đường dẫn tuyệt đối trong gói, không cần npm hay Node khác.
import { execFile } from 'node:child_process';
import { desktopEntry, desktopFiles, readDesktop } from './desktop.mjs';

/** Tên riêng, không trùng hồ sơ "cad3d" hay "labwired" mà người dùng có thể đã đặt. */
export const NAMES = { cad: 'hardware-studio-cad', lab: 'hardware-studio-lab' };
/** Bản đã chạy thử các lệnh dưới đây. Bản khác có thể vẫn chạy, nhưng chưa thử. */
export const TRIED = { claude: '2.1.358', desktop: '20.3155.1', codex: '0.180.0' };

/** Chuỗi trong nháy đơn của PowerShell. PowerShell coi cả bốn dấu nháy cong là nháy đơn. */
export const ps = (text) => `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`;
const sh = (text) => `'${text.replaceAll("'", "'\\''")}'`;
/** Chuỗi TOML: nháy đơn giữ nguyên dấu \, trừ khi trong đường dẫn có nháy đơn. */
export const toml = (text) => (/['\p{Cc}]/u.test(text) ? JSON.stringify(text) : `'${text}'`);

/**
 * Các khối chép được. Dấu -- nằm trong nháy vì `claude` và `codex` cài bằng npm là tệp .ps1,
 * và PowerShell nuốt mất dấu -- trần khi gọi tệp .ps1.
 */
export function commands(servers, { windows = process.platform === 'win32', mcpFile } = {}) {
  const q = windows ? ps : sh;
  const line = ({ command, args }) => [command, ...args].map(q).join(' ');
  const both = (one) => [one('cad'), one('lab')].join('\n');
  return {
    claude: {
      add: both((k) => `claude mcp add --scope user ${NAMES[k]} '--' ${line(servers[k])}`),
      check: both((k) => `claude mcp get ${NAMES[k]}`),
      remove: both((k) => `claude mcp remove --scope user ${NAMES[k]}`),
      // Phạm vi hẹp: chỉ thư mục đang đứng khi chạy lệnh. Người dùng tự chọn; mặc định vẫn là mọi thư mục.
      addHere: both((k) => `claude mcp add --scope local ${NAMES[k]} '--' ${line(servers[k])}`),
      removeHere: both((k) => `claude mcp remove --scope local ${NAMES[k]}`),
      once: mcpFile && `claude --mcp-config ${q(mcpFile)}`,
    },
    // Claude Desktop không có lệnh; đây là khối cho tệp cấu hình của nó.
    desktop: { json: mcpConfig(servers, false) },
    codex: {
      add: both((k) => `codex mcp add ${NAMES[k]} '--' ${line(servers[k])}`),
      check: both((k) => `codex mcp get ${NAMES[k]}`),
      remove: both((k) => `codex mcp remove ${NAMES[k]}`),
      toml: ['cad', 'lab'].map((k) => `[mcp_servers.${NAMES[k]}]\ncommand = ${toml(servers[k].command)}\nargs = [${servers[k].args.map(toml).join(', ')}]\ntool_timeout_sec = 180\n`).join('\n'),
    },
  };
}

/** Câu để client thật tự chứng minh nó đã nạp hai MCP: bốn công cụ chỉ đọc. `store` là mã kho; người dùng dán câu này vào chat nên không bao giờ là đường dẫn. */
export const ownerPrompt = (store) => `Chỉ đọc, không tạo gì: gọi cad_capabilities và cad_list_projects của ${NAMES.cad}, lab_capabilities và lab_list_presets của ${NAMES.lab}; ${/^[\w-]+$/.test(store ?? '') ? `xác nhận workspace.id là ${store}` : 'đọc cho tôi workspace.id'} rồi báo OWNER_CONNECTED. Không cần hỏi đường dẫn thư mục. Công cụ nào không gọi được thì nói đúng tên nó và không báo OWNER_CONNECTED.`;

/** Nội dung tệp cho `claude --mcp-config`, dùng một phiên mà không đổi cấu hình. */
export const mcpConfig = (servers, typed = true) => `${JSON.stringify({ mcpServers: Object.fromEntries(['cad', 'lab'].map((k) => [NAMES[k], { ...(typed && { type: 'stdio' }), ...servers[k] }])) }, null, 2)}\n`;

/** Chỉ lấy lệnh và tham số. Biến môi trường trong câu trả lời có thể có khóa, nên không đọc. */
export function readGet(client, text) {
  if (client === 'codex') {
    const at = text.indexOf('{');
    const { transport, enabled } = JSON.parse(text.slice(at));
    return { command: transport?.command ?? '', args: (transport?.args ?? []).join(' '), enabled: enabled !== false };
  }
  return { command: /^\s*Command: (.*)$/m.exec(text)?.[1].trim() ?? '', args: /^\s*Args: (.*)$/m.exec(text)?.[1].trim() ?? '', enabled: true };
}

/** So với lệnh ứng dụng đưa ra. Trên Windows đường dẫn không phân biệt hoa thường. */
export function sameServer(seen, { command, args }, windows = process.platform === 'win32') {
  const plain = (text) => (windows ? text.toLowerCase().replaceAll('/', '\\') : text);
  return seen.enabled && plain(seen.command) === plain(command) && plain(seen.args) === plain(args.join(' '));
}

function ask(command, args, cwd) {
  // claude và codex cài bằng npm là tệp .cmd, phải đi qua cmd.exe. Mọi từ ở đây là chữ cố định.
  const [file, list] = process.platform === 'win32' ? [`${process.env.SystemRoot}\\System32\\cmd.exe`, ['/d', '/s', '/c', [command, ...args].join(' ')]] : [command, args];
  return new Promise((done) => {
    execFile(file, list, { cwd, timeout: 60000, windowsHide: true, encoding: 'utf8', maxBuffer: 1 << 22 }, (error, stdout, stderr) => done({ code: error ? (error.code ?? 'dừng') : 0, stdout, stderr }));
  });
}

/** Mục mở thẳng máy chủ, không qua relay.mjs: bản trước CONNECT-04 thêm như vậy, và câu trả lời của nó còn đường dẫn của máy. */
export const bare = ({ args = '' }) => !/(?:^|[\\/])relay\.mjs["']? (?:cad|lab)(?: |$)/.test(Array.isArray(args) ? args.join(' ') : args); // đọc từ client thì args là một chuỗi

const described = (seen, server) => (sameServer(seen, server) ? { status: 'same' } : { status: 'other', command: seen.command, args: seen.args, enabled: seen.enabled });

/** Claude Desktop không có lệnh để hỏi, nên đọc tệp cấu hình của nó. Không chứng minh nó đã nạp. */
function checkDesktop(servers, env = process.env) {
  const files = desktopFiles(env);
  if (!files.length) return { installed: false, say: 'Không thấy cấu hình của Claude Desktop trên máy này. Nếu vừa cài, mở nó một lần rồi kiểm lại.' };
  const list = {};
  for (const k of ['cad', 'lab']) {
    const each = files.map((f) => { try { const seen = desktopEntry(readDesktop(f), NAMES[k]); return seen ? described(seen, servers[k]) : { status: 'none' }; } catch { return { status: 'unknown' }; } });
    list[k] = each.find((e) => e.status !== 'same') ?? each[0];
  }
  return { installed: true, servers: list };
}

/** Hỏi chính client. Chỉ chạy khi người dùng bấm; lệnh `mcp get` không ghi cấu hình MCP. */
export async function checkClient(client, servers, cwd) {
  if (client === 'desktop') return checkDesktop(servers);
  const found = await ask(client, ['--version'], cwd);
  const version = /\d+\.\d+\.\d+/.exec(found.stdout)?.[0];
  if (found.code !== 0 || !version) return { installed: false, say: `Không chạy được lệnh ${client} trên máy này.` };
  const list = {};
  for (const k of ['cad', 'lab']) {
    const { code, stdout } = await ask(client, ['mcp', 'get', NAMES[k], ...(client === 'codex' ? ['--json'] : [])], cwd);
    if (code !== 0) { list[k] = { status: 'none' }; continue; }
    try {
      const seen = readGet(client, stdout);
      list[k] = described(seen, servers[k]);
    } catch { list[k] = { status: 'unknown' }; }
  }
  return { installed: true, version, tried: TRIED[client], servers: list };
}

const FROM = { claude: /^mcp:.*claude.?code/i, desktop: /^mcp:(claude-ai|.*claude.*desktop)/i, codex: /^mcp:.*codex/i };
/** Lần ghi gần nhất của mỗi client trong kho, theo tên client tự khai. Việc chỉ đọc không để dấu. */
export function lastWrites(projects) {
  const seen = {};
  for (const p of projects) {
    for (const c of p.changes ?? []) {
      for (const [client, is] of Object.entries(FROM)) if (is.test(c.by) && !(seen[client]?.at > c.at)) seen[client] = { at: c.at, by: c.by, what: c.what, project: p.id, name: p.name };
    }
  }
  return seen;
}
