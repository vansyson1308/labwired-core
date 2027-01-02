// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HOSTS, PROMPT, STEPS, compare, judge, promptFor, report, seeMachine, signature } from '../qa/buoi-thu.mjs';
import { mask } from '../qa/bat-dau.mjs';

const ELF = 'e'.repeat(64);
const trace = { id: 't-1', sha256: 'a', samples: [80, 51, 20, 51, 80], outputs: [0, 0, 1, 1, 0], onBelow: 40, offAtOrAbove: 60, source: 'labwired-wasm', elfSha256: ELF };
const old = { project: 'd-0', kind: 'lightdock', version: 3, contentHash: 'x', width: 90, exports: 1, by: [], traces: [] };
const mine = { project: 'd-1', kind: 'lightdock', version: 1, contentHash: 'y', width: 80, exports: 0, by: ['mcp:claude-code'], traces: [trace] };
const at = (run, ...projects) => ({ run, appRun: run, storeId: 's', projects });
const good = () => JSON.parse(JSON.stringify({ before: at('r1', old), after: at('r1', old, mine), again: at('r2', old, mine), elves: [ELF] })); // mỗi lần đọc một bản riêng, không dùng chung đối tượng
const failed = (x) => compare(x).rows.filter((r) => !r.ok).map((r) => r.id);
const yes = Object.fromEntries(STEPS.map(([k]) => [k, 'd']));
const said = (over = {}) => judge({ rows: compare(good()).rows, answers: yes, host: 'codex', real: true, person: true, platform: 'win32', ...over }).status;

test('ba lần đọc khớp nhau thì mọi ý đạt', () => { assert.deepEqual(failed(good()), []); });

test('mỗi chỗ lệch làm hỏng đúng ý của nó', () => {
  const cases = [
    ['cung-phien', (x) => { x.after.appRun = 'khác'; }], ['cung-phien', (x) => { x.again.storeId = 'kho khác'; }],
    ['nhap-moi', (x) => { x.after.projects[1].by = ['mcp:phep-do-chi-doc']; }],
    ['khong-dung-cu', (x) => { x.after.projects[0].contentHash = 'đã sửa'; }], ['khong-dung-cu', (x) => { x.after.projects.shift(); }],
    ['firmware', (x) => { x.after.projects[1].traces[0].source = 'manual'; }], ['firmware', (x) => { x.elves = []; }],
    ['giu-80', (x) => { x.after.projects[1].width = 70; }], ['giu-80', (x) => { x.after.projects[1].exports = 1; }],
    ['mo-lai', (x) => { x.again.run = 'r1'; x.again.appRun = 'r1'; }], ['mo-lai', (x) => { x.again.projects[1].contentHash = 'z'; }], ['mo-lai', (x) => { x.again.projects.pop(); }],
  ];
  for (const [id, spoil] of cases) { const x = good(); spoil(x); assert.deepEqual(failed(x).filter((f) => f === id), [id], id); }
  const none = good(); none.after.projects.pop();
  assert.deepEqual(failed(none), ['nhap-moi', 'firmware', 'giu-80', 'mo-lai']);
});

test('CLIENT_VERIFIED cần người thật, Windows, trợ lý thật và đủ bước', () => {
  assert.equal(said(), 'CLIENT_VERIFIED');
  for (const over of [{ person: false }, { platform: 'linux' }, { real: false }, { host: 'la' }, { answers: { ...yes, anh: 'b' } }]) assert.equal(said(over), 'NOT_RUN', JSON.stringify(over));
  assert.equal(said({ answers: { ...yes, vo70: 'k' } }), 'FAIL');
  const x = good(); x.after.projects[1].width = 70;
  assert.equal(said({ rows: compare(x).rows }), 'FAIL');
});

test('thẻ, lời nhờ và báo cáo nói cùng một bài', () => {
  const card = readFileSync(new URL('../docs/THE-10-PHUT.md', import.meta.url), 'utf8');
  for (const [, say] of STEPS) assert.ok(card.includes(say), say);
  for (const word of ['80, 51, 20, 51, 80', '40/60', '70 mm']) { assert.ok(card.includes(word), word); assert.ok(PROMPT.includes(word), word); }
  const text = report({ result: { status: 'NOT_RUN', why: ['x'] }, build: 'b', package: 'p', os: { platform: 'win32', release: '10' }, seconds: {}, machine: [], stops: [] });
  assert.match(text, /\*\*NOT_RUN\*\*/);
  assert.doesNotMatch(text, /undefined|null/);
});

test('email và tên người không ra khỏi máy', () => {
  assert.equal(mask('báo cho an.nguyen@thu.example nhé, C:\\Users\\An\\x', { user: 'annguyen', host: 'may-an', home: '/h' }), 'báo cho <email> nhé, C:\\Users\\<người dùng>\\x');
});

test('che đường dẫn: khác hoa thường, tên có dấu cách, tên hai chữ', () => {
  const who = { user: 'An', host: 'PC', home: 'C:\\Users\\An' };
  assert.equal(mask('c:\\users\\an\\Desktop', who), '<nhà>\\Desktop');
  assert.equal(mask('"C:\\Users\\Trần Thị B\\x y.txt" xong', who), '"C:\\Users\\<người dùng>\\x y.txt" xong');
  assert.equal(mask('d:/users/Trần Thị B/x', who), 'd:/users/<người dùng>/x');
  assert.equal(mask('/Users/Trần Thị B/x và /home/an', who), '/Users/<người dùng>/x và /home/<người dùng>');
  assert.equal(mask('An chạy trên PC, an toàn', who), '<người dùng> chạy trên <máy>, an toàn');
  assert.equal(mask('C:\\Users\\Anh Tú\\x', who), 'C:\\Users\\<người dùng>\\x'); // không phải nhà của An
});

test('báo cáo nói đúng bộ cài có ký hay chưa', () => {
  const pe = Buffer.alloc(1024); pe.write('MZ'); pe.writeUInt32LE(0x80, 0x3c); pe.write('PE\0\0', 0x80, 'latin1'); pe.writeUInt16LE(0x20b, 0x98);
  assert.equal(signature(pe), 'CHƯA KÝ');
  assert.equal(signature(null), 'không có tệp .exe');
  pe.writeUInt32LE(0x300, 0x98 + 144); pe.writeUInt32LE(16, 0x98 + 148);
  assert.match(signature(pe), /^có chữ ký;/);
});

test('Thu-Windows.cmd: chỉ chữ ASCII, mọi nhãn có thật, không nâng quyền, không đổi PATH của máy, không tắt bảo vệ', () => {
  const text = readFileSync(new URL('../qa/Thu-Windows.cmd', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /[^\x00-\x7f]/);
  const labels = new Set([...text.matchAll(/^:(\w+)/gm)].map((m) => m[1]));
  for (const [, l] of text.matchAll(/\b(?:goto :?|call :)(\w+)/g)) assert.ok(labels.has(l), l);
  const code = text.split('\n').filter((l) => !/^\s*(rem|echo)\b/.test(l)).join('\n');
  assert.doesNotMatch(code, /setx|reg(\.exe)? add|runas|powershell|bypass|Unblock|Set-MpPreference/i);
  // Thư mục dựng nằm ở gốc ổ đĩa: khóa quyền ghi trước khi dùng thứ gì trong đó.
  assert.match(code, /icacls\.exe" "%%~d" \/inheritance:r/);
  assert.ok(code.indexOf('call :lock ||', code.indexOf('where git')) < code.indexOf('if exist "%HS_W%\\ma\\.git"') && !/^goto ready|\) goto ready| goto ready$/m.test(code.replace(/call :lock \|\| goto stop\s+goto ready/, '')));
  // Mọi thứ tải về đều được so mã trước khi mở.
  assert.ok(code.indexOf('curl.exe') < code.indexOf('SAI MA SHA-256 cua Node') && code.indexOf('SAI MA SHA-256 cua Node') < code.indexOf('node.zip" -C'));
});

test('buổi mang tên riêng: bản nháp tên khác, hoặc hai bản cùng tên, đều không được nhận', () => {
  const x = good();
  for (const at of [x.after, x.again]) at.projects[1].name = 'Thử 10 phút AB12';
  assert.deepEqual(failed({ ...x, name: 'Thử 10 phút AB12' }), []);
  assert.ok(failed({ ...x, name: 'Thử 10 phút ZZ99' }).includes('nhap-moi'));
  const twice = structuredClone(x); twice.after.projects.push({ ...twice.after.projects[1], project: 'd-2' });
  assert.deepEqual(failed({ ...twice, name: 'Thử 10 phút AB12' }), ['nhap-moi']);
  assert.ok(promptFor('Thử 10 phút AB12').includes('tên "Thử 10 phút AB12"'));
});

test('năm ca chưa chạy của tổng kiểm mỗi ca đúng một trợ lý; trợ lý khác không được tính thay', () => {
  const run = readFileSync(new URL('./nghiem-thu.mjs', import.meta.url), 'utf8');
  const open = JSON.parse(/for \(const id of (\['codex-that'[^\]]+\])/.exec(run)[1].replaceAll("'", '"')).map((x) => `a-${x}`).sort();
  assert.deepEqual(HOSTS.map((h) => h[3]).filter(Boolean).sort(), open);
  assert.deepEqual(HOSTS.filter((h) => !h[3]).map(([k]) => k), ['cowork', 'antigravity', 'codex-plugin']);
});

test('xem máy: chỉ Windows 11 cho máy cá nhân và không nâng quyền mới được tính', () => {
  const say = (type, groups) => (name) => (name === 'reg.exe' ? `    InstallationType    REG_SZ    ${type}\r\n` : groups);
  const normal = '"BUILTIN\\Users","Alias","S-1-5-32-545"\r\n"Mandatory Label\\Medium","Label","S-1-16-8192"';
  const at = (type, groups, build = '10.0.26200') => seeMachine({}, 'win32', say(type, groups), build);
  assert.deepEqual([at('Client', normal).fit, at('Client', normal).administratorAccount], [true, false]);
  assert.match(at('Server', normal).why[0], /không phải Windows 11/);
  assert.equal(at('Client', normal, '10.0.19045').fit, false);
  assert.match(at('Client', `${normal}\r\n"x","Label","S-1-16-12288"`).why[0], /quyền quản trị/);
  assert.equal(at('Client', '').fit, false);
  assert.equal(seeMachine({}, 'linux').fit, false);
  assert.equal(said({ machine: at('Server', normal) }), 'NOT_RUN');
  assert.equal(said({ machine: at('Client', normal) }), 'CLIENT_VERIFIED');
});
