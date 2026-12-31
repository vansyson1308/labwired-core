// SPDX-License-Identifier: MIT
// Trang CAD3D phát lại tín hiệu mà chính tệp ELF trong bản đã cài vừa tạo ra. Không có trace viết tay nào ở đây.
//
//   node e2e-firmware-trang.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// W01–W04 của bộ kiểm B dùng trace viết sẵn nên chỉ nói về trang. Bài này nối đủ: ELF trên đĩa -> engine -> trace -> kho -> trang.
// Rồi xem thử vỏ 70 trên trang, bỏ đi, tắt hẳn Studio, mở lại: bản tốt còn nguyên. Client gọi công cụ là chương trình tự động.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { lights, rule } from './luat-den.mjs';
import { launch } from './trinh-duyet.mjs';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile, sha256, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, extension, out] = process.argv.slice(2).map((p) => resolve(p));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, base, step, state, lock } = p;
Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA });
delete process.env.XDG_DATA_HOME;
const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
const setup = (...args) => { const r = spawnSync(node, [cai, ...args], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout); };
const entry = JSON.parse(readFileSync(join(extension, 'manifest.json'))).server.mcp_config.args[0].replace('${__dirname}', extension);
const open = async (name) => { const s = new Session(name, { command: process.execPath, args: [entry], cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 60000, name }); await s.open(); return s; };
const SAMPLES = [80, 51, 20, 51, 80];
const WANT = [0, 0, 1, 1, 0];
const url = () => `http://127.0.0.1:${lock().port}`;

let browser;
let session;
try {
  setup('install');
  session = await open('truoc');
  const can = await session.call('cad_capabilities');
  const lab = await session.call('lab_capabilities');
  assert.ok(can && lab.signal === 'PB5');

  // 1. Tín hiệu đến từ đúng tệp ELF và engine đang nằm trong bản đã cài.
  const { presets } = await session.call('lab_list_presets');
  const preset = presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60);
  const file = await session.call('lab_export_trace', { preset: preset.id, samples: SAMPLES });
  assert.deepEqual([rule(SAMPLES, 40, 60), file.trace.outputs], [WANT, WANT]);
  const kit = join(state().current.root, 'app/lab/apps/machlab');
  const elves = join(kit, 'firmware/prebuilt');
  const elf = readdirSync(elves).filter((f) => f.endsWith('.elf')).find((f) => sha256(readFileSync(join(elves, f))) === file.trace.elfSha256);
  assert.ok(elf, 'Mã ELF trong trace không phải của tệp nào trong bản đã cài');
  assert.equal(readFileSync(join(elves, elf)).subarray(0, 4).toString('latin1'), '\x7fELF');
  assert.equal(file.trace.engineSha256, sha256(readFileSync(join(kit, 'engine/labwired_wasm_bg.wasm'))));
  assert.equal((await session.call('lab_verify_trace', { trace: file.trace })).status, 'match');
  // Cùng dãy mức, firmware khác thì đèn khác. Bảng số ghi sẵn không làm được điều này.
  const other = presets.find((x) => x.onBelow === 15 && x.offAtOrAbove === 50);
  const changed = await session.call('lab_export_trace', { preset: other.id, samples: SAMPLES });
  assert.deepEqual(changed.trace.outputs, rule(SAMPLES, 15, 50));
  assert.notDeepEqual(changed.trace.outputs, WANT);
  assert.notEqual(changed.trace.elfSha256, file.trace.elfSha256);
  step('Tín hiệu do ELF đã cài tạo ra', `${elf}, SHA-256 ${file.trace.elfSha256.slice(0, 16)}…; ELF ngưỡng 15/50 cho dãy khác`);

  // 2. Bản nháp, rồi trang phát lại đúng tín hiệu đó.
  const dock = await session.call('cad_create_lightdock', { name: 'Đèn thử từ ELF' });
  const { trace } = await session.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const at = async (sample) => {
    const f = await session.call('cad_light_frame', { project: dock.project, trace, sample, stateOnly: true });
    assert.deepEqual([f.sensor.reading, Number(f.led.on)], [SAMPLES[sample - 1], WANT[sample - 1]]);
    await page.goto('about:blank');
    await page.goto(f.page);
    const lit = WANT[sample - 1] === 1;
    await page.waitForFunction((want) => document.getElementById('trace-now')?.textContent === want, `Mẫu ${sample}/5 • ánh sáng ${SAMPLES[sample - 1]} • đèn ${lit ? 'BẬT' : 'TẮT'}`, { timeout: 20000 });
    await page.getByText(`PB5 ${lit ? 'BẬT' : 'TẮT'}`, { exact: true }).waitFor({ timeout: 30000 });
    await page.getByText('Kernel đang dựng').first().waitFor({ state: 'hidden', timeout: 30000 });
    await page.evaluate(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }));
    return lit;
  };
  const seen = [];
  for (const sample of [2, 4]) { seen.push(await at(sample)); await page.screenshot({ path: join(out, `trang-mau-${sample}.png`) }); }
  assert.deepEqual(seen, [false, true]);
  lights(SAMPLES, WANT, await page.locator('#player svg g.cell').evaluateAll((all) => all.map((g) => Number(g.textContent))));
  step('Trang: mẫu 2 và 4 cùng mức 51, đèn tắt rồi sáng');

  // 3. Xem thử vỏ 70 ngay trên trang. Chưa ghi gì; bỏ thì về đúng bản tốt.
  const width = page.locator('#f-shell-width');
  assert.equal(await width.inputValue(), '80');
  await width.fill('70');
  await page.getByText('Đang xem thử 1 thay đổi, chưa ghi vào dự án').waitFor({ timeout: 15000 });
  await page.getByText(/Còn \d+ chỗ chưa đạt nếu áp dụng/).waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, 'trang-xem-thu-70.png') });
  const during = await session.call('cad_open', { project: dock.project });
  assert.deepEqual([during.version, during.contentHash], [dock.version, dock.contentHash], 'Xem thử mà dự án đã đổi');
  const tried = await session.call('cad_propose', { project: dock.project, version: dock.version, set: { 'shell.width': 70 } });
  assert.equal(tried.status, 'breaksRules');
  await page.locator('#drop').click();
  await page.locator('#pending').waitFor({ state: 'hidden' });
  assert.equal(await width.inputValue(), '80');
  const kept = await session.call('cad_open', { project: dock.project });
  assert.deepEqual([kept.version, kept.contentHash], [dock.version, dock.contentHash]);
  step('Vỏ 80 xuống 70 chỉ là xem thử: trang và công cụ đều báo chưa đạt, bản tốt không đổi');

  // 4. Tắt hẳn Studio và phiên nối, rồi mở lại.
  await session.close();
  const { pid, port } = lock();
  await fetch(`${url()}/api/quit`, { method: 'POST', headers: { origin: url(), 'content-type': 'application/json' }, body: '{}' });
  // Hỏi cổng, không hỏi mã tiến trình: trong môi trường thử, tiến trình đã tắt có thể còn nằm lại trong bảng.
  const old = `http://127.0.0.1:${port}/api/state`;
  let up = true;
  for (let i = 0; i < 80 && up; i += 1) { await new Promise((done) => { setTimeout(done, 250); }); up = await fetch(old).then(() => true, () => false); }
  assert.ok(!up, 'Studio chưa tắt');
  setup('start');
  assert.notEqual(lock().pid, pid);
  session = await open('sau');
  const again = await session.call('cad_open', { project: dock.project });
  assert.deepEqual([again.version, again.contentHash], [dock.version, dock.contentHash]);
  assert.equal(await at(4), true);
  assert.equal(await page.locator('#f-shell-width').inputValue(), '80');
  await page.screenshot({ path: join(out, 'trang-mo-lai.png') });
  assert.deepEqual(errors, []);
  step('Tắt hẳn rồi mở lại: đúng dự án, đúng nội dung, vỏ 80, mẫu 4 vẫn sáng');
  await session.close();
  writeFileSync(join(out, 'trace.json'), file.text);
  Object.assign(p.report, { signedInAssistant: false, browser: browser.version(), elf, elfSha256: file.trace.elfSha256, engineSha256: file.trace.engineSha256, traceSha256: file.sha256, samples: SAMPLES, outputs: file.trace.outputs, otherFirmware: { elfSha256: changed.trace.elfSha256, outputs: changed.trace.outputs }, project: dock.project, contentHash: dock.contentHash });
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); }
if (process.exitCode) process.exit();
