// SPDX-License-Identifier: MIT
// Làm hỏng có chủ ý trên bản sao của kết quả thật, rồi đòi bộ đọc bắt được từng cái:
//   node thu-hong.mjs --kq THƯ_MỤC --bang thanh-phan.json --bang-sha HEX64 --tu THƯ_MỤC_GÓI --ra thu-hong.json
// Kết quả thật không bị sửa. Ba ca cuối chạy chay.mjs thật: đổi một byte của gói, chết giữa chừng, và không ghi ra dòng nào.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { judge, total } from './doc.mjs';

const text = { type: 'string' };
const { values: v } = parseArgs({ options: { kq: text, bang: text, 'bang-sha': text, tu: text, ra: text } });
const table = JSON.parse(readFileSync(resolve(v.bang), 'utf8'));
const base = mkdtempSync(join(tmpdir(), 'h-'));
const hex = (c) => c.repeat(64);
const rows = [];
const check = (id, what, f) => { let why = null; try { f(); } catch (e) { why = e.message.split('\n')[0]; } rows.push({ id, what, status: why ? 'FAIL' : 'PASS', ...(why && { why }) }); console.log(`${why ? 'FAIL' : 'PASS'}  ${id}: ${what}${why ? `. ${why}` : ''}`); };
/** Bộ đọc phải nêu một lỗi MỚI, đúng chỗ, so với bản chưa bị sửa. */
const real = judge({ kq: resolve(v.kq), table, tableSha: v['bang-sha'] });
const caught = (word, change) => {
  const kq = join(base, `b${rows.length}`);
  cpSync(resolve(v.kq), kq, { recursive: true });
  const edit = (file, f) => { const at = join(kq, file); const o = JSON.parse(readFileSync(at, 'utf8')); f(o); writeFileSync(at, JSON.stringify(o)); };
  change({ kq, edit });
  const r = judge({ kq, table, tableSha: v['bang-sha'] });
  const fresh = [...r.errors, ...r.open.map((o) => `${o.status} ${o.id}`)].filter((x) => !real.errors.includes(x) && !real.open.some((o) => `${o.status} ${o.id}` === x));
  assert.ok(fresh.some((x) => word.test(x)), `bộ đọc không nêu ${word}; lỗi mới: ${fresh.slice(0, 3).join(' / ') || 'không có'}`);
  assert.notEqual(r.status, 'PASS');
  rmSync(kq, { recursive: true, force: true });
};
const plugin = 'v4/claude-plugin/result.json';
const recount = (x) => { x.counts = {}; for (const c of x.cases) x.counts[c.status] = (x.counts[c.status] ?? 0) + 1; };
check('thieu-x08', 'bỏ ca X08 của một plugin', () => caught(/thiếu ca X08/, ({ edit }) => edit(plugin, (x) => { x.cases = x.cases.filter((c) => c.id !== 'X08'); recount(x); })));
check('trung-id', 'một ca có hai lần', () => caught(/có hai lần/, ({ edit }) => edit(plugin, (x) => { x.cases.push(x.cases[0]); recount(x); })));
check('log-rong', 'nhật ký rỗng', () => caught(/nhật ký rỗng/, ({ kq }) => writeFileSync(join(kq, 'huy.txt'), '')));
check('ket-qua-rong', 'result.json rỗng', () => caught(/tệp rỗng/, ({ kq }) => writeFileSync(join(kq, plugin), '')));
check('sai-pin', 'bộ kiểm v5 không phải bản đã ghim', () => caught(/đã ghim/, ({ edit }) => edit('v5/summary.json', (x) => { x.runner = hex('0'); })));
check('goi-khac', 'lượt v4 của một gói khác', () => caught(/ứng viên là/, ({ edit }) => edit('v4/summary.json', (x) => { x.package.zipSha256 = hex('0'); })));
check('thieu-trinh-duyet', 'ca cần trình duyệt chuyển thành NOT_RUN', () => caught(/NOT_RUN v5 \S+ E12/, ({ edit }) => edit('v5/codex/result.json', (x) => { Object.assign(x.cases.find((c) => c.id === 'E12'), { status: 'NOT_RUN', why: 'không có trình duyệt' }); recount(x); })));
check('tron-ba-goi', '124 + 112 + 172 của ba mã gói', () => assert.throws(() => total([[124, 'a'], [112, 'b'], [172, 'c']].map(([passed, c]) => ({ passed, package: hex(c), platform: 'win32' }))), /3 gói khác nhau/));

const chay = (id, from, command, limit = '20') => spawnSync(process.execPath, [join(import.meta.dirname, 'chay.mjs'), '--id', id, '--bang', resolve(v.bang), '--bang-sha', v['bang-sha'], '--tu', from, '--kq', join(base, 'kq'), '--han', limit, '--', ...command], { encoding: 'utf8' });
const wrote = (id) => JSON.parse(readFileSync(join(base, 'kq', `${id}.json`), 'utf8'));
check('chet-giua-chung', 'phép thử không bao giờ xong thì bị ngắt và ghi FAIL', () => { chay('treo', resolve(v.tu), ['node', '-e', 'console.log("bắt đầu"); setInterval(() => {}, 1000)'], '3'); const r = wrote('treo'); assert.equal(r.status, 'FAIL'); assert.match(r.why, /Quá 3 giây/); });
check('im-lang', 'mã 0 mà không ghi dòng nào thì là FAIL', () => { chay('im', resolve(v.tu), ['node', '-e', '']); assert.match(wrote('im').why, /Không ghi ra dòng nào/); });
check('con-sot', 'chương trình phép thử để lại thì bị dừng trước phép sau, và được đếm', () => {
  const leave = 'const c = require("node:child_process").spawn(process.argv[1], ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" }); c.unref(); console.log(`bỏ lại ${c.pid}`); setTimeout(() => process.exit(0), 500)';
  chay('sot', resolve(v.tu), ['node', '-e', leave, '{node}']);
  const r = wrote('sot');
  assert.deepEqual([r.status, r.swept], ['PASS', 1]); // chay.mjs tự ghi FAIL khi còn sót lại một cái
});
check('doi-byte', 'đổi một byte giữa gói thì không chạy gì', () => {
  const at = join(base, 'goi');
  mkdirSync(at);
  for (const f of readdirSync(resolve(v.tu), { withFileTypes: true })) if (f.isFile()) copyFileSync(join(resolve(v.tu), f.name), join(at, f.name));
  const zip = join(at, readdirSync(at).find((f) => /-x64\.zip$/.test(f)));
  const bytes = readFileSync(zip);
  bytes[bytes.length >> 1] ^= 1;
  writeFileSync(zip, bytes);
  chay('byte', at, ['node', '-e', `require('node:fs').writeFileSync(${JSON.stringify(join(base, 'da-chay'))}, '')`]);
  assert.match(wrote('byte').why, /Trước khi chạy, tệp đã khác bảng/);
  assert.ok(!existsSync(join(base, 'da-chay')), 'lệnh vẫn được chạy');
});
rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
const status = rows.every((r) => r.status === 'PASS') ? 'PASS' : 'FAIL';
writeFileSync(resolve(v.ra), `${JSON.stringify({ schema: 'hardware-studio.gate-negative', version: 1, at: new Date().toISOString(), on: process.platform, status, rows }, null, 2)}\n`);
process.exitCode = status === 'PASS' ? 0 : 1;
