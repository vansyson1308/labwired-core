// SPDX-License-Identifier: MIT
// Vẽ biểu tượng PNG và ICO từ đúng tệp icon.svg của ứng dụng: node ve.mjs (cần playwright). Kết quả được commit;
// máy dựng gói không chạy tệp này. Plugin cần lề trong khoảng 10% và nền trong, nên bản đó vẽ riêng.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const svg = readFileSync(join(import.meta.dirname, '../../hardware-demo/web/icon.svg'), 'utf8');
const browser = await chromium.launch();
const draw = async (size, inset = 0) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}body{padding:${Math.round(size * inset)}px;box-sizing:border-box;height:100vh}svg{display:block;width:100%;height:100%}</style>${svg}`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
};
writeFileSync(join(import.meta.dirname, 'icon.png'), await draw(512, 0.1));
const sizes = [16, 24, 32, 48, 64, 256];
const images = [];
for (const s of sizes) images.push(await draw(s));
await browser.close();
let at = 6 + 16 * sizes.length;
const head = Buffer.alloc(at);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
sizes.forEach((s, i) => { const e = 6 + 16 * i; head[e] = s % 256; head[e + 1] = s % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(images[i].length, e + 8); head.writeUInt32LE(at, e + 12); at += images[i].length; });
writeFileSync(join(import.meta.dirname, 'icon.ico'), Buffer.concat([head, ...images]));
