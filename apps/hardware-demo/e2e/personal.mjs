// SPDX-License-Identifier: MIT
// Chạy bộ cài cá nhân từ đầu tới cuối, trong một hồ sơ người dùng tạm có tên tiếng Việt, với
// đúng một client và không có Node, Rust hay npm trong PATH. Trên Windows gọi personal.ps1 bằng
// PowerShell 5.1 và 7; trên hệ khác gọi thẳng main.mjs, chỉ để thử kịch bản.
//
//   node personal.mjs REPO THƯ_MỤC_RA codex|claude|desktop THƯ_MỤC_CÓ_LỆNH_CLIENT
//
// desktop là Claude Desktop: không có lệnh nào, chỉ có tệp cấu hình, nên thư mục lệnh để trống.
// REPO là một bản clone sạch; phép thử clone lại nó và chỉ commit trong bản clone của mình.
// Không đăng nhập, không gọi AI: OWNER_CONNECTED phải luôn là CHƯA THỬ.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { copyTree } from '../personal/place.mjs';
import { KEY, profile, sha256 } from './profile.mjs';

const [repo, outArg, client, binArg] = process.argv.slice(2);
const from = resolve(repo);
const other = client === 'codex' ? 'claude' : 'codex';
const { user, code, temp, base, PS7, report, step, expect, handsOf, state, lock, alive, git, commit, kill, store, sameMachine, finish } = profile({ out: resolve(outArg), bin: resolve(binArg), client });
const { desktop, configFile, mcpPart, theirs, entry } = handsOf(client);

try {
  execFileSync('git', ['clone', '-q', '-c', 'core.longpaths=true', from, code]);
  git('remote', 'set-url', 'origin', 'https://github.com/vansyson1308/labwired-core.git');
  const first = git('rev-parse', 'HEAD');
  if (desktop) {
    // Có thư mục mà chưa có tệp: đã cài nhưng chưa mở lần nào.
    mkdirSync(dirname(configFile), { recursive: true });
    await expect(3, 'Doctor');
    writeFileSync(configFile, '{"preferences":{"cua":"Ân"}}');
  }
  theirs.add('cua-nguoi-dung', 'chuong-trinh-khac');

  // 1. Máy sạch, Doctor không để lại gì.
  const doctor = await expect(0, 'Doctor');
  // Bị khóa thì PowerShell không đổi được bảng mã, nên riêng bản Doctor rút gọn in sai dấu.
  const locked = process.env.KHOA_POWERSHELL === '1';
  assert.ok(doctor.said.includes(locked ? '%LOCALAPPDATA%\\HardwareStudioAI\\tools' : base), 'Đường dẫn có dấu bị in hỏng');
  assert.ok(!existsSync(base), 'Doctor đã ghi vào máy');
  await expect(3, 'Doctor', { who: other });
  if (!desktop) await expect(3, 'Doctor', { who: 'desktop' });
  // Windows đang khóa PowerShell, như máy của chủ dự án, thì mọi lệnh ở đây chạy trong chế độ đó.
  assert.equal(/bi khoa o che do ConstrainedLanguage/.test(doctor.said), locked, 'Doctor nói sai về khóa PowerShell');
  report.locked = locked;
  await expect(3, 'Verify');
  for (const f of existsSync(base) ? readdirSync(base) : []) assert.equal(f, 'nhat-ky-cai');
  step('Doctor chỉ đọc; client vắng mặt thì nói thiếu; chưa cài thì Verify dừng');

  // 2. Cài lần đầu từ mã nguồn. Sửa đổi chưa commit của người dùng còn nguyên và không vào bản dựng.
  writeFileSync(join(code, 'apps/hardware-demo/README.md'), 'người dùng đang sửa dở');
  const setup = await expect(0, 'Setup');
  report.times.firstSetup = setup.ms;
  for (const layer of ['PERSONAL_BUILD: PASS', 'MCP_SMOKE: PASS', 'CLIENT_CONFIG: PASS', 'OWNER_CONNECTED: CHƯA THỬ', 'TRIAL: BLOCKED', 'PUBLIC: BLOCKED', 'UNSIGNED']) assert.ok(setup.said.includes(layer), layer);
  const a = state().current;
  assert.deepEqual([a.lab, a.root.startsWith(join(base, 'versions'))], [first, true]);
  assert.equal(readFileSync(join(code, 'apps/hardware-demo/README.md'), 'utf8'), 'người dùng đang sửa dở');
  git('checkout', '--', 'apps/hardware-demo/README.md');
  assert.equal(git('worktree', 'list').split('\n').length, 1, 'Còn sót checkout tạm trong repo của người dùng');
  for (const k of ['cad', 'lab']) assert.equal(entry(k).code, 0);
  assert.ok(!existsSync(join(base, 'dang-cai.json')), 'Khóa cài còn sót');
  assert.deepEqual(readdirSync(temp).filter((f) => f.startsWith('hardware-studio-')), [], 'Kho tạm còn sót');
  assert.deepEqual(readdirSync(join(base, 'versions')), [a.id]);
  assert.match(theirs.get('cua-nguoi-dung').said, /chuong-trinh-khac/);
  step(`Cài từ mã nguồn trên máy chỉ có Git và ${client}${locked ? ', PowerShell bị khóa' : ''}`, `${setup.ms} ms`);

  // 3. Chạy lại: không dựng lại, không thêm tiến trình, không ghi cấu hình.
  const [config, pid] = [mcpPart(), lock().pid];
  const again = await expect(0, 'Setup', { shell: PS7 });
  report.times.secondSetup = again.ms;
  assert.deepEqual([mcpPart(), lock().pid, readdirSync(join(base, 'versions')).length], [config, pid, 1]);
  const checked = await expect(0, 'Verify', { shell: PS7 });
  report.times.verify = checked.ms;
  step('Setup lần hai và Verify: cùng tiến trình, cùng cấu hình, một bản cài', `${again.ms} ms và ${checked.ms} ms`);

  // 4. Dự án của người dùng, client ngoài đóng lại, rồi ứng dụng bị tắt ngang.
  const plate = await store((s) => s.call('cad_create_plate', { name: 'Tấm của Ân', set: { 'plate.thickness': 7 } }));
  const kept = () => store((s) => s.call('cad_open', { project: plate.project })).then((o) => assert.deepEqual([o.version, o.contentHash], [plate.version, plate.contentHash]));
  assert.ok(alive(pid), 'Đóng client ngoài làm tắt ứng dụng');
  kill(pid);
  const reopened = await expect(0, 'Start', { who: null, shell: PS7 });
  report.times.reopen = reopened.ms;
  assert.notEqual(lock().pid, pid);
  await expect(0, 'Verify');
  await kept();
  step('Đóng client ngoài thì ứng dụng vẫn chạy; ứng dụng bị tắt ngang thì mở lại được, dự án còn nguyên', `${reopened.ms} ms`);

  // 5. Ngắt, nối, cấu hình cũ, cấu hình của người khác.
  const running = lock().pid;
  await expect(0, 'Disconnect');
  assert.deepEqual([entry('cad').code, entry('lab').code, alive(running)], [1, 1, true]);
  assert.match(theirs.get('cua-nguoi-dung').said, /chuong-trinh-khac/);
  assert.match((await expect(1, 'Verify')).said, /CLIENT_CONFIG: FAIL/);
  await expect(0, 'Connect', { shell: PS7 });
  theirs.remove('hardware-studio-cad');
  theirs.add('hardware-studio-cad', join(base, 'versions', 'ban-cu', 'cad3d-mcp.exe'), '--data-dir', 'x');
  await expect(0, 'Connect');
  assert.equal(mcpPart().includes('ban-cu'), false);
  theirs.remove('hardware-studio-lab');
  theirs.add('hardware-studio-lab', 'cua-ai-khac', KEY);
  const foreign = mcpPart();
  assert.match((await expect(3, 'Connect')).said, /CLIENT_CONFIG: BLOCKED/);
  await expect(0, 'Disconnect');
  assert.match(entry('lab').said, /cua-ai-khac/);
  assert.ok(foreign.includes('cua-ai-khac'));
  theirs.remove('hardware-studio-lab');
  await expect(0, 'Connect');
  step('Ngắt không tắt ứng dụng; mục cũ của ứng dụng được thay; mục cùng tên của chương trình khác không bị đụng');

  // 6. Sai SHA: dừng trước khi đổi gì.
  const calm = JSON.stringify(state());
  const cadSha = readFileSync(join(code, 'apps/hardware-demo/package/cad-sha.txt'), 'utf8');
  commit('apps/hardware-demo/package/cad-sha.txt', 'd00a74f\n', 'SHA ngắn');
  await expect(3, 'Setup');
  commit('apps/hardware-demo/package/cad-sha.txt', `${'1'.repeat(40)}\n`, 'SHA không có');
  const wrong = await expect(1, 'Setup');
  assert.match(wrong.said, /không có nhánh nào chứa commit/);
  const same = (text) => { const { buildHome, ...rest } = JSON.parse(text); return rest; };
  assert.deepEqual(same(JSON.stringify(state())), same(calm));
  assert.equal(git('worktree', 'list').split('\n').length, 1, 'Lần dựng hỏng để sót checkout tạm');
  step('SHA ngắn và SHA không tồn tại đều dừng, bản đang dùng không đổi');

  // 7. Đổi phiên bản, mất tệp ở bản cũ, quay lại.
  commit('apps/hardware-demo/package/cad-sha.txt', cadSha, 'SHA đúng, commit mới');
  const upgrade = await expect(0, 'Setup');
  report.times.upgrade = upgrade.ms;
  const b = state();
  assert.deepEqual([b.current.lab, b.previous.id, b.current.cad], [git('rev-parse', 'HEAD'), a.id, cadSha.trim()]);
  assert.ok(mcpPart().includes(b.current.id) && !mcpPart().includes(a.id));
  await kept();
  assert.ok(readdirSync(join(base, 'sao-luu')).some((d) => existsSync(join(base, 'sao-luu', d, 'workspaces/v1/cad/projects', `${plate.project}.json`))), 'Không có bản sao kho');
  const victim = join(a.root, 'app/lab/apps/hardware-demo/start.mjs');
  renameSync(victim, `${victim}.mat`);
  await expect(1, 'Rollback', { who: null });
  assert.equal(state().current.id, b.current.id);
  renameSync(`${victim}.mat`, victim);
  const back = await expect(0, 'Rollback', { who: null });
  report.times.rollback = back.ms;
  assert.deepEqual([state().current.id, state().previous.id, mcpPart().includes(a.id)], [a.id, b.current.id, true]);
  await kept();
  step('Đổi phiên bản có sao lưu kho; bản trước mất tệp thì không quay lại; đủ tệp thì quay lại được, dự án còn nguyên', `${upgrade.ms} ms và ${back.ms} ms`);

  // 8. Bản đang dùng mất tệp: Verify nói đúng, Setup dựng bản thay, không đụng bản hỏng.
  rmSync(victim);
  const broken = await expect(1, 'Verify');
  assert.match(broken.said, /Thiếu: app\/lab\/apps\/hardware-demo\/start\.mjs/);
  assert.match(broken.said, /PERSONAL_BUILD: FAIL/);
  git('checkout', '-q', '--detach', first);
  const repair = await expect(0, 'Setup');
  report.times.repair = repair.ms;
  assert.equal(state().current.id, `${a.id}-2`);
  await kept();
  step('Mất tệp: Verify chỉ đúng tệp, Setup dựng lại bản thay', `${repair.ms} ms`);

  // 9. Thư mục có sẵn: chép bản đã dựng sang nơi khác thì nhận; gói cách ly, tệp lạ, tệp đổi thì không.
  const copy = join(user, 'Ứng dụng của Ân');
  copyTree(state().current.root, copy);
  assert.match((await expect(0, 'Doctor', { root: copy })).said, /còn nguyên mọi tệp/);
  const extra = join(copy, 'app', 'la.txt');
  writeFileSync(extra, 'x');
  await expect(1, 'Setup', { root: copy });
  rmSync(extra);
  const existing = await expect(0, 'Setup', { root: copy });
  report.times.existingApp = existing.ms;
  assert.equal(state().current.root, copy);
  assert.ok(!/Rust|npm/.test(existing.said), 'Đường có sẵn ứng dụng mà lại nói tới công cụ dựng');
  await kept();
  const quarantine = join(user, 'gói cách ly');
  mkdirSync(quarantine);
  copyTree(join(copy, 'app/node'), join(quarantine, 'app/node'));
  const manifest = JSON.parse(readFileSync(join(copy, 'release-manifest.json'), 'utf8'));
  for (const kind of ['INTERNAL_PREVIEW', undefined, 'PERSONAL_BUILD']) {
    writeFileSync(join(quarantine, 'release-manifest.json'), JSON.stringify({ ...manifest, kind }));
    writeFileSync(join(quarantine, 'SHA256SUMS'), `${sha256(readFileSync(join(quarantine, 'release-manifest.json')))}  release-manifest.json\n`);
    await expect(3, 'Setup', { root: quarantine });
  }
  step('Ứng dụng có sẵn: bản đã ghi nhận thì nối ngay; gói cách ly hoặc không rõ nguồn thì từ chối', `${existing.ms} ms`);

  // 10. Gỡ: ngắt client, dữ liệu còn. Không đụng cấu hình thật của máy chạy thử.
  await expect(0, 'Disconnect');
  assert.ok(existsSync(join(base, 'workspaces/v1/cad/projects', `${plate.project}.json`)));
  if (desktop) {
    const { preferences, mcpServers } = JSON.parse(readFileSync(configFile, 'utf8'));
    assert.deepEqual([preferences, Object.keys(mcpServers), mcpServers['cua-nguoi-dung'].env.KEY], [{ cua: 'Ân' }, ['cua-nguoi-dung'], KEY], 'Phần khác trong cấu hình Claude Desktop đã đổi');
    assert.deepEqual(readdirSync(dirname(configFile)), ['claude_desktop_config.json'], 'Còn tệp ghi dở cạnh cấu hình');
    writeFileSync(configFile, '{ hỏng');
    await expect(3, 'Connect');
    assert.equal(readFileSync(configFile, 'utf8'), '{ hỏng', 'Cấu hình không đọc được mà bị ghi đè');
  }
  sameMachine();
  step('Gỡ xong dự án còn nguyên; cấu hình thật của máy chạy thử không đổi');
  finish();
} catch (error) { finish(error); }
