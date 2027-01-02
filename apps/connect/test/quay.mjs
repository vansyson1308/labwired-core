// SPDX-License-Identifier: MIT
// Quay các lượt bấm trên trang /connect: node quay.mjs THƯ_MỤC_RA. Chỉ quay trình duyệt. Liên kết codex:// và claude:// bị giữ lại
// trong trình duyệt thử, nên video này KHÔNG cho thấy ứng dụng AI nào mở ra.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { render } from '../site/dung.mjs';
import { serve } from '../site/xem-thu.mjs';
import { launch } from './trinh-duyet.mjs';

const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'quay-'));
render({ out: join(temp, 'site'), release: JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8')), kind: 'preview' });
const site = await serve(join(temp, 'site'));
const browser = await launch();
const size = { width: 1280, height: 860 };
const WAYS = {
  codex: [['button', /^Mở trong Codex/], ['link', 'Mở trong Codex'], ['button', 'Kiểm tra']],
  'claude-code': [['button', /^Kết nối Claude Desktop/], ['button', /^Dùng tab Code để cài/], ['button', 'Sao chép hướng dẫn cài'], ['button', 'Kiểm tra']],
  'claude-chat': [['button', /^Kết nối Claude Desktop/], ['button', /^Dùng Chat với tiện ích/], ['button', 'Kiểm tra']],
};
for (const [name, clicks] of Object.entries(WAYS)) {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: temp, size }, permissions: ['clipboard-write'] });
  const page = await context.newPage();
  await page.addInitScript(() => document.addEventListener('click', (e) => { if (e.target.closest?.('a[data-open]')) e.preventDefault(); }, true));
  await page.goto(site.url);
  await page.waitForTimeout(1200);
  for (const [role, text] of clicks) { const b = page.getByRole(role, { name: text }).first(); await b.hover(); await page.waitForTimeout(500); await b.click(); await page.waitForTimeout(1500); }
  await context.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', await page.video().path(), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', join(out, `trang-${name}.mp4`)]);
}
await browser.close();
await site.close();
console.log(out);
