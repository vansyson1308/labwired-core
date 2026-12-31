// SPDX-License-Identifier: MIT
// Người dùng nối lại bằng cấu hình cũ, mở thẳng hai máy chủ: câu trả lời còn mang đường dẫn của máy. Bộ cài phải nói ra,
// không tự sửa, và chỉ đổi sau khi người dùng đồng ý. Hồ sơ tạm; client là chương trình tự động, không phải Claude hay Codex.
//
//   node e2e-cau-hinh-cu.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './trinh-duyet.mjs';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile, sha256, windows } from '../../hardware-demo/e2e/profile.mjs';
import { NAMES } from '../../hardware-demo/clients.mjs';

const [gift, extension, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, base, step, state, lock } = p;
Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA });
delete process.env.XDG_DATA_HOME;
const node = join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node');
const cai = (want, ...args) => { const r = spawnSync(node, [join(gift, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env, encoding: 'utf8' }); p.log(`>>> ${args.join(' ')}: mã ${r.status}\n${r.stdout}`); assert.equal(r.status, want, r.stdout + r.stderr); return r.stdout; };
const { configFile } = p.handsOf('desktop');
const read = () => JSON.parse(readFileSync(configFile, 'utf8')).mcpServers;
const hash = () => sha256(readFileSync(configFile));
const open = async (name, command) => { const s = new Session(name, { ...command, cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 60000, name }); await s.open(); return s; };
/** Mọi câu trả lời của bài đọc và ghi ngắn, đúng như trợ lý nhận. */
async function lesson(name, command) {
  const s = await open(name, command);
  const said = [await s.call('cad_capabilities'), await s.call('cad_list_projects'), await s.call('cad_create_lightdock', { name })];
  await s.close();
  return JSON.stringify(said);
}
const mine = [p.user, base].flatMap((x) => [x, x.replaceAll('\\', '/'), x.replaceAll('\\', '\\\\')]);
const leaks = (text) => mine.some((x) => text.includes(x));

let browser;
try {
  mkdirSync(dirname(configFile), { recursive: true });
  writeFileSync(configFile, JSON.stringify({ mcpServers: { khac: { command: 'x', args: ['--giu'] } } }));
  cai(0, 'install');
  cai(0, 'connect', 'desktop');
  const right = read();
  assert.equal(leaks(await lesson('dung', right[NAMES.cad])), false);

  // Nối lại bằng tệp cấu hình sao lưu từ bản cũ: đúng lệnh mà bản trước hsa.agent-view.v1 ghi.
  const { check } = await import(pathToFileURL(join(gift, 'bo-cai/apps/hardware-demo/personal/app.mjs')));
  const { native } = await check(state().current.root, ['lenh'], join(base));
  writeFileSync(configFile, JSON.stringify({ mcpServers: { khac: right.khac, [NAMES.cad]: native.cad, [NAMES.lab]: native.lab } }));
  const old = hash();
  assert.equal(leaks(await lesson('cau-hinh-cu', read()[NAMES.cad])), true, 'Ca này phải tái hiện được chỗ lộ, không thì các bước sau không nói lên gì');
  step('Cấu hình cũ nối lại: câu trả lời còn đường dẫn của máy');

  // Mọi lệnh đọc, cài lại đúng bản và mở lại đều chỉ nói, không sửa.
  const seen = JSON.parse(cai(0, 'xem', 'desktop')).servers;
  assert.deepEqual(['cad', 'lab'].map((k) => [seen[k].status, seen[k].bare]), [['ours', true], ['ours', true]]);
  assert.match(cai(1, 'verify', 'desktop'), /còn mang đường dẫn thư mục của máy này\. Chưa đổi gì; bạn đồng ý đổi thì chạy Connect/);
  cai(0, 'install');
  cai(0, 'start');
  const entry = JSON.parse(readFileSync(join(extension, 'manifest.json'))).server.mcp_config.args[0].replace('${__dirname}', extension);
  // Session chỉ chuyển vài biến hệ thống; Claude Desktop thì có APPDATA, và tiện ích tìm tệp cấu hình ở đó.
  const s = await open('tien-ich', windows ? { command: process.execPath, args: [entry] } : { command: '/usr/bin/env', args: [`APPDATA=${env.APPDATA}`, process.execPath, entry] });
  const status = await s.call('studio_connection_status');
  await s.close();
  assert.deepEqual([status.status, status.oldEntries], ['already-connected', true]);
  assert.match(status.say, /Nothing was changed.*Chưa đổi gì/s);
  assert.equal(leaks(JSON.stringify(status)), false);
  assert.equal(hash(), old);
  step('Kiểm, cài lại, mở lại, hỏi tình trạng: đều nói còn lộ và không sửa một byte');

  // Trên màn Kết nối: thấy câu cảnh báo; bấm Nối rồi Thôi thì vẫn nguyên; đồng ý thì mới đổi.
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.goto(`http://127.0.0.1:${lock().port}/#/ket-noi`);
  const card = page.locator('#desktop');
  await page.locator('#other-client').click().catch(() => {});
  const warned = card.getByText(/câu trả lời gửi cho trợ lý còn mang đường dẫn của máy này/);
  if (!await warned.count()) await card.locator('[data-ask]').click();
  await warned.waitFor({ timeout: 30000 });
  await page.screenshot({ path: join(out, 'canh-bao.png') });
  await card.locator('[data-join="desktop"]').click();
  const consent = card.locator('[data-consent="connect"]');
  await consent.waitFor();
  assert.equal(hash(), old);
  await consent.getByRole('button').last().click();
  await consent.waitFor({ state: 'hidden' });
  assert.equal(hash(), old, 'Thôi mà cấu hình vẫn đổi');
  await card.locator('[data-join="desktop"]').click();
  await card.locator('[data-agree="connect"]').click();
  for (let i = 0; i < 120 && hash() === old; i += 1) await page.waitForTimeout(250);
  await warned.waitFor({ state: 'hidden', timeout: 30000 });
  const after = read();
  assert.deepEqual([after[NAMES.cad], after[NAMES.lab], after.khac], [right[NAMES.cad], right[NAMES.lab], right.khac]);
  const kept = readdirSync(join(base, 'sao-luu'), { recursive: true }).map((f) => join(base, 'sao-luu', f)).filter((f) => /claude_desktop_config/.test(f) && existsSync(f) && sha256(readFileSync(f)) === old);
  assert.ok(kept.length, 'Không thấy bản sao lưu đúng từng byte của cấu hình cũ');
  assert.equal(leaks(await lesson('sau-khi-doi', after[NAMES.cad])), false);
  step('Đồng ý trong Studio: hai mục được thay, cấu hình cũ có bản sao, mục khác giữ nguyên, câu trả lời hết đường dẫn');
  p.sameMachine();
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); }
if (process.exitCode) process.exit();
