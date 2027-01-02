// SPDX-License-Identifier: MIT
// Chụp bảy ảnh dự phòng từ chính khung 3D của trang: node chup-anh.mjs. Chạy lại mỗi khi bản ghi hoặc cách vẽ đổi.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from '../test/trinh-duyet.mjs';
import { PICTURES, render } from './dung.mjs';
import { serve } from './xem-thu.mjs';

const base = mkdtempSync(join(tmpdir(), 'chup-'));
const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
render({ out: join(base, 'trang'), release, kind: 'preview' });
const site = await serve(join(base, 'trang'));
const browser = await launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })).newPage();
  await page.goto(site.url);
  await page.waitForFunction(() => document.documentElement.dataset.ready);
  // Khung cố định 960 × 720, nền trong suốt: trang tự đặt nền theo mức sáng.
  await page.evaluate(() => { for (const id of ['mo-phong-stage', 'thu-vo-stage']) { const s = document.getElementById(id); s.style.width = '960px'; s.style.maxWidth = 'none'; s.style.aspectRatio = '4 / 3'; } });
  const shot = async (name, stage) => {
    const data = await page.evaluate(async (id) => {
      const c = document.querySelector(`#${id} canvas`);
      await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); });
      const view = globalThis.khung[id];
      view.draw();
      const url = c.toDataURL('image/png'); // đọc ngay sau khi vẽ, trước khi trình duyệt dọn bộ đệm
      return url.split(',')[1];
    }, stage);
    const png = join(base, `${name}.png`);
    writeFileSync(png, Buffer.from(data, 'base64'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p', join(import.meta.dirname, 'anh', `${name}.webp`)]);
  };
  for (const [sample, name] of [[1, 'tat-80'], [2, 'tat-51'], [3, 'sang-20'], [4, 'sang-51']]) { await page.locator(`#levels [data-sample="${sample}"]`).dispatchEvent('click'); await shot(name, 'mo-phong-stage'); }
  for (const [shell, name] of [['goc', 'vo-80'], ['hep', 'vo-70-vuong'], ['sua', 'vo-70-sua']]) { await page.locator(`[data-shell=${shell}]`).dispatchEvent('click'); await shot(name, 'thu-vo-stage'); }
  console.log(PICTURES.map((n) => `${n} ${readFileSync(join(import.meta.dirname, 'anh', `${n}.webp`)).length} byte`).join('\n'));
} finally { await browser.close(); await site.close(); rmSync(base, { recursive: true, force: true }); }
