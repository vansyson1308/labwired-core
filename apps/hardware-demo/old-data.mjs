// SPDX-License-Identifier: MIT
// Dự án ở kho cũ: Plate Studio cài riêng, và các phiên của bản trước. Kho cũ không bị sửa:
// nhập là mở một bản sao của nó, lấy dự án ra bằng chính cửa xuất của CAD3D, rồi đưa vào kho
// mới bằng cửa nhập. ID mới được cấp, mốc giữ nguyên.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { cp, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Session } from '../machlab/mcp/integration/session.mjs';
import { dataHome } from './layout.mjs';
import { Problem } from './problem.mjs';

/** Nơi Plate Studio cài riêng giữ dự án. */
function plateStudio(env) {
  if (process.platform === 'win32') return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData/Local'), 'plate-studio');
  if (process.platform === 'darwin') return join(homedir(), 'Library/Application Support/plate-studio');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local/share'), 'plate-studio');
}
const names = (dir) => { try { return readdirSync(dir).filter((f) => /^[pdm]-[0-9a-f]+\.json$/.test(f)); } catch { return []; } };

/** Các kho cũ có dự án tấm do người dùng làm. Chỉ đọc. */
const KINDS = { plate: 'projects', lightdock: 'docks', digit: 'digits' };
/** Chỗ nhập của CAD3D cho từng loại. Hai loại sau chỉ có khi CAD3D khai trong hợp đồng. */
const DOORS = { lightdock: 'api/docks/import', digit: 'api/digits/import' };
export function oldStores(session, env = process.env) {
  const home = dataHome(env);
  let sessions = [];
  try { sessions = readdirSync(home).filter((d) => /^phien-\d+$/.test(d)).sort().reverse().map((d) => join(home, d)).filter((d) => d !== session); } catch { /* chưa có gì */ }
  const out = [];
  for (const [folder, label] of [[plateStudio(env), 'Plate Studio cài riêng'], ...sessions.map((d) => [join(d, 'cad'), `Phiên ${d.slice(-17, -9)}`])]) {
    const items = [];
    for (const [kind, dir] of Object.entries(KINDS)) {
      for (const file of names(join(folder, dir))) {
        try {
          const kept = JSON.parse(readFileSync(join(folder, dir, file), 'utf8'));
          const project = kept.project ?? kept;
          if (project.name && !project.sample) items.push({ id: file.slice(0, -5), kind, name: project.name, revisions: project.revisions?.length ?? 0 });
        } catch { /* tệp hỏng: CAD3D sẽ nói khi mở */ }
      }
    }
    // Phiên cũ nào cũng có bài mẫu; chỉ kể kho có tấm do người dùng làm.
    if (items.some((p) => p.kind === 'plate') || (items.length && label === 'Plate Studio cài riêng')) out.push({ id: createHash('sha256').update(folder).digest('hex').slice(0, 12), folder, label, items });
  }
  return out;
}

/** Gọi API của chính trang CAD3D, thứ mà trang đó tự dùng. */
export async function ask(url, path, body, method = 'POST', run = null) {
  // X-Run: ghi chỉ được nhận bởi đúng lần chạy mà ta đã đọc. CAD3D cũ bỏ qua tiêu đề này.
  const said = await fetch(url + path, { ...(body && { method, body, headers: { origin: url.slice(0, -1), 'content-type': 'application/json', ...(run && { 'x-run': run }) } }), signal: AbortSignal.timeout(30000) });
  const value = await said.json();
  // Hợp đồng khai một đằng mà cửa không có: nói đúng là bản CAD3D thiếu, không đổ cho tệp của người dùng.
  if (said.status === 404 && value.error?.code === 'notFound' && path.endsWith('/import')) throw new Problem('outdated', 'Bản CAD3D đi kèm chưa có chỗ nhập loại dự án này. Kho cũ còn nguyên.');
  if (!said.ok) throw new Problem(['conflict', 'restarted'].includes(value.error?.code) ? value.error.code : 'refused', value.error?.message ?? `CAD3D trả ${said.status}`);
  return value;
}

/** Nhập bản sao một dự án. Trả ID mới trong kho đang dùng. Hỏng thì kho nào cũng còn nguyên. */
export async function importCopy({ store, project, url, run, cad, home, imports = [] }) {
  const item = store.items.find((p) => p.id === project);
  if (!item) throw new Problem('input', 'Không có dự án này trong kho cũ.');
  if (item.kind !== 'plate') {
    if (!imports.includes(item.kind)) throw new Problem('outdated', 'Bản CAD3D đi kèm chưa nhập được loại dự án này. Mở kho cũ để xem.');
    // CAD3D nhận đúng tệp nó đã ghi; tệp chỉ được đọc, và CAD3D tự kiểm rồi cấp ID mới.
    const made = await ask(url, DOORS[item.kind], readFileSync(join(store.folder, KINDS[item.kind], `${project}.json`), 'utf8'), 'POST', run);
    const id = made.id ?? made.project?.id ?? made.project;
    if (typeof id !== 'string') throw new Problem('refused', 'CAD3D không trả ID của bản vừa nhập.');
    return { project: id };
  }
  if (!existsSync(cad)) throw new Problem('missing', 'Thiếu chương trình CAD3D.');
  const copy = mkdtempSync(join(home, 'ban-sao-'));
  const session = new Session('kho-cu', { command: cad, args: ['--data-dir', join(copy, 'cad')], cwd: copy }, { log: join(home, 'logs', 'nhap.txt'), timeoutMs: 30000, name: 'hardware-studio' });
  try {
    await cp(join(store.folder, 'projects'), join(copy, 'cad', 'projects'), { recursive: true });
    await session.open();
    const from = (await session.call('cad_capabilities')).workbench.url;
    const { project: whole } = await ask(from, `api/projects/${project}`);
    const made = await ask(url, 'api/projects/import', JSON.stringify(whole), 'POST', run);
    return { project: made.id };
  } finally {
    await session.close();
    await rm(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Mở một kho cũ tại chỗ bằng Plate Studio đi kèm. Trả địa chỉ trang và tiến trình. */
export function openStore({ folder, program }) {
  const child = spawn(program, ['--data-dir', folder, '--no-open'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((done, failed) => {
    let said = '';
    const late = setTimeout(() => { child.kill(); failed(new Problem('late', 'Plate Studio không trả lời sau 15 giây.')); }, 15000);
    const hear = (chunk) => {
      said += chunk;
      const url = /http:\/\/127\.0\.0\.1:\d{1,5}\//.exec(said)?.[0];
      if (url) { clearTimeout(late); done({ url, child }); }
    };
    child.stdout.on('data', hear);
    child.stderr.on('data', hear);
    child.on('error', (error) => { clearTimeout(late); failed(new Problem('missing', `Không chạy được Plate Studio: ${error.message}`)); });
    child.on('close', () => { clearTimeout(late); failed(new Problem('refused', said.trim().split('\n')[0] || 'Plate Studio dừng ngay.')); });
  });
}
