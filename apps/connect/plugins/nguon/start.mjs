// SPDX-License-Identifier: MIT
// Opens the connection of the Hardware AI Studio that is already installed for this user account.
//
// It looks in one place only: the folder that the Studio installer uses. It does not search the disk or PATH, does not
// download anything, does not use a shell, and starts nothing but Studio's own launcher, whose name and folder are fixed
// below. The launcher compares Studio's files with the installer's receipt before it runs them.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

const windows = process.platform === 'win32';
const base = windows ? process.env.LOCALAPPDATA : process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
const launcher = base && isAbsolute(base) ? join(base, windows ? 'HardwareStudioAI' : 'hardware-studio-ai', 'bin', windows ? 'hardware-ai-studio-mcp.exe' : 'hardware-ai-studio-mcp') : null;

if (!launcher || !existsSync(launcher)) {
  process.stderr.write('Hardware AI Studio is not installed for this user account. Install it, then restart the assistant. This plugin never downloads it.\n');
  process.exit(3);
}
const child = spawn(launcher, ['--from', '{{ROUTE}}'], { stdio: 'inherit', windowsHide: true });
child.on('error', (error) => { process.stderr.write(`Hardware AI Studio did not start (${error.code}).\n`); process.exitCode = 3; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
