// SPDX-License-Identifier: MIT
// Mất câu trả lời của một lệnh ghi ngay trong trang Studio, và tạo bản nháp trùng tên.
//
//   node e2e-chua-ro.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Cắt câu trả lời ở hai phía: lệnh đã tới ứng dụng và đã ghi, hoặc chưa từng tới. Trang không biết được là phía nào, nên phải nói
// đúng một câu, không tự gửi lại, không xóa gì, và chỉ chỗ để người dùng tự xem.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { launch } from './trinh-duyet.mjs';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, extension, out] = process.argv.slice(2).map((p) => resolve(p));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, step, lock } = p;
const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
const setup = (...args) => { const r = spawnSync(node, [cai, ...args], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout); };
const url = () => `http://127.0.0.1:${lock().port}`;
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
/** Ảnh PNG trắng, chỉ để có một bản vẽ. */
function picture(width, height, tone) {
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4); n.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body)); return Buffer.concat([n, body, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width, tone)]))))), chunk('IEND', Buffer.alloc(0))]);
}
const FIGURES = { 'plate.width': 100, 'plate.height': 70, 'plate.thickness': 4, 'a.diameter': 5, 'a.pitchX': 80, 'a.pitchY': 50, 'a.centerX': 0, 'a.centerY': 0, 'b.diameter': 3, 'b.pitchX': 30, 'b.pitchY': 20, 'b.centerX': 2, 'b.centerY': 1 };

let browser;
let session;
try {
  setup('install');
  const entry = JSON.parse(readFileSync(join(extension, 'manifest.json'))).server.mcp_config.args[0].replace('${__dirname}', extension);
  Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA });
  delete process.env.XDG_DATA_HOME;
  session = new Session('trung-ten', { command: process.execPath, args: [entry], cwd: out }, { log: join(out, 'mcp.txt'), timeoutMs: 60000, name: 'trung-ten' });
  await session.open();
  const all = async () => (await session.call('cad_list_projects')).projects;
  const named = async (name) => (await all()).filter((x) => x.name === name);

  // 1. Trùng tên: kho từ chối và chỉ đúng bản đã có. Nhờ vậy gửi lại một lệnh tạo đã ghi cũng không đẻ ra bản thứ hai.
  const TWIN = 'Trùng tên';
  const one = await session.call('cad_create_plate', { name: TWIN, set: FIGURES });
  const refused = await session.call('cad_create_plate', { name: TWIN, set: { ...FIGURES, 'plate.width': 110 } }).then(() => null, (e) => e.message);
  assert.ok(refused?.includes('nameTaken') && refused.includes(one.project), String(refused));
  assert.deepEqual((await named(TWIN)).map((x) => x.project), [one.project]);
  const two = await session.call('cad_create_plate', { name: `${TWIN} 2`, set: { ...FIGURES, 'plate.width': 110 } });
  assert.notEqual(one.project, two.project);
  setup('start');
  // Mở ứng dụng là so 1.600 tệp rồi mở ba máy chủ; máy CI chậm có lần mất quá 15 giây. Chờ riêng phần đó, để 15 giây bên dưới chỉ đo trang.
  const began = Date.now();
  const api = async () => (await fetch(`${url()}/api/state`)).json();
  while (Object.values((await api()).parts).some((x) => x.status !== 'ready')) {
    if (Date.now() - began > 90000) throw new Error(`Ứng dụng chưa sẵn sàng sau 90 giây: ${JSON.stringify((await api()).parts)}`);
    await pause(200);
  }
  p.log(`Ứng dụng sẵn sàng sau ${((Date.now() - began) / 1000).toFixed(1)} giây`);
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(15000);
  await page.goto(`${url()}/#/du-an`);
  for (const [x, name] of [[one, TWIN], [two, `${TWIN} 2`]]) {
    const row = page.locator(`#project-list tr[data-project="${x.project}"]`);
    await row.waitFor().catch(async (error) => { const { parts, workshop } = await api(); throw new Error(`Trang không hiện ${x.project}. Kho: ${JSON.stringify([workshop.trouble, workshop.readAt, workshop.projects.map((k) => k.id), Object.values(parts).map((k) => k.status)])}`, { cause: error }); });
    assert.deepEqual([await row.locator('a').first().textContent(), await row.locator('code').first().textContent()], [name, x.project]);
  }
  await page.screenshot({ path: join(out, 'trung-ten.png') });
  step('Trùng tên: kho từ chối, chỉ đúng ID của bản đã có, bản cũ còn nguyên; đổi tên thì ra ID mới và Studio hiện cả hai kèm ID', [one.project, two.project].join(', '));

  // 2 và 3. Cắt câu trả lời của lệnh tạo, sau khi ứng dụng đã ghi, rồi trước khi lệnh tới ứng dụng.
  const posts = [];
  page.on('request', (r) => { if (r.method() === 'POST') posts.push(new URL(r.url()).pathname); });
  const says = async () => {
    await page.locator('#wrong[data-unsure]').waitFor();
    const text = await page.locator('#wrong').textContent();
    assert.match(text, /^Chưa xác định đã lưu hay chưa/);
    assert.doesNotMatch(text, /không thay đổi|đã hủy|chưa lưu gì/i);
  };
  const create = async (name, tone, lose) => {
    await page.goto(`${url()}/#/ban-ve`);
    await page.setInputFiles('#picture', { name: `${name}.png`, mimeType: 'image/png', buffer: picture(64, 48, tone) });
    await page.locator('#drawing-head .sheet').waitFor();
    if (!(await page.locator('#way-hand').evaluate((d) => d.open))) await page.click('#way-hand summary');
    for (const [k, v] of Object.entries(FIGURES)) await page.fill(`#manual [name="${k}"]`, String(v));
    const title = await page.inputValue('#manual [name="name"]');
    posts.length = 0;
    await page.route('**/api/create', lose);
    await page.click('#manual button');
    await says();
    await page.unroute('**/api/create');
    return title;
  };
  const before = (await all()).map((x) => x.project);
  const kept = await create('da-ghi', 255, async (route) => { await route.fetch(); await route.abort('connectionreset'); });
  await pause(4000);
  assert.deepEqual(posts.filter((x) => x === '/api/create'), ['/api/create']);
  const [made, ...more] = await named(kept);
  assert.ok(made && !more.length, 'Phải có đúng một bản');
  // Kho đọc lại, thấy dự án mang mã của bản vẽ này thì trang tự mở nó. Câu báo phải còn: mã đó không nói ai đã ghi.
  await page.waitForFunction((id) => location.hash === `#/du-an/${id}`, made.project);
  await says();
  await page.click('#see-projects');
  assert.equal(await page.locator('#wrong').isVisible(), false);
  await page.locator(`#project-list tr[data-project="${made.project}"]`).waitFor();
  assert.deepEqual((await all()).map((x) => x.project).filter((x) => x !== made.project).sort(), before.sort());
  step('Đã ghi nhưng mất câu trả lời: nói chưa xác định, không gửi lại, trang mở dự án mà câu báo còn nguyên; bấm Xem dự án thấy đúng một bản', made.project);

  const lost = await create('chua-toi', 200, (route) => route.abort('connectionreset'));
  await pause(4000);
  assert.ok(await page.locator('#wrong[data-unsure]').isVisible(), 'Không có bản nào để mở thì câu báo phải còn đó');
  await page.screenshot({ path: join(out, 'chua-ro.png') });
  assert.deepEqual(posts.filter((x) => x === '/api/create'), ['/api/create']);
  assert.deepEqual(await named(lost), []);
  await page.click('#see-projects');
  await page.locator(`#project-list tr[data-project="${made.project}"]`).waitFor();
  assert.equal(await page.locator('#project-list tr', { hasText: lost }).count(), 0);
  step('Lệnh chưa từng tới ứng dụng: vẫn đúng một câu đó, không gửi lại, danh sách cho thấy chưa có bản nào');

  // Lệnh của trang chưa tới, mà một phiên khác vừa tạo dự án khác số cho cùng bản vẽ: trang mở dự án đó, không được coi là đã lưu.
  let theirs;
  const own = await create('phien-khac', 150, async (route) => {
    const { name } = route.request().postDataJSON();
    theirs = await session.call('cad_create_plate', { name: `${name} của phiên khác`, set: { ...FIGURES, 'plate.width': 111 } });
    await route.abort('connectionreset');
  });
  await page.waitForFunction((id) => location.hash === `#/du-an/${id}`, theirs.project);
  await pause(4000);
  await says();
  await page.screenshot({ path: join(out, 'phien-khac.png') });
  assert.deepEqual(await named(own), []);
  assert.deepEqual(posts.filter((x) => x === '/api/create'), ['/api/create']);
  step('Phiên khác tạo dự án cho cùng bản vẽ trong lúc lệnh của trang bị mất: trang mở dự án đó nhưng vẫn nói chưa xác định', theirs.project);

  // 4. Lưu mốc rồi mất câu trả lời.
  await page.goto(`${url()}/#/du-an/${made.project}`);
  // Vai người bấm duyệt trên trang CAD của dự án thử, đúng nút mà người dùng bấm. Không có đường nào khác để lưu mốc.
  await page.locator('#save-revision[disabled]').waitFor();
  const [cad] = await Promise.all([page.context().waitForEvent('page'), page.click('#review')]);
  await cad.locator('#state[data-state="pending"]').waitFor();
  for (const box of await cad.locator('input[data-confirm]').all()) await box.check();
  await cad.click('#approve');
  await cad.locator('#state[data-state="approved"]').waitFor();
  await cad.close();
  await page.locator('#save-revision:not([disabled])').waitFor();
  posts.length = 0;
  await page.route('**/api/revision', async (route) => { await route.fetch(); await route.abort('connectionreset'); });
  await page.click('#save-revision');
  await says();
  await page.unroute('**/api/revision');
  await pause(4000);
  assert.deepEqual(posts.filter((x) => x === '/api/revision'), ['/api/revision']);
  const { workshop } = await (await fetch(`${url()}/api/state`)).json();
  assert.equal(workshop.projects.find((x) => x.id === made.project).revisions.length, 1);
  step('Lưu mốc rồi mất câu trả lời: chưa xác định, đúng một mốc, không gửi lại');

  // 5. Lệnh chỉ đọc hỏng thì không được nói như trên: không có gì để mà chưa rõ.
  await page.goto(`${url()}/#/du-an`);
  await page.route('**/api/refresh', (route) => route.abort('connectionreset'));
  await page.click('#project-list button:has-text("Đọc lại kho")');
  await page.locator('#wrong', { hasText: 'Không nhận được câu trả lời của ứng dụng.' }).waitFor();
  assert.equal(await page.locator('#wrong[data-unsure]').count(), 0);
  step('Lệnh chỉ đọc hỏng: báo lỗi thường, không nói chưa rõ đã lưu');
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); await session?.close().catch(() => {}); }
if (process.exitCode) process.exit();
