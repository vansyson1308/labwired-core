// SPDX-License-Identifier: MIT
// Bảng thành phần phải làm bước sau dừng khi tệp đổi một byte, hoặc khi tệp bị tráo bằng một lần dựng khác cùng phiên bản.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dataHome } from '../../hardware-demo/layout.mjs';
import { zipFolder } from '../installer/zip.mjs';
import { sha256 } from '../phat-hanh/mo-zip.mjs';
import { describe, differences, installed, readTable } from '../phat-hanh/thanh-phan.mjs';

const room = mkdtempSync(join(tmpdir(), 'thanh-phan-'));
after(() => rmSync(room, { recursive: true, force: true }));
const [LAB, CAD, SETUP] = ['a', 'b', 'c'].map((c) => c.repeat(40));
const ID = '0.1.0-aaaaaaaa-bbbbbbbb';
const put = (path, text) => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text); };
/** Một lần dựng giả, đủ hình dạng của gói thật. `at` là giờ dựng: hai lần dựng cùng nguồn chỉ khác chỗ này. */
function build(folder, at) {
  const g = join(folder, 'g');
  const files = { 'app/node/node.exe': 'MZ node', 'app/cad3d/cad3d-mcp.exe': 'MZ cad', 'release-manifest.json': JSON.stringify({ labwired: { sha: LAB, clean: true }, cad3d: { sha: CAD, clean: true }, build: { at }, toolchain: { node: '22.24.0' } }) };
  for (const [f, t] of Object.entries(files)) put(join(g, 'ung-dung', f), t);
  put(join(g, 'ung-dung/SHA256SUMS'), Object.entries(files).map(([f, t]) => `${sha256(Buffer.from(t))}  ${f}\n`).join(''));
  put(join(g, 'bo-cai/apps/cai.mjs'), 'cài');
  put(join(g, 'bo-cai/bin/hardware-ai-studio-mcp.exe'), 'MZ lệnh');
  put(join(g, 'Cai-dat.cmd'), '@echo off');
  const programs = ['ung-dung/app/cad3d/cad3d-mcp.exe', 'ung-dung/app/node/node.exe', 'bo-cai/bin/hardware-ai-studio-mcp.exe'].map((path) => { const b = readFileSync(join(g, path)); return { path, bytes: b.length, sha256: sha256(b), authenticode: 'không có' }; });
  put(join(g, 'phat-hanh.json'), JSON.stringify({ id: ID, build: `${ID}-cccccccc`, platform: 'win32-x64', channel: 'internal-qa', lab: { sha: LAB }, cad: { sha: CAD }, installer: { sha: SETUP }, payload: { sums: sha256(readFileSync(join(g, 'ung-dung/SHA256SUMS'))) }, programs }));
  put(join(g, 'SHA256SUMS'), 'danh mục');
  zipFolder(g, join(folder, `Hardware-AI-Studio-${ID}-win32-x64.zip`), { under: 'gói' });
  put(join(folder, 'Hardware-AI-Studio.mcpb'), 'tiện ích');
  return folder;
}
const zipOf = (folder) => join(folder, `Hardware-AI-Studio-${ID}-win32-x64.zip`);
const one = build(join(room, 'mot'), '2026-12-31T00:00:00Z');
const table = describe({ from: one });

test('đúng tệp đã ghi thì qua; bảng chỉ đọc được khi đúng đủ mã', () => {
  assert.deepEqual(differences(table, { from: one }), []);
  assert.deepEqual([table.signing.state, table.setup, table.plugins, table.sources.recipe], ['UNSIGNED', null, null, SETUP]);
  const file = join(room, 'bang.json');
  writeFileSync(file, JSON.stringify(table));
  const right = sha256(readFileSync(file));
  assert.equal(readTable(file, right).build, table.build);
  assert.throws(() => readTable(file, right.slice(0, 12)), /đủ 64/);
  writeFileSync(file, JSON.stringify({ ...table, package: { ...table.package, sha256: '0'.repeat(64) } }));
  assert.throws(() => readTable(file, right), /không đúng mã/);
});

test('ca âm: đổi một byte trong ZIP, trong .mcpb', () => {
  const bad = join(room, 'mot-byte');
  cpSync(one, bad, { recursive: true });
  const bytes = readFileSync(zipOf(bad));
  bytes[Math.floor(bytes.length / 2)] ^= 1;
  writeFileSync(zipOf(bad), bytes);
  assert.ok(differences(table, { from: bad }).length > 0);
  cpSync(zipOf(one), zipOf(bad));
  writeFileSync(join(bad, 'Hardware-AI-Studio.mcpb'), 'tiện íci');
  assert.match(differences(table, { from: bad }).join(), /^tiện ích .mcpb/);
});

test('ca âm: tráo bằng một lần dựng khác, cùng tên tệp, cùng phiên bản, cùng nguồn', () => {
  const two = build(join(room, 'hai'), '2026-12-31T00:00:09Z');
  const other = describe({ from: two });
  assert.deepEqual([other.id, other.build, other.package.name, other.sources], [table.id, table.build, table.package.name, table.sources]);
  assert.notEqual(other.package.sha256, table.package.sha256);
  assert.match(differences(table, { from: two }).join(), /gói ZIP/);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../phat-hanh/thanh-phan.mjs', import.meta.url)), 'kiem', '--bang', join(room, 'ghi.json'), '--bang-sha', 'x', '--tu', two]);
  assert.equal(r.status, 1);
});

test('tệp .exe phải đóng từ đúng gói đang ghi', () => {
  const at = join(room, 'exe');
  put(join(at, 'S.exe'), 'MZ cài');
  const note = (more) => put(join(at, 'bo-cai-exe.json'), JSON.stringify({ sha256: sha256(Buffer.from('MZ cài')), nsis: 'v3.11', bundle: { sums: sha256(Buffer.from('danh mục')) }, ...more }));
  note();
  const full = describe({ from: one, exe: join(at, 'S.exe') });
  assert.deepEqual(differences(full, { from: one, exe: join(at, 'S.exe') }), []);
  note({ bundle: { sums: 'f'.repeat(64) } });
  assert.throws(() => describe({ from: one, exe: join(at, 'S.exe') }), /một gói khác/);
  note({ sha256: 'f'.repeat(64) });
  assert.throws(() => describe({ from: one, exe: join(at, 'S.exe') }), /không nói về tệp/);
});

/** Đặt gói vào một thư mục cài như bộ cài làm. */
function place(name, from = one) {
  const home = join(room, name);
  cpSync(join(from, 'g/ung-dung'), join(home, 'versions', ID), { recursive: true });
  cpSync(join(from, 'g/bo-cai'), join(home, 'cong-cu', ID, 'bo-cai'), { recursive: true });
  cpSync(join(from, 'g/ung-dung/app/node/node.exe'), join(home, 'cong-cu', ID, 'node.exe'));
  cpSync(join(from, 'g/Cai-dat.cmd'), join(home, 'cong-cu', ID, 'Cai-dat.cmd'));
  cpSync(join(from, 'g/bo-cai/bin/hardware-ai-studio-mcp.exe'), join(home, 'bin/hardware-ai-studio-mcp.exe'));
  for (const f of ['bin/ban.txt', 'bin/bien-nhan.txt', `cong-cu/${ID}/ban-dung.txt`, 'nhat-ky-cai/x.txt', 'workspaces/v1/cad/a']) put(join(home, f), 'riêng của máy');
  const { payload } = describe({ from });
  put(join(home, 'ca-nhan.json'), JSON.stringify({ current: { id: ID, root: join(home, 'versions', ID), lab: LAB, cad: CAD, sums: payload.sums }, receipts: { [payload.sums]: {} } }));
  return home;
}
test('sau khi cài: trùng từng byte với gói, dữ liệu do máy sinh kể riêng', () => {
  const r = installed(table, { zip: zipOf(one), home: place('nha') });
  assert.deepEqual(r.wrong, []);
  assert.equal(r.checked, 9);
  assert.deepEqual(r.madeHere.sort(), ['bin', 'ca-nhan.json', 'cong-cu', 'nhat-ky-cai', 'workspaces']);
});

test('ca âm sau khi cài: đổi một byte, thêm tệp, thiếu tệp, cài từ lần dựng khác', () => {
  const home = place('nha-hong');
  const run = () => installed(table, { zip: zipOf(one), home }).wrong.join('; ');
  const cad = join(home, 'versions', ID, 'app/cad3d/cad3d-mcp.exe');
  writeFileSync(cad, 'MZ caf');
  assert.match(run(), /khác byte: versions\/.*cad3d-mcp/);
  writeFileSync(cad, 'MZ cad');
  put(join(home, 'cong-cu', ID, 'bo-cai/la.mjs'), 'x');
  assert.match(run(), /không thuộc gói: cong-cu\/.*la\.mjs/);
  rmSync(join(home, 'cong-cu', ID, 'bo-cai/la.mjs'));
  renameSync(join(home, 'bin/hardware-ai-studio-mcp.exe'), join(home, 'bin/ban-cu.exe'));
  assert.match(run(), /thiếu: bin.*không thuộc gói: bin\/ban-cu/);
  const two = join(room, 'hai');
  assert.match(installed(table, { zip: zipOf(one), home: place('nha-hai', two) }).wrong.join('; '), /danh mục khác với gói.*khác byte: versions/s);
  assert.match(installed(table, { zip: zipOf(two), home }).wrong.join(), /không phải gói trong bảng/);
});

test('biến thư mục hồ sơ để rỗng thì dùng hồ sơ thật, không ghi vào thư mục đang đứng', () => {
  assert.equal(dataHome({ XDG_DATA_HOME: '', LOCALAPPDATA: '' }), dataHome({}));
});
