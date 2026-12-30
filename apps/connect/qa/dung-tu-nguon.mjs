// SPDX-License-Identifier: MIT
// Dựng gói cài, tiện ích và tệp .exe nội bộ ngay trên máy kiểm Windows, từ đúng commit đã ghim, rồi xếp chúng vào "dau-vao":
//
//   node dung-tu-nguon.mjs --ra THƯ_MỤC_BỘ_KIỂM [--cho-dung THƯ_MỤC_NGẮN]
//
// Chỉ dành cho người dựng bản nội bộ khi chưa có gói ký chung để gửi. Người thử bình thường không chạy tệp này.
// Tải Rust, MinGW, Node và NSIS từ nơi phát hành chính thức, so SHA-256 đã ghim; mọi thứ nằm trong --cho-dung, không cài vào máy.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: v } = parseArgs({ options: { ra: { type: 'string' }, 'cho-dung': { type: 'string' } } });
if (!v.ra) throw new Error('Thiếu --ra');
const HERE = import.meta.dirname;
const home = resolve(v['cho-dung'] ?? join(process.env.SystemDrive ? `${process.env.SystemDrive}\\` : '/var/tmp', 'hs-dung'));
const into = join(resolve(v.ra), 'dau-vao');
mkdirSync(into, { recursive: true });
if (readdirSync(into).some((f) => /-x64\.zip$|\.exe$|\.mcpb$/.test(f))) throw new Error(`${into} đã có gói. Chọn chỗ khác hoặc tự dọn trước.`);
const git = (...a) => execFileSync('git', ['-C', HERE, ...a], { encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) throw new Error('Cây mã có thay đổi chưa commit. Lấy lại đúng nguồn rồi dựng.');
const run = (file, ...a) => execFileSync(process.execPath, [join(HERE, '..', file), ...a], { stdio: 'inherit' });
const ra = join(home, 'ra');
rmSync(ra, { recursive: true, force: true });
run('installer/dung.mjs', '--out', ra, '--cho-dung', join(home, 'd'));
const built = JSON.parse(readFileSync(join(ra, 'da-dung.json'), 'utf8'));
if (process.platform === 'win32') run('exe/dung-exe.mjs', '--goi', join(ra, built.installer.name.replace(/\.zip$/, '')), '--out', ra, '--cho-dung', join(home, 'd'));
const files = readdirSync(ra).filter((f) => /-x64\.zip$|\.mcpb$|^Hardware-AI-Studio-Setup-.*\.exe$/.test(f));
for (const f of files) copyFileSync(join(ra, f), join(into, f));
for (const f of ['da-dung.json', 'bo-cai-exe.json']) if (existsSync(join(ra, f))) copyFileSync(join(ra, f), join(into, f));
const partner = readdirSync(into).filter((f) => /^connect-handoff.*\.zip$/.test(f));
writeFileSync(join(into, 'SHA256SUMS.txt'), [...files, ...partner].map((f) => `${createHash('sha256').update(readFileSync(join(into, f))).digest('hex')}  ${f}\n`).join(''));
console.log(`\nĐã dựng ${built.build} từ ${git('rev-parse', 'HEAD')}. Giờ bấm đúp Bat-dau.cmd.`);
