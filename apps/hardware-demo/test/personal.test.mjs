// SPDX-License-Identifier: MIT
// Phần của bộ cài cá nhân thử được mà không cần dựng gì. Đường trọn vẹn: e2e/personal.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { NAMES, bare } from '../clients.mjs';
import { inspect, needWritable } from '../personal/app.mjs';
import { clientOf, compare, conflicts, lineOf } from '../personal/client.mjs';
import { installHome } from '../layout.mjs';
import { storeHash } from '../layout.mjs';
import { Place, copyTree, sameTree } from '../personal/place.mjs';
import { verdict } from '../personal/scan.mjs';

const dir = mkdtempSync(join(tmpdir(), 'cài của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));
const text = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

test('personal.ps1 khóa đúng bản Node của build.mjs, và chỉ có chữ không dấu', () => {
  const ps = text('../personal.ps1');
  const [, version, zip, sha] = /NODE = \{ version: '([^']+)', zip: '([^']+)', sha256: '([^']+)'/.exec(text('../package/build.mjs'));
  for (const part of [zip, sha, `/v${version}/`]) assert.ok(ps.includes(part), part);
  assert.match(ps, /^[\x00-\x7e]*$/);
  // Không tự nới bảo vệ, không chạy mã tải về mà chưa so mã.
  assert.doesNotMatch(ps, /Set-ExecutionPolicy|Unblock-File|Invoke-Expression|\biex\b|RunAs|Add-MpPreference/i);
});

test('personal.ps1 chạy được khi PowerShell bị khóa ConstrainedLanguage, và không tìm cách thoát khóa', () => {
  const ps = text('../personal.ps1').replace(/^\s*#.*$/gm, '');
  // Chế độ đó cấm đặt thuộc tính và gọi phương thức của kiểu .NET, trừ khi đang ở FullLanguage.
  const risky = ps.split('\n').filter((l) => /New-Object|Add-Type|\]::\w+\(|\]::\w+\s*=[^=]/.test(l));
  for (const line of risky) assert.match(line, /if \(\$full\)|if \(\$encoding\)|SecurityProtocol/, line);
  assert.match(ps, /if \(\$full\) \{\s*\[Net\.ServicePointManager\]::SecurityProtocol/);
  assert.doesNotMatch(ps, /LanguageMode\s*=|env:__PSLockdownPolicy\s*=[^=]|Remove-Item Env:|SetEnvironmentVariable|-Version 2|InstallUtil/i);
});

test('Claude Desktop: chỉ đụng hai mục của ứng dụng, giữ mọi thứ khác, tệp không đọc được thì dừng', async () => {
  const at = join(dir, 'máy');
  const env = { APPDATA: join(at, 'Roaming'), LOCALAPPDATA: join(at, 'Local') };
  const make = () => clientOf({ name: 'desktop', env });
  assert.match(make().missing, /Không thấy Claude Desktop/);
  const old = join(env.LOCALAPPDATA, 'Packages/Claude_abc/LocalCache/Roaming/Claude/claude_desktop_config.json');
  const fresh = join(env.LOCALAPPDATA, 'Claude-Data/claude_abc/claude_desktop_config.json');
  for (const f of [old, fresh]) mkdirSync(join(f, '..'), { recursive: true });
  assert.deepEqual([make().program, /chưa mở lần nào/.test(make().missing)], [null, true]);
  const theirs = { preferences: { a: 1 }, mcpServers: { khac: { command: 'x', env: { KEY: 'bi-mat' } } } };
  writeFileSync(fresh, `\ufeff${JSON.stringify(theirs)}`);
  writeFileSync(old, '{}');
  const c = make();
  assert.equal(c.files.length, 2);
  const s = { cad: { command: join(dir, 'versions/b1/cad.exe'), args: ['--data-dir', 'C:\\Bé Ân'] }, lab: { command: 'node.exe', args: ['s.mjs'] } };
  const owned = { roots: [join(dir, 'versions')], entries: undefined };
  const status = async (client = c) => Object.values(await client.look(s, owned)).map((v) => v.status);
  assert.deepEqual(await status(), ['none', 'none']);
  const before = await c.others();
  for (const k of ['cad', 'lab']) await c.add(k, s[k]);
  assert.deepEqual([await status(), await c.others()], [['same', 'same'], before]);
  const now = JSON.parse(readFileSync(fresh, 'utf8'));
  assert.deepEqual([now.preferences, now.mcpServers.khac, now.mcpServers[NAMES.cad]], [theirs.preferences, theirs.mcpServers.khac, s.cad]);
  // Không ghi được tệp cạnh nó thì tệp cũ còn nguyên và lỗi là lời của bộ cài.
  const was = readFileSync(fresh, 'utf8');
  mkdirSync(`${fresh}.hardware-studio`);
  await assert.rejects(c.remove('cad'), (e) => e.level === 'BLOCKED' && /còn nguyên/.test(e.message));
  rmSync(`${fresh}.hardware-studio`, { recursive: true });
  assert.equal(readFileSync(fresh, 'utf8'), was);
  // Claude Desktop ghi lại một tệp và làm mất một mục: phải thấy là chưa đúng.
  writeFileSync(old, '{"mcpServers":{}}');
  assert.deepEqual(await status(), ['ours', 'ours']);
  writeFileSync(old, JSON.stringify({ mcpServers: { [NAMES.lab]: { command: 'cua-ai-khac', args: ['khoa'] } } }));
  const seen = await c.look(s, owned);
  assert.equal(seen.lab.status, 'foreign');
  assert.doesNotMatch(conflicts('desktop', seen).join(), /khoa/);
  for (const k of ['cad', 'lab']) await c.remove(k);
  assert.deepEqual(JSON.parse(readFileSync(fresh, 'utf8')), theirs);
  for (const bad of ['{', '[]', '{"mcpServers":[]}']) {
    writeFileSync(old, bad);
    await assert.rejects(c.look(s, owned), (e) => e.level === 'BLOCKED');
    await assert.rejects(c.add('cad', s.cad));
    assert.equal(readFileSync(old, 'utf8'), bad);
  }
});

test('lệnh qua cmd.exe: mọi từ trong nháy, ký tự cmd.exe hiểu khác thì từ chối', () => {
  assert.equal(lineOf('C:\\a b\\claude.cmd', ['mcp', 'add', '--', 'C:\\Nhà & Ân\\x.exe']), '""C:\\a b\\claude.cmd" "mcp" "add" "--" "C:\\Nhà & Ân\\x.exe""');
  for (const bad of ['C:\\%TEMP%\\x', 'a"b', 'a\nb']) assert.throws(() => lineOf('claude.cmd', [bad]), /ký tự/);
});

test('mục không chứng minh được là của ứng dụng thì chặn; không nói tham số vì có thể có khóa', () => {
  const said = conflicts('codex', { cad: { status: 'foreign', command: 'x.exe', args: 'khoa-bi-mat' }, lab: { status: 'ours' } });
  assert.equal(said.length, 1);
  assert.ok(said[0].includes(NAMES.cad) && said[0].includes('x.exe') && !said[0].includes('khoa-bi-mat'));
});

test('chỗ cài không theo HARDWARE_STUDIO_DATA; nơi để dữ liệu được nhớ lại', () => {
  const home = join(dir, 'gốc');
  const env = { HARDWARE_STUDIO_HOME: home, HARDWARE_STUDIO_DATA: join(dir, 'dữ liệu riêng') };
  assert.equal(installHome(env), home);
  const place = new Place(env);
  assert.equal(place.data(), env.HARDWARE_STUDIO_DATA);
  assert.equal(existsSync(home), false, 'Chỉ đọc mà đã tạo thư mục');
  place.save({ data: env.HARDWARE_STUDIO_DATA });
  assert.equal(new Place({ HARDWARE_STUDIO_HOME: home }).data(), env.HARDWARE_STUDIO_DATA);
  const free = place.lock();
  assert.throws(() => place.lock(), /đang chạy/);
  free();
  place.lock()();
  writeFileSync(place.file, '{');
  assert.throws(() => place.state, /không đọc được/);
});

test('thư mục ứng dụng: phải là bản cá nhân, có biên nhận, còn nguyên và không có tệp lạ', async () => {
  const [lab, cad] = ['a'.repeat(40), 'b'.repeat(40)];
  const make = (name, manifest = {}) => {
    const root = join(dir, name);
    mkdirSync(join(root, 'app'), { recursive: true });
    writeFileSync(join(root, 'app/x.mjs'), 'x');
    writeFileSync(join(root, 'release-manifest.json'), JSON.stringify({ kind: 'PERSONAL_BUILD', labwired: { sha: lab }, cad3d: { sha: cad }, designContract: { ok: true, version: 1 }, ...manifest }));
    const sums = ['app/x.mjs', 'release-manifest.json'].map((f) => `${sha256(readFileSync(join(root, f)))}  ${f}\n`).join('');
    writeFileSync(join(root, 'SHA256SUMS'), sums);
    return { root, receipts: { [sha256(sums)]: { id: 'b1', lab, cad } } };
  };
  const good = make('đúng');
  assert.deepEqual([(await inspect(good.root, good.receipts)).id, (await inspect(good.root, good.receipts)).lab], ['b1', lab]);
  await assert.rejects(inspect(good.root, {}), (e) => e.level === 'BLOCKED' && /biên nhận/.test(e.message));
  const quarantine = make('cách ly', { kind: 'INTERNAL_PREVIEW', internal: 'Bản nội bộ' });
  await assert.rejects(inspect(quarantine.root, quarantine.receipts), /không phải bản cá nhân/);
  writeFileSync(join(good.root, 'la.txt'), '');
  await assert.rejects(inspect(good.root, good.receipts), /tệp lạ/);
  rmSync(join(good.root, 'la.txt'));
  writeFileSync(join(good.root, 'app/x.mjs'), 'y');
  await assert.rejects(inspect(good.root, good.receipts), /Đã đổi: app\/x\.mjs/);
  await assert.rejects(inspect(join(dir, 'không có'), {}), /không phải thư mục ứng dụng/);
});

test('chép kho: đủ mọi tệp trong đường dẫn có dấu, và không ai trong bộ cài dùng cpSync cho thư mục', () => {
  const from = join(dir, 'kho của Ân');
  mkdirSync(join(from, 'dự án', 'rỗng'), { recursive: true });
  writeFileSync(join(from, 'dự án', 'tấm.json'), '{"tên":"Tấm"}');
  writeFileSync(join(from, 'trống.txt'), '');
  const to = join(dir, 'sao lưu', 'kho');
  assert.equal(copyTree(from, to), 2);
  assert.deepEqual(readdirSync(to, { recursive: true }).sort(), readdirSync(from, { recursive: true }).sort());
  assert.equal(readFileSync(join(to, 'dự án', 'tấm.json'), 'utf8'), '{"tên":"Tấm"}');
  for (const place of ['../personal/', '../../connect/installer/']) for (const f of readdirSync(new URL(place, import.meta.url), { recursive: true }).filter((n) => /js$/.test(n))) assert.doesNotMatch(text(`${place}${f}`).replace(/\/\*\*[\s\S]*?\*\//g, ''), /cpSync/);
});

test('tệp giữ chỗ của lần chạy CAD3D không thuộc về kho: không băm, không chép, không so', () => {
  const [from, to] = [join(dir, 'kho đang mở'), join(dir, 'bản sao')];
  mkdirSync(join(from, 'projects'), { recursive: true });
  writeFileSync(join(from, 'projects', 'p-1.json'), '{}');
  const was = storeHash(from);
  // Trên Windows tệp này bị khóa, đọc là EBUSY. Mỗi lần mở có một tên khác.
  writeFileSync(join(from, 'app.run-0123456789abcdef'), '');
  assert.deepEqual(storeHash(from), was);
  assert.equal(copyTree(from, to), 1);
  assert.ok(sameTree(from, to));
  writeFileSync(join(from, 'app.run-la.txt'), ''); // tên khác thì vẫn là tệp của kho
  assert.equal(storeHash(from).count, 2);
  assert.ok(!sameTree(from, to));
});

test('Defender: mã 2 vì dịch vụ không chạy khác với mã 2 vì có phát hiện; mơ hồ thì coi là có phát hiện', () => {
  assert.equal(verdict(0, 'Scan finished.\nScanning C:\\x found no threats.'), 'clean');
  assert.equal(verdict(2, 'Scan starting...\nCmdTool: Failed with hr = 0x800106ba. Check C:\\MpCmdRun.log for more information'), 'idle');
  assert.equal(verdict(2, 'Scanning C:\\x found 1 threats.\nThreat : Virus:DOS/EICAR_Test_File'), 'found');
  assert.equal(verdict(2, 'found 1 threats.\nCmdTool: Failed with hr = 0x80508023.'), 'found');
  assert.equal(verdict(2, ''), 'found');
  assert.equal(verdict(null, ''), 'idle');
});

test('thử quyền ghi không để lại tệp nào, và dọn tệp rỗng mà lần thử bị cấm xóa đã để lại', () => {
  const data = mkdtempSync(join(dir, 'kho '));
  const at = join(data, 'workspaces', 'v1');
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, '.thu-ghi-6544'), '');
  writeFileSync(join(at, '.thu-ghi-77'), 'chữ của ai đó');
  writeFileSync(join(at, '.thu-ghi-cua-an'), '');
  needWritable(data);
  assert.deepEqual(readdirSync(at).sort(), ['.thu-ghi-77', '.thu-ghi-cua-an']);
});

test('mục do bản cũ thêm, mở thẳng máy chủ, được nhận ra; của người khác thì không gắn nhãn đó', () => {
  const servers = { cad: { command: '/v/moi/node', args: ['/v/moi/relay.mjs', 'cad', '--data-dir', '/k'] } };
  const owned = { roots: ['/v'], entries: undefined };
  // Mọi client đều đọc ra args dạng một chuỗi: xem desktopEntry, readGet và codex-file.mjs.
  const see = (command, args) => compare('cad', { command, args: args.join(' '), enabled: true }, servers, owned);
  assert.deepEqual(see('/v/cu/cad3d-mcp', ['--data-dir', '/k']), { status: 'ours', command: '/v/cu/cad3d-mcp', enabled: true, bare: true });
  assert.deepEqual(see('/v/cu/node', ['/v/cu/relay.mjs', 'cad', '--data-dir', '/k']), { status: 'ours', command: '/v/cu/node', enabled: true });
  assert.deepEqual(see('/khac/cad3d-mcp', []), { status: 'foreign', command: '/khac/cad3d-mcp', enabled: true });
  assert.deepEqual([bare({ args: ['C:\\v\\relay.mjs', 'lab'] }), bare({ args: ['C:\\v\\server.mjs'] }), bare({}), bare({ args: 'C:\\Nhà của Ân\\relay.mjs lab' }), bare({ args: '/v/relay.mjs.cu cad' })], [false, true, true, false, true]);
});
