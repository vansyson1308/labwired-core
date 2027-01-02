// SPDX-License-Identifier: MIT
// Một bản ứng dụng trên đĩa: có đúng là bản đã dựng và đã ghi nhận không, còn nguyên không,
// mở, tắt, thử. Mọi phép thử chạy bằng node.exe và mã của chính bản đó.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkPackage } from '../layout.mjs';
import { Stop, programs, windows } from './place.mjs';

export const LAUNCHER = 'Start-Hardware-Studio.cmd';
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const plain = (path) => (windows ? path.toLowerCase() : path);

/**
 * Nhận hay không nhận một thư mục ứng dụng. Mã băm chỉ nói tệp còn nguyên, không nói tệp từ
 * đâu ra, nên cần thêm biên nhận: bộ cài ghi mã của SHA256SUMS ngay sau khi tự dựng bản đó.
 * @returns {Promise<{id: string, root: string, sums: string, lab: string, cad: string, contract: number}>}
 */
export async function inspect(root, receipts) {
  const at = (name) => join(root, name);
  if (!existsSync(at('release-manifest.json')) || !existsSync(at('SHA256SUMS'))) throw new Stop(`${root} không phải thư mục ứng dụng: thiếu release-manifest.json hoặc SHA256SUMS.`);
  let m;
  try { m = JSON.parse(readFileSync(at('release-manifest.json'), 'utf8')); } catch { throw new Stop('release-manifest.json không đọc được.'); }
  const sums = sha256(at('SHA256SUMS'));
  const receipt = receipts[sums];
  // Bản cài bằng gói (personal/release.mjs) có biên nhận ghi rõ loại; không có thì chỉ nhận bản tự dựng.
  if (m.kind !== (receipt?.kind ?? 'PERSONAL_BUILD')) throw new Stop(`Đây là "${m.internal ?? 'gói không rõ loại'}", không phải bản cá nhân. Bản vòng 6 và gói cách ly vòng 7 chưa được duyệt nên không cài. Dùng đường dựng từ mã nguồn: Setup không kèm -AppRoot.`);
  if (!receipt) throw new Stop('Không có biên nhận nào của bộ cài trên máy này cho thư mục đó, nên không chắc ai đã dựng nó. Dùng đường dựng từ mã nguồn: Setup không kèm -AppRoot.');
  const { missing, changed } = await checkPackage(root);
  if (missing.length || changed.length) throw Object.assign(new Stop(`Bản ở ${root} không còn nguyên. Thiếu: ${missing.slice(0, 5).join(', ') || 'không'}. Đã đổi: ${changed.slice(0, 5).join(', ') || 'không'}.`, 'FAIL'), { damaged: true });
  const listed = new Set(readFileSync(at('SHA256SUMS'), 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66)));
  const extra = readdirSync(root, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f !== 'SHA256SUMS' && !listed.has(f) && !lstatSync(at(f)).isDirectory());
  if (extra.length) throw Object.assign(new Stop(`Có tệp lạ trong ${root}: ${extra.slice(0, 5).join(', ')}.`, 'FAIL'), { damaged: true });
  if (m.labwired?.sha !== receipt.lab || m.cad3d?.sha !== receipt.cad || m.designContract?.ok !== true) throw new Stop('Manifest và biên nhận không khớp.', 'FAIL');
  return { id: receipt.id, root, sums, lab: m.labwired.sha, cad: m.cad3d.sha, contract: m.designContract.version, signed: m.signed === true };
}

/** Tệp do Windows hay chương trình diệt vi-rút chặn: nói đúng tên lỗi, không tìm đường khác. */
export function blocked(error, path) {
  const windowsSays = { 4551: 'Smart App Control hoặc chính sách ứng dụng của Windows đã chặn', 225: 'chương trình diệt vi-rút đã chặn', 1260: 'chính sách của quản trị viên đã chặn' }[error.errno ? Math.abs(error.errno) : 0];
  return new Stop(`Không chạy được ${path}: ${windowsSays ?? error.message}. Dừng ở đây, giữ nguyên bảo vệ của máy, và báo lại nguyên văn câu này.`);
}

/** personal-check.mjs của chính bản đó. Dữ liệu ở `data`. */
export function check(root, args, data) {
  const { node, code } = programs(root);
  return new Promise((done, failed) => {
    execFile(node, [join(code, 'personal-check.mjs'), ...args], { cwd: tmpdir(), env: { ...process.env, HARDWARE_STUDIO_DATA: data }, windowsHide: true, encoding: 'utf8', timeout: 240000, maxBuffer: 1 << 24 }, (error, stdout, stderr) => {
      try { done(JSON.parse(stdout.trim().split('\n').at(-1))); } catch { failed(typeof error?.code === 'string' ? blocked(error, node) : new Stop(`Phép kiểm không trả kết quả: ${(stderr || error?.message || '').slice(-600)}`, 'FAIL')); }
    });
  });
}

/** Thử trọn vẹn trong kho tạm, xong thì xóa kho tạm. Hỏng thì giữ lại để xem. */
export async function smoke(root) {
  const dir = mkdtempSync(join(tmpdir(), 'hardware-studio-thu-'));
  const said = await check(root, ['thu', join(dir, 'nhat-ky')], join(dir, 'du-lieu'));
  if (said.ok) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  return { ...said, folder: said.ok ? null : dir };
}

/** Ứng dụng đang mở trên thư mục dữ liệu này, nếu có. */
export async function running(data) {
  let note;
  try { note = JSON.parse(readFileSync(join(data, 'dang-chay.json'), 'utf8')); } catch { return null; }
  if (!note.port) return null;
  const url = `http://127.0.0.1:${note.port}`;
  const get = async (path) => (await fetch(url + path, { signal: AbortSignal.timeout(5000) })).json();
  try {
    const said = await get('/api/ping');
    if (said.app !== 'hardware-studio' || said.instance !== note.instance) return null;
    return { url, port: note.port, pid: note.pid, instance: note.instance, state: await get('/api/state') };
  } catch { return null; }
}
/** Ứng dụng đã đọc xong kho lần đầu, hoặc đã nói vì sao không đọc được. Kho càng nhiều dự án càng lâu. */
const hasRead = ({ state: { workshop } }) => !workshop || workshop.readAt !== null || Boolean(workshop.trouble);
/** Bản trước 04 chỉ có `servers`, và khi đó hai lệnh ấy là máy chủ gốc. */
export const cadOf = (app) => (app.state.connect.native ?? app.state.connect.servers).cad.command;
export const runsFrom = (app, root) => plain(cadOf(app)) === plain(programs(root).cad);

/** Tắt bằng đúng nút Tắt của ứng dụng. */
export async function quit(app, data) {
  await fetch(`${app.url}/api/quit`, { method: 'POST', headers: { origin: app.url, 'content-type': 'application/json' }, body: '{}' });
  for (const until = Date.now() + 30000; Date.now() < until; await pause(200)) {
    let alive = true;
    try { process.kill(app.pid, 0); } catch (error) { alive = error.code === 'EPERM'; }
    if (!alive && !existsSync(join(data, 'dang-chay.json'))) return;
  }
  throw new Stop('Ứng dụng đang mở không tắt sau 30 giây.', 'FAIL');
}

/** Kho chỉ đọc thì ứng dụng không mở được. Nói ngay, trước khi tắt hay đổi gì. */
export function needWritable(data) {
  const at = join(data, 'workspaces', 'v1');
  if (!existsSync(at)) return;
  const probe = join(at, `.thu-ghi-${process.pid}`);
  try { writeFileSync(probe, ''); rmSync(probe); } catch (error) { throw new Stop(`Không ghi được vào kho ${at} (${error.code}): thư mục chỉ đọc, thiếu quyền hoặc đĩa đầy. Chưa đổi gì; mở lại quyền ghi cho đúng thư mục này rồi chạy lại.`); }
  // Kho cho tạo mà cấm xóa thì lần thử trước để lại tệp rỗng của nó. Ghi và xóa được rồi thì dọn; tệp có nội dung không phải của phép thử.
  for (const name of readdirSync(at).filter((n) => /^\.thu-ghi-\d+$/.test(n))) {
    try { if (statSync(join(at, name)).size === 0) rmSync(join(at, name)); } catch { /* lệnh khác đang thử cùng lúc: nó tự dọn */ }
  }
}

/** Mở bản này. Đang mở sẵn đúng bản này thì không mở thêm. */
export async function open(root, data) {
  const from = performance.now();
  const now = await running(data);
  const already = Boolean(now && runsFrom(now, root));
  let failed = false;
  if (!already) {
    needWritable(data);
    if (now) await quit(now, data);
    const env = { ...process.env, HARDWARE_STUDIO_DATA: data };
    delete env.NODE_OPTIONS;
    // Gọi từ PowerShell 7 thì biến này chỉ tới mô-đun mà PowerShell 5.1 không nạp được. Bỏ đi, 5.1 tự đặt lại.
    for (const name of Object.keys(env)) if (/^psmodulepath$/i.test(name)) delete env[name];
    // Trên Windows mở cửa sổ của trình khởi động như khi bấm đúp: thấy được, và đóng cửa sổ là tắt.
    // Start-Process vì nó không trao ống ra của lệnh cài cho ứng dụng. `start` của cmd thì trao, nên
    // agent đọc kết quả qua ống sẽ chờ tới khi ứng dụng tắt. Đã đo trên Windows.
    const child = windows
      ? spawn(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath "$env:SystemRoot\\System32\\cmd.exe" -ArgumentList $env:HARDWARE_STUDIO_LAUNCH'], { cwd: tmpdir(), env: { ...env, HARDWARE_STUDIO_LAUNCH: `/d /s /c ""${join(root, LAUNCHER)}""` }, stdio: 'ignore', windowsHide: true })
      : spawn(programs(root).node, [join(programs(root).code, 'start.mjs')], { cwd: tmpdir(), env, stdio: 'ignore', detached: true });
    child.on('error', () => { failed = true; });
    if (windows) child.on('exit', (code) => { failed ||= code !== 0; });
    child.unref();
  }
  for (const until = Date.now() + 90000; Date.now() < until; await pause(250)) {
    if (failed) throw new Stop(`Windows không cho mở ${join(root, windows ? LAUNCHER : 'node')}.`);
    const app = await running(data);
    if (!app || !runsFrom(app, root)) continue;
    const parts = Object.entries(app.state.parts);
    if (parts.some(([, p]) => ['waiting', 'starting'].includes(p.status))) continue;
    const bad = parts.filter(([, p]) => p.status !== 'ready');
    if (bad.length) throw new Stop(`Ứng dụng mở được nhưng ${bad.map(([k, p]) => `${k}: ${p.status}${p.say ? ` (${p.say})` : ''}`).join('; ')}. Nếu Claude hoặc Codex còn mở với bản cũ, đóng phiên đó rồi chạy lại.`, 'FAIL');
    if (!hasRead(app)) continue;
    return { ...app, already, ms: Math.round(performance.now() - from) };
  }
  throw new Stop(`Ứng dụng không mở xong sau 90 giây. Nhật ký: ${data}, thư mục phien-… mới nhất.`, 'FAIL');
}
