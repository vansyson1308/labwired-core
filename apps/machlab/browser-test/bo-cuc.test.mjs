// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { firstRun, improve, lab, shot } from './helpers.js';

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const [name, viewport] of [['1366x768', { width: 1366, height: 768 }], ['dien-thoai', { width: 390, height: 844 }]]) {
  test(`bố cục ${name}`, async (t) => {
    const l = await lab(t);
    const page = await l.session({ viewport, hasTouch: name !== '1366x768', reducedMotion: 'reduce' });
    await page.goto(l.url);
    assert.ok((await overflow(page)) <= 0, 'bước 1');
    await firstRun(page);
    await improve(page, 40, 60);
    assert.ok((await overflow(page)) <= 0, 'bước 3');
    await shot(page, `bo-cuc-${name}`, { fullPage: name !== '1366x768' });
    if (name === '1366x768') {
      await page.evaluate(() => scrollTo(0, 0));
      for (const sel of ['.runbar', '.chart svg']) {
        const box = await page.locator(sel).first().boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= 768, `${sel} nằm trọn trong màn hình`);
      }
    }
    for (const route of ['#/giao-vien', '#/giao-vien/nhan-phieu', '#/chieu/den-san-truong', '#/phieu-in/den-san-truong']) {
      await page.goto(l.url + route);
      await page.waitForTimeout(150);
      assert.ok((await overflow(page)) <= 0, route);
    }
    // Mọi nút đang hiện đều có tên và đủ lớn để chạm.
    await page.goto(l.url);
    const small = await page.locator('button:visible, a.btn:visible, label.btn:visible').evaluateAll((els) => els.filter((e) => !e.textContent.trim() || e.getBoundingClientRect().height < 32).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(small, []);
    assert.deepEqual(l.problems, []);
  });
}

test('dùng được bằng bàn phím', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(l.url);
  await page.getByLabel(/mấy lần/).focus();
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await page.locator('button:enabled', { hasText: 'Bước một mẫu' }).focus(); // chờ engine nạp xong
  await page.keyboard.press('Enter');
  await page.getByText('Mẫu 1 trên 11').waitFor();
  await page.locator('.chart svg').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('.inspector-title', { hasText: 'Mẫu 1: ánh sáng 80' }).waitFor();
  assert.deepEqual(l.problems, []);
});
