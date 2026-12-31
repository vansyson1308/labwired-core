// SPDX-License-Identifier: MIT
// Đường dựng 1 trong 2: bản kiểm thử nội bộ, luôn CHƯA KÝ và luôn nói như vậy trong tên tệp cài, trong bảng và trong ban.json.
//
//   node ban-qa.mjs --out THƯ_MỤC_MỚI [--cho-dung THƯ_MỤC] [--cad-tu CLONE_CAD3D]
//
// Dựng đúng một lần. Không nhận cấu hình ký: bản có chữ ký đi đường ban-phat-hanh.mjs. Không tải lên đâu.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const s = { type: 'string' };
const { values: v } = parseArgs({ options: { out: s, 'cho-dung': s, 'cad-tu': s } });
if (!v.out) throw new Error('Thiếu --out');
const out = resolve(v.out);
const run = (file, ...a) => execFileSync(process.execPath, [join(import.meta.dirname, '..', file), ...a], { stdio: 'inherit' });
const home = ['--cho-dung', resolve(v['cho-dung'] ?? `${out}-cho-dung`)]; // ngoài chỗ ra, để chỗ ra chỉ có bản vừa dựng

run('installer/dung.mjs', '--out', out, ...home, ...(v['cad-tu'] ? ['--cad-tu', resolve(v['cad-tu'])] : []));
const built = JSON.parse(readFileSync(join(out, 'da-dung.json'), 'utf8'));
if (built.channel !== 'internal-qa') throw new Error(`release.json đang để kênh ${built.channel}. Đường này chỉ ra bản internal-qa.`);
if (process.platform === 'win32') run('exe/dung-exe.mjs', '--goi', join(out, built.installer.name.replace(/\.zip$/, '')), '--out', out, ...home);
run('plugins/dung.mjs', '--out', join(out, 'plugin'));
const exe = readdirSync(out).find((f) => /^Hardware-AI-Studio-Setup-.*\.exe$/.test(f)) ?? null;
if (exe && !exe.includes('UNSIGNED')) throw new Error(`${exe} không ghi UNSIGNED trong tên`);
run('phat-hanh/thanh-phan.mjs', 'ghi', '--tu', out, '--ra', join(out, 'thanh-phan.json'), '--plugin', join(out, 'plugin'), ...(exe ? ['--exe', join(out, exe)] : []));
const table = readFileSync(join(out, 'thanh-phan.json'));
if (JSON.parse(table).signing.state !== 'UNSIGNED') throw new Error('Bảng thành phần không ghi UNSIGNED');
const said = { schema: 'hardware-studio.lane', version: 1, lane: 'qa', signing: 'UNSIGNED', distribute: false, build: built.build, table: createHash('sha256').update(table).digest('hex'), note: 'Chỉ cho người được chủ dự án mời thử. Không đưa ra ngoài, không đăng tải.' };
if (existsSync(join(out, 'ban.json'))) throw new Error('ban.json đã có');
writeFileSync(join(out, 'ban.json'), `${JSON.stringify(said, null, 2)}\n`);
console.log(JSON.stringify(said));
