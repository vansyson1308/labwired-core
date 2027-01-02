// SPDX-License-Identifier: MIT
// Thử ba cảnh của trang demo, trên bản có máy chủ và trên tệp HTML mở thẳng từ ổ đĩa: node e2e-demo.mjs THƯ_MỤC_RA.
// Số kỳ vọng viết tay từ yêu cầu và phép tính tay, không đọc từ mã của trang.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { render } from '../site/dung.mjs';
import { serve } from '../site/xem-thu.mjs';
import { launch } from './trinh-duyet.mjs';

const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
const report = { steps: [], status: 'failed', at: new Date().toISOString(), platform: `${process.platform}-${process.arch}` };
const step = (s) => { report.steps.push(s); console.log(`ĐẠT  ${s}`); };
render({ out: join(out, 'trang'), release, kind: 'preview', oneFile: join(out, 'mot-tep') });
const site = await serve(join(out, 'trang'));
// Tệp đơn chép sang một thư mục khác, có dấu cách và chữ có dấu, không có gì bên cạnh.
const alone = join(mkdtempSync(join(tmpdir(), 'may sạch ')), 'Tải về');
mkdirSync(alone);
for (const f of ['Xem-demo.html', 'View-demo.en.html']) copyFileSync(join(out, 'mot-tep', f), join(alone, f));
const file = (f) => pathToFileURL(join(alone, f)).href;
const browser = await launch();
report.browser = browser.version();

// Tổng kiểm chạy phép này song song với các phép mở ứng dụng, và trên Windows CI có lần hệ điều hành không cấp nổi một kết nối
// (net::ERR_NO_BUFFER_SPACE): yêu cầu chưa tới máy chủ của trang. Đường mạng thật được đo ở lượt đầu và ở e2e-trang.mjs.
// Các ca còn lại đo trang, nên nhận đúng những tệp đó thẳng từ ổ đĩa.
const fromDisk = (r) => { const { pathname } = new URL(r.request().url()); const f = join(out, 'trang', pathname.endsWith('/') ? `${pathname}index.html` : pathname); return existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); };
const lost = [];
const open = async (url, { init, route, wire = false, viewport = { width: 1440, height: 900 }, ...options } = {}) => {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', ...options });
  if (!wire) await context.route(`${new URL(site.url).origin}/**`, fromDisk);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.errors = []; page.asked = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('request', (r) => /^(data|blob):/.test(r.url()) || page.asked.push(r.url()));
  page.on('requestfailed', (r) => lost.push(`${new URL(r.url()).pathname.split('/').at(-1)} ${r.failure()?.errorText}`));
  if (init) await page.addInitScript(init);
  if (route) await page.route('**/mau.js', route);
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.ready);
  return page;
};
/** Đếm điểm ảnh sáng và điểm ảnh đỏ trong khung 3D, đọc ngay sau khi vẽ. */
const pixels = (page, id) => page.evaluate((stage) => {
  const v = globalThis.khung[stage];
  v.draw();
  const { gl, canvas: c } = v;
  const d = new Uint8Array(c.width * c.height * 4);
  gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, d);
  let [glow, red, drawn] = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { if (d[i] > 235 && d[i + 1] > 170 && d[i + 2] < d[i]) glow += 1; if (d[i] > 120 && d[i + 1] < 60 && d[i + 2] < 60) red += 1; if (d[i] + d[i + 1] + d[i + 2]) drawn += 1; }
  return { glow, red, drawn };
}, id);
const press = (page, selector) => page.locator(selector).click();
const label = (page) => page.locator('#frame-label').innerText();

try {
  for (const [where, url] of [['máy chủ', site.url], ['tệp mở từ ổ đĩa, không mạng', file('Xem-demo.html')]]) {
    const local = url.startsWith('file:');
    const page = await open(url, { offline: local, wire: true });
    // Cảnh 1.
    const seen = [];
    for (let i = 1; i <= 5; i += 1) { await page.locator('#keo').fill(String(i)); seen.push([await label(page), (await pixels(page, 'mo-phong-stage')).glow > 20]); }
    assert.deepEqual(seen, [['Mẫu 1/5, mức sáng 80, đèn TẮT', false], ['Mẫu 2/5, mức sáng 51, đèn TẮT', false], ['Mẫu 3/5, mức sáng 20, đèn SÁNG', true], ['Mẫu 4/5, mức sáng 51, đèn SÁNG', true], ['Mẫu 5/5, mức sáng 80, đèn TẮT', false]]);
    const twin = [];
    for (const n of [2, 4, 2]) { await press(page, `[data-twin="${n}"]`); twin.push([await label(page), await page.locator('#vi-sao').innerText()]); }
    assert.deepEqual(twin[0], twin[2]);
    assert.match(twin[0][0], /51, đèn TẮT/); assert.match(twin[1][0], /51, đèn SÁNG/);
    for (const [, why] of twin) { assert.match(why, /giữ trạng thái cũ/); assert.equal(why.match(/[.?!]/g).length, 1); }
    // Bằng chứng: đúng tệp ELF của bài LightDock, đúng dãy, và trình duyệt tự tính lại mã.
    await press(page, '#mo-phong summary');
    const proof = await page.locator('#chung-cu').innerText();
    for (const must of ['026ce3e1', '984ec720', '8a634c68', 'ADC0 = 51', 'PB5 = 0', release.lab.sha, release.cad.sha]) assert.ok(proof.includes(must), must);
    assert.match(await page.locator('#ma').innerText(), /vừa tính lại \d+ mã SHA-256.*khớp/);
    // Cảnh 2. Vai bo mạch rộng hơn khe đế 2 mm mỗi bên, dài 8 mm, dày 2,4 mm: 2 × 2 × 8 × 2,4 = 76,8 mm³.
    const verdict = () => page.locator('#ket-luan').innerText();
    assert.match(await verdict(), /Vừa/);
    assert.equal((await pixels(page, 'thu-vo-stage')).red, 0);
    await press(page, '[data-shell=hep]');
    assert.match(await verdict(), /Chưa đạt[\s\S]*76,8 mm³[\s\S]*0,2 mm, cần ít nhất 0,5 mm/);
    assert.ok((await pixels(page, 'thu-vo-stage')).red > 100);
    assert.match(await page.locator('#thu-vo-stage .tag').innerText(), /Vướng 76,8 mm³/);
    assert.equal(await page.locator('#vo-geometry').innerText(), 'Chưa đạt');
    if (!local) await page.locator('#thu-vo').screenshot({ path: join(out, 'vo-70.png') });
    await press(page, '[data-shell=sua]');
    assert.match(await verdict(), /Vừa/);
    assert.match(await page.locator('#so-do').innerText(), /70 mm[\s\S]*x = 9 mm[\s\S]*0 mm³/);
    assert.equal((await pixels(page, 'thu-vo-stage')).red, 0);
    const turn = () => page.evaluate(() => globalThis.khung['thu-vo-stage'].cam.yaw);
    const yaw = await turn();
    await press(page, '#thu-vo-tools [data-act=right]');
    assert.notEqual(await turn(), yaw);
    await press(page, '#dat-lai');
    assert.deepEqual([await turn(), /80 mm/.test(await page.locator('#thu-vo-label').innerText())], [yaw, true]);
    for (const must of ['Đang xem trước, chưa áp dụng', 'Chưa làm', 'Chỉ người dùng tự duyệt']) assert.ok((await page.locator('#thu-vo .checks').innerText()).includes(must));
    // Cảnh 3.
    const heads = [];
    for (const id of ['chat', 'code', 'codex', 'antigravity']) {
      await press(page, `[data-host=${id}]`);
      const box = await page.locator('#host').innerText();
      for (const must of ['Đã thử', 'Chưa thử', 'Cần có', 'Cách gỡ', 'hỏi bạn xác nhận']) assert.ok(box.includes(must), `${id}: ${must}`);
      assert.equal(await page.locator('#host button:disabled').innerText(), 'Tải bộ cài');
      const ask = await page.locator('#cau-thu').inputValue();
      assert.ok(ask.includes('Mô phỏng dãy 80, 51, 20, 51, 80') && ask.includes('Dừng ở xem trước, chưa áp dụng thay đổi.') && ask.includes('đang mở kho nào'));
      assert.doesNotMatch(ask, /76[,.]8|mount|14|\b9\b|cad_|lab_|ngưỡng|đang tắt|đang bật/, 'lời nhắc không được mang đáp án hay tên công cụ');
      heads.push(ask.split('\n')[0]);
    }
    assert.equal(new Set(heads).size, 4);
    assert.deepEqual(page.errors, []);
    assert.ok(page.asked.every((u) => u.startsWith(local ? 'file:' : new URL(site.url).origin)), page.asked.join());
    if (local) { await page.locator('#lang').click(); await page.waitForFunction(() => document.documentElement.lang === 'en' && document.documentElement.dataset.ready); assert.match(await page.locator('h1').innerText(), /Design a lamp/); }
    await page.context().close();
    step(`Ba cảnh trên ${where}: năm mẫu, hai lần 51, vỏ 80, 70 vướng và 70 đã sửa, bốn trợ lý`);
  }

  // Phát: dừng ở đúng hai lần 51.
  let page = await open(site.url);
  await press(page, '#xem');
  await page.waitForFunction(() => document.getElementById('phat').textContent === 'Đi tiếp', null, { timeout: 5000 });
  assert.match(await label(page), /Mẫu 2\/5/);
  await press(page, '#phat');
  await page.waitForFunction(() => document.getElementById('frame-label').textContent.startsWith('Mẫu 4') && document.getElementById('phat').textContent === 'Đi tiếp', null, { timeout: 6000 });
  await press(page, '#phat');
  assert.deepEqual([(await label(page)).slice(0, 7), await page.locator('#phat').innerText()], ['Mẫu 5/5', 'Phát lại từ đầu']);
  // Giảm chuyển động: đổi trạng thái là tới ngay, không có khung chuyển tiếp.
  await press(page, '#levels [data-sample="3"]');
  assert.equal(await page.evaluate(() => globalThis.khung['mo-phong-stage'].now.glow), 1);
  step('Phát và dừng ở mẫu 2 và mẫu 4; giảm chuyển động thì không có hoạt ảnh');

  // WebGL mất rồi trở lại: ảnh dự phòng của đúng mẫu thế chỗ, rồi khung vẽ lại đúng trạng thái đã đổi trong lúc mất.
  await page.evaluate(() => { const v = globalThis.khung['mo-phong-stage']; globalThis.mat = v.gl.getExtension('WEBGL_lose_context'); globalThis.mat.loseContext(); });
  await page.waitForFunction(() => document.getElementById('mo-phong-stage').dataset.gl === 'lost');
  assert.ok(await page.locator('#mo-phong-stage img').isVisible() && !(await page.locator('#mo-phong-stage canvas').isVisible()));
  assert.match(await page.locator('#mo-phong .nogl').innerText(), /vừa ngắt phần vẽ 3D/);
  await press(page, '[data-twin="4"]');
  assert.match(await page.locator('#mo-phong-stage img').getAttribute('src'), /sang-51/);
  await page.evaluate(() => globalThis.mat.restoreContext());
  await page.waitForFunction(() => document.getElementById('mo-phong-stage').dataset.gl === 'on');
  assert.ok((await pixels(page, 'mo-phong-stage')).glow > 20);
  assert.equal(await page.locator('#mo-phong .nogl').innerText(), '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
  step('Mất WebGL rồi phục hồi');

  page = await open(site.url, { init: () => { HTMLCanvasElement.prototype.getContext = () => null; } });
  const pictures = [];
  for (const n of [1, 2, 3, 4, 5]) { await press(page, `#levels [data-sample="${n}"]`); pictures.push(/anh\/([\w-]+)\.webp/.exec(await page.locator('#mo-phong-stage img').getAttribute('src'))[1]); }
  for (const s of ['goc', 'hep', 'sua']) { await press(page, `[data-shell=${s}]`); pictures.push(/anh\/([\w-]+)\.webp/.exec(await page.locator('#thu-vo-stage img').getAttribute('src'))[1]); }
  assert.deepEqual(pictures, ['tat-80', 'tat-51', 'sang-20', 'sang-51', 'tat-80', 'vo-80', 'vo-70-vuong', 'vo-70-sua']);
  assert.ok(await page.locator('#hero-stage img').evaluate((i) => i.complete && i.naturalWidth === 960));
  assert.match(await page.locator('#mo-phong .nogl').innerText(), /không vẽ được 3D/);
  assert.match(await page.locator('#ket-luan').innerText(), /Vừa/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
  step('Không có WebGL: ảnh đúng từng trạng thái, số liệu và nút vẫn dùng được');

  // Dữ liệu thiếu hoặc bị sửa: khóa đúng cảnh, không hiện số.
  const good = readFileSync(join(out, 'trang/connect/mau.js'), 'utf8');
  const edit = (change) => { const d = JSON.parse(good.slice(good.indexOf('{'), good.lastIndexOf(';'))); change(d); return (r) => r.fulfill({ contentType: 'text/javascript', body: `export const DEMO = ${JSON.stringify(d)};` }); };
  const cases = {
    'không tải được': [(r) => r.abort(), true, true],
    'đèn bị sửa': [edit((d) => { d.frames[1].lamp = 1; }), true, false],
    'trace bị sửa': [edit((d) => { d.signal.text = d.signal.text.replace('80', '81'); }), true, null],
    'khác tệp ELF': [edit((d) => { d.elf.sha256 = 'ab'.repeat(32); }), true, false],
    'thiếu một bản vỏ': [edit((d) => { d.states.pop(); }), false, true],
    'lưới bị thay': [edit((d) => { const [a, b] = Object.keys(d.meshes); d.meshes[a] = d.meshes[b]; }), true, true],
  };
  for (const [name, [route, signal, shape]] of Object.entries(cases)) {
    page = await open(site.url, { route });
    for (const [scene, notice, want] of [['mo-phong', 'mo-phong-thieu', signal], ['thu-vo', 'thu-vo-thieu', shape]]) {
      if (want === null) continue;
      assert.equal(await page.locator(`#${notice}`).isVisible(), want, `${name}: ${scene}`);
      assert.equal(await page.locator(`#${scene} button:not(:disabled), #${scene} input:not(:disabled)`).count() === 0, want, `${name}: nút của ${scene}`);
    }
    if (signal) { assert.equal(await label(page), ''); assert.equal(await page.locator('#xem').getAttribute('aria-disabled'), 'true'); }
    if (shape) assert.equal(await page.locator('#ket-luan').innerText(), '');
    assert.ok(await page.locator('[data-host=codex]').isEnabled());
    await page.context().close();
  }
  step(`Dữ liệu hỏng: ${Object.keys(cases).join(', ')} đều bị khóa`);

  // Ứng dụng không mở: nhắc sao chép. Bộ nhớ tạm bị chặn: chữ được chọn sẵn.
  page = await open(`${site.url}#codex/new`, { init: () => { document.addEventListener('click', (e) => { if (e.target.closest?.('a[data-open]')) e.preventDefault(); }, true); Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('chặn')) } }); } });
  await press(page, '[data-way=source]');
  await press(page, '#panel a[data-open]');
  await page.getByText('Chưa thấy ứng dụng mở ra').waitFor({ timeout: 5000 });
  await press(page, '[data-copy=cau-thu]');
  await page.getByText('bấm Ctrl+C').waitFor();
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a.value.slice(a.selectionStart, a.selectionEnd); }), await page.locator('#cau-thu').inputValue());
  await page.context().close();
  step('Không mở được ứng dụng và bị chặn sao chép đều có lối đi');

  // Chỉ bàn phím: từ đầu trang tới nút xem, đổi mẫu bằng thanh kéo, xoay mô hình.
  page = await open(site.url);
  const tab = async (test) => { for (let i = 0; i < 40; i += 1) { await page.keyboard.press('Tab'); if (await page.evaluate(test)) return; } throw new Error(`không tới được bằng Tab: ${test}`); };
  await tab(() => document.activeElement.id === 'xem');
  await tab(() => document.activeElement.id === 'keo');
  await page.keyboard.press('ArrowRight');
  assert.match(await label(page), /Mẫu 3\/5/);
  assert.match(await page.locator('#keo').getAttribute('aria-valuetext'), /mức sáng 20, đèn SÁNG/);
  await tab(() => document.activeElement.dataset.shell === 'hep');
  await page.keyboard.press('Enter');
  assert.match(await page.locator('#ket-luan').innerText(), /Chưa đạt/);
  await tab(() => document.activeElement.closest?.('#thu-vo-stage'));
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('0');
  await page.context().close();
  step('Đi qua hai cảnh bằng bàn phím');

  for (const [width, height] of [[360, 780], [768, 1024], [1440, 900]]) for (const [lang, url] of [['vi', site.url], ['en', `${site.url}en/`]]) {
    page = await open(url, { viewport: { width, height }, deviceScaleFactor: 2 });
    await press(page, '[data-twin="4"]'); await press(page, '[data-shell=hep]');
    const wide = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[hidden], svg')).map((e) => e.className || e.id || e.tagName));
    assert.deepEqual(wide, [], `${width} ${lang}`);
    await page.screenshot({ path: join(out, `trang-${width}-${lang}.png`), fullPage: true });
    await page.context().close();
  }
  step('360, 768 và 1440 điểm, hai ngôn ngữ, không tràn');
  report.status = 'passed';
} catch (error) { console.log('HỎNG ', error, 'Yêu cầu không tới nơi:', lost); report.error = String(error.message); process.exitCode = 1; } finally {
  await browser.close();
  await site.close();
  rmSync(resolve(alone, '..'), { recursive: true, force: true });
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
}
