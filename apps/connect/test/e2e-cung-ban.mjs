// SPDX-License-Identifier: MIT
// Cài đè một gói có cùng cặp chương trình nhưng bộ cài mới hơn, như từ CONNECT-02 sang CONNECT-03:
//
//   node e2e-cung-ban.mjs GÓI_MỚI GÓI_CŨ THƯ_MỤC_RA     (hai gói đã giải nén)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { RUN_FILE } from '../../hardware-demo/layout.mjs';

const [fresh, old, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, base, step, state } = p;
const said = (from) => JSON.parse(readFileSync(join(from, 'phat-hanh.json'), 'utf8'));
const cai = (from, ...args) => {
  const r = spawnSync(join(from, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), [join(from, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env, encoding: 'utf8' });
  p.log(`>>> ${args.join(' ')}: mã ${r.status}\n${r.stdout}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
};

try {
  const [a, b] = [said(old), said(fresh)];
  assert.deepEqual([a.id, a.build === b.build], [b.id, false], 'Cần hai gói cùng cặp chương trình, khác bản dựng');
  const { configFile: desk } = p.handsOf('desktop');
  const { configFile: codex } = p.handsOf('codex');
  mkdirSync(dirname(desk), { recursive: true });
  writeFileSync(desk, JSON.stringify({ mcpServers: { khac: { command: 'x', args: [] } } }));
  const kit = join(base, 'cong-cu', a.id);
  const launcher = join(base, 'bin', `hardware-ai-studio-mcp${windows ? '.exe' : ''}`);
  const store = join(base, 'workspaces/v1/cad');
  /** Từng tệp của kho, trừ khóa, cổng và khóa phiên của tiến trình đang chạy. */
  const drawings = () => readdirSync(store, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^app\.(lock|port|key)$/.test(f.name) && !RUN_FILE.test(f.name)).map((f) => join(f.parentPath, f.name)).sort().map((f) => `${f.slice(store.length)} ${createHash('sha256').update(readFileSync(f)).digest('hex')}`);
  cai(old, 'install');
  cai(old, 'connect', 'desktop');
  cai(old, 'connect', 'codex', '--dong-y');
  await p.store((s) => s.call('cad_create_lightdock', { name: 'Bản vẽ trước khi cài đè' }), 'desktop');
  const [drawn, desk1, codex1, app] = [drawings(), readFileSync(desk, 'utf8'), readFileSync(codex, 'utf8'), state().current.id];
  assert.ok(drawn.length > 0);
  const had = existsSync(launcher);
  step('Máy có gói cũ, một bản vẽ, hai ứng dụng đã nối', `${a.build ?? `${a.id}, chưa ghi bản dựng`}; lệnh cho plugin: ${had ? 'có' : 'chưa có'}`);

  cai(fresh, 'install');
  assert.ok(existsSync(launcher), 'Cài đè xong vẫn thiếu lệnh cho plugin');
  assert.equal(readFileSync(join(kit, 'ban-dung.txt'), 'utf8').trim(), b.build);
  assert.ok(!existsSync(`${kit}.cu`) && !existsSync(`${kit}.dang-chep`));
  assert.deepEqual([drawings(), readFileSync(desk, 'utf8'), readFileSync(codex, 'utf8'), state().current.id], [drawn, desk1, codex1, app]);
  for (const c of ['desktop', 'codex']) cai(fresh, 'verify', c);
  step('Cài đè không cần xin đổi bản: có lệnh cho plugin, bộ công cụ mới, bản vẽ và cấu hình hai ứng dụng nguyên từng byte', b.build);

  // Ngắt một ứng dụng bằng bộ công cụ mới: ứng dụng kia và mục lạ không bị đụng.
  cai(fresh, 'disconnect', 'desktop');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(desk, 'utf8')).mcpServers), ['khac']);
  assert.equal(readFileSync(codex, 'utf8'), codex1);
  cai(fresh, 'verify', 'codex');
  step('Ngắt Claude Desktop: Codex vẫn chạy, mục của người khác còn');

  cai(fresh, 'uninstall');
  assert.ok(!existsSync(launcher) && !existsSync(kit));
  assert.deepEqual(drawings(), drawn);
  step('Gỡ: hết lệnh và bộ công cụ, bản vẽ còn nguyên');
  p.sameMachine();
  p.finish();
} catch (error) { p.finish(error); }
