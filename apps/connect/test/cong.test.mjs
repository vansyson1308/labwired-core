// SPDX-License-Identifier: MIT
// Bộ đọc độc lập phải bắt được mọi kiểu bằng chứng hỏng. Kết quả ở đây là giả, dựng từ ca.json, và chỉ để thử chính bộ đọc.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { CASES, HUMAN, MAY_BLOCK, OVERALL, OWN, approved, judge, markdown, total } from '../cong/doc.mjs';

const hex = (c) => c.repeat(64);
const sha = (c) => c.repeat(40);
const cases = structuredClone(CASES);
const table = { build: '0.1.0-thu', platform: 'linux-x64', package: { sha256: hex('a'), bytes: 1 }, sources: { lab: sha('1'), cad: sha('2'), recipe: sha('3') }, signing: { state: 'UNSIGNED' }, payload: { sums: hex('b') }, extension: { sha256: hex('c'), bytes: 1 }, plugins: null, setup: null };
const base = mkdtempSync(join(tmpdir(), 'cong-'));
after(() => rmSync(base, { recursive: true, force: true }));
const put = (path, value) => writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value));
const good = join(base, 'tot');
mkdirSync(good);
for (const suite of ['v4', 'v5', 'v6']) {
  mkdirSync(join(good, suite));
  put(join(good, suite, 'summary.json'), { schema: suite === 'v6' ? 'hsa.cad-proof-summary/v6' : `hsa.cad-connect-review-summary/${suite}`, runner: cases[suite].runner, on: { platform: 'linux', wine: false }, package: { zipSha256: hex('a'), listSha256: hex('b'), lab: sha('1'), cad: sha('2') } });
  for (const [column, c] of Object.entries(cases[suite].columns)) {
    mkdirSync(join(good, suite, column));
    const list = [...c.required, ...(cases[suite].x08?.includes(column) ? ['X08'] : [])].map((id) => ({ id, status: 'PASS' }));
    put(join(good, suite, column, column === 'trang' ? 'drawing.json' : 'result.json'), { [column === 'trang' ? 'checks' : 'cases']: list, counts: { PASS: list.length } });
  }
}
for (const id of OWN.linux) {
  put(join(good, `${id}.json`), { schema: 'hardware-studio.gate-run', id, status: 'PASS', on: { platform: 'linux', kind: 'Linux CI' }, candidate: { package: hex('a'), table: hex('d') } });
  put(join(good, `${id}.txt`), 'đã chạy');
}
mkdirSync(join(good, 'tong-kiem'));
put(join(good, 'tong-kiem/tong-kiem.json'), { artifacts: { package: hex('a') }, rows: OVERALL.map((id) => ({ id: id.replace('*', 'chromium'), status: 'PASS' })) });
let n = 0;
/** Một bản sao của bộ kết quả tốt, sửa đúng một chỗ, rồi đọc. */
const after1 = (change = () => {}, more = {}) => {
  const kq = join(base, `ca-${n += 1}`);
  cpSync(good, kq, { recursive: true });
  const edit = (file, f) => { const at = join(kq, file); const v = JSON.parse(readFileSync(at, 'utf8')); f(v); put(at, v); };
  change({ kq, edit });
  return judge({ kq, table, tableSha: hex('d'), cases, approvals: { yes: [hex('e')], no: [], from: hex('f') }, ...more });
};
const fails = (r, word) => { assert.equal(r.status, 'FAIL', `đáng ra phải hỏng: ${word}`); assert.ok(r.errors.some((e) => word.test(e)), r.errors.slice(0, 5).join('\n')); assert.notEqual(r.levels.A_SELF_TESTED, 'PASS'); assert.equal(r.suites.v4.wrong.length && r.suites.v4.fixed, r.suites.v4.wrong.length ? undefined : 0); };
const drop = (x, id) => { x.cases = x.cases.filter((c) => c.id !== id); x.counts.PASS = x.cases.length; };

test('đủ: 408 cố định, X08 ở ba plugin, cộng 411; v5 theo bảng riêng; phiên thật vẫn NOT_RUN', () => {
  const r = after1();
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.status, r.suites.v4.fixed.of, r.suites.v4.fixed.PASS, r.suites.v4.x08.PASS, r.suites.v4.all.of, r.suites.v4.all.PASS], ['PASS', 408, 408, 3, 411, 411]);
  assert.deepEqual(Object.values(r.suites.v4.columns).map((c) => c.required.of), [63, 61, 62, 50, 46, 46, 4, 76]);
  assert.equal(r.suites.v5.fixed.of, Object.values(cases.v5.columns).reduce((s, c) => s + c.required.length, 0));
  assert.deepEqual(r.levels, { A_SELF_TESTED: 'PASS', B_PROBE_ON_A_CI: 'NOT_RUN', B_REVIEWED_REPORT: 'NOT_RUN', B_RERAN_SAME_BYTES: 'NOT_RUN' });
  assert.ok(r.human.length === Object.keys(HUMAN).length && r.human.every((x) => x.status === 'NOT_RUN'));
  assert.deepEqual([r.stage, r.trial, r.public], ['RC_INTERNAL', 'CLOSED', 'CLOSED']);
  assert.match(markdown(r), /408\/408, X08 3\/3, cộng 411\/411/);
});

test('phép thử của bên A bị chặn thì A không được ghi là đã tự kiểm; chỉ các dòng chờ người khác mới được chặn', () => {
  const block = (...ids) => after1(({ edit }) => { for (const id of ids) edit(`${id}.json`, (x) => { x.status = 'BLOCKED'; x.why = 'thiếu công cụ'; }); });
  for (const id of ['huy', 'launcher', 'plugin', 'nang-cap-04']) assert.deepEqual([block(id).status, block(id).levels.A_SELF_TESTED], ['OPEN', 'BLOCKED'], id);
  assert.deepEqual([block('phat-hanh').status, block('phat-hanh').levels.A_SELF_TESTED], ['OPEN', 'PASS']);
  const line = (id) => after1(({ edit }) => edit('tong-kiem/tong-kiem.json', (x) => { x.rows = [...x.rows.filter((r) => r.id !== id), { id, status: 'BLOCKED', why: 'chưa có' }]; }));
  for (const id of ['goi-ma-bam', 'a-bo-cai']) assert.equal(line(id).levels.A_SELF_TESTED, 'BLOCKED', id);
  for (const id of ['chu-ky', 'b-ma-bam', 'b-tien-ich-a01-a10']) assert.equal(line(id).levels.A_SELF_TESTED, 'PASS', id);
  assert.equal([...MAY_BLOCK].length, 5);
});

test('hỏng ở chỗ không bắt buộc vẫn là hỏng', () => {
  const [column] = Object.entries(cases.v4.columns).find(([, c]) => 'X10' in c.optional);
  const file = `v4/${column}/${column === 'trang' ? 'drawing' : 'result'}.json`;
  const id = 'X10';
  const with1 = (status) => after1(({ edit }) => edit(file, (x) => { (x.cases ?? x.checks).push({ id, status, why: 'thử' }); if (x.counts) x.counts[status] = (x.counts[status] ?? 0) + 1; }));
  assert.deepEqual([with1('NOT_RUN').errors, with1('NOT_RUN').status], [[], 'PASS']);
  fails(with1('FAIL'), new RegExp(`${id}: thử`));
  fails(after1(({ edit }) => edit('huy.json', (x) => { x.exitCode = 1; })), /ghi PASS nhưng lệnh thoát với mã 1/);
  fails(after1(({ edit }) => edit('tong-kiem/tong-kiem.json', (x) => { x.rows.push({ id: 'la', status: 'ERROR' }); })), /trạng thái lạ ERROR/);
});

test('ba gói của CONNECT-04, 124 + 112 + 172, không cộng thành 408', () => {
  const parts = [[124, 'a'], [112, 'b'], [172, 'c']].map(([passed, c]) => ({ passed, package: hex(c), platform: 'win32' }));
  assert.throws(() => total(parts), /3 gói khác nhau/);
  assert.equal(total(parts.map((p) => ({ ...p, package: hex('a') }))), 408);
  assert.throws(() => total(parts.map((p, k) => ({ ...p, package: hex('a'), platform: k ? 'linux' : 'win32' }))), /linux/);
  assert.throws(() => total([{ passed: 1, package: 'a1b2', platform: 'linux' }]), /gói khác nhau/); // mã rút gọn không dùng được
});

test('từng kiểu bằng chứng hỏng đều bị bắt', () => {
  const claude = 'v4/claude-plugin/result.json';
  fails(after1(({ edit }) => edit(claude, (x) => drop(x, 'X08'))), /thiếu ca X08/);
  fails(after1(({ edit }) => edit(claude, (x) => drop(x, 'A03-agent'))), /thiếu ca A03-agent/);
  fails(after1(({ edit }) => edit(claude, (x) => { x.cases.push(x.cases[0]); x.counts.PASS += 1; })), /H01 có hai lần/);
  fails(after1(({ edit }) => edit(claude, (x) => { x.cases[3].status = 'FAIL'; })), /tự đếm/);
  fails(after1(({ edit }) => edit(claude, (x) => { x.cases[3].status = 'skipped'; })), /trạng thái lạ/);
  fails(after1(({ edit }) => edit(claude, (x) => { x.cases.push({ id: 'Z99', status: 'PASS' }); x.counts.PASS += 1; })), /ca lạ Z99/);
  fails(after1(({ edit }) => edit(claude, (x) => { x.clientVerified = { status: 'PASS' }; })), /ứng dụng thật/);
  fails(after1(({ kq }) => put(join(kq, claude), '')), /tệp rỗng/);
  fails(after1(({ kq }) => put(join(kq, claude), '{"cases":[{"id":"H01"')), /chết giữa chừng/);
  fails(after1(({ kq }) => rmSync(join(kq, 'v5/codex/result.json'))), /chết giữa chừng/);
  fails(after1(({ kq }) => rmSync(join(kq, 'v4/summary.json'))), /summary\.json: thiếu tệp/);
  fails(after1(({ edit }) => edit('v5/summary.json', (x) => { x.stopped = { code: 'TIMEOUT' }; })), /dừng ngang/);
  fails(after1(({ edit }) => edit('v4/summary.json', (x) => { x.runner = hex('9'); })), /đã ghim/);
  fails(after1(({ edit }) => edit('v4/summary.json', (x) => { x.package.cad = sha('9'); })), /nguồn Lab hoặc CAD/);
  fails(after1(({ edit }) => edit('v4/summary.json', (x) => { x.package.zipSha256 = hex('9'); })), /ứng viên là/);
  fails(after1(({ edit }) => edit('v4/summary.json', (x) => { x.on.platform = 'win32'; })), /chạy trên win32/);
  fails(after1(({ kq }) => put(join(kq, 'huy.txt'), '  \n')), /nhật ký rỗng/);
  fails(after1(({ edit }) => edit('huy.json', (x) => { x.candidate.package = hex('9'); })), /huy: chạy trên gói/);
  fails(after1(({ edit }) => edit('huy.json', (x) => { x.candidate.table = hex('9'); })), /bảng thành phần khác/);
  fails(after1(({ kq }) => put(join(kq, 'huy.json'), '')), /huy\.json: tệp rỗng/);
  fails(after1(({ kq }) => mkdirSync(join(kq, 'v4/cot-moi'))), /cột lạ/);
  const tk = 'tong-kiem/tong-kiem.json';
  fails(after1(({ kq }) => rmSync(join(kq, tk))), /tổng kiểm: thiếu tệp/);
  fails(after1(({ edit }) => edit(tk, (x) => { x.artifacts.package = hex('9'); })), /tổng kiểm: chạy trên gói khác/);
  fails(after1(({ edit }) => edit(tk, (x) => { x.rows.push(x.rows[0]); })), /tổng kiểm: .* có hai lần/);
});

test('máy CI đặt tên tài khoản là runner: khóa bị che vẫn đọc được, nhưng mã phải đúng bản đã ghim', () => {
  const hide = (value) => after1(({ edit }) => edit('v5/summary.json', (x) => { const kept = x.runner; delete x.runner; x['<người dùng>'] = value ?? kept; }));
  assert.equal(hide().errors.length, 0);
  fails(hide(hex('9')), /đã ghim/);
  fails(hide('không phải mã'), /mã không rõ/);
  fails(after1(({ edit }) => edit('v5/summary.json', (x) => { x['<a>'] = x.runner; x['<b>'] = x.runner; delete x.runner; })), /mã không rõ/);
});

test('chưa chạy thì là còn mở, không phải đạt: thiếu trình duyệt, thiếu cột, thiếu một phép thử, bên CAD chưa duyệt', () => {
  const opens = (r, word) => { assert.equal(r.status, 'OPEN'); assert.ok(r.open.some((o) => word.test(`${o.status} ${o.id}`)), JSON.stringify(r.open)); };
  const noBrowser = after1(({ edit }) => edit('v5/codex/result.json', (x) => { const e = x.cases.find((c) => c.id === 'E12'); Object.assign(e, { status: 'NOT_RUN', why: 'không có trình duyệt' }); x.counts = { PASS: x.cases.length - 1, NOT_RUN: 1 }; }));
  opens(noBrowser, /NOT_RUN v5 codex E12/);
  assert.equal(noBrowser.levels.A_SELF_TESTED, 'NOT_RUN');
  const noColumn = after1(({ kq }) => rmSync(join(kq, 'v4/trang'), { recursive: true }));
  opens(noColumn, /v4 trang W01/);
  assert.deepEqual([noColumn.suites.v4.fixed.PASS, noColumn.suites.v4.fixed.of], [404, 408]);
  opens(after1(({ kq }) => rmSync(join(kq, 'huy.json'))), /NOT_RUN huy/);
  opens(after1(({ edit }) => edit('tong-kiem/tong-kiem.json', (x) => { x.rows = x.rows.filter((r) => r.id !== 'a-demo-chromium'); })), /NOT_RUN tong-kiem a-demo/);
  const alone = after1(() => {}, { approvals: null });
  opens(alone, /BLOCKED bon-thanh-phan/);
  assert.equal(after1(({ kq }) => rmSync(join(kq, 'v4'), { recursive: true })).open.filter((o) => o.id.startsWith('v4 ')).length, 411);
});

test('mức của bên CAD chỉ lên khi tệp của họ nói đúng mã gói này; đúng nguồn mà khác byte thì không', () => {
  const b = (sha256) => ({ packages: [{ sha256, reviewedReport: true, reranSameBytes: true }] });
  assert.equal(after1(() => {}, { bSays: b(hex('a')) }).levels.B_RERAN_SAME_BYTES, 'PASS');
  assert.equal(after1(() => {}, { bSays: b(hex('9')) }).levels.B_RERAN_SAME_BYTES, 'NOT_RUN');
  assert.equal(after1(() => {}, { ci: 'https://github.com/x/y/actions/runs/1' }).levels.B_PROBE_ON_A_CI, 'PASS');
});

test('A01–A10: đo đủ vẫn BLOCKED tới khi bên CAD xác nhận đúng gói; thiếu một đường nối thì không phải là đạt', () => {
  const says = { packages: [{ sha256: hex('a'), replacements: true }] };
  assert.ok(after1().replaced.length === 10 && after1().replaced.every((r) => r.status === 'BLOCKED'));
  assert.ok(after1(() => {}, { bSays: says }).replaced.every((r) => r.status === 'PASS'));
  const less = after1(({ edit }) => edit('v4/mcpb/result.json', (x) => { x.cases.find((c) => c.id === 'A03-agent').status = 'FAIL'; delete x.counts; }), { bSays: says });
  assert.deepEqual(less.replaced.filter((r) => r.status !== 'PASS').map((r) => [r.old, r.status, r.measured]), [['A03', 'FAIL', '11/12']]);
});

test('kết luận về bốn thành phần phải trùng mã trong danh mục', () => {
  const list = JSON.parse(readFileSync(new URL('../phat-hanh/can-duyet.json', import.meta.url), 'utf8'));
  const yes = { plugins: list.components.map((c) => ({ host: c.id, sha256: c.contentSha256, verdict: 'ACCEPTED' })) };
  assert.equal(approved(list, yes, null).yes.length, 4);
  assert.match(approved(list, { plugins: yes.plugins.slice(1) }, null).no[0], /chưa ghi gì/);
  assert.equal(approved(list, { plugins: yes.plugins.map((p, k) => (k ? p : { ...p, verdict: 'REJECTED' })) }, null).no.length, 1);
  assert.equal(approved(list, { plugins: yes.plugins.map((p, k) => (k ? p : { ...p, sha256: hex('9') })) }, null).no.length, 1);
});

test('ca.json đúng bằng bảng ở kho CAD, khi máy có clone', { skip: !process.env.CAD_CLONE && 'cần CAD_CLONE' }, () => {
  const raw = (rev, file) => spawnSync('git', ['-C', process.env.CAD_CLONE, 'show', `${rev}:${file}`], { maxBuffer: 1e8 }).stdout;
  const at = (rev, file) => JSON.parse(raw(rev, `apps/cad3d-mcp/${file}`));
  const verdict = raw(CASES.verdict.commit, CASES.verdict.path);
  assert.equal(createHash('sha256').update(verdict).digest('hex'), CASES.verdict.sha256);
  assert.deepEqual(approved(JSON.parse(readFileSync(new URL('../phat-hanh/can-duyet.json', import.meta.url), 'utf8')), JSON.parse(verdict), null).no, []);
  const swap = raw(CASES.replaces.from.commit, CASES.replaces.from.path);
  assert.equal(createHash('sha256').update(swap).digest('hex'), CASES.replaces.from.sha256);
  assert.deepEqual(Object.fromEntries(JSON.parse(swap).rows.map((r) => [r.from, r.to])), CASES.replaces.ids);
  const [four, five] = [at(CASES.v4.testSha, 'review4/profiles.json'), at(CASES.v5.testSha, 'review5/profiles.json')];
  for (const [k, c] of Object.entries(four.columns)) assert.deepEqual(CASES.v4.columns[k].required, c.required);
  assert.deepEqual([CASES.v4.columns.trang.required, CASES.v4.columns.v2.required, CASES.v4.runner], [four.page, four.v2.required, five.v4.runner]);
  for (const [k, c] of Object.entries(five.columns)) assert.deepEqual(CASES.v5.columns[k].required, c.required);
  const six = Object.fromEntries([...raw(CASES.v6.testSha, 'apps/cad3d-mcp/proof6/cases.mjs').toString().matchAll(/^ {2}\['(\w\d\d)', .*\[([^\]]*)\]\],$/gm)].map((m) => [m[1], m[2]]));
  assert.equal(Object.keys(six).length, 13);
  for (const [k, c] of Object.entries(CASES.v6.columns)) {
    const has = k === 'direct' ? [] : ['lab', 'page', ...(['codex', 'stdio'].includes(k) ? [] : ['mask'])];
    assert.deepEqual(c.required, Object.keys(six).filter((id) => (six[id].match(/\w+/g) ?? []).every((n) => has.includes(n))), k);
  }
});

test('bảng thành phần sai mã thì không đọc tiếp', () => {
  const file = join(base, 'bang.json');
  put(file, table);
  const run = (code) => spawnSync(process.execPath, [new URL('../cong/doc.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), '--kq', good, '--bang', file, '--bang-sha', code, '--ra', join(base, 'r.json')], { encoding: 'utf8' });
  assert.equal(run(hex('0')).status, 1);
  assert.equal(run('abc').status, 2);
  assert.notEqual(run(createHash('sha256').update(readFileSync(file)).digest('hex')).status, 2);
});

test('bộ đọc của bên CAD không nhận kết quả không có lượt CI, và không đọc báo cáo cũ', () => {
  const run = (...a) => spawnSync(process.execPath, [new URL('../cong/doc-b.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), '--kq', good, '--bang', 'x', '--bang-sha', hex('0'), '--kiem6', 'x', ...a], { encoding: 'utf8' });
  const url = 'https://github.com/a/b/actions/runs/1';
  assert.deepEqual([run('--ra', join(base, 'moi')).status, run('--ra', base, '--ci', url).status, run('--ra', join(base, 'moi'), '--ci', 'tại máy').status], [2, 2, 2]);
});
