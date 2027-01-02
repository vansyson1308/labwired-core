// SPDX-License-Identifier: MIT
// Đưa kết quả thô của v4, v5, v6 cho bộ đọc độc lập của bên CAD (proof6/report.mjs, ở commit đã ghim):
//
//   node doc-b.mjs --kq THƯ_MỤC --bang thanh-phan.json --bang-sha SHA --kiem6 CHECKOUT_CAD --ra THƯ_MỤC_MỚI --ci URL
//
// Bộ đọc là mã của họ, không dùng lại dòng nào của doc.mjs. Người chạy vẫn là CI của bên này, nên kết quả không thay cho việc
// bên CAD tự đọc báo cáo, và không phải B_RERAN_SAME_BYTES. Mã thoát của họ được giữ nguyên: 0 đủ, 1 hỏng, 3 còn ca mở.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const text = { type: 'string' };
const { values: v } = parseArgs({ options: { kq: text, bang: text, 'bang-sha': text, kiem6: text, ra: text, ci: text } });
// Bộ đọc của họ không có tên cho lượt chạy tại máy của bên này; gọi nó là A_CI thì sai nguồn.
if (!/^https:\/\/github\.com\/.+\/actions\/runs\/\d+$/.test(v.ci ?? '')) { console.error('Cần --ci là địa chỉ của lượt CI đã sinh ra kết quả này'); process.exit(2); }
if (existsSync(resolve(v.ra))) { console.error('--ra phải là thư mục chưa có, để không đọc nhầm báo cáo cũ'); process.exit(2); }
const raw = readFileSync(resolve(v.bang));
if (createHash('sha256').update(raw).digest('hex') !== v['bang-sha']) { console.error('Bảng thành phần không đúng mã đã báo'); process.exit(1); }
const table = JSON.parse(raw);
const out = resolve(v.ra);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'expect.json'), `${JSON.stringify({ platform: table.platform.replace(/-x64$/, ''), package: table.package.sha256, lab: table.sources.lab, cad: table.sources.cad, builtBy: 'A', ranBy: 'A_CI', ci: v.ci, suites: ['v4', 'v5', 'v6'] }, null, 2)}\n`);
const r = spawnSync(process.execPath, [join(resolve(v.kiem6), 'apps/cad3d-mcp/proof6/report.mjs'), '--expect', join(out, 'expect.json'), ...['v4', 'v5', 'v6'].flatMap((s) => ['--run', join(resolve(v.kq), s)]), '--out', join(out, 'report-b.json'), '--table', join(out, 'BAO-CAO-B.md')], { encoding: 'utf8', maxBuffer: 1e8 });
process.stdout.write(`${r.stdout}${r.stderr}`);
console.log('Đây là chương trình của bên CAD do bên này chạy. Dòng B_REVIEWED_REPORT ở trên chỉ tính khi chính họ ghi vào repo của họ.');
process.exitCode = r.status ?? 1;
