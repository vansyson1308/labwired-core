// SPDX-License-Identifier: MIT
// Thử trang /connect đã dựng bằng trình duyệt thật: node e2e-trang.mjs THƯ_MỤC_RA. CHROME trỏ tới Edge hoặc Chrome để thử trình duyệt khác.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CLIENTS, openLink, prompt } from '../../hardware-demo/web/loi-nhac.js';
import { render } from '../site/dung.mjs';
import { serve } from '../site/xem-thu.mjs';
import { launch } from './trinh-duyet.mjs';

const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const real = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
// Hai trang đầu coi như mọi commit đã công khai, để thử đủ mọi lời nhắc; trang thứ ba nói thật khi chưa.
const published = (r, is) => ({ ...r, lab: { ...r.lab, public: is }, cad: { ...r.cad, public: is } });
const release = published(real, true);
const report = { steps: [], status: 'failed', measured: {} };
const step = (s) => { report.steps.push(s); console.log(`ĐẠT  ${s}`); };
const sites = {};
for (const kind of ['preview', 'fixture']) { render({ out: join(out, kind), release, kind }); sites[kind] = await serve(join(out, kind)); }
render({ out: join(out, 'kin'), release: published(real, false), kind: 'preview' }); sites.kin = await serve(join(out, 'kin'));
const browser = await launch();
report.browser = browser.version();

const open = async (path = '', { kind = 'preview', viewport = { width: 1280, height: 860 }, clock = false, ...options } = {}) => {
  const context = await browser.newContext({ viewport, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.asked = []; page.errors = [];
  page.on('request', (r) => page.asked.push(r.url()));
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  // Ghi lại mọi lần mở giao thức, và không cho nó ra khỏi trình duyệt thử.
  await page.addInitScript(() => { window.opened = []; document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="codex:"],a[href^="claude:"]'); if (a) { window.opened.push(a.href); e.preventDefault(); } }, true); });
  if (clock) await page.clock.install();
  await page.goto(sites[kind].url + path);
  if (clock) await page.clock.pauseAt(Date.now() + 60_000);
  if (options.javaScriptEnabled !== false) await page.waitForFunction(() => document.documentElement.dataset.ready);
  return page;
};
const text = (page) => page.locator('body').innerText();

try {
  let page = await open('?utm_source=x&token=bi-mat&next=codex://new#codex/new');
  assert.equal(new URL(page.url()).search, '');
  assert.equal(new URL(page.url()).hash, '#codex/new');
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => window.opened), []);
  assert.ok(page.asked.every((u) => new URL(u).origin === new URL(sites.preview.url).origin), page.asked.join());
  assert.deepEqual(page.errors, []);
  assert.ok(!(await text(page)).includes('bi-mat'));
  for (const bad of ['#chatgpt-web/new', '#<img src=x onerror=alert(1)>', '#codex/xoa']) {
    page = await open(bad);
    assert.equal(await page.locator('#panel').isVisible(), bad === '#codex/xoa');
  }
  step('Tham số lạ bị bỏ, không tự mở ứng dụng, không gọi ra ngoài trang');

  // Mọi client, mọi việc, hai ngôn ngữ: lời nhắc trên màn, liên kết và nguồn phải là một.
  page = await open();
  let links = 0;
  for (const lang of ['vi', 'en']) {
    for (const client of Object.keys(CLIENTS)) {
      for (const [task, kinds] of Object.entries({ new: [], source: ['source'], have: ['connect'], check: ['check', 'tryout'], remove: ['disconnect'] })) {
        await page.goto('about:blank');
        await page.goto(`${sites.preview.url}${lang === 'en' ? 'en/' : ''}#${client}/${task === 'source' ? 'new' : task}`);
        if (client === 'claude-chat') assert.equal(await page.locator('[data-way]').count(), 0);
        else if (task === 'source') await page.locator('[data-way=source]').click();
        if (['new', 'have'].includes(task)) {
          // Đường ngắn không được đòi dòng lệnh, Git, Node hay khóa API.
          const list = await page.locator('#panel ol').first().innerText();
          assert.match(list, lang === 'vi' ? /màn Kết nối, bấm “Nối / : /press “Nối /);
          assert.doesNotMatch(list, /\bgit\b|node|npm|PowerShell|terminal|dòng lệnh|API/i);
        }
        const shown = await page.locator('#panel textarea').evaluateAll((a) => a.map((x) => x.value));
        const own = client === 'claude-chat' && ['source', 'have'].includes(task) ? [] : kinds.map((k) => prompt(k, { lang, client, release }));
        assert.deepEqual(shown, own, `${lang}/${client}/${task}`);
        const hrefs = await page.locator('#panel a[data-open]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
        assert.deepEqual(hrefs, own.map((x) => openLink(client, x)).filter(Boolean));
        for (const [i, href] of hrefs.entries()) assert.equal([...new URL(href).searchParams.values()][0], shown[i]);
        links += hrefs.length;
        assert.doesNotMatch(await text(page), /\[object|undefined|\{\{|NaN/);
        assert.ok((await text(page)).includes(lang === 'vi' ? 'Chờ kiểm tra trên Windows' : 'Waiting for a check on Windows'));
      }
    }
  }
  assert.deepEqual(page.errors, []);
  step(`50 màn theo client và ngôn ngữ, ${links} liên kết giải mã trùng từng ký tự`);

  // Bấm như người dùng, đo số lần bấm.
  page = await open('', { permissions: ['clipboard-read', 'clipboard-write'] });
  await page.locator('[data-host=codex]').click();
  await page.locator('#host').getByRole('button', { name: 'Xem từng bước nối' }).click();
  await page.getByText('Chưa có gói công khai để tải').waitFor();
  assert.equal(await page.locator('#panel a[href*=".zip"], #panel textarea').count(), 0);
  await page.screenshot({ path: join(out, 'codex.png'), fullPage: true });
  await page.getByRole('button', { name: 'Nâng cao: dựng từ mã nguồn' }).click();
  await page.getByRole('link', { name: 'Mở trong Codex' }).click();
  assert.deepEqual(await page.evaluate(() => window.opened), [openLink('codex', prompt('source', { client: 'codex', release }))]);
  report.measured.codexFromSource = { clicksOnPage: 4, pastes: 0 };
  await page.locator('[data-host=code]').click();
  await page.locator('#host').getByRole('button', { name: 'Xem từng bước nối' }).click();
  await page.getByRole('button', { name: 'Nâng cao: dựng từ mã nguồn' }).click();
  await page.getByRole('button', { name: 'Sao chép hướng dẫn cài' }).click();
  await page.getByText('Đã sao chép.').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText().then((x) => x.replaceAll('\r\n', '\n'))), prompt('source', { client: 'claude-code', release }));
  report.measured.claudeCodeFromSource = { clicksOnPage: 4, pastes: 1 };
  await page.screenshot({ path: join(out, 'claude-code.png'), fullPage: true });
  await page.goBack();
  await page.locator('[data-host=chat]').click();
  await page.locator('#host').getByRole('button', { name: 'Xem từng bước nối' }).click();
  await page.getByText('Hoặc nối bằng tiện ích').click();
  await page.getByText('Chưa có liên kết tải').waitFor();
  assert.equal(await page.locator('#panel a[href*=".zip"], #panel a[href*=".mcpb"]').count(), 0);
  step('Bấm, sao chép, quay lại; chưa có gói thì không có liên kết tải');

  // Bấm mở rồi sao chép ngay: lời nhắc hẹn sẵn không được đè lên dòng báo đã sao chép. Giờ của trang do phép thử đẩy, nên máy chậm hay nhanh đều ra một kết quả.
  page = await open('#codex/new', { permissions: ['clipboard-read', 'clipboard-write'], clock: true });
  await page.locator('[data-way=source]').click();
  const notice = page.locator('#say');
  await page.locator('#panel a[data-open]').click();
  await page.clock.runFor(2600);
  assert.match(await notice.innerText(), /Chưa thấy ứng dụng mở ra/);
  await page.locator('#panel a[data-open]').click();
  await page.locator('#panel [data-copy]').click();
  await page.getByText('Đã sao chép.').waitFor();
  await page.clock.runFor(2600);
  assert.equal(await notice.innerText(), 'Đã sao chép.');
  await page.clock.runFor(4000);
  assert.equal(await notice.innerText(), '');
  step('Sao chép ngay sau khi bấm mở: dòng báo đã sao chép không bị lời nhắc thay mất');

  // Clipboard bị chặn: nội dung được chọn sẵn để Ctrl+C.
  page = await open('#claude-cli/check');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('chặn')) } }); });
  await page.locator('[data-copy=check]').click();
  await page.getByText('bấm Ctrl+C').waitFor();
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a.value.slice(a.selectionStart, a.selectionEnd); }), prompt('check'));
  step('Trình duyệt chặn sao chép vẫn lấy được nguyên văn');

  // Chỉ dùng bàn phím.
  page = await open();
  for (let i = 0; i < 60 && !(await page.evaluate(() => document.activeElement.dataset.client === 'codex-cli')); i += 1) await page.keyboard.press('Tab');
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none');
  await page.keyboard.press('Enter');
  await page.locator('#panel ol').first().waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'panel');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.task), 'new');
  step('Đi hết bằng bàn phím');

  // Độ tương phản của mọi chữ đang thấy, và không tràn ngang.
  const contrast = () => {
    const rgb = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => { const f = [r, g, b].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
    let worst = 99;
    for (const el of document.querySelectorAll('body *')) {
      if (!el.offsetParent || ![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
      let bg = [255, 255, 255];
      for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0) { bg = c; break; } }
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(bg)].sort((x, y) => y - x);
      worst = Math.min(worst, (a + 0.05) / (b + 0.05));
    }
    return Math.round(worst * 100) / 100;
  };
  report.measured.worstContrast = 99;
  for (const width of [320, 360, 768, 1440]) {
    for (const path of ['', '#codex/new', 'en/#claude-chat/new', '#manual', 'en/#codex-cli/check']) {
      page = await open(path, { viewport: { width, height: 800 } });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width} ${path} tràn ngang`);
      const worst = await page.evaluate(contrast);
      report.measured.worstContrast = Math.min(report.measured.worstContrast, worst);
      assert.ok(worst >= 4.5, `${width} ${path} tương phản ${worst}`);
      if (width < 1000) assert.deepEqual(await page.locator('button:visible').evaluateAll((a) => a.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.textContent)), []);
      await page.context().close();
    }
  }
  step(`Không tràn ngang từ 320 điểm, tương phản thấp nhất ${report.measured.worstContrast}`);

  // Đèn trên trang phát lại đúng kết quả đã ghi.
  const { frames } = JSON.parse(readFileSync(new URL('../site/mau/lightdock.json', import.meta.url), 'utf8'));
  page = await open();
  for (const f of frames) {
    await page.locator(`#levels [data-sample="${f.sample}"]`).click();
    assert.deepEqual([await page.locator('#frame-label').getAttribute('data-lamp'), await page.locator('#frame-label').innerText()], [String(f.lamp), `Mẫu ${f.sample}/5, mức sáng ${f.level}, đèn ${f.lamp ? 'SÁNG' : 'TẮT'}`]);
  }
  // Đổi ngôn ngữ giữ đúng chỗ; tắt JavaScript vẫn có lối đi.
  await page.goto(`${sites.preview.url}#claude-cli/check`);
  await page.locator('#lang').click();
  await page.waitForURL(/\/en\/#claude-cli\/check$/);
  page = await open('', { javaScriptEnabled: false });
  assert.equal(await page.locator('noscript a').getAttribute('href'), release.sourceGuide);
  step('Đèn, đổi ngôn ngữ, và khi tắt JavaScript');

  page = await open('#codex/new', { kind: 'kin' });
  await page.locator('[data-way=source]').click();
  await page.getByText('chưa có trên GitHub').waitFor();
  assert.equal(await page.locator('#panel textarea').count(), 0);
  assert.equal(await page.locator(`a[href*="${real.lab.sha}"], a[href*="${real.cad.sha}"]`).evaluateAll((a) => a.filter((x) => !x.href.includes('PERSONAL-SETUP')).length), 0);
  step('Commit chưa có trên GitHub: không lời nhắc dựng, không liên kết 404');

  page = await open('#codex/new', { kind: 'fixture' });
  assert.match(await page.locator('#banner').innerText(), /không có thật/);
  assert.ok((await page.locator('#prompt').inputValue()).includes('0123456789abcdef'.repeat(4)));
  assert.equal(await page.locator('a[href*="goi-mau"], a[data-open], a.primary').count(), 0);
  step('Bản mẫu có nhãn, gói mẫu không tải được và không mở được vào trợ lý');
  report.status = 'passed';
} catch (error) { console.log('HỎNG ', error); process.exitCode = 1; } finally {
  await browser.close();
  for (const s of Object.values(sites)) await s.close();
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.measured));
}
