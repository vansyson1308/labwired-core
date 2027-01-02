// SPDX-License-Identifier: MIT
// Chạy mọi phép thử của phần Kết nối trên máy đang đứng và ghi ma trận kết quả.
//
//   node nghiem-thu.mjs --goi GÓI_ĐÃ_GIẢI_NÉN --tien-ich THƯ_MỤC_TIỆN_ÍCH --out THƯ_MỤC_MỚI
//                       [--claude THƯ_MỤC_CÓ_LỆNH_CLAUDE] [--personal THƯ_MỤC_ỨNG_DỤNG_PERSONAL_BUILD]
//                       [--cu GÓI_BẢN_CŨ_ĐÃ_GIẢI_NÉN]
//
// Dùng hồ sơ người dùng tạm trong --out: không đọc hay sửa cấu hình thật của Codex và Claude, không đăng nhập,
// không gọi AI. Vì vậy mức cao nhất nó chứng minh được là MCP_SMOKE. CLIENT_VERIFIED chỉ có khi người dùng
// thử trong chính ứng dụng, theo KIEM-TREN-WINDOWS.md.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, release as osRelease, version as osVersion } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { browsers } from './trinh-duyet.mjs';

const { values: v } = parseArgs({ options: { goi: { type: 'string' }, 'tien-ich': { type: 'string' }, out: { type: 'string' }, claude: { type: 'string' }, personal: { type: 'string' }, cu: { type: 'string' } } });
for (const k of ['goi', 'tien-ich', 'out']) if (!v[k]) throw new Error(`Thiếu --${k}`);
const [goi, ext, out] = [v.goi, v['tien-ich'], v.out].map((p) => resolve(p));
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
mkdirSync(out, { recursive: true });
const build = JSON.parse(readFileSync(join(goi, 'phat-hanh.json'), 'utf8'));

/** Bỏ đường dẫn riêng của máy khỏi mọi thứ đem ghi ra báo cáo. */
const clean = (text) => [[out, '<ra>'], [goi, '<gói>'], [ext, '<tiện ích>'], ...(v.claude ? [[resolve(v.claude), '<lệnh claude>']] : []), ...(v.personal ? [[resolve(v.personal), '<bản cá nhân>']] : []), ...(v.cu ? [[resolve(v.cu), '<bản cũ>']] : []), [resolve(import.meta.dirname, '../../..'), '<mã>'], [homedir(), '<nhà>']].reduce((t, [a, b]) => t.replaceAll(a, b).replaceAll(a.replaceAll('\\', '/'), b).replaceAll(a.replaceAll('\\', '\\\\'), b), text);
const rows = [];
/** Quá giờ là FAIL, không bao giờ là chờ mãi. Chỉ dừng cây tiến trình do chính phép thử này mở. */
const LIMIT = Number(process.env.GIOI_HAN_GIAY || 420) * 1000;
const stop = (child) => (process.platform === 'win32' ? spawnSync(join(process.env.SystemRoot, 'System32/taskkill.exe'), ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true }) : child.kill('SIGKILL'));
function run(id, client, level, file, args, { env = {}, needs } = {}) {
  const row = { id, client, level, command: clean(`node ${file} ${args.join(' ')}`.trim()), status: 'NOT_RUN' };
  rows.push(row);
  if (needs) { Object.assign(row, { status: needs[0], why: needs[1] }); return null; }
  const began = Date.now();
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, file), ...args], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
    let late = null;
    const timer = setTimeout(() => { late = `Quá ${LIMIT / 1000} giây nên bị dừng. Dòng cuối: ${said.trim().split('\n').at(-1)}`; stop(child); }, LIMIT);
    let ended = false;
    const end = (exit, held) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      const code = late ? 1 : exit;
      for (const s of [child.stdout, child.stderr]) s.destroy();
      writeFileSync(join(out, `${id}.txt`), clean(said));
      Object.assign(row, { status: code === 0 ? 'PASS' : code === 3 ? 'BLOCKED' : 'FAIL', seconds: Math.round((Date.now() - began) / 100) / 10, passed: said.match(/^ĐẠT .*$/gm)?.map((l) => clean(l.replace(/^ĐẠT\s+/, ''))) ?? [], ...(code && { why: clean(said.slice(Math.max(0, said.search(/HỎNG|BLOCKED|^\w*Error/m)))).slice(0, 600) }), ...(late && { why: clean(late) }), ...(held && { note: 'Phép thử đã xong nhưng một tiến trình nó mở vẫn giữ đường ống ra' }) });
      console.log(`${row.status}  ${id}  ${row.seconds} giây${row.note ? `. ${row.note}` : ''}`);
      save();
      done();
    };
    child.on('close', (code) => end(code));
    child.on('exit', (code) => setTimeout(() => end(code, true), 5000).unref());
  });
}

/** Ghi sau từng ca, nên máy bị ngắt giữa chừng vẫn còn kết quả của các ca đã xong. */
const save = () => writeFileSync(join(out, 'dang-chay.json'), `${JSON.stringify(rows, null, 2)}\n`);
const seen = browsers();
const page = (async () => {
  if (!seen.length) run('trang', 'trình duyệt', 'TRANG', 'e2e-trang.mjs', [], { needs: ['BLOCKED', 'Máy không có Edge, Chrome hay Chromium'] });
  for (const [name, path] of seen) await run(`trang-${name}`, name, 'TRANG', 'e2e-trang.mjs', [join(out, `trang-${name}`)], { env: { CHROME: path } });
  for (const [name, path] of seen) await run(`demo-${name}`, name, 'TRANG', 'e2e-demo.mjs', [join(out, `demo-${name}`)], { env: { CHROME: path } });
})();
const broken = run('goi-hong', 'không', 'INSTALLED', 'e2e-bo-cai.mjs', [goi, join(out, 'goi-hong')], { env: { PHAN: 'hong' } });
// Các phép dưới mở máy chủ CAD, và bộ cài nhìn máy chủ CAD của cả máy, nên phải lần lượt.
await run('khoi-dong', 'client MCP thử', 'MCP_SMOKE', 'khoi-dong.mjs', [goi, join(out, 'khoi-dong')]);
await run('tien-ich', 'client MCP thử, đường claude-chat', 'MCP_SMOKE', 'e2e-tien-ich.mjs', [goi, ext, join(out, 'tien-ich')]);
await run('lightdock', 'client MCP thử, đường codex và claude-chat', 'MCP_SMOKE', 'e2e-lightdock.mjs', [goi, ext, join(out, 'lightdock')]);
await run('noi-trong-studio', 'client MCP thử, màn Kết nối, hai kho song sinh', 'MCP_SMOKE', 'e2e-noi.mjs', [goi, join(out, 'noi-trong-studio')]);
await run('man-studio', 'màn Kết nối của Studio', 'TRANG', 'e2e-studio.mjs', [goi, join(out, 'man-studio')]);
await run('chua-ro', 'client MCP thử và trang Studio', 'TRANG', 'e2e-chua-ro.mjs', [goi, ext, join(out, 'chua-ro')], { ...(!browsers().length && { needs: ['BLOCKED', 'Máy không có Edge, Chrome hay Chromium'] }) });
await run('tro-ngai', 'không', 'INSTALLED', 'e2e-tro-ngai.mjs', [goi, join(out, 'tro-ngai')]);
await run('bo-cai', 'codex, claude-desktop, claude-cli', 'CONFIGURED', 'e2e-bo-cai.mjs', [goi, join(out, 'bo-cai'), ...(v.claude ? [resolve(v.claude)] : []), ...(v.claude && v.personal ? [resolve(v.personal)] : [])], { env: { PHAN: 'chinh' }, ...(!v.claude && { needs: ['BLOCKED', 'Cần --claude: thư mục có lệnh claude, không cần đăng nhập'] }) });
await run('nang-cap', 'claude-desktop, codex', 'CONFIGURED', 'e2e-nang-cap.mjs', [goi, v.cu ? resolve(v.cu) : '', join(out, 'nang-cap')], { ...(!v.cu && { needs: ['BLOCKED', 'Cần --cu: một gói bản trước đã giải nén'] }) });
await Promise.all([page, broken]);
for (const id of ['codex-that', 'claude-code-that', 'claude-chat-that', 'codex-cli-that', 'claude-cli-that']) rows.push({ id, client: id.replace('-that', ''), level: 'CLIENT_VERIFIED', status: 'NOT_RUN', why: 'Cần người dùng đăng nhập và tự thử trong ứng dụng, theo KIEM-TREN-WINDOWS.md', command: '' });

const report = { schema: 'hardware-studio.connect-results', version: 1, at: new Date().toISOString(), os: `${process.platform === 'win32' ? osVersion() : process.platform} ${osRelease()} ${process.arch}`, platform: process.platform, build: build.id, bundleSigned: existsSync(join(goi, 'phat-hanh.json.sig')), extension: JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8')).version, rows };
writeFileSync(join(out, 'ket-qua.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(out, 'KET-QUA.md'), `# Kết quả trên ${report.os}\n\nBản ${report.build}, ${report.at}. Không đăng nhập, không gọi AI.\n\n| Phép thử | Client | Mức | Kết quả | Giây | Ghi chú |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.client} | ${r.level} | ${r.status} | ${r.seconds ?? ''} | ${(r.why ?? `${r.passed.length} bước`).split('\n')[0]} |`).join('\n')}\n`);
console.log(join(out, 'KET-QUA.md'));
process.exitCode = rows.some((r) => r.status === 'FAIL') ? 1 : 0;
