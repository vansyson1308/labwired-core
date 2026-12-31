// SPDX-License-Identifier: MIT
// Máy đã có bản cũ thật, có bản vẽ và Claude Desktop đã nối: cài gói mới, nối thêm client thứ hai, quay lại, đổi tiếp, gỡ.
//
//   node e2e-nang-cap.mjs GÓI_MỚI BẢN_CŨ THƯ_MỤC_RA
//
// BẢN_CŨ là một gói cũ đã giải nén, hoặc thư mục Hardware-Studio-AI kiểu PERSONAL_BUILD mà personal.ps1 đã dựng.
// Hồ sơ tạm tên có dấu. Không đăng nhập, không gọi AI.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { RUN_FILE } from '../../hardware-demo/layout.mjs';
import { copyTree } from '../../hardware-demo/personal/place.mjs';

const [fresh, old, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, base, step, state } = p;
const sha = (data) => createHash('sha256').update(data).digest('hex');
const cad = join(base, 'workspaces/v1/cad');
/** Bản vẽ và bằng chứng của kho, không tính tệp khóa và cổng của tiến trình đang chạy. */
const drawings = () => readdirSync(cad, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^app\.(lock|port|key)$/.test(f.name) && !RUN_FILE.test(f.name)).map((f) => join(f.parentPath, f.name)).sort().map((f) => `${f.slice(cad.length)} ${sha(readFileSync(f))}`);
function cai(from, want, ...args) {
  const node = [join(from, 'ung-dung/app/node'), from].map((d) => join(d, windows ? 'node.exe' : 'node')).find((f) => existsSync(f));
  const r = windows
    ? spawnSync(process.env.ComSpec, ['/d', '/s', '/c', `""${join(from, 'Cai-dat.cmd')}" ${args.join(' ')}"`], { env, encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true })
    : spawnSync(node, [join(from, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env, encoding: 'utf8' });
  p.log(`>>> ${args.join(' ')}: mã ${r.status}\n${r.stdout.trimEnd().replaceAll('\r', '').replace(/^/gm, '    ')}`);
  assert.equal(r.status, want, r.stdout + r.stderr);
  return r.stdout;
}
const next = JSON.parse(readFileSync(join(fresh, 'phat-hanh.json'), 'utf8'));

try {
  const { configFile: desk } = p.handsOf('desktop');
  const { configFile: codex } = p.handsOf('codex');
  mkdirSync(dirname(desk), { recursive: true });
  writeFileSync(desk, JSON.stringify({ mcpServers: { khac: { command: 'x', args: [] } } }));
  const packaged = existsSync(join(old, 'phat-hanh.json'));
  if (packaged) cai(old, 0, 'install');
  else {
    // Đúng thứ personal.ps1 để lại: thư mục phiên bản và biên nhận không có `kind`.
    const m = JSON.parse(readFileSync(join(old, 'release-manifest.json'), 'utf8'));
    assert.equal(m.kind, 'PERSONAL_BUILD');
    const id = `${m.labwired.sha.slice(0, 8)}-${m.cad3d.sha.slice(0, 8)}`;
    const root = join(base, 'versions', id);
    copyTree(old, root);
    const sums = sha(readFileSync(join(root, 'SHA256SUMS')));
    const receipts = { [sums]: { id, lab: m.labwired.sha, cad: m.cad3d.sha, at: '2026-12-01T00:00:00Z' } };
    // Hàm inspect của bản cũ quyết định phần còn lại của `current`.
    const { inspect } = await import('../../hardware-demo/personal/app.mjs');
    writeFileSync(join(base, 'ca-nhan.json'), JSON.stringify({ schema: 'hardware-studio.personal', version: 1, current: await inspect(root, receipts), previous: null, clients: {}, receipts }));
  }
  const before = state().current;
  assert.notEqual(before.lab, next.lab.sha, 'Hai bản phải khác nhau');
  cai(fresh, 0, 'connect', 'desktop');
  assert.ok(JSON.parse(readFileSync(desk)).mcpServers['hardware-studio-cad'].command.includes(before.id));
  await p.store((s) => s.call('cad_create_digit', { name: 'Bản vẽ từ bản cũ' }), 'desktop');
  const drawn = drawings();
  assert.ok(drawn.length > 0);
  step('Máy có bản cũ thật, một bản vẽ và Claude Desktop đã nối', `${packaged ? 'gói' : 'PERSONAL_BUILD'} ${before.id}`);

  const asks = cai(fresh, 3, 'install');
  assert.match(asks, /Máy đang dùng bản khác/);
  assert.deepEqual([state().current.id, drawings()], [before.id, drawn]);
  cai(fresh, 0, 'install', '--doi-ban');
  assert.deepEqual([state().current.lab, state().previous.id], [next.lab.sha, before.id]);
  assert.deepEqual(drawings().filter((l) => drawn.includes(l)), drawn, 'Bản vẽ cũ phải còn nguyên từng byte');
  assert.ok(JSON.parse(readFileSync(desk)).mcpServers['hardware-studio-lab'].args[0].includes(state().current.id), 'Client đã nối phải theo bản mới');
  assert.deepEqual(JSON.parse(readFileSync(desk)).mcpServers.khac, { command: 'x', args: [] });
  const names = await p.store((s) => s.call('cad_list_projects', {}), 'desktop');
  assert.ok(JSON.stringify(names).includes('Bản vẽ từ bản cũ'));
  step('Không xin thì không đổi; đồng ý thì lên bản mới, bản vẽ nguyên từng byte, client cũ theo bản mới');

  cai(fresh, 0, 'connect', 'codex', '--dong-y');
  for (const c of ['desktop', 'codex']) cai(fresh, 0, 'verify', c);
  assert.ok(readFileSync(codex, 'utf8').includes(state().current.id));
  step('Client thứ hai nối được, client đầu vẫn chạy');

  cai(fresh, 0, 'rollback');
  assert.equal(state().current.id, before.id);
  assert.deepEqual(drawings().filter((l) => drawn.includes(l)), drawn);
  assert.ok([readFileSync(desk, 'utf8'), readFileSync(codex, 'utf8')].every((t) => t.includes(before.id) && !t.includes(next.id)));
  step('Quay lại bản cũ: cả hai client và bản vẽ về theo');

  cai(fresh, 0, 'install', '--doi-ban');
  cai(fresh, 0, 'uninstall');
  assert.deepEqual(drawings().filter((l) => drawn.includes(l)), drawn);
  assert.equal(existsSync(join(base, 'versions', before.id)), !packaged, 'Bản tự dựng không phải của bộ cài nên phải để lại');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(desk)).mcpServers), ['khac']);
  step('Gỡ: hết hai mục và bản do gói cài; bản vẽ còn, bản tự dựng còn');
  p.sameMachine();
  p.finish();
} catch (error) { p.finish(error); }
