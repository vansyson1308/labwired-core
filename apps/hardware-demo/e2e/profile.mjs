// SPDX-License-Identifier: MIT
// Hồ sơ người dùng tạm, tên có dấu, cho các phép thử của bộ cài cá nhân (personal.mjs và
// nang-cap.mjs): không có Node, Rust hay npm trong PATH, không có gì của máy chạy thử. Trên
// Windows gọi personal.ps1 bằng PowerShell 5.1 và 7; trên hệ khác gọi thẳng main.mjs.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const windows = process.platform === 'win32';
export const KEY = 'khoa-gia-khong-duoc-in-ra';
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** @param {{out: string, bin: string, client: string}} options `client` là client chính của phép thử, `bin` là thư mục có lệnh client. */
export function profile({ out, bin, client: main }) {
  mkdirSync(out, { recursive: true });
  const user = join(out, 'Nhà của Ân 8');
  const code = join(user, 'mã nguồn', 'labwired-core');
  const local = join(user, 'AppData', 'Local');
  const temp = join(local, 'Temp');
  for (const dir of [temp, join(user, 'AppData', 'Roaming'), join(user, '.codex'), dirname(code)]) mkdirSync(dir, { recursive: true });
  const base = windows ? join(local, 'HardwareStudioAI') : join(user, '.local', 'share', 'hardware-studio-ai');

  const lines = [];
  const report = { client: main, platform: process.platform, steps: [], times: {} };
  const log = (text) => { console.log(text); lines.push(text); };
  const step = (name, detail) => { report.steps.push(name); log(`ĐẠT  ${name}${detail ? `: ${detail}` : ''}`); };

  /** Hệ khác Windows: chỉ node và npm, vì cạnh node có thể có cả hai client. */
  function nodeOnly() {
    const dir = join(out, 'node');
    mkdirSync(dir, { recursive: true });
    for (const name of ['node', 'npm']) if (!existsSync(join(dir, name)) && existsSync(join(dirname(process.execPath), name))) symlinkSync(realpathSync(join(dirname(process.execPath), name)), join(dir, name));
    return dir;
  }
  // Đúng những biến mà Windows cho mọi chương trình. Không có gì của máy chạy thử.
  const keep = Object.fromEntries(['SystemRoot', 'windir', 'SystemDrive', 'ComSpec', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'ProgramW6432', 'OS', 'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS', 'PATHEXT', ...(windows ? [] : ['CARGO_HOME', 'RUSTUP_HOME', 'HTTPS_PROXY', 'https_proxy', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'GIT_SSL_CAINFO', 'CARGO_HTTP_CAINFO'])].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  // Máy không có Git vẫn thử được bộ cài từ gói; chỉ phép thử dựng từ mã nguồn mới cần nó.
  const gitDir = windows ? (() => { try { return dirname(execFileSync('where.exe', ['git.exe'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0]); } catch { return ''; } })() : '/usr/bin';
  const system = windows ? [join(process.env.SystemRoot, 'System32'), process.env.SystemRoot, join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0'), gitDir].filter(Boolean) : ['/usr/bin', '/bin', join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'bin'), nodeOnly()];
  const env = {
    ...keep, PATH: [bin, ...system].join(windows ? ';' : ':'), HOME: user, USERPROFILE: user, LOCALAPPDATA: local, APPDATA: join(user, 'AppData', 'Roaming'), TEMP: temp, TMP: temp, TMPDIR: temp, CODEX_HOME: join(user, '.codex'),
    ...(windows ? {} : { CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), '.cargo'), RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), '.rustup') }),
    HARDWARE_STUDIO_NO_OPEN: '1', HARDWARE_STUDIO_IDLE_SECONDS: '7200', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  };
  const PS5 = windows && join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const PS7 = windows && join(process.env.ProgramFiles, 'PowerShell/7/pwsh.exe');

  /** Một lệnh của bộ cài, như agent sẽ gõ ở gốc repo. */
  function personal(action, { who = main, root, scope, shell = PS5, more = {} } = {}) {
    const began = performance.now();
    const args = windows
      ? ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', join(code, 'apps/hardware-demo/personal.ps1'), '-Action', action, ...(who ? ['-Client', who] : []), ...(root ? ['-AppRoot', root] : []), ...(scope ? ['-Scope', scope] : [])]
      : [join(code, 'apps/hardware-demo/personal/main.mjs'), '--action', action, ...(who ? ['--client', who] : []), ...(root ? ['--app-root', root] : []), ...(scope ? ['--scope', scope] : [])];
    return new Promise((done, failed) => {
      const child = spawn(windows ? shell : process.execPath, args, { cwd: code, env: { ...env, ...more }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let said = '';
      for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
      // Ứng dụng vừa mở không được giữ ống ra: agent đọc qua ống sẽ tưởng lệnh cài bị treo.
      let late;
      child.on('exit', () => { late = setTimeout(() => failed(new Error(`${action} đã xong mà ống ra còn bị giữ sau 10 giây\n${said}`)), 10000); });
      child.on('close', (exit) => {
        clearTimeout(late);
        const ms = Math.round(performance.now() - began);
        log(`\n>>> ${action}${root ? ' -AppRoot' : ''}${scope ? ' -Scope' : ''} (${who ?? 'không client'}, ${windows ? shell.split('\\').pop() : 'node'}): mã ${exit}, ${ms} ms\n${said.trimEnd().replaceAll('\r', '').replace(/^/gm, '    ')}`);
        assert.ok(!said.includes(KEY), 'Khóa trong cấu hình client bị in ra');
        assert.doesNotMatch(said, /OWNER_CONNECTED: PASS/);
        done({ exit, said, ms });
      });
    });
  }
  const expect = async (exit, ...args) => { const r = await personal(...args); assert.equal(r.exit, exit, r.said); return r; };

  /** Việc người dùng tự làm với một client, không qua bộ cài. */
  function handsOf(client) {
    /** Gọi chính client, như người dùng gõ. */
    function ask(...args) {
      const at = windows ? [`${client}.exe`, `${client}.cmd`].map((n) => join(bin, n)).find((p) => existsSync(p)) : join(bin, client);
      const [file, list] = windows ? [process.env.ComSpec, ['/d', '/s', '/c', `"${[at, ...args].map((a) => `"${a}"`).join(' ')}"`]] : [at, args];
      try { return { code: 0, said: execFileSync(file, list, { cwd: user, env, encoding: 'utf8', windowsHide: true, windowsVerbatimArguments: windows, stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (error) { return { code: error.status, said: `${error.stdout}${error.stderr}` }; }
    }
    const desktop = client === 'desktop';
    const scope = client === 'claude' ? ['--scope', 'user'] : [];
    // Chỗ của bản .msix trên máy mới: xem desktop.mjs.
    const configFile = { claude: join(user, '.claude.json'), codex: join(user, '.codex', 'config.toml'), desktop: windows ? join(local, 'Claude-Data', 'claude_pzs8sxrjxfjjc', 'claude_desktop_config.json') : join(env.APPDATA, 'Claude', 'claude_desktop_config.json') }[client];
    const mcpPart = () => { const text = readFileSync(configFile, 'utf8'); return client === 'codex' ? text : JSON.stringify(JSON.parse(text).mcpServers); };
    const change = (work) => { const all = JSON.parse(readFileSync(configFile, 'utf8')); all.mcpServers ??= {}; work(all.mcpServers); writeFileSync(configFile, JSON.stringify(all)); };
    /** Việc người dùng tự làm với cấu hình, không qua bộ cài. */
    const theirs = desktop ? {
      add: (name, command, ...args) => change((m) => { m[name] = { command, args, ...(name === 'cua-nguoi-dung' && { env: { KEY } }) }; }),
      remove: (name) => change((m) => { delete m[name]; }),
      get: (name) => { const s = JSON.parse(readFileSync(configFile, 'utf8')).mcpServers?.[name]; return s ? { code: 0, said: JSON.stringify(s) } : { code: 1, said: '' }; },
    } : {
      add: (name, command, ...args) => { const key = name !== 'cua-nguoi-dung' ? [name] : client === 'claude' ? [name, '-e', `KEY=${KEY}`] : ['--env', `KEY=${KEY}`, name]; assert.equal(ask('mcp', 'add', ...scope, ...key, '--', command, ...args).code, 0); },
      remove: (name) => ask('mcp', 'remove', ...scope, name),
      get: (name) => ask('mcp', 'get', name),
    };
    const entry = (k) => theirs.get(`hardware-studio-${k}`);
    return { client, desktop, ask, configFile, mcpPart, theirs, entry };
  }
  const state = () => JSON.parse(readFileSync(join(base, 'ca-nhan.json'), 'utf8'));
  const lock = () => JSON.parse(readFileSync(join(base, 'dang-chay.json'), 'utf8'));
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const git = (...args) => execFileSync('git', ['-C', code, ...args], { encoding: 'utf8' }).trim();
  const commit = (file, text, message) => { writeFileSync(join(code, file), text); git('add', file); git('-c', 'user.name=thu', '-c', 'user.email=thu@example.invalid', 'commit', '-qm', message); };
  const kill = (pid) => (windows ? execFileSync('taskkill.exe', ['/F', '/PID', String(pid)]) : process.kill(pid, 'SIGKILL'));

  /** Kho thật, qua chính lệnh MCP đã ghi vào client. */
  async function store(work, client = main, k = 'cad') {
    const root = state().current.root;
    const { Session } = await import(pathToFileURL(join(root, 'app/lab/apps/machlab/mcp/integration/session.mjs')));
    const s = new Session('thu', state().clients[client][k], { log: join(out, 'mcp-thu.txt'), timeoutMs: 30000, name: 'phep-thu' });
    await s.open();
    try { return await work(s); } finally { await s.close(); }
  }

  const real = [join(homedir(), '.claude.json'), join(homedir(), '.codex/config.toml'), join(homedir(), 'AppData/Roaming/Claude/claude_desktop_config.json')].map((f) => [f, existsSync(f) && sha256(readFileSync(f))]);
  /** Nhật ký và kết quả, dù đạt hay hỏng; ứng dụng do phép thử mở thì phép thử tắt. */
  function finish(error) {
    report.status = error ? 'failed' : 'passed';
    if (error) { log(`HỎNG  ${error.stack}`); process.exitCode = 1; }
    try { const { pid } = lock(); if (alive(pid)) kill(pid); } catch { /* không mở */ }
    try { const logs = join(base, 'nhat-ky-cai'); mkdirSync(join(out, 'nhat-ky-cai')); for (const f of readdirSync(logs)) copyFileSync(join(logs, f), join(out, 'nhat-ky-cai', f)); } catch { /* chưa có */ }
    log(JSON.stringify(report, null, 2));
    writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(join(out, 'log.txt'), `${lines.join('\n')}\n`);
  }
  const sameMachine = () => { for (const [file, was] of real) assert.equal(existsSync(file) && sha256(readFileSync(file)), was, `${file} của máy chạy thử đã đổi`); };
  return { user, code, local, temp, base, env, PS5, PS7, report, log, step, personal, expect, handsOf, state, lock, alive, git, commit, kill, store, sameMachine, finish };
}
