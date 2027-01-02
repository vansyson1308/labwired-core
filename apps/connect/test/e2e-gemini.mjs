// SPDX-License-Identifier: MIT
// THỬ NGHIỆM. Gemini CLI thật, chưa đăng nhập, nối hai máy chủ của gói đã cài, trong hồ sơ tạm.
//
//   node e2e-gemini.mjs GÓI_ĐÃ_GIẢI_NÉN GEMINI.js THƯ_MỤC_RA
//
// Chứng minh: lệnh thêm không đè cấu hình có sẵn, client tự mở được hai máy chủ, lệnh gỡ trả lại như cũ.
// KHÔNG chứng minh: mô hình gọi đúng công cụ. Không có tài khoản nên đó là NOT_RUN, không phải CLIENT_VERIFIED.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, gemini, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, user, step } = p;
const cai = (...args) => {
  const r = windows
    ? spawnSync(process.env.ComSpec, ['/d', '/s', '/c', `""${join(gift, 'Cai-dat.cmd')}" ${args.join(' ')}"`], { env, encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true })
    : spawnSync(join(gift, 'ung-dung/app/node/node'), [join(gift, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
};
const folder = join(user, 'thư mục làm việc');
mkdirSync(folder, { recursive: true });
const gem = (args, more = {}) => {
  const r = spawnSync(process.execPath, [gemini, ...args], { cwd: folder, env: { ...env, ...more }, encoding: 'utf8', timeout: 60000 });
  p.log(`>>> gemini ${args[0]} ${args[1] ?? ''}: mã ${r.status}\n${(r.stdout + r.stderr).trimEnd().replace(/^/gm, '    ')}`);
  return { exit: r.status, said: r.stdout + r.stderr };
};

try {
  p.report.gemini = gem(['--version']).said.trim();
  cai('install');
  const { configFile: desk } = p.handsOf('desktop');
  mkdirSync(dirname(desk), { recursive: true });
  writeFileSync(desk, '{}');
  cai('connect', 'desktop');
  const servers = JSON.parse(readFileSync(desk, 'utf8')).mcpServers;

  const file = join(user, '.gemini/settings.json');
  mkdirSync(dirname(file), { recursive: true });
  const theirs = { ui: { theme: 'GitHub' }, mcpServers: { 'cua-nguoi-dung': { command: 'khac', args: ['--x'], env: { KEY: 'khoa-bi-mat' } } } };
  writeFileSync(file, JSON.stringify(theirs, null, 2));
  const now = () => JSON.parse(readFileSync(file, 'utf8'));
  for (const [name, s] of Object.entries(servers)) assert.equal(gem(['mcp', 'add', '-s', 'user', name, s.command, '--', ...s.args]).exit, 0);
  assert.deepEqual([now().ui, now().mcpServers['cua-nguoi-dung']], [theirs.ui, theirs.mcpServers['cua-nguoi-dung']]);
  for (const [name, s] of Object.entries(servers)) assert.deepEqual([now().mcpServers[name].command, now().mcpServers[name].args, now().mcpServers[name].trust], [s.command, s.args, undefined]);
  assert.ok(!existsSync(join(folder, '.gemini/settings.json')), 'Phạm vi user không được ghi vào thư mục làm việc');
  step('Thêm ở phạm vi user: đúng lệnh và tham số có dấu, mục khác và thiết lập khác còn nguyên, không bật trust');

  const status = (said, name) => said.split('\n').find((l) => l.includes(name))?.match(/Connected|Disconnected|Blocked|Disabled/)?.[0] ?? null;
  const cold = gem(['mcp', 'list']).said;
  p.report.untrusted = Object.fromEntries(Object.keys(servers).map((n) => [n, status(cold, n)]));
  // Tin thư mục là việc của người dùng. Phép thử chỉ tin thư mục tạm của chính nó, trong hồ sơ tạm.
  writeFileSync(join(user, '.gemini/trustedFolders.json'), JSON.stringify({ [folder]: 'TRUST_FOLDER' }));
  const warm = gem(['mcp', 'list']).said;
  p.report.trusted = Object.fromEntries(Object.keys(servers).map((n) => [n, status(warm, n)]));
  assert.deepEqual(Object.values(p.report.trusted), ['Connected', 'Connected'], JSON.stringify(p.report));
  step('Client thật tự mở được cả hai máy chủ khi thư mục được tin', `trước khi tin: ${JSON.stringify(p.report.untrusted)}`);

  for (const name of Object.keys(servers)) assert.equal(gem(['mcp', 'remove', '-s', 'user', name]).exit, 0);
  assert.deepEqual([now().ui, now().mcpServers], [theirs.ui, theirs.mcpServers]);
  step('Gỡ: còn đúng cấu hình cũ');
  p.report.model = 'NOT_RUN, không có tài khoản';
  cai('uninstall');
  p.finish();
} catch (error) { p.finish(error); }
