// SPDX-License-Identifier: MIT
// Đường của người mới, trên gói thật và trong hồ sơ tạm: cài, mở lại bằng công cụ đã cài, Kết nối, thêm client ngay
// trong Studio, chạy thử, đóng rồi mở lại, ngắt.
//
//   node e2e-noi.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// "Trợ lý" ở đây là một client MCP làm đúng câu mà màn hình đưa ra, không phải AI và không đăng nhập. Nó chứng minh
// Studio không tự nhận bừa và đường dây chạy được; nó KHÔNG phải CLIENT_VERIFIED.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { shortcutFile } from '../installer/loi-tat.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { compareStores } from '../../hardware-demo/cung-kho.mjs';
import { copyTree } from '../../hardware-demo/personal/place.mjs';
import toolkit from '../../hardware-demo/personal/smol-toml/index.cjs';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { lights, rule } from './luat-den.mjs';
import { launch } from './trinh-duyet.mjs';

const [gift, out] = process.argv.slice(2).map((x) => resolve(x));
const web = join(gift, 'ung-dung/app/lab/apps/hardware-demo/web');
if (!existsSync(join(web, 'ket-noi.js'))) { console.log('BLOCKED  Gói này dựng từ commit chưa có màn Kết nối mới'); process.exit(3); }
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, base, step, state, lock } = p;
Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA });
delete process.env.XDG_DATA_HOME;
const sha = (data) => createHash('sha256').update(data).digest('hex');
const NODE = windows ? 'node.exe' : 'node';
const store = join(base, 'workspaces/v1/cad');
const run = (from, ...args) => {
  const r = windows
    ? spawnSync(process.env.ComSpec, ['/d', '/s', '/c', `""${join(from, 'Cai-dat.cmd')}" ${args.join(' ')}"`], { env, encoding: 'utf8', windowsVerbatimArguments: true })
    : spawnSync([join(from, 'ung-dung/app/node', NODE), join(from, NODE)].find((f) => existsSync(f)), [join(from, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env, encoding: 'utf8' });
  p.log(`>>> ${args.join(' ')}: mã ${r.status}\n${r.stdout.trimEnd().replace(/^/gm, '    ')}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
};
const url = () => `http://127.0.0.1:${lock().port}`;
const api = async (path = '/api/state') => (await fetch(url() + path)).json();
const open = async (name, command, as) => { const s = new Session(as, { ...command, cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 60000, name: as }); await s.open(); return s; };
const wait = async (what, look, ms = 30000) => { for (const until = Date.now() + ms; Date.now() < until; await new Promise((ok) => { setTimeout(ok, 200); })) { const got = await look(); if (got) return got; } throw new Error(`Chờ quá lâu: ${what}`); };

/** Làm đúng bốn bước của câu nhờ, đọc mọi số từ chính câu đó. `stop` dừng sau bước ấy. */
async function assistant(text, cad, lab, { stop = 4 } = {}) {
  const [, project] = /cad_open với project "([^"]+)"/.exec(text);
  const [, path, from, to] = /đổi (\S+) từ ([\d.]+) thành ([\d.]+):/.exec(text);
  const [, preset] = /cấu hình (\S+) /.exec(text);
  const samples = /và dãy ([\d, ]+)\./.exec(text)[1].split(', ').map(Number);
  const opened = await cad.call('cad_open', { project });
  assert.equal(opened.draft.spec.shell.width, Number(from));
  const q = await cad.call('cad_propose', { project, version: opened.version, set: { [path]: Number(to) }, label: 'Thử kết nối' });
  await cad.call('cad_apply', { project, proposal: q.proposal, version: q.baseVersion });
  if (stop === 2) return { project };
  const file = await lab.call('lab_export_trace', { preset, samples });
  assert.equal((await lab.call('lab_verify_trace', { trace: file.trace })).status, 'match');
  const kept = await cad.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
  const leds = [];
  for (let sample = 1; sample <= samples.length; sample += 1) leds.push((await cad.call('cad_light_frame', { project, trace: kept.trace, sample, stateOnly: true })).led.on);
  lights(samples, file.trace.outputs, leds);
  assert.deepEqual(file.trace.outputs, rule(samples, 40, 60));
  return { project, samples, outputs: file.trace.outputs };
}

let browser;
const opened = [];
try {
  // 0. Client có sẵn việc của người khác.
  const { configFile: toml } = p.handsOf('codex');
  const theirs = '# của tôi\nmodel = "x"\n\n[mcp_servers.cua-nguoi-dung]\ncommand = "khac"\n';
  mkdirSync(dirname(toml), { recursive: true });
  writeFileSync(toml, theirs);
  const { configFile: desk } = p.handsOf('desktop');
  mkdirSync(dirname(desk), { recursive: true });
  writeFileSync(desk, JSON.stringify({ mcpServers: { khac: { command: 'x', args: [] } } }));

  run(gift, 'install');
  const phat = JSON.parse(readFileSync(join(gift, 'phat-hanh.json'), 'utf8'));
  const kit = join(base, 'cong-cu', phat.id);
  const lnk = shortcutFile(env);
  if (windows) {
    // Để Windows tự đọc lối tắt. PowerShell chỉ dùng ở phía phép thử; bộ cài không dùng.
    // Đọc qua Shell.Application: WScript.Shell đổi đường dẫn sang bảng mã ANSI nên trả rỗng khi thư mục có dấu tiếng Việt.
    const seen = spawnSync(p.PS5, ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; $s=(New-Object -ComObject Shell.Application).Namespace((Split-Path $env:LNK)).ParseName((Split-Path $env:LNK -Leaf)).GetLink; @($s.Path,$s.Arguments,$s.WorkingDirectory) | ConvertTo-Json -Compress'], { env: { ...env, LNK: lnk }, encoding: 'utf8' });
    assert.equal(seen.status, 0, seen.stderr);
    const plain = (x) => x.toLowerCase();
    assert.deepEqual(JSON.parse(seen.stdout).map(plain), [join(kit, 'Cai-dat.cmd'), 'mo', kit].map(plain));
    step('Lối tắt Start Menu: Windows đọc ra đúng tệp, tham số và thư mục, đường dẫn có dấu');
  }

  // 1. Trang đang phục vụ là trang của gói này: đúng hai commit, và từng tệp trang đúng mã trong gói.
  browser = await launch();
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  await page.goto(`${url()}/#/ket-noi`);
  await page.locator('#codex [data-levels]').waitFor();
  const { about, connect } = await api();
  assert.deepEqual([about.labwired, about.cad3d], [phat.lab.sha, phat.cad.sha]);
  const served = {};
  for (const name of readdirSync(web).filter((n) => /\.(js|css|html)$/.test(n))) {
    const r = await fetch(`${url()}/${name === 'index.html' ? '' : name}`);
    if (r.status !== 200) continue;
    served[name] = sha(Buffer.from(await r.arrayBuffer()));
    assert.equal(served[name], sha(readFileSync(join(web, name))), `${name} không phải tệp của gói`);
  }
  for (const must of ['index.html', 'app.js', 'connect.js', 'ket-noi.js', 'loi-nhac.js', 'style.css']) assert.ok(served[must], `Trang không phục vụ ${must}`);
  assert.equal(connect.canJoin, true);
  Object.assign(p.report, { build: phat.id, served });
  step('Trang đang mở là của gói này: đúng hai commit, từng tệp trang đúng mã băm', `${Object.keys(served).length} tệp`);

  // 2. Thêm Codex ngay trong Studio: xem trước, từ chối thì không ghi, đồng ý thì ghi đúng hai mục.
  const codex = page.locator('#codex');
  const level = (card, name) => page.locator(`#${card} [data-status="${name}"]`);
  await codex.locator('[data-ask]').click();
  await level('codex', 'Đã cấu hình').filter({ hasText: 'chưa có' }).waitFor({ timeout: 60000 });
  await codex.locator('[data-join]').click();
  const shown = await codex.locator('[data-consent="connect"]').innerText();
  for (const k of ['cad', 'lab']) { assert.ok(shown.includes(`hardware-studio-${k}`)); assert.ok(shown.includes(connect.servers[k].command)); }
  await codex.getByRole('button', { name: 'Không', exact: true }).click();
  assert.equal(readFileSync(toml, 'utf8'), theirs);
  await codex.locator('[data-join]').click();
  await codex.locator('[data-agree="connect"]').click();
  await level('codex', 'Đã cấu hình').filter({ hasText: 'đúng lệnh của bản này' }).waitFor({ timeout: 90000 });
  const text = readFileSync(toml, 'utf8');
  assert.ok(text.startsWith(theirs));
  const entries = toolkit.parse(text).mcp_servers;
  assert.deepEqual(Object.keys(entries).sort(), ['cua-nguoi-dung', 'hardware-studio-cad', 'hardware-studio-lab']);
  assert.match(await level('codex', 'Đúng kho đã được xác minh').innerText(), /Chưa xác minh/);
  assert.match(await level('codex', 'Đã chạy thử').innerText(), /Chưa thử/);
  step('Thêm Codex trong Studio: xem trước, từ chối không ghi, đồng ý thì đúng hai mục; hai mức cuối vẫn trống');
  await page.locator('#run-test').click();
  await page.locator('#test-result').filter({ hasText: 'tự kiểm OK' }).waitFor({ timeout: 90000 });
  assert.match(await level('codex', 'Hai máy chủ phản hồi').innerText(), /Chưa nói gì về trợ lý/);
  await page.screenshot({ path: join(out, '1-da-noi.png'), fullPage: true });

  // 3. Chạy thử. Xin phép trước; chưa đồng ý thì kho không có dự án nào.
  const began = Date.now();
  await codex.locator('[data-trial]').click();
  assert.equal((await api()).workshop.projects.length, 0);
  await codex.locator('[data-agree="trial"]').click();
  const t = (await wait('câu nhờ', async () => (await api()).connect.trials.codex?.prompt && api())).connect.trials.codex;
  await codex.locator('[data-watch]').waitFor();
  assert.equal(await codex.locator('.copy pre').first().innerText(), t.prompt);
  const link = await codex.locator('a[href^="codex://"]').getAttribute('href');
  assert.equal(new URL(link).searchParams.get('prompt'), t.prompt, 'Liên kết phải mã hóa đúng một lần');
  const args = (k) => ({ command: entries[`hardware-studio-${k}`].command, args: [...entries[`hardware-studio-${k}`].args] });
  // Hai mục trong config.toml, đọc lại từ tệp, là thứ duy nhất client này dùng.
  let [cad, lab] = await Promise.all([open('codex-cad', args('cad'), 'codex-mcp-client'), open('codex-lab', args('lab'), 'codex-mcp-client')]);
  opened.push(cad, lab);
  await assistant(t.prompt, cad, lab, { stop: 2 });
  await level('codex', 'Đúng kho đã được xác minh').filter({ hasText: 'đã sửa đúng bản nháp' }).waitFor({ timeout: 20000 });
  assert.match(await level('codex', 'Đã chạy thử').innerText(), /Chưa có kết quả/);
  step('Mới sửa số đo thì chỉ mức “đúng kho” sáng, “đã chạy thử” vẫn chờ');
  await codex.getByRole('button', { name: 'Dừng lần thử' }).click();
  await codex.locator('[data-trial]').click();
  await codex.locator('[data-agree="trial"]').click();
  const again = await wait('câu nhờ lần hai', async () => { const x = (await api()).connect.trials.codex; return x?.phase === 'waiting' && x.startedAt !== t.startedAt && x; });
  assert.equal(again.project, t.project, 'Thử lại phải dùng đúng bản nháp cũ');
  const did = await assistant(again.prompt, cad, lab);
  await level('codex', 'Đã chạy thử').filter({ hasText: `${did.samples.length} mẫu khớp` }).waitFor({ timeout: 30000 });
  for (const n of [2, 4]) await page.waitForFunction((src) => { const i = document.querySelector(`#codex img[src*="${src}"]`); return i?.complete && i.naturalWidth > 100; }, `codex-${n}.png`, { timeout: 30000 });
  assert.deepEqual(await codex.locator('figcaption').allInnerTexts(), ['Mẫu 2: số đọc 51, đèn tắt', 'Mẫu 4: số đọc 51, đèn sáng']);
  const { workshop, connect: { trials } } = await api();
  assert.deepEqual([workshop.projects.map((x) => x.id), trials.codex.standing], [[t.project], 'now']);
  p.report.times.trialMs = Date.now() - began;
  await page.screenshot({ path: join(out, '2-da-thu.png'), fullPage: true });
  const [shape] = await Promise.all([context.waitForEvent('page'), codex.getByRole('link', { name: 'Mở mô hình 3D' }).click()]);
  await shape.getByText(t.name ?? 'Thử kết nối').first().waitFor({ timeout: 20000 });
  await shape.screenshot({ path: join(out, '3-mo-hinh.png') });
  await shape.close();
  step('Chạy thử trọn vẹn: một bản nháp duy nhất, hai lần 51 khác nhau, mở được mô hình 3D', `${p.report.times.trialMs} ms, client MCP thử, không phải AI`);

  // 4. Kho song sinh: cùng dữ liệu, chép từ trước lần thử của Claude Desktop. Nó không được làm xanh.
  const twin = join(out, 'kho-song-sinh', 'cad');
  mkdirSync(dirname(twin), { recursive: true });
  await Promise.all(opened.splice(0).map((s) => s.close()));
  copyTree(store, twin);
  const card = page.locator('#desktop');
  await page.locator('#other-client').click().catch(() => {});
  await card.locator('[data-trial]').click();
  await card.locator('[data-agree="trial"]').click();
  const d = await wait('câu nhờ cho Claude Desktop', async () => { const x = (await api()).connect.trials.desktop; return x?.phase === 'waiting' && x; });
  assert.notEqual(d.project, t.project);
  const other = await open('song-sinh', { command: connect.servers.cad.command, args: [...connect.servers.cad.args.slice(0, -1), twin] }, 'claude-ai');
  const mine = await open('that', connect.servers.cad, 'claude-ai');
  opened.push(other, mine);
  assert.equal(await other.refusal('cad_open', { project: d.project }), 'notFound');
  const told = await compareStores(() => mine.call('cad_capabilities'), () => other.call('cad_capabilities'));
  assert.equal(told.verdict, 'other');
  await card.locator('[data-elsewhere]').click();
  await card.locator('[data-reconnect]').waitFor();
  assert.match(await level('desktop', 'Đúng kho đã được xác minh').innerText(), /đang mở kho khác/);
  // Đếm ở chính kho, không ở danh sách mà Studio đọc theo nhịp; rồi Studio phải hiện đúng danh sách đó.
  const inStore = (await mine.call('cad_list_projects')).projects.map((x) => x.project).sort();
  assert.deepEqual(inStore, [t.project, d.project].sort(), 'Nối nhầm kho không được sinh thêm bản vẽ');
  await wait('Studio hiện đúng hai bản nháp', async () => isDeepStrictEqual((await api()).workshop.projects.map((x) => x.id).sort(), inStore), 10000);
  await page.screenshot({ path: join(out, '4-nham-kho.png'), fullPage: true });
  await other.close();
  lab = await open('that-lab', connect.servers.lab, 'claude-ai');
  opened.push(lab);
  await assistant(d.prompt, mine, lab);
  await level('desktop', 'Đã chạy thử').filter({ hasText: 'mẫu khớp' }).waitFor({ timeout: 30000 });
  assert.match(await level('codex', 'Đã chạy thử').innerText(), /mẫu khớp/);
  step('Kho song sinh cùng dữ liệu bị phát hiện, không sinh thêm bản vẽ; về đúng kho thì cùng bản nháp chạy tiếp');

  // 5. Đóng, mở lại bằng công cụ đã cài (lối tắt gọi đúng lệnh này). Cổng và phiên được phép đổi, nội dung thì không.
  const last = (await mine.call('cad_list_projects')).projects.map((x) => [x.project, x.version]).sort();
  const was = await wait('Studio đọc xong lần sửa cuối', async () => { const x = await api(); return isDeepStrictEqual(x.workshop.projects.map((y) => [y.id, y.version]).sort(), last) && x; }, 10000);
  await Promise.all(opened.splice(0).map((s) => s.close()));
  await fetch(`${url()}/api/quit`, { method: 'POST', headers: { origin: url(), 'content-type': 'application/json' }, body: '{}' });
  await wait('ứng dụng tắt', () => !existsSync(join(base, 'dang-chay.json')));
  await page.goto('about:blank');
  if (windows) {
    const r = spawnSync(process.env.ComSpec, ['/d', '/s', '/c', `"start "" "${lnk}""`], { env, encoding: 'utf8', windowsVerbatimArguments: true });
    assert.equal(r.status, 0, r.stderr);
    await wait('ứng dụng mở từ lối tắt', async () => { try { return Object.values((await api()).parts).every((x) => x.status === 'ready'); } catch { return false; } }, 90000);
  } else run(kit, 'mo');
  await page.goto(`${url()}/#/ket-noi`);
  await level('codex', 'Đã chạy thử').filter({ hasText: 'mẫu khớp' }).waitFor({ timeout: 30000 });
  const now = await wait('đọc lại bản nháp của cả hai trợ lý', async () => { const x = await api(); return x.connect.trials.desktop.standing !== 'unknown' && x; });
  assert.ok(now.workshop.line);
  assert.notEqual(now.workshop.line, was.workshop.line, 'Phải là một phiên mới');
  assert.deepEqual([now.connect.trials.codex.standing, now.connect.trials.desktop.standing], ['earlier', 'earlier']);
  assert.deepEqual(now.workshop.projects.map((x) => [x.id, x.version, x.contentHash]).sort(), was.workshop.projects.map((x) => [x.id, x.version, x.contentHash]).sort());
  assert.match(await level('codex', 'Đúng kho đã được xác minh').innerText(), /Ứng dụng đã mở lại từ đó/);
  step('Đóng rồi mở lại: phiên mới, đúng hai bản nháp, đúng nội dung, và trang nói rõ kết quả là của lần trước');

  // 6. Ngắt trong Studio. Việc của người khác và bản nháp còn nguyên.
  await page.locator('#other-client').click().catch(() => {});
  await codex.locator('[data-ask]').click();
  await codex.locator('[data-leave]').click();
  await codex.locator('[data-agree="disconnect"]').click();
  await level('codex', 'Đã cấu hình').filter({ hasText: 'chưa có' }).waitFor({ timeout: 90000 });
  assert.equal(readFileSync(toml, 'utf8'), theirs);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(desk, 'utf8')).mcpServers), ['khac']);
  assert.equal((await api()).workshop.projects.length, 2);
  assert.ok(!state().clients.codex);
  assert.deepEqual(errors, []);
  step('Ngắt trong Studio: config.toml về đúng tệp cũ, bản nháp còn nguyên');
  p.finish();
} catch (error) {
  try { await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(out, 'hong.png'), fullPage: true }); } catch { /* trang đã đóng */ }
  p.finish(error);
} finally { await Promise.allSettled(opened.map((s) => s.close())); await browser?.close(); }
