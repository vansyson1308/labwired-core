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
// Cột trái của trang đầu bộ cài: 164×314, BMP 24 bit từ dưới lên, đúng thứ NSIS nhận.
const side = await browser.newPage({ viewport: { width: 164, height: 314 } });
const rgba = Buffer.from(await side.evaluate(async (text) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 164, height: 314 });
  const g = canvas.getContext('2d');
  g.fillStyle = '#1c2f57';
  g.fillRect(0, 0, 164, 314);
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(text)}`;
  await image.decode();
  g.drawImage(image, 34, 40, 96, 96);
  return [...g.getImageData(0, 0, 164, 314).data];
}, svg));
const bmp = Buffer.alloc(54 + 164 * 3 * 314);
bmp.write('BM');
bmp.writeUInt32LE(bmp.length, 2);
for (const [v, o] of [[54, 10], [40, 14], [164, 18], [314, 22], [bmp.length - 54, 34]]) bmp.writeUInt32LE(v, o);
bmp.writeUInt16LE(1, 26);
bmp.writeUInt16LE(24, 28);
for (let y = 0; y < 314; y += 1) for (let x = 0; x < 164; x += 1) { const [a, b] = [(y * 164 + x) * 4, 54 + ((313 - y) * 164 + x) * 3]; bmp[b] = rgba[a + 2]; bmp[b + 1] = rgba[a + 1]; bmp[b + 2] = rgba[a]; }
writeFileSync(join(import.meta.dirname, 'ben.bmp'), bmp);
await browser.close();
let at = 6 + 16 * sizes.length;
const head = Buffer.alloc(at);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
sizes.forEach((s, i) => { const e = 6 + 16 * i; head[e] = s % 256; head[e + 1] = s % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(images[i].length, e + 8); head.writeUInt32LE(at, e + 12); at += images[i].length; });
writeFileSync(join(import.meta.dirname, 'icon.ico'), Buffer.concat([head, ...images]));
