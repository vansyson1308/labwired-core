// SPDX-License-Identifier: MIT
// Bằng chứng rằng hai tiến trình là bản thật. Tên máy chủ tự xưng không được tính:
// CAD phải là tệp do cargo dựng từ một checkout sạch, Mạch Lab phải là server.mjs
// của chính repo này với engine và firmware đúng mã băm trên đĩa.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, openSync, readSync, closeSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { readDigitLab } from '../../morph-one/files.mjs';
import { readLab } from '../../tools/lab-files.mjs';

const run = promisify(execFile);
export const REPO = resolve(import.meta.dirname, '../../../..');
export const SERVER = resolve(import.meta.dirname, '../server.mjs');
const EXE = process.platform === 'win32' ? '.exe' : '';
const NATIVE = ['7f454c46', 'cffaedfe', 'cafebabe']; // ELF, Mach-O; Windows xét riêng "MZ"

export async function sha256File(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

function isNative(path) {
  const head = Buffer.alloc(4);
  const fd = openSync(path, 'r');
  try { readSync(fd, head, 0, 4, 0); } finally { closeSync(fd); }
  return head.toString('latin1', 0, 2) === 'MZ' || NATIVE.includes(head.toString('hex'));
}

async function commitOf(dir) {
  const git = async (...args) => (await run('git', ['-C', dir, ...args], { maxBuffer: 1 << 24 })).stdout.trim();
  const changed = await git('status', '--porcelain');
  return { commit: await git('rev-parse', 'HEAD'), clean: changed === '', changed: changed.split('\n').filter(Boolean).length };
}

/**
 * Dựng CAD bằng cargo ngay tại đây: cargo chỉ báo xong khi tệp chạy đúng với mã nguồn
 * trong checkout, nên cặp (commit, tệp chạy) không dựa vào lời khai của ai.
 */
export async function buildCad(checkout, { log, signal }) {
  const cwd = join(checkout, 'apps');
  const { stdout } = await run('cargo', ['metadata', '--format-version', '1', '--no-deps', '--locked'], { cwd, maxBuffer: 1 << 26, signal });
  const target = JSON.parse(stdout).target_directory;
  const built = await run('cargo', ['build', '--release', '--locked', '-p', 'cad3d-mcp', '-p', 'plate-studio'], { cwd, maxBuffer: 1 << 26, signal });
  log(built.stderr);
  const command = join(target, 'release', `cad3d-mcp${EXE}`);
  const studio = join(target, 'release', `plate-studio${EXE}`);
  const git = await commitOf(checkout);
  const { stdout: version } = await run(command, ['--version'], { signal });
  return {
    command,
    evidence: { ...git, build: 'cargo build --release --locked', version: version.trim(), native: isNative(command), binaries: { 'cad3d-mcp': await sha256File(command), 'plate-studio': await sha256File(studio) } },
  };
}

export async function labEvidence() {
  const files = readLab();
  const { release } = files;
  const digit = readDigitLab(files).release;
  return {
    ...await commitOf(REPO),
    engine: { commit: release.engine.commit, sha256: release.engine.wasmSha256 },
    boardSha256: release.boardSha256,
    firmware: { ...Object.fromEntries(release.presets.map((p) => [p.sha256, p.id])), [digit.elfSha256]: digit.program },
  };
}

const samePath = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

/** Những gì còn thiếu để gọi lần chạy này là thật. Rỗng là đủ. */
export function missingEvidence({ lab, cad, labSpec, cadSpec, flow }) {
  const missing = [];
  if (!samePath(labSpec.command, process.execPath) || labSpec.args?.length !== 1 || !samePath(labSpec.args[0], SERVER)) missing.push('Mạch Lab không phải apps/machlab/mcp/server.mjs của repo này');
  if (!lab) missing.push('Không đọc được engine và firmware của Mạch Lab');
  else if (!lab.clean) missing.push(`Repo LabWired còn ${lab.changed} tệp chưa commit`);
  for (const c of flow?.cases ?? []) {
    if (lab && (c.engineSha256 !== lab.engine.sha256 || c.boardSha256 !== lab.boardSha256 || lab.firmware[c.elfSha256] !== c.preset)) missing.push(`Mã băm engine, bo hoặc ELF của ${c.name} khác tệp trên đĩa`);
  }
  if (!cad) missing.push('Không có checkout CAD3D (cadCheckout), nên không biết tiến trình CAD là gì');
  else {
    if (!cad.clean) missing.push(`Checkout CAD3D còn ${cad.changed} tệp chưa commit`);
    if (!cad.native) missing.push('Tệp chạy CAD không phải chương trình biên dịch');
    if (!samePath(cadSpec.command, cad.command)) missing.push('Tiến trình CAD không phải tệp vừa dựng từ checkout');
  }
  return missing;
}
