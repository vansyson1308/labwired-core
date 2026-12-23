// SPDX-License-Identifier: MIT
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
export const APP = resolve(import.meta.dirname, '..');
export const SHOTS = process.env.SHOTS; // đặt thư mục để lưu ảnh chụp

export async function lab(t) {
  const { server, url } = await serve();
  const browser = await chromium.launch();
  t.after(async () => {
    // Test đỏ: chụp mọi trang đang mở để xem được chuyện gì đã xảy ra.
    if (SHOTS && !t.passed) {
      const pages = browser.contexts().flatMap((c) => c.pages());
      for (const [i, page] of pages.entries()) await shot(page, `loi-${t.name.replace(/[^\p{L}\d]+/gu, '-').slice(0, 60)}-${i + 1}`, { fullPage: true }).catch(() => {});
    }
    await browser.close(); server.closeAllConnections();
    server.close();
  });
  const problems = [];
  return {
    url, server, browser, problems,
    /** Mỗi phiên là một trình duyệt sạch, không chung localStorage. */
    async session(options = {}) {
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true, ...options });
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('request', (r) => { const u = r.url(); if (!u.startsWith(url) && !/^(data|blob|file):/.test(u)) problems.push(`gọi ra ngoài: ${u}`); });
      return page;
    },
  };
}

export async function shot(page, name, options) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`), animations: 'disabled', ...options });
}

export async function save(page, button) {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const path = await download.path();
  return { name: download.suggestedFilename(), buffer: readFileSync(path), mimeType: 'application/json', path };
}
export const asFile = ({ name, buffer, mimeType }) => ({ name, buffer, mimeType });

export async function firstRun(page, guess = '3') {
  await page.getByLabel(/đổi trạng thái mấy lần/).fill(guess);
  await page.getByRole('button', { name: 'Chốt dự đoán' }).click();
  await page.getByRole('button', { name: 'Chạy cả chuỗi' }).click();
  await page.getByRole('button', { name: 'Sang bước cải tiến' }).click({ timeout: 20000 });
}

export async function improve(page, on, off) {
  await page.getByRole('group', { name: 'Thẻ bật' }).getByRole('radio', { name: String(on) }).check();
  await page.getByRole('group', { name: 'Thẻ tắt' }).getByRole('radio', { name: String(off) }).check();
  await page.getByRole('button', { name: 'Chạy lại với luật này' }).click();
  await page.getByRole('heading', { name: new RegExp(`Lần chạy gần nhất: .*${on}.*${off}`) }).waitFor({ timeout: 20000 });
}

/** Đọc bảng số liệu dưới đồ thị: mảng các hàng, mỗi hàng là mảng ô. */
export async function table(scope) {
  return scope.locator('.chart-table tr').evaluateAll((rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.trim())));
}
