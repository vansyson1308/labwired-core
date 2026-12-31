// SPDX-License-Identifier: MIT
// Clip 60 đến 90 giây có phụ đề và ảnh bìa, quay từ tệp HTML mở thẳng từ ổ đĩa, không mạng:
//
//   node quay-demo.mjs Xem-demo.html THƯ_MỤC_RA          hoặc View-demo.en.html
//
// Clip chỉ có trang demo. Không dựng khung chat, không giả làm Claude hay Codex. Số trong phụ đề được so với chữ trên trang lúc quay.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './trinh-duyet.mjs';

const [file, out] = process.argv.slice(2, 4).map((x) => resolve(x));
const raw = join(out, 'tho');
mkdirSync(raw, { recursive: true });
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const size = { width: 1280, height: 800 };
const SAY = {
  vi: ['Hardware AI Studio: bạn nói điều mình muốn, trợ lý AI dựng vỏ và chạy firmware trong mô phỏng.', 'Đây là đèn LightDock. Trang này phát lại một lần chạy đã ghi, không cần đăng nhập.', 'Trời sáng, mức 80. Đèn tắt.', 'Xuống 51 lần đầu. Đèn vẫn tắt.', 'Tối hẳn, mức 20. Firmware bật đèn.', 'Lên lại 51, lần này đèn vẫn sáng. Cùng một mức, hai kết quả.', 'Giữa 40 và 60 đèn giữ trạng thái cũ, nên không chập chờn lúc chạng vạng.', 'Mỗi khung truy được về tín hiệu, tệp firmware và bản CAD, kèm mã SHA-256.', 'Giờ thử thu vỏ từ 80 còn 70 mm.', 'Bo mạch lấn vào đế 76,8 mm³. Chỗ vướng tô đỏ.', 'Dời điểm gá từ 14 về 9 mm. Vẫn vỏ 70 mm, hết vướng.', 'Đây mới là bản xem trước. Chưa ghi vào bản vẽ, chưa thử trên bo thật.', 'Mỗi trợ lý có đường nối riêng. Trang ghi rõ đã thử gì, chưa thử gì.', 'Bản nội bộ, chưa phát hành. Dừng ở xem trước, người dùng luôn là người duyệt.'],
  en: ['Hardware AI Studio: say what you want, and an AI assistant builds the case and runs the firmware in simulation.', 'This is LightDock, a lamp. The page replays one recorded run. No sign-in needed.', 'Daylight, level 80. The lamp is off.', 'Down to 51 for the first time. Still off.', 'Dark, level 20. The firmware turns the lamp on.', 'Back up to 51, and now it stays on. Same level, two results.', 'Between 40 and 60 the lamp keeps its state, so it does not flicker at dusk.', 'Every frame traces back to the signal, the firmware file and the CAD version, with SHA-256 hashes.', 'Now try shrinking the case from 80 to 70 mm.', 'The board runs into the base: 76.8 mm³ of overlap, marked in red.', 'Move the mount from 14 to 9 mm. Still 70 mm wide, and nothing overlaps.', 'This is only a preview. Nothing is written to the drawing or tested on a real board.', 'Each assistant has its own way in. The page says what was tested and what was not.', 'Internal build, not released. It stops at the preview, and the user always approves.'],
};
const browser = await launch();
try {
  const context = await browser.newContext({ viewport: size, offline: true, recordVideo: { dir: raw, size } });
  const began = Date.now();
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => document.documentElement.dataset.ready);
  const lang = await page.evaluate(() => document.documentElement.lang);
  const lines = [];
  const turn = (id, by, ms) => page.evaluate(([i, a, t]) => { const v = globalThis.khung[i]; const from = performance.now(); let last = 0; const go = (now) => { const k = Math.min(1, Math.max(0, (now - from) / t)); const e = k * k * (3 - 2 * k); v.orbit(-(e - last) * a, 0); last = e; if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); }, [id, by, ms]);
  const to = (id) => page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: 'smooth', block: 'start' }), id);
  const say = async (ms) => { const text = SAY[lang][lines.length]; const from = Date.now() - began; await wait(ms); lines.push([from, Date.now() - began, text]); };
  const sample = async (n, want) => { await page.locator(`#levels [data-sample="${n}"]`).click(); assert.match(await page.locator('#frame-label').innerText(), want); };
  await wait(500);
  const start = Date.now() - began;
  await turn('hero-stage', 0.5, 10500); await say(6000); await say(5500);
  await sample(1, /80, .*(TẮT|OFF)/); await to('mo-phong'); await wait(900); await say(4200);
  await sample(2, /51, .*(TẮT|OFF)/); await say(4600);
  await sample(3, /20, .*(SÁNG|ON)/); await say(4600);
  await sample(4, /51, .*(SÁNG|ON)/); await say(5800);
  for (const n of [2, 4]) { await page.locator(`[data-twin="${n}"]`).click(); await wait(100); if (n === 2) { const from = Date.now() - began; await wait(2700); lines.push([from, 0, SAY[lang][lines.length]]); } else { await wait(2900); lines.at(-1)[1] = Date.now() - began; } }
  await page.locator('#mo-phong summary').click(); await page.locator('#mo-phong details').evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' })); await say(5800);
  await to('thu-vo'); await wait(900); await say(3600);
  await page.locator('[data-shell=hep]').click();
  assert.match(await page.locator('#ket-luan').innerText(), /76[,.]8 mm³/);
  await turn('thu-vo-stage', 0.55, 5200); await say(6000);
  await page.locator('[data-shell=sua]').click();
  assert.match(await page.locator('#so-do').innerText(), /70 mm[\s\S]*x = 9 mm[\s\S]*\n0 mm³/);
  await turn('thu-vo-stage', -0.55, 4800); await say(5600);
  await page.locator('#thu-vo .checks').evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' })); await say(5600);
  await to('ket-noi'); await wait(700); await page.locator('[data-host=code]').click(); await wait(1200); await page.locator('[data-host=codex]').click(); await say(4600);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await wait(700); await turn('hero-stage', -0.5, 5000); await say(5200);
  await context.close();
  const video = await page.video().path();
  const at = (ms, dot) => new Date(Math.max(0, ms - start)).toISOString().slice(11, 23).replace('.', dot);
  writeFileSync(join(out, `demo.${lang}.srt`), lines.map(([a, b, text], i) => `${i + 1}\n${at(a, ',')} --> ${at(b, ',')}\n${text}\n`).join('\n'));
  writeFileSync(join(raw, 'chu.ass'), `[Script Info]\nPlayResX: 1280\nPlayResY: 900\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BackColour, Bold, Alignment, MarginL, MarginR, MarginV, BorderStyle, Outline, Shadow\nStyle: S,DejaVu Sans,25,&H00FFFFFF,&H00000000,0,8,60,60,814,1,0,0\n[Events]\nFormat: Layer, Start, End, Style, Text\n${lines.map(([a, b, text]) => `Dialogue: 1,${at(a, '.').slice(1, 11)},${at(b, '.').slice(1, 11)},S,${text}`).join('\n')}\n`);
  const clip = join(out, `demo.${lang}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(start / 1000), '-i', video, '-vf', 'pad=1280:900:0:0:color=0x111A30,ass=chu.ass', '-r', '25', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', '-map_metadata', '-1', clip], { cwd: raw });
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip], { encoding: 'utf8' }));
  assert.ok(seconds >= 60 && seconds <= 90, `Clip dài ${seconds} giây`);
  // Ảnh bìa: phần đầu trang ở 1600 × 900.
  const poster = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, offline: true, reducedMotion: 'reduce' })).newPage();
  await poster.goto(pathToFileURL(file).href);
  await poster.waitForFunction(() => document.documentElement.dataset.ready);
  await poster.screenshot({ path: join(out, `poster.${lang}.png`) });
  writeFileSync(join(out, `clip.${lang}.json`), `${JSON.stringify({ schema: 'hardware-studio.demo-clip', version: 1, lang, page: createHash('sha256').update(readFileSync(file)).digest('hex'), seconds: Math.round(seconds * 10) / 10, captions: lines.length, offline: true, signedInAssistant: false, stagedChat: false, replayOfRecording: true }, null, 2)}\n`);
  console.log(`ĐẠT  Clip ${lang} ${seconds.toFixed(1)} giây, ${lines.length} câu`);
  rmSync(raw, { recursive: true });
} finally { await browser.close(); }
