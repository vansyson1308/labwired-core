// SPDX-License-Identifier: MIT
// Chính Codex đọc được tệp mà bộ cài ghi. Cần CODEX_BIN trỏ tới lệnh codex; không có thì bỏ qua, và bỏ qua không phải là đạt.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CodexFile } from '../personal/codex-file.mjs';

test('codex mcp get đọc đúng lệnh, tham số và hạn giờ', { skip: !process.env.CODEX_BIN && 'chưa có CODEX_BIN' }, async () => {
  const home = mkdtempSync(join(process.env.CODEX_TMP ?? tmpdir(), 'codex-thật '));
  try {
    const env = { PATH: process.env.PATH, HOME: home, CODEX_HOME: join(home, '.codex'), SystemRoot: process.env.SystemRoot ?? '' };
    mkdirSync(env.CODEX_HOME);
    writeFileSync(join(env.CODEX_HOME, 'config.toml'), '# của tôi\nmodel = "gpt-5"\n');
    const c = new CodexFile({ env, policy: join(home, 'khong') });
    const server = { command: join(home, 'Người dùng', 'a "b"\\c.exe'), args: ['--data-dir', join(home, 'kho của Ân')] };
    await c.add('cad', server);
    const said = JSON.parse(execFileSync(process.env.CODEX_BIN, ['mcp', 'get', 'hardware-studio-cad', '--json'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    assert.deepEqual([said.transport.command, said.transport.args, said.tool_timeout_sec, said.enabled], [server.command, server.args, 180, true]);
    execFileSync(process.env.CODEX_BIN, ['mcp', 'remove', 'hardware-studio-cad'], { env, stdio: 'ignore' });
    assert.ok(readFileSync(c.file, 'utf8').startsWith('# của tôi'));
  } finally { rmSync(home, { recursive: true, force: true }); }
});
