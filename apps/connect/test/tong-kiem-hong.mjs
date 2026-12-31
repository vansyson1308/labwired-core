// SPDX-License-Identifier: MIT
// Tổng kiểm phải nói thật khi đầu vào sai. Chạy chính lệnh tổng kiểm với một gói thật và những thứ hỏng cố ý:
//
//   node tong-kiem-hong.mjs GÓI.zip TIỆN_ÍCH.mcpb THƯ_MỤC_RA_MỚI
//
// ZIP “của CAD” ở đây là đồ giả có nhãn, chỉ để xem một kết quả rỗng có lọt thành PASS không.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { zipFolder } from '../installer/zip.mjs';

const [goi, ext, out] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(out);
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const wrong = '0'.repeat(64);

/** ZIP giả: phép kiểm thoát mã 0 mà không chạy ca nào, hoặc bỏ mất vài ca A. */
function fake(name, result) {
  const at = join(out, name, 'connect-handoff/v2');
  mkdirSync(join(at, 'verify/connect'), { recursive: true });
  writeFileSync(join(at, 'cad-contract.json'), JSON.stringify({ contractVersion: 2, sourceSha: wrong.slice(0, 40), note: 'FIXTURE của phía Lab, không phải gói của agent CAD' }));
  writeFileSync(join(at, 'verify/connect/adapter-from-package.mjs'), 'import{writeFileSync}from"node:fs";const a=process.argv;writeFileSync(a[a.indexOf("--out")+1],JSON.stringify({command:process.execPath,args:[a[a.indexOf("--extension")+1]+"/apps/connect/mcpb/index.mjs"]}))');
  writeFileSync(join(at, 'verify/connect/verify.mjs'), `import{mkdirSync,writeFileSync}from"node:fs";const a=process.argv,o=a[a.indexOf("--out")+1];mkdirSync(o,{recursive:true});writeFileSync(o+"/result.json",${JSON.stringify(JSON.stringify(result))})`);
  zipFolder(join(out, name), join(out, `${name}.zip`), {});
  return join(out, `${name}.zip`);
}
const pass = (id) => ({ id, status: 'PASS', required: true });
const none = fake('rong', { exitCode: 0, adapter: 'PASS', profile: 'package', counts: { PASS: 0 }, required: { of: 0, passed: 0 }, crossCheck: { state: 'CROSS_CHECKED' }, cases: [] });
const nine = fake('thieu-a10', { exitCode: 0, adapter: 'PASS', profile: 'package', counts: { PASS: 9 }, required: { of: 9, passed: 9 }, crossCheck: { state: 'CROSS_CHECKED' }, cases: Array.from({ length: 9 }, (_, i) => pass(`A0${i + 1}`)) });

const run = (name, given) => new Promise((done) => {
  const to = join(out, `ra-${name}`);
  const child = spawn(process.execPath, [join(import.meta.dirname, '../tong-kiem/tong-kiem.mjs'), '--goi', goi, '--goi-sha', sha(goi), '--tien-ich', ext, '--out', to, '--bo-qua-a', ...given], { stdio: 'ignore' });
  child.on('close', (code) => { const r = JSON.parse(readFileSync(join(to, 'tong-kiem.json'), 'utf8')); done({ code, cross: r.cross.status, of: Object.fromEntries(r.rows.map((x) => [x.id, x])) }); });
});
const [a, b, c, d, e] = await Promise.all([
  run('goi-sai-ma', ['--goi-sha', wrong, '--b', none, '--b-sha', sha(none)]),
  run('b-sai-ma', ['--b', none, '--b-sha', wrong]),
  run('tien-ich-sai-ma', ['--tien-ich-sha', wrong, '--b', none, '--b-sha', sha(none)]),
  run('b-rong', ['--b', none, '--b-sha', sha(none)]),
  run('b-thieu-a10', ['--b', nine, '--b-sha', sha(nine)]),
]);
const step = (text) => console.log(`ĐẠT  ${text}`);
for (const x of [a, b, c, d, e]) { assert.equal(x.code, 1); assert.notEqual(x.cross, 'CROSS_CHECKED'); }
assert.deepEqual(['goi-ma-bam', 'goi-doc-lap', 'b-ma-bam', 'b-probe'].map((k) => a.of[k].status), ['FAIL', 'BLOCKED', 'PASS', 'BLOCKED']);
step('Gói sai mã: không mở gói, ZIP của CAD vẫn được kiểm, ca phụ thuộc ghi BLOCKED kèm lý do');
assert.deepEqual(['goi-doc-lap', 'quyen-phan-phoi', 'b-ma-bam', 'b-probe', 'b-tien-ich-a01-a10'].map((k) => b.of[k].status), ['PASS', 'PASS', 'FAIL', 'BLOCKED', 'BLOCKED']);
step('ZIP của CAD sai mã: phần của Lab vẫn chạy, không chạy gì trong ZIP đó');
assert.deepEqual(['goi-doc-lap', 'tien-ich-mo', 'b-chuan-bi-adapter', 'b-tien-ich-a01-a10'].map((k) => c.of[k].status), ['PASS', 'FAIL', 'BLOCKED', 'BLOCKED']);
step('Tiện ích sai mã: không có ca nào qua tiện ích được chạy');
assert.deepEqual(['b-chuan-bi-adapter', 'b-probe', 'b-tien-ich-a01-a10'].map((k) => d.of[k].status), ['PASS', 'FAIL', 'FAIL']);
step('Kết quả rỗng với mã thoát 0 và chữ CROSS_CHECKED: ghi FAIL');
assert.equal(e.of['b-tien-ich-a01-a10'].status, 'FAIL');
assert.match(e.of['b-tien-ich-a01-a10'].why, /MISSING A10/);
step('Thiếu một ca A: ghi FAIL và nêu đúng ca thiếu');
for (const x of Object.values(d.of)) if (x.status === 'PASS') assert.ok(x.what || x.passed?.length, `${x.id} đạt mà không nói đã thấy gì`);
step('Mọi ca đạt đều nêu điều đã thấy');
