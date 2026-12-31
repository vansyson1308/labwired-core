// SPDX-License-Identifier: MIT
// Phần máy tự làm được của buổi kiểm, gọi từ Bat-dau.cmd bằng node.exe của chính gói:
//
//   node bat-dau.mjs --vao THƯ_MỤC_ĐẦU_VÀO [--ra THƯ_MỤC_NHẬN_KẾT_QUẢ] [--cai-exe]
//
// Chạy tổng kiểm trong một hồ sơ tạm, rồi xuất đúng một ZIP kết quả đã lọc ra Desktop hoặc thư mục được chọn. Không đăng
// nhập, không gọi AI, không gửi gì đi. --cai-exe chạy thêm phép cài tệp .exe; nó chạm vào Path, Start Menu và mục
// Settings, Apps của tài khoản thật rồi trả lại, nên chỉ chạy khi người kiểm đồng ý.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, hostname, tmpdir, userInfo } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { zipFolder } from '../installer/zip.mjs';

const windows = process.platform === 'win32';
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

/** Tệp đầu vào và mã phải có, theo SHA256SUMS.txt cạnh chúng. Mỗi loại đúng một tệp; thiếu loại bắt buộc thì dừng. */
export function inputs(folder) {
  const sums = new Map(readFileSync(join(folder, 'SHA256SUMS.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { const m = /^([0-9a-f]{64}) [ *](.+)$/i.exec(l); if (!m) throw new Error(`Dòng không đọc được trong SHA256SUMS.txt: ${l}`); return [m[2], m[1].toLowerCase()]; }));
  const one = (what, test, needed) => {
    const found = readdirSync(folder).filter((f) => test.test(f));
    if (found.length > 1) throw new Error(`Có ${found.length} tệp ${what}. Chỉ để lại một.`);
    if (!found.length) { if (needed) throw new Error(`Thiếu ${what} trong thư mục đầu vào`); return null; }
    if (!sums.has(found[0])) throw new Error(`SHA256SUMS.txt không nói gì về ${found[0]}`);
    const path = join(folder, found[0]);
    if (sha(path) !== sums.get(found[0])) throw new Error(`${found[0]} sai mã SHA-256. Không mở tệp này.`);
    return { path, sha256: sums.get(found[0]) };
  };
  return {
    goi: one('gói ZIP', windows ? /-win32-x64\.zip$/ : /-linux-x64\.zip$/, true), ext: one('tiện ích .mcpb', /\.mcpb$/, true),
    b: one('ZIP của agent CAD', /^connect-handoff.*\.zip$/, false), exe: one('tệp cài .exe', /^Hardware-AI-Studio-Setup-.*\.exe$/, false),
  };
}

/** Desktop thật của tài khoản, kể cả khi OneDrive đã chuyển nó đi. */
export function desktop() {
  if (!windows) return join(homedir(), 'Desktop');
  const said = spawnSync(join(process.env.SystemRoot, 'System32/reg.exe'), ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Desktop'], { encoding: 'utf8', windowsHide: true }).stdout ?? '';
  const path = /REG_\w+\s+(.+)/.exec(said)?.[1].trim().replace(/%([^%]+)%/g, (all, n) => process.env[n] ?? all);
  return path && existsSync(path) ? path : join(homedir(), 'Desktop');
}

const KEEP = [['tong-kiem.json'], ['TONG-KIEM.md'], ['chu-ky.json'], ['QUYEN-PHAN-PHOI.md'], ['b-result.json'], ['b-hop-dong.txt'], ['b-probe.txt'], ['b-chuan-bi-adapter.txt']];
const word = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Bỏ mọi thứ còn chỉ ra người hay máy khỏi một đoạn chữ. */
export function mask(said, { user = userInfo().username, host = hostname(), home = homedir() } = {}) {
  // Windows không phân biệt hoa thường, và tên thư mục nhà có thể có dấu cách: "C:\Users\Trần Thị B\…".
  let text = [home, home.replaceAll('\\', '/'), home.replaceAll('\\', '\\\\')].reduce((t, a) => t.replace(new RegExp(`${word(a)}(?![\\p{L}\\p{N}_-])`, 'giu'), '<nhà>'), said);
  text = text.replace(/([a-z]:(?:\\\\|\\|\/)Users(?:\\\\|\\|\/))(?:[^\\/"<>|:*?\r\n]+(?=[\\/])|[^\\/\s"<>|]+)/gi, '$1<người dùng>').replace(/(\/(?:home|Users)\/)(?:[^/"<>|:\r\n]+(?=\/)|[^/\s"<>]+)/g, '$1<người dùng>');
  text = text.replace(/[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'().]+/g, '<email>');
  for (const [name, put] of [[user, '<người dùng>'], [host, '<máy>']]) if (name) text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}_-])${word(name)}(?![\\p{L}\\p{N}_-])`, name.length > 2 ? 'giu' : 'gu'), put); // tên một, hai chữ dễ trùng một từ thường, nên chỉ che khi đúng cả hoa thường
  return text;
}
/** Chép đúng các tệp chữ được phép, đã qua `mask`. Trả lại tên các tệp đã lấy. */
export function collect(from, to, who) {
  mkdirSync(join(to, 'a'), { recursive: true });
  const files = [...KEEP.map(([f]) => f).filter((f) => existsSync(join(from, f))), ...(existsSync(join(from, 'a')) ? readdirSync(join(from, 'a')).filter((f) => /\.(txt|json|md)$/.test(f)).map((f) => join('a', f)) : []), ...(existsSync(join(from, 'cai-exe.txt')) ? ['cai-exe.txt'] : [])];
  for (const f of files) writeFileSync(join(to, f), mask(readFileSync(join(from, f), 'utf8'), who));
  return files;
}

async function main() {
  const { values: v } = parseArgs({ options: { vao: { type: 'string' }, ra: { type: 'string' }, 'cai-exe': { type: 'boolean' } } });
  const has = inputs(resolve(v.vao));
  const to = resolve(v.ra ?? desktop());
  if (!existsSync(to)) throw new Error(`Không có thư mục ${to}. Chọn chỗ khác: Bat-dau.cmd THƯ_MỤC`);
  // Đường dẫn làm việc ngắn: gói có tệp lồng sâu, còn Windows vẫn giới hạn 260 ký tự ở nhiều nơi.
  const work = mkdtempSync(join(tmpdir(), 'hs-'));
  const at = join(work, 'kq');
  const say = (args, file) => new Promise((done) => { const child = spawn(process.execPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; process.stdout.write(t); }); child.on('close', (code) => { if (file) writeFileSync(file, said); done(code); }); });
  console.log('Đang kiểm. Thường mất 10 đến 20 phút, không cần làm gì thêm. Đừng mở Studio trong lúc này.\n');
  let code = await say([join(import.meta.dirname, '../tong-kiem/tong-kiem.mjs'), '--goi', has.goi.path, '--goi-sha', has.goi.sha256, '--tien-ich', has.ext.path, '--tien-ich-sha', has.ext.sha256, '--out', at, ...(has.b ? ['--b', has.b.path, '--b-sha', has.b.sha256] : [])]);
  let exe = { status: 'NOT_RUN', why: has.exe ? 'Người kiểm chưa đồng ý cài thử tệp .exe' : 'Không có tệp .exe trong thư mục đầu vào' };
  if (has.exe && v['cai-exe']) {
    const c = await say([join(import.meta.dirname, '../test/e2e-exe.mjs'), has.exe.path, join(work, 'exe')], join(at, 'cai-exe.txt'));
    exe = { status: c === 0 ? 'PASS' : c === 3 ? 'BLOCKED' : 'FAIL', sha256: has.exe.sha256 };
    if (exe.status === 'FAIL') code = 1;
  }
  const report = existsSync(join(at, 'tong-kiem.json')) ? JSON.parse(readFileSync(join(at, 'tong-kiem.json'), 'utf8')) : null;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const name = `Ket-qua-Hardware-AI-Studio-${stamp}`;
  const kept = join(work, name);
  const files = collect(at, kept);
  copyFileSync(join(import.meta.dirname, 'The-thu-tay.md'), join(kept, 'The-thu-tay.md'));
  writeFileSync(join(kept, 'tom-tat.json'), `${JSON.stringify({ schema: 'hardware-studio.qa-session', version: 1, at: new Date().toISOString(), status: report?.status ?? 'FAIL', exitCode: code, on: report?.on ?? null, build: report?.build?.id ?? null, artifacts: Object.fromEntries(Object.entries(has).filter(([, x]) => x).map(([k, x]) => [k, { name: basename(x.path), sha256: x.sha256 }])), crossCheck: report?.cross ?? null, setupExe: exe, clientVerified: 'NOT_RUN: phần người làm, theo The-thu-tay.md', files }, null, 2)}\n`);
  const zip = join(to, `${name}.zip`);
  await zipFolder(kept, zip, { under: name });
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  const word = { PASS: 'Mọi phần máy tự kiểm đều đạt.', BLOCKED: 'Không ca nào hỏng, nhưng còn phần thiếu. Lý do nằm trong TONG-KIEM.md.', FAIL: 'Có ca HỎNG. Gửi lại nguyên tệp kết quả.' }[report?.status ?? 'FAIL'];
  console.log(`\n${word}\nTệp .exe: ${exe.status}${exe.why ? `. ${exe.why}` : ''}\n\nKết quả đã lọc: ${zip}\nMở ra xem trước rồi mới gửi. Chưa có gì được gửi đi.\n\nViệc tiếp theo cần người: đăng nhập trợ lý, bấm gửi, bấm cho phép. Làm theo The-thu-tay.md.`);
  process.exitCode = code;
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await main().catch((error) => { console.error(`\nDỪNG: ${error.message}`); process.exitCode = 2; });
