// SPDX-License-Identifier: MIT
// Hai cách một plugin tìm được Studio trên máy này, thử cạnh nhau trên đúng một gói:
//   lenh   manifest ghi tên lệnh hardware-ai-studio-mcp, hệ điều hành tìm trong Path (bản giao)
//   tep    manifest ghi node và một tệp trong plugin, tệp đó mở launcher ở chỗ cố định (bản thử)
//
//   node e2e-launcher.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA [--claude TỆP] [--cu GÓI_BẢN_TRƯỚC]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { phien } from './phien.mjs';
import { NAME, SERVER, all, trials } from '../plugins/dung.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const { positionals, values: v } = parseArgs({ allowPositionals: true, options: { claude: { type: 'string' }, cu: { type: 'string' } } });
const [gift, out] = positionals.map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'lenh'), client: 'claude' });
const { base, step } = p;
const exe = (n) => (windows ? `${n}.exe` : n);
const [bin, tools, other] = [join(base, 'bin'), join(out, 'co-node'), join(out, 'khac')];
for (const d of [tools, other, join(out, 'lenh')]) mkdirSync(d, { recursive: true });
const system = windows ? [join(process.env.SystemRoot, 'System32'), process.env.SystemRoot] : ['/usr/bin', '/bin'];
const clean = Object.fromEntries(Object.entries(p.env).filter(([k]) => k.toLowerCase() !== 'path'));
const env = (...first) => ({ ...clean, PATH: [...first, ...system].join(windows ? ';' : ':') });
const setup = (from, ...args) => { const r = spawnSync(join(from, 'ung-dung/app/node', exe('node')), [join(from, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env: env(), cwd: p.user, encoding: 'utf8', windowsHide: true, timeout: 240000 }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
// Một Node có sẵn trên máy, như của người hay lập trình. Máy người dùng thường không có.
copyFileSync(join(gift, 'ung-dung/app/node', exe('node')), join(tools, exe('node')));
if (!windows) chmodSync(join(tools, 'node'), 0o755);
const made = { lenh: join(all(join(out, 'plugin')), 'claude', NAME), tep: join(trials(join(out, 'thu')), 'vao-node/claude', NAME) };
const way = (which) => { const { command, args } = JSON.parse(readFileSync(join(made[which], '.mcp.json'), 'utf8')).mcpServers[SERVER]; return { command, args: args.map((a) => a.replace('${CLAUDE_PLUGIN_ROOT}', made[which])) }; };
const table = [];
/** Một dòng của bảng: kết quả thật của cả hai cách trong cùng một hoàn cảnh. */
async function row(what, { dirs = [], cwd = p.user, want }) {
  const got = {};
  for (const which of ['lenh', 'tep']) {
    const s = await phien({ ...way(which), env: env(...dirs), cwd });
    if (s.failed) got[which] = { opened: false, by: s.failed, said: s.said.trim() };
    else { const st = await s.call('studio_connection_status'); got[which] = { opened: true, tools: s.tools.length, status: st.value?.status, readyMs: s.readyMs }; await s.end(); }
    for (const secret of [base, p.user, out]) assert.ok(!JSON.stringify(got[which]).includes(JSON.stringify(secret).slice(1, -1)), `${what}, ${which}: lộ đường dẫn`);
    if (want?.[which] !== undefined) assert.equal(got[which].opened ? got[which].tools : got[which].by, want[which], `${what}, ${which}: ${JSON.stringify(got[which])}`);
  }
  table.push({ what, ...got });
  return got;
}

try {
  assert.ok(!existsSync(base));
  const none = await row('Chưa cài Studio, máy có Node', { dirs: [bin, tools], want: { lenh: 'ENOENT', tep: 'mã 3' } });
  assert.match(none.tep.said, /not installed.*never downloads/s);
  await row('Chưa cài Studio, máy không có Node', { dirs: [bin], want: { lenh: 'ENOENT', tep: 'ENOENT' } });
  assert.ok(!existsSync(base), 'Plugin đã tạo gì đó khi chưa có Studio');
  step('Chưa cài: cả hai đều không mở, không tạo và không tải gì');

  if (v.cu) { setup(resolve(v.cu), 'install'); assert.ok(!existsSync(join(bin, 'bien-nhan.txt')), 'Bản trước đã có biên nhận?'); }
  setup(gift, 'install', ...(v.cu ? ['--doi-ban'] : []));
  const file = join(bin, exe('hardware-ai-studio-mcp'));
  const receipt = readFileSync(join(bin, 'bien-nhan.txt'), 'utf8').trim().split('\n');
  assert.equal(receipt[0], readFileSync(join(bin, 'ban.txt'), 'utf8').trim());
  step(v.cu ? 'Nâng cấp từ bản trước rồi cài bản này: launcher có biên nhận mới' : 'Cài mới: launcher có biên nhận', `${receipt.length - 1} tệp`);

  await row('Đã cài, không có Node, Path có thư mục lệnh', { dirs: [bin], want: { lenh: 39, tep: 'ENOENT' } });
  await row('Đã cài, có Node, Path có thư mục lệnh', { dirs: [bin, tools], want: { lenh: 39, tep: 39 } });
  await row('Ứng dụng mở trước khi bật plugin: Path chưa có thư mục lệnh, có Node', { dirs: [tools], want: { lenh: 'ENOENT', tep: 39 } });
  await row('Như trên, không có Node', { want: { lenh: 'ENOENT', tep: 'ENOENT' } });
  step('Máy không có Node: chỉ cách gọi lệnh chạy được. Path chưa cập nhật: chỉ cách gọi tệp chạy được, và cần Node');

  // Một chương trình khác trùng tên. Nó chỉ ghi lại rằng nó đã được mở.
  const mark = join(out, 'da-mo-nham.txt');
  const fake = join(other, exe('hardware-ai-studio-mcp'));
  if (windows) copyFileSync(join(process.env.SystemRoot, 'System32/whoami.exe'), fake); else { writeFileSync(fake, `#!/bin/sh\necho mo >> "${mark}"\nexit 9\n`); chmodSync(fake, 0o755); }
  const first = await row('Chương trình trùng tên đứng trước trong Path', { dirs: [other, bin, tools], want: { tep: 39 } });
  assert.equal(first.lenh.opened, false);
  const second = await row('Chương trình trùng tên đứng sau trong Path', { dirs: [bin, other, tools], want: { lenh: 39, tep: 39 } });
  assert.equal(second.lenh.status, 'ready');
  // Windows tìm cả trong thư mục đang đứng, nên dòng này ghi điều thấy được, không đòi một kết quả.
  await row('Trùng tên nằm trong thư mục dự án mà trợ lý đang đứng', { dirs: [bin, tools], cwd: other, want: { tep: 39 } });
  // Bộ cài nhìn thấy thì phải nói, và không đụng vào tệp kia.
  const before = readFileSync(fake);
  const { onPath } = await import('../installer/lenh.mjs');
  assert.deepEqual([onPath({ home: base, env: env(other, bin) }), onPath({ home: base, env: env(bin, other) }).ours, onPath({ home: base, env: env() })], [{ first: fake, ours: false }, true, { first: null, ours: false }]);
  assert.deepEqual(readFileSync(fake), before);
  step('Trùng tên: đứng trước thì cách gọi lệnh mở nhầm, bộ cài nhận ra và nói; cách gọi tệp không bị');

  // Biên nhận: mỗi thay đổi phải làm launcher dừng, đúng lý do.
  const kit = join(base, 'cong-cu', receipt[0]);
  const list = join(bin, 'bien-nhan.txt');
  const entry = join(kit, 'bo-cai/apps/connect/mcpb/index.mjs');
  const broken = async (what, change, why) => {
    const undo = change();
    const s = await phien({ command: file, args: ['--from', 'claude'], env: env(), cwd: p.user });
    undo();
    assert.deepEqual([s.failed, why.test(s.said ?? '')], ['mã 3', true], `${what}: ${JSON.stringify(s.failed)} ${s.said}`);
    assert.ok(!s.said.includes(base), what);
    table.push({ what: `Biên nhận: ${what}`, lenh: { opened: false, by: s.failed, said: s.said.trim() } });
  };
  const edit = (f, to) => () => { const old = readFileSync(f); writeFileSync(f, to(old)); return () => writeFileSync(f, old); };
  const away = (f) => () => { renameSync(f, `${f}.cat`); return () => renameSync(`${f}.cat`, f); };
  await broken('tệp cửa nối bị đổi một byte', edit(entry, (b) => Buffer.concat([b, Buffer.from('\n')])), /index\.mjs has changed/);
  await broken('một tệp phụ bị đổi', edit(join(kit, 'bo-cai/apps/hardware-demo/agent-view.mjs'), (b) => Buffer.concat([b, Buffer.from('\n')])), /agent-view\.mjs has changed/);
  await broken('Node bị thay', edit(join(kit, exe('node')), (b) => { const c = Buffer.from(b); c[c.length - 1] ^= 1; return c; }), /node(\.exe)? has changed/);
  await broken('thiếu tệp', away(entry), /index\.mjs is missing/);
  await broken('không có biên nhận', away(list), /no receipt/);
  await broken('biên nhận của bản khác', edit(list, (b) => b.toString().replace(receipt[0], '0.0.0-khac')), /another version/);
  await broken('biên nhận cụt', edit(list, () => `${receipt.slice(0, 2).join('\n')}\n`), /incomplete/);
  await broken('biên nhận trỏ ra ngoài', edit(list, (b) => `${b}${'0'.repeat(64)}  ../../x\n`), /damaged/);
  await broken('ban.txt trỏ ra ngoài', edit(join(bin, 'ban.txt'), () => '../versions\n'), /./);
  step('Tệp bị đổi, thiếu, biên nhận sai hay trỏ ra ngoài: launcher dừng với mã 3, nói tệp nào, không nêu thư mục của tài khoản');

  const times = [];
  for (let i = 0; i < 7; i += 1) { const s = await phien({ command: file, args: ['--from', 'claude'], env: env(), cwd: p.user }); times.push(s.readyMs); await s.end(); }
  times.sort((a, b) => a - b);
  p.report.readyMs = { median: times[3], min: times[0], max: times[6], runs: 7, what: 'từ lúc mở launcher tới khi trả lời initialize, gồm so biên nhận và mở hai máy chủ' };
  step('Thời gian mở', `trung vị ${times[3]} ms`);

  if (v.claude) {
    // Phép kiểm của lệnh claude. Nó không phải cổng nộp của Anthropic.
    p.report.validate = {};
    for (const which of ['lenh', 'tep']) {
      const r = spawnSync(resolve(v.claude), ['plugin', 'validate', '--profile', 'directory', '--strict', '--json', made[which]], { env: env(), cwd: p.user, encoding: 'utf8', timeout: 120000 });
      const said = JSON.parse(r.stdout);
      p.report.validate[which] = { exit: r.status, success: said.success, errors: said.manifest.errors, warnings: said.manifest.warnings, findings: said.directory.findings };
    }
    step('claude plugin validate --profile directory --strict trên cả hai', `mã ${p.report.validate.lenh.exit} và ${p.report.validate.tep.exit}`);
  }
  setup(gift, 'uninstall');
  await row('Đã gỡ Studio, plugin còn bật, máy có Node', { dirs: [bin, tools], want: { lenh: 'ENOENT', tep: 'mã 3' } });
  step('Gỡ Studio rồi mà plugin còn: cả hai đều không mở');
  p.report.table = table;
  writeFileSync(join(out, 'bang.json'), `${JSON.stringify({ platform: process.platform, table, readyMs: p.report.readyMs, validate: p.report.validate }, null, 1)}\n`);
  rmSync(tools, { recursive: true, force: true });
  p.finish();
} catch (error) { p.report.table = table; p.finish(error); }
