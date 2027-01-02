// SPDX-License-Identifier: MIT
// Chạy đúng một phép thử trên đúng ứng viên đã dựng, rồi ghi một dòng kết quả.
//
//   node chay.mjs --id TÊN --bang thanh-phan.json --bang-sha HEX64 --tu THƯ_MỤC_GÓI [--plugin THƯ_MỤC] [--exe TỆP] --kq THƯ_MỤC_KẾT_QUẢ
//                 [--han GIÂY] -- LỆNH THAM_SỐ…
//
// Trước và sau: từng tệp trong --tu được so với bảng. Mỗi phép thử giải nén gói vào một thư mục mới của riêng nó, và cây đã giải
// nén được đo lại sau khi chạy; phép thử nào sửa tệp của gói thì hỏng. Trong lệnh dùng được: {goi} gói đã giải nén, {zip},
// {zipsha}, {mcpb}, {ti} tiện ích đã giải nén, {plugin}, {exe}, {node} Node của gói, {ra} thư mục ra mới, {tam} thư mục tạm, {kq}.
// Mã thoát của lệnh: 0 PASS, 3 BLOCKED, còn lại hay bị ngắt là FAIL. Không ghi được gì ra màn hình thì cũng là FAIL.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { release as osRelease, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openZip } from '../phat-hanh/mo-zip.mjs';
import { differences, readTable, treeOf } from '../phat-hanh/thanh-phan.mjs';
import { mask } from '../qa/bat-dau.mjs';

const cut = process.argv.indexOf('--');
const text = { type: 'string' };
const { values: v } = parseArgs({ args: process.argv.slice(2, cut), options: { id: text, bang: text, 'bang-sha': text, tu: text, plugin: text, exe: text, kq: text, han: text } });
const command = process.argv.slice(cut + 1);
if (cut < 0 || !command.length || !/^[a-z0-9-]+$/.test(v.id ?? '') || !v.bang || !v.tu || !v.kq) { console.error('Thiếu --id, --bang, --bang-sha, --tu, --kq hoặc lệnh sau --'); process.exit(2); }
const windows = process.platform === 'win32';
const kq = resolve(v.kq);
mkdirSync(kq, { recursive: true });
const file = join(kq, `${v.id}.json`);
if (existsSync(file)) { console.error(`${v.id} đã có kết quả. Không ghi đè.`); process.exit(2); }
const table = readTable(resolve(v.bang), v['bang-sha']);
const row = {
  schema: 'hardware-studio.gate-run', version: 1, id: v.id, at: new Date().toISOString(),
  on: { platform: process.platform, release: osRelease(), kind: process.env.GITHUB_ACTIONS ? (windows ? 'Windows Server CI' : 'Linux CI') : windows ? 'Windows' : 'Linux' },
  candidate: { build: table.build, platform: table.platform, package: table.package.sha256, payload: table.payload.sums, extension: table.extension.sha256, table: v['bang-sha'], lab: table.sources.lab, cad: table.sources.cad, recipe: table.sources.recipe },
};
const at = { from: resolve(v.tu), plugins: v.plugin ? resolve(v.plugin) : null, exe: v.exe ? resolve(v.exe) : null };
const end = (status, more) => {
  Object.assign(row, { status, ...more });
  writeFileSync(file, `${JSON.stringify(row, null, 2)}\n`);
  console.log(`${status.padEnd(8)} ${v.id} ${row.seconds ?? 0} giây ${row.why ?? ''}`.trimEnd());
  process.exitCode = { PASS: 0, BLOCKED: 3 }[status] ?? 1;
};
/** Tiến trình có chương trình nằm trong thư mục này. Studio cố ý sống tiếp khi trợ lý đóng, nên phép thử nào mở nó cũng có thể để lại. */
function running(folder) {
  if (windows) {
    const list = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($env:HS_THU + "\\", [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { $_.Id }'], { env: { ...process.env, HS_THU: folder }, encoding: 'utf8', windowsHide: true });
    return (list.stdout ?? '').split(/\s+/).filter(Boolean).map(Number);
  }
  return readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { return readlinkSync(`/proc/${p}/exe`).startsWith(`${folder}/`); } catch { return false; } }).map(Number);
}
/** Dừng đúng những tiến trình đó, không đụng tới gì khác, rồi xóa thư mục tạm. Phép sau bắt đầu trên máy trống. */
async function tidy(folder) {
  const mine = new Set();
  let left = [];
  for (let k = 0; k < 20; k += 1) {
    left = running(folder);
    if (!left.length) break;
    for (const p of left) { mine.add(p); try { process.kill(p, k < 6 ? 'SIGTERM' : 'SIGKILL'); } catch { /* vừa tự dừng */ } }
    await new Promise((done) => { setTimeout(done, 500); });
  }
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (e) { console.error(`Chưa xóa được thư mục tạm: ${e.code}`); }
  return { stopped: mine.size, left: left.length };
}
const wrong = differences(table, at);
if (wrong.length) end('FAIL', { why: `Trước khi chạy, tệp đã khác bảng: ${wrong.join('; ')}` });
else {
  // Đường dẫn ngắn: Windows còn giới hạn 260 ký tự ở nhiều nơi.
  const own = realpathSync.native(mkdtempSync(join(tmpdir(), 'c-')));
  const one = (test) => join(at.from, readdirSync(at.from).find((f) => test.test(f)));
  const zip = one(/-(win32|linux)-x64\.zip$/);
  const mcpb = one(/\.mcpb$/);
  const { top: goi } = openZip(zip, join(own, 'g'), table.package.sha256);
  openZip(mcpb, join(own, 't'), table.extension.sha256);
  const tam = join(own, 'm');
  mkdirSync(tam);
  const measured = treeOf(goi);
  const put = { goi, zip, zipsha: table.package.sha256, mcpb, ti: join(own, 't'), plugin: at.plugins, exe: at.exe, kq, node: join(goi, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), ra: join(own, 'ra'), tam };
  const args = command.map((a) => a.replace(/\{(\w+)\}/g, (all, k) => { if (put[k] === undefined) return all; if (put[k] === null) throw new Error(`Lệnh cần {${k}} mà không được đưa`); return put[k]; }));
  const began = Date.now();
  let said = '';
  let late = false;
  const code = await new Promise((done) => {
    const child = spawn(args[0] === 'node' ? process.execPath : args[0], args.slice(1), { env: { ...process.env, TEMP: tam, TMP: tam, TMPDIR: tam }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; process.stdout.write(t); });
    const timer = setTimeout(() => { late = true; child.kill('SIGKILL'); }, Number(v.han ?? 3600) * 1000);
    child.on('error', (e) => { said += e.message; done(-1); });
    child.on('close', (c, signal) => { clearTimeout(timer); done(signal ?? c); });
  });
  const seconds = Math.round((Date.now() - began) / 100) / 10;
  const hide = (t) => mask([[own, '<thử>'], [at.from, '<gói>'], [resolve(import.meta.dirname, '../../..'), '<kho>'], [kq, '<kết quả>']].reduce((s, [a, b]) => [a, a.replaceAll('\\', '/'), a.replaceAll('\\', '\\\\')].reduce((x, y) => x.replaceAll(y, b), s), t));
  writeFileSync(join(kq, `${v.id}.txt`), hide(said));
  const report = join(put.ra, 'report.json');
  if (existsSync(report)) copyFileSync(report, join(kq, `${v.id}.report.json`));
  const after = [...differences(table, at), ...(JSON.stringify(treeOf(goi)) === JSON.stringify(measured) ? [] : ['cây tệp của gói đã giải nén đổi sau khi chạy'])];
  const swept = await tidy(own);
  const why = [late && `Quá ${v.han} giây`, typeof code === 'string' && `Bị ngắt bằng ${code}`, !said.trim() && 'Không ghi ra dòng nào', ...after.map((x) => `Sau khi chạy: ${x}`), swept.left && `Còn ${swept.left} tiến trình không dừng được`, ![0, 3].includes(code) && typeof code === 'number' && `Mã thoát ${code}`].filter(Boolean).map(hide);
  end(why.length ? 'FAIL' : code === 3 ? 'BLOCKED' : 'PASS', { exitCode: code, seconds, tree: measured, swept: swept.stopped, command: hide(command.join(' ')), ...(why.length && { why: why.join('; ') }) });
}
