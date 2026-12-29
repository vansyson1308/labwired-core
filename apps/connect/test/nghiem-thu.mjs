// SPDX-License-Identifier: MIT
// Chạy mọi phép thử của phần Kết nối trên máy đang đứng và ghi ma trận kết quả.
//
//   node nghiem-thu.mjs --goi GÓI_ĐÃ_GIẢI_NÉN --tien-ich THƯ_MỤC_TIỆN_ÍCH --out THƯ_MỤC_MỚI
//                       [--claude THƯ_MỤC_CÓ_LỆNH_CLAUDE] [--personal THƯ_MỤC_ỨNG_DỤNG_PERSONAL_BUILD]
//
// Dùng hồ sơ người dùng tạm trong --out: không đọc hay sửa cấu hình thật của Codex và Claude, không đăng nhập,
// không gọi AI. Vì vậy mức cao nhất nó chứng minh được là MCP_SMOKE. CLIENT_VERIFIED chỉ có khi người dùng
// thử trong chính ứng dụng, theo KIEM-TREN-WINDOWS.md.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, release as osRelease, version as osVersion } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { browsers } from './trinh-duyet.mjs';

const { values: v } = parseArgs({ options: { goi: { type: 'string' }, 'tien-ich': { type: 'string' }, out: { type: 'string' }, claude: { type: 'string' }, personal: { type: 'string' } } });
for (const k of ['goi', 'tien-ich', 'out']) if (!v[k]) throw new Error(`Thiếu --${k}`);
const [goi, ext, out] = [v.goi, v['tien-ich'], v.out].map((p) => resolve(p));
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
mkdirSync(out, { recursive: true });
const build = JSON.parse(readFileSync(join(goi, 'phat-hanh.json'), 'utf8'));

/** Bỏ đường dẫn riêng của máy khỏi mọi thứ đem ghi ra báo cáo. */
const clean = (text) => [[out, '<ra>'], [goi, '<gói>'], [ext, '<tiện ích>'], ...(v.claude ? [[resolve(v.claude), '<lệnh claude>']] : []), ...(v.personal ? [[resolve(v.personal), '<bản cá nhân>']] : []), [resolve(import.meta.dirname, '../../..'), '<mã>'], [homedir(), '<nhà>']].reduce((t, [a, b]) => t.replaceAll(a, b).replaceAll(a.replaceAll('\\', '/'), b).replaceAll(a.replaceAll('\\', '\\\\'), b), text);
const rows = [];
function run(id, client, level, file, args, { env = {}, needs } = {}) {
  const row = { id, client, level, command: clean(`node ${file} ${args.join(' ')}`.trim()), status: 'NOT_RUN' };
  rows.push(row);
  if (needs) { Object.assign(row, { status: needs[0], why: needs[1] }); return null; }
  const began = Date.now();
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, file), ...args], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
    child.on('close', (code) => {
      writeFileSync(join(out, `${id}.txt`), clean(said));
      Object.assign(row, { status: code === 0 ? 'PASS' : code === 3 ? 'BLOCKED' : 'FAIL', seconds: Math.round((Date.now() - began) / 100) / 10, passed: said.match(/^ĐẠT .*$/gm)?.map((l) => clean(l.replace(/^ĐẠT\s+/, ''))) ?? [], ...(code && { why: clean(said.slice(Math.max(0, said.search(/HỎNG|BLOCKED|^\w*Error/m)))).slice(0, 600) }) });
      console.log(`${row.status}  ${id}  ${row.seconds} giây`);
      done();
    });
  });
}

const seen = browsers();
const page = (async () => {
  if (!seen.length) run('trang', 'trình duyệt', 'TRANG', 'e2e-trang.mjs', [], { needs: ['BLOCKED', 'Máy không có Edge, Chrome hay Chromium'] });
  for (const [name, path] of seen) await run(`trang-${name}`, name, 'TRANG', 'e2e-trang.mjs', [join(out, `trang-${name}`)], { env: { CHROME: path } });
})();
const broken = run('goi-hong', 'không', 'INSTALLED', 'e2e-bo-cai.mjs', [goi, join(out, 'goi-hong')], { env: { PHAN: 'hong' } });
// Các phép dưới mở máy chủ CAD, và bộ cài nhìn máy chủ CAD của cả máy, nên phải lần lượt.
await run('tien-ich', 'client MCP thử, đường claude-chat', 'MCP_SMOKE', 'e2e-tien-ich.mjs', [goi, ext, join(out, 'tien-ich')]);
await run('lightdock', 'client MCP thử, đường codex và claude-chat', 'MCP_SMOKE', 'e2e-lightdock.mjs', [goi, ext, join(out, 'lightdock')]);
await run('noi-trong-studio', 'client MCP thử, màn Kết nối, hai kho song sinh', 'MCP_SMOKE', 'e2e-noi.mjs', [goi, join(out, 'noi-trong-studio')]);
await run('man-studio', 'màn Kết nối của Studio', 'TRANG', 'e2e-studio.mjs', [goi, join(out, 'man-studio')]);
await run('bo-cai', 'codex, claude-desktop, claude-cli', 'CONFIGURED', 'e2e-bo-cai.mjs', [goi, join(out, 'bo-cai'), ...(v.claude ? [resolve(v.claude)] : []), ...(v.claude && v.personal ? [resolve(v.personal)] : [])], { env: { PHAN: 'chinh' }, ...(!v.claude && { needs: ['BLOCKED', 'Cần --claude: thư mục có lệnh claude, không cần đăng nhập'] }) });
await Promise.all([page, broken]);
for (const id of ['codex-that', 'claude-code-that', 'claude-chat-that', 'codex-cli-that', 'claude-cli-that']) rows.push({ id, client: id.replace('-that', ''), level: 'CLIENT_VERIFIED', status: 'NOT_RUN', why: 'Cần người dùng đăng nhập và tự thử trong ứng dụng, theo KIEM-TREN-WINDOWS.md', command: '' });

const report = { schema: 'hardware-studio.connect-results', version: 1, at: new Date().toISOString(), os: `${process.platform === 'win32' ? osVersion() : process.platform} ${osRelease()} ${process.arch}`, platform: process.platform, build: build.id, bundleSigned: existsSync(join(goi, 'phat-hanh.json.sig')), extension: JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8')).version, rows };
writeFileSync(join(out, 'ket-qua.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(out, 'KET-QUA.md'), `# Kết quả trên ${report.os}\n\nBản ${report.build}, ${report.at}. Không đăng nhập, không gọi AI.\n\n| Phép thử | Client | Mức | Kết quả | Giây | Ghi chú |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.client} | ${r.level} | ${r.status} | ${r.seconds ?? ''} | ${(r.why ?? `${r.passed.length} bước`).split('\n')[0]} |`).join('\n')}\n`);
console.log(join(out, 'KET-QUA.md'));
process.exitCode = rows.some((r) => r.status === 'FAIL') ? 1 : 0;
