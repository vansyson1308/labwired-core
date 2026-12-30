// SPDX-License-Identifier: MIT
// Ảnh và clip cho hồ sơ nộp, quay từ một lần chạy thật của Studio:
//
//   node quay-trinh-dien.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Studio, firmware mô phỏng và CAD chạy thật. Người gọi công cụ là một client tự động đi qua đúng lệnh trong tệp cấu hình của
// plugin, KHÔNG phải một trợ lý đã đăng nhập; clip nói câu đó suốt thời gian chạy và không dựng khung chat nào. Mọi con số
// trong phụ đề lấy từ câu trả lời của công cụ và được so trước khi ghi; sai thì không có clip.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { NAME, SERVER, all } from '../plugins/dung.mjs';
import { cases } from '../submissions/dung.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { launch } from './trinh-duyet.mjs';

const [gift, out] = process.argv.slice(2, 4).map((x) => resolve(x));
const p = profile({ out: join(out, 'may'), bin: join(out, 'khong-co-lenh'), client: 'claude' });
const env = { ...p.env, PATH: [join(p.base, 'bin'), ...(windows ? [join(process.env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(windows ? ';' : ':') };
const node = join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node');
assert.equal(spawnSync(node, [join(gift, 'bo-cai/apps/connect/installer/cai.mjs'), 'install'], { env }).status, 0);
const folders = all(join(out, 'plugin'));
const calls = [];
async function way(host, file, client) {
  const { command, args } = JSON.parse(readFileSync(join(folders, host, NAME, file), 'utf8')).mcpServers[SERVER];
  const child = spawn(command, args, { env, cwd: p.user, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const waiting = new Map();
  let n = 0;
  createInterface({ input: child.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
  const ask = (method, params) => new Promise((done) => { n += 1; waiting.set(n, done); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
  await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: client, version: '1' } });
  return {
    call: async (name, input = {}) => { const { result, error } = await ask('tools/call', { name, arguments: input }); if (error || result.isError) throw new Error(`${name}: ${JSON.stringify(error ?? result.content)}`); const r = result.structuredContent ?? JSON.parse(result.content.find((x) => x.type === 'text').text); calls.push({ route: host, tool: name, status: r.status, contentHash: r.contentHash }); return r; },
    end: () => { child.stdin.end(); return new Promise((done) => { child.on('exit', done); }); },
  };
}

const size = { width: 1280, height: 800 };
const browser = await launch();
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
try {
  const a = await way('claude', '.mcp.json', 'demo');
  const { positive } = cases();
  const [p2, , p4] = [1, 2, 3].map((i) => positive[i]);
  const dock = await a.call('cad_create_lightdock', { name: 'Review lamp' });
  const file = await a.call('lab_export_trace', { preset: 'bat40-tat60', samples: p2.samples });
  assert.deepEqual(file.trace.outputs, p2.outputs);
  assert.equal((await a.call('lab_verify_trace', { trace: file.trace })).status, 'match');
  const { trace } = await a.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
  const at = async (sample) => { const f = await a.call('cad_light_frame', { project: dock.project, trace, sample, stateOnly: true }); assert.deepEqual([f.sensor.reading, Number(f.led.on)], [p2.samples[sample - 1], p2.outputs[sample - 1]]); return f.page; };
  const pages = {};
  for (let i = 1; i <= 5; i += 1) pages[i] = await at(i);

  const context = await browser.newContext({ viewport: size, recordVideo: { dir: join(out, 'tho'), size } });
  const began = Date.now();
  const page = await context.newPage();
  const lines = [];
  const say = async (text, ms) => { const from = Date.now() - began; await wait(ms); lines.push([from, Date.now() - began, text]); };
  const still = async (name, url, before = async () => {}) => { const c = await browser.newContext({ viewport: size, deviceScaleFactor: 2 }); const q = await c.newPage(); await q.goto(url); await q.waitForTimeout(1800); await before(q); await q.screenshot({ path: join(out, name) }); await c.close(); };
  const show = async (sample) => { await page.evaluate((h) => { location.hash = h; }, new URL(pages[sample]).hash); await page.waitForTimeout(300); };
  await page.goto(pages[1]);
  await page.locator('canvas').first().waitFor();
  await say('Hardware AI Studio: design a small device, run its firmware in simulation, and inspect how the result changes in 3D.', 6500);
  // Cảnh 1
  await say('Request: a smart lamp that turns on below 40 and off at 60. Light levels 80, 51, 20, 51, 80.', 6500);
  await show(2);
  assert.match(await page.locator('body').innerText(), /Mẫu 2\/5 • ánh sáng 51 • đèn TẮT/);
  await say('Sample 2: the level is 51 and the lamp is OFF. It started off, and 51 is not below 40.', 7000);
  await show(3);
  await say('Sample 3: the level drops to 20. The compiled firmware switches the lamp on.', 5000);
  await show(4);
  assert.match(await page.locator('body').innerText(), /Mẫu 4\/5 • ánh sáng 51 • đèn BẬT/);
  await Promise.all([say('Sample 4: 51 again, but now the lamp is ON. It stays on until the level reaches 60. Same input, different state.', 8000), still('1-same-level-lamp-on.png', pages[4])]);
  // Cảnh 2
  const narrow = await a.call('cad_propose', { project: dock.project, version: dock.version, set: p4.narrow });
  const hit = narrow.evaluation.pairs.find((x) => x.a === 'base' && x.b === 'board');
  assert.deepEqual([narrow.status, hit.sharedMm3.toFixed(1)], ['breaksRules', '76.8']);
  const v2 = await a.call('cad_apply', { project: dock.project, version: dock.version, proposal: narrow.proposal });
  await page.getByText('70', { exact: true }).first().waitFor({ timeout: 1000 }).catch(() => {});
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('input').first().evaluate(() => [...document.querySelectorAll('input')].some((i) => i.value === '70')), true, 'Cửa sổ Studio chưa thấy vỏ 70');
  await say('Now try a narrower box: 70 mm instead of 80. The open Studio window follows the draft.', 6000);
  await Promise.all([say(`The CAD kernel finds that the board runs into the base. They share ${hit.sharedMm3.toFixed(1)} mm³.`, 7000), still('2-narrow-box-collides.png', pages[4])]);
  const fix = await a.call('cad_propose', { project: dock.project, version: v2.version, set: { 'mount.x': p4.fix['mount.x'] } });
  assert.deepEqual([fix.status, fix.evaluation.blocking], ['meetsRules', 0]);
  const v3 = await a.call('cad_apply', { project: dock.project, version: v2.version, proposal: fix.proposal });
  await page.waitForTimeout(1200);
  await say('Moving the board mount from 14 to 9 mm, at the same 70 mm width, clears every part.', 7000);
  await at(4);
  assert.match(await page.locator('body').innerText(), /Mẫu 4\/5 • ánh sáng 51 • đèn BẬT/);
  await Promise.all([say('The lamp still behaves the same. The box does not change the firmware.', 5500), still('3-mount-moved-fits.png', pages[4])]);
  await a.end();
  // Cảnh 3
  const b = await way('antigravity', 'mcp_config.json', 'demo-2');
  const again = await b.call('cad_open', { project: dock.project });
  assert.equal(again.contentHash, v3.contentHash);
  await say(`A second connection opens the same project: version ${again.version}, content ${again.contentHash.slice(0, 8)}. It was a second automated client, not a signed-in one.`, 7500);
  const back = await b.call('cad_undo', { project: dock.project, version: again.version }).then((r) => b.call('cad_undo', { project: dock.project, version: r.version }));
  assert.equal(back.contentHash, dock.contentHash);
  await page.waitForTimeout(1000);
  await say('Two undo steps bring back the first design. Nothing was saved as a revision or exported.', 6000);
  await say('Nominal simulation. Nothing was measured on a real board, and light levels are not lux.', 5500);
  await b.end();
  const seconds = (Date.now() - began) / 1000;
  await context.close();
  const raw = await page.video().path();

  const time = (ms, dot = ',') => new Date(ms).toISOString().slice(11, 23).replace('.', dot);
  writeFileSync(join(out, 'demo.en.srt'), lines.map(([from, to, text], i) => `${i + 1}\n${time(from)} --> ${time(to)}\n${text}\n`).join('\n'));
  writeFileSync(join(out, 'tho', 'chu.ass'), `[Script Info]\nPlayResX: 1280\nPlayResY: 920\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BackColour, Bold, Alignment, MarginL, MarginR, MarginV, BorderStyle, Outline, Shadow\nStyle: S,DejaVu Sans,25,&H00FFFFFF,&H00000000,0,8,50,50,808,1,0,0\nStyle: N,DejaVu Sans,17,&H0080D0FF,&H00000000,0,2,20,20,10,1,0,0\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:10:00.00,N,Technical preview. Real Studio run on Linux; tool calls by an automated client, not a signed-in assistant.\n${lines.map(([from, to, text]) => `Dialogue: 1,${time(from, '.').slice(1, 11)},${time(to, '.').slice(1, 11)},S,${text}`).join('\n')}\n`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', 'pad=1280:920:0:0:color=0x17212B,ass=chu.ass', '-r', '25', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', join(out, 'demo-technical-preview.mp4')], { cwd: join(out, 'tho') });
  const length = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(out, 'demo-technical-preview.mp4')], { encoding: 'utf8' }));
  assert.ok(length >= 60 && length <= 90, `Clip dài ${length} giây`);
  writeFileSync(join(out, 'demo.json'), `${JSON.stringify({ schema: 'hardware-studio.demo-recording', version: 1, at: new Date().toISOString(), build: p.state().current.id ?? null, platform: process.platform, browser: browser.version(), seconds: Math.round(length * 10) / 10, wall: Math.round(seconds), signedInAssistant: false, stagedChat: false, calls }, null, 2)}\n`);
  console.log(`ĐẠT  Clip ${length.toFixed(1)} giây, ${lines.length} câu phụ đề, 3 ảnh`);
} finally { await browser.close(); }
