// SPDX-License-Identifier: MIT
// Bộ cài người dùng, từ gói đã giải nén tới gỡ, trong một hồ sơ tạm tên có dấu, không Git, Rust, npm.
//
//   node e2e-bo-cai.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA [THƯ_MỤC_CÓ_LỆNH_CLAUDE] [THƯ_MỤC_ỨNG_DỤNG_PERSONAL_BUILD_CÙNG_CẶP]
//
// PHAN=hong hoặc PHAN=chinh chỉ chạy phần đó; hai phần chạy cùng lúc được, mỗi phần một THƯ_MỤC_RA.
//
// Trên Windows gọi Cai-dat.cmd như người dùng. Không đăng nhập, không gọi AI: không bao giờ được nói OWNER_CONNECTED.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { RUN_FILE } from '../../hardware-demo/layout.mjs';
import { copyTree } from '../../hardware-demo/personal/place.mjs';
import { fingerprint } from '../../hardware-demo/personal/release.mjs';
import { shortcutFile } from '../installer/loi-tat.mjs';

const [gift, outArg, claudeBin, personalApp] = process.argv.slice(2).map((p) => p && resolve(p));
const p = profile({ out: outArg, bin: claudeBin ?? join(outArg, 'khong-co-lenh'), client: 'codex' });
const { user, base, env, report, step, state, alive, lock, kill } = p;
const sha = (data) => createHash('sha256').update(data).digest('hex');
const tree = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^app\.(lock|port|key)$/.test(f.name) && !RUN_FILE.test(f.name)).map((f) => join(f.parentPath, f.name)).sort().map((f) => `${f.slice(dir.length)} ${sha(readFileSync(f))}`) : []);

function cai(from, args, more = {}) {
  const began = performance.now();
  const [file, list] = windows
    ? [process.env.ComSpec, ['/d', '/s', '/c', `""${join(from, 'Cai-dat.cmd')}" ${args.map((a) => `"${a}"`).join(' ')}"`]]
    : [[join(from, 'ung-dung/app/node/node'), join(from, 'node')].find((f) => existsSync(f)), [join(from, 'bo-cai/apps/connect/installer/cai.mjs'), ...args]];
  return new Promise((done) => {
    const child = spawn(file, list, { cwd: user, env: { ...env, ...more }, windowsHide: true, windowsVerbatimArguments: windows, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
    child.on('close', (exit) => {
      const ms = Math.round(performance.now() - began);
      p.log(`\n>>> Cai-dat ${args.join(' ')}: mã ${exit}, ${ms} ms\n${said.trimEnd().replaceAll('\r', '').replace(/^/gm, '    ')}`);
      assert.doesNotMatch(said, /OWNER_CONNECTED: PASS|khoa-bi-mat/);
      // Câu người dùng dán vào chat: có mã kho hoặc bảo trợ lý đọc mã ra, không bao giờ có đường dẫn.
      for (const [, prompt] of said.matchAll(/Rồi dán: (.*)/g)) assert.ok(!/[\\/]/.test(prompt) && /workspace\.id/.test(prompt), prompt);
      if (exit === 0 && args[0] === 'verify') assert.match(said, /Rồi dán: .*xác nhận workspace\.id là [0-9a-f]{16} /);
      done({ exit, said, ms });
    });
  });
}
const expect = async (exit, from, args, more) => { const r = await cai(from, args, more); assert.equal(r.exit, exit, r.said); return r; };

/** Một gói thử, chép từ gói thật rồi đổi. Dùng tên khác nhau để không gói nào đè gói nào. */
function copy(name, change) {
  const to = join(user, 'Tải về', name);
  copyTree(gift, to);
  change?.(to);
  return to;
}
const editPhat = (to, change) => { const f = join(to, 'phat-hanh.json'); const m = JSON.parse(readFileSync(f)); change(m); writeFileSync(f, `${JSON.stringify(m, null, 2)}\n`); return m; };
/** Coi như một bản khác: đổi commit trong manifest rồi tính lại mọi mã băm. Chỉ để thử chuyển bản. */
const otherVersion = (to) => {
  const [app, fake] = [join(to, 'ung-dung'), 'f'.repeat(40)];
  const file = join(app, 'release-manifest.json');
  const m = JSON.parse(readFileSync(file));
  m.labwired.sha = fake;
  writeFileSync(file, JSON.stringify(m, null, 2));
  const sums = readFileSync(join(app, 'SHA256SUMS'), 'utf8').split('\n').map((l) => (l.endsWith('  release-manifest.json') ? `${sha(readFileSync(file))}  release-manifest.json` : l)).join('\n');
  writeFileSync(join(app, 'SHA256SUMS'), sums);
  editPhat(to, (g) => { g.lab.sha = fake; g.id = g.id.replace(/-[0-9a-f]{8}-/, '-ffffffff-'); g.payload.sums = sha(sums); });
};

const part = process.env.PHAN;
try {
  const mine = copy('Hardware AI Studio');
  const phat = JSON.parse(readFileSync(join(mine, 'phat-hanh.json')));

  // 1. Những gói không được cài. Không gói nào để lại bản cài.
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const signed = (to) => { writeFileSync(join(to, 'phat-hanh.json.sig'), sign(null, readFileSync(join(to, 'phat-hanh.json')), privateKey).toString('base64')); writeFileSync(join(to, 'khoa-cong-khai.pem'), pem); };
  if (part !== 'chinh') {
  const bad = {
    'sửa một tệp chương trình': [1, (to) => appendFileSync(join(to, 'ung-dung/app/lab/apps/hardware-demo/start.mjs'), '\n')],
    'tải dở: thiếu một tệp': [1, (to) => rmSync(join(to, 'ung-dung/app/lab/apps/hardware-demo/start.mjs'))],
    'danh mục bị đổi': [1, (to) => appendFileSync(join(to, 'ung-dung/SHA256SUMS'), `${'0'.repeat(64)}  la.txt\n`)],
    'gói cho máy khác': [3, (to) => editPhat(to, (m) => { m.platform = 'win32-arm64'; })],
    'kênh public mà không ký': [1, (to) => editPhat(to, (m) => { m.channel = 'public'; })],
    'bản cách ly': [1, (to) => { const f = join(to, 'ung-dung/release-manifest.json'); writeFileSync(f, readFileSync(f, 'utf8').replace('"INTERNAL_PREVIEW"', '"QUARANTINED"')); }],
    'chữ ký sai': [1, (to) => { const { privateKey, publicKey } = generateKeyPairSync('ed25519'); writeFileSync(join(to, 'phat-hanh.json.sig'), sign(null, Buffer.from('khác'), privateKey).toString('base64')); writeFileSync(join(to, 'khoa-cong-khai.pem'), publicKey.export({ type: 'spki', format: 'pem' })); }],
  };
  for (const [name, [code, change]] of Object.entries(bad)) {
    const to = copy('hong', change);
    const r = await expect(code, to, ['install']);
    assert.ok(!existsSync(join(base, 'ca-nhan.json')) || !state().current, name);
    assert.match(r.said, code === 1 ? /FAIL: / : /BLOCKED: /, name);
    rmSync(to, { recursive: true, force: true });
    rmSync(join(base, 'versions'), { recursive: true, force: true }); // bản chép dở của lần hỏng
  }
  await expect(1, copy('hong', signed), ['install', '--khoa', '0'.repeat(64)]);
  step('Bảy gói hỏng và một gói ký bằng khóa khác đều bị từ chối, không để lại bản cài');
  }

  if (part !== 'hong') {
  // 2. Cài. Chưa nối client nào.
  await expect(3, mine, ['connect', 'codex']);
  const good = copy('đã ký', signed);
  const first = await expect(0, good, ['install', '--khoa', fingerprint(pem)]);
  report.times.install = first.ms;
  assert.match(first.said, /Chữ ký hợp lệ, đúng khóa đã đưa/);
  const now = state().current;
  assert.deepEqual([now.lab, now.cad, Object.keys(state().clients)], [phat.lab.sha, phat.cad.sha, []]);
  assert.match(first.said, /OWNER_CONNECTED: CHƯA THỬ/);
  assert.ok(!existsSync(p.handsOf('codex').configFile), 'Install không được đụng client');
  const pid = lock().pid;
  assert.ok(!windows || existsSync(shortcutFile(env)), 'Cài mà không có lối tắt');
  const twice = await expect(0, mine, ['install']);
  report.times.installAgain = twice.ms;
  assert.deepEqual([lock().pid, readdirSync(join(base, 'versions')).length], [pid, 1]);
  step('Cài từ gói đã ký, không đụng client; cài lại thì dùng luôn', `${first.ms} ms, ${twice.ms} ms`);

  // 3. Từ đây dùng công cụ đã cài, như khi gói tải về đã bị xóa.
  rmSync(good, { recursive: true, force: true });
  const kit = join(base, 'cong-cu', phat.id);
  const codex = p.handsOf('codex').configFile;
  const theirs = '# của tôi\nmodel = "x" # đừng đổi\n\n[mcp_servers.cua-nguoi-dung]\ncommand = "khac"\nenv = { KEY = "khoa-bi-mat" }\n';
  writeFileSync(codex, theirs);
  const look = await expect(3, kit, ['connect', 'codex']);
  assert.match(look.said, /\[mcp_servers\.hardware-studio-cad\]/);
  assert.equal(readFileSync(codex, 'utf8'), theirs, 'Xem trước không được ghi');
  const joined = await expect(0, kit, ['connect', 'codex', '--dong-y']);
  report.times.connectCodex = joined.ms;
  assert.ok(readFileSync(codex, 'utf8').startsWith(theirs));
  const wrote = readFileSync(codex, 'utf8');
  await expect(0, kit, ['connect', 'codex']);
  assert.equal(readFileSync(codex, 'utf8'), wrote);
  const kept = readdirSync(join(base, 'sao-luu')).map((d) => join(base, 'sao-luu', d, 'codex-config.toml')).filter((f) => existsSync(f));
  assert.equal(readFileSync(kept[0], 'utf8'), theirs, 'Bản sao lưu phải là đúng tệp cũ');
  report.times.verifyCodex = (await expect(0, kit, ['verify', 'codex'])).ms;
  step('Codex không có dòng lệnh: xem trước, đồng ý, ghi đúng hai mục, sao lưu, chạy lại không ghi');

  // 4. Client thứ hai hỏng thì client đầu còn nguyên.
  const { configFile: desk } = p.handsOf('desktop');
  await expect(3, kit, ['connect', 'desktop']);
  mkdirSync(dirname(desk), { recursive: true });
  const foreign = JSON.stringify({ preferences: { của: 'Ân' }, mcpServers: { 'hardware-studio-cad': { command: 'D:\\khac.exe', args: [], env: { KEY: 'khoa-bi-mat' } } } });
  writeFileSync(desk, foreign);
  await expect(3, kit, ['connect', 'desktop']);
  assert.deepEqual([readFileSync(desk, 'utf8'), readFileSync(codex, 'utf8')], [foreign, wrote]);
  await expect(0, kit, ['verify', 'codex']);
  writeFileSync(desk, JSON.stringify({ preferences: { của: 'Ân' }, mcpServers: { khac: { command: 'x', args: [], env: { KEY: 'khoa-bi-mat' } } } }));
  report.times.connectDesktop = (await expect(0, kit, ['connect', 'desktop'])).ms;
  report.times.verifyDesktop = (await expect(0, kit, ['verify', 'desktop'])).ms;
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(desk)).mcpServers).sort(), ['hardware-studio-cad', 'hardware-studio-lab', 'khac']);
  step('Claude Desktop: mục lạ cùng tên thì dừng, client đầu còn nguyên; hết xung đột thì nối được');
  if (claudeBin) {
    const c = p.handsOf('claude');
    c.theirs.add('khac', 'x');
    report.times.connectClaude = (await expect(0, kit, ['connect', 'claude'])).ms;
    await expect(0, kit, ['verify', 'claude']);
    for (const k of ['cad', 'lab']) assert.equal(c.entry(k).code, 0);
    await expect(0, kit, ['disconnect', 'claude']);
    for (const k of ['cad', 'lab']) assert.equal(c.entry(k).code, 1);
    assert.equal(c.theirs.get('khac').code, 0);
    step('Claude Code: nối, kiểm, ngắt; mục khác còn nguyên');
  }

  // 5. Có bản vẽ, đổi sang bản khác, rồi quay lại khi một client đang giữ kho.
  await p.store((s) => s.call('cad_create_digit', { name: 'Bản vẽ của tôi' }), 'codex');
  const workspaces = join(base, 'workspaces');
  const drawn = tree(join(workspaces, 'v1/cad'));
  assert.ok(drawn.length);
  const second = copy('bản khác', otherVersion);
  await expect(3, second, ['install']);
  assert.equal(state().current.id, phat.id, 'Không có --doi-ban thì không được đổi');
  await expect(0, second, ['install', '--doi-ban']);
  assert.match(state().current.id, /ffffffff/);
  assert.ok(readFileSync(codex, 'utf8').includes('ffffffff'), 'Client đã nối phải theo bản mới');
  assert.deepEqual(tree(join(workspaces, 'v1/cad')), drawn);
  const rolled = await p.store(async () => {
    try { process.kill(lock().pid); } catch { /* đã tắt */ }
    for (let i = 0; i < 50 && existsSync(join(base, 'dang-chay.json')); i += 1) await new Promise((ok) => { setTimeout(ok, 200); });
    return cai(kit, ['rollback']);
  }, 'codex');
  assert.equal(rolled.exit, 3, rolled.said);
  assert.match(rolled.said, /đang mở kho/);
  assert.deepEqual([/ffffffff/.test(state().current.id), tree(join(workspaces, 'v1/cad'))], [true, drawn]);
  await expect(0, kit, ['rollback']);
  assert.equal(state().current.id, phat.id);
  assert.ok(!readFileSync(codex, 'utf8').includes('ffffffff'));
  assert.deepEqual(tree(join(workspaces, 'v1/cad')), drawn);
  step('Đổi bản phải xin; quay lại bị chặn khi client đang giữ kho, đóng client rồi thì quay lại được, bản vẽ nguyên từng byte');

  // 6. Ngắt một client, rồi gỡ. Bản vẽ và mục của người khác còn nguyên.
  await expect(0, kit, ['disconnect', 'desktop']);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(desk)).mcpServers), ['khac']);
  assert.ok(readFileSync(codex, 'utf8').includes('hardware-studio-lab'));
  const app = lock().pid;
  await expect(0, kit, ['uninstall']);
  assert.deepEqual([readFileSync(codex, 'utf8'), alive(app), readdirSync(join(base, 'versions')), state().current], [theirs, false, [], null]);
  assert.deepEqual(tree(join(workspaces, 'v1/cad')), drawn);
  assert.ok(!windows || !existsSync(shortcutFile(env)), 'Gỡ mà còn lối tắt');
  await expect(3, kit, ['uninstall']);
  await expect(0, mine, ['install']);
  assert.deepEqual(tree(join(workspaces, 'v1/cad')), drawn);
  step('Ngắt một client, gỡ, cài lại: config.toml về đúng tệp cũ, bản vẽ còn nguyên');

  // 7. Máy đã có bản cá nhân tự dựng của đúng cặp commit: chỉ dùng lại, không cài thêm.
  if (personalApp) {
    await expect(0, kit, ['uninstall']);
    const id = `${phat.id}-tu-dung`;
    copyTree(personalApp, join(base, 'versions', id));
    const sums = sha(readFileSync(join(personalApp, 'SHA256SUMS')));
    const v = { root: join(base, 'versions', id), id, lab: phat.lab.sha, cad: phat.cad.sha, sums, contract: now.contract, signed: false };
    writeFileSync(join(base, 'ca-nhan.json'), JSON.stringify({ ...state(), current: v, receipts: { [sums]: { id, lab: v.lab, cad: v.cad, at: '2026-01-01T00:00:00Z' } } }));
    const r = await expect(0, mine, ['install']);
    assert.match(r.said, /đã có sẵn đúng cặp commit này/);
    assert.deepEqual([state().current.id, readdirSync(join(base, 'versions'))], [id, [id]]);
    await expect(3, mine, ['uninstall']);
    assert.ok(existsSync(join(base, 'versions', id)));
    step('Có sẵn bản cá nhân cùng cặp commit: dùng lại, và Uninstall không đụng vào nó');
  }
  }
  p.sameMachine();
  p.finish();
} catch (error) { p.finish(error); }
