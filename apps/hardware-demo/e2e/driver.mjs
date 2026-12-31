// SPDX-License-Identifier: MIT
// Thử gói đã giải nén như người dùng: mở bằng tệp .cmd, bấm trên trang, tắt ngang, phá tệp.
//
//   node driver.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
//
// Driver nằm ngoài ZIP. Ứng dụng được mở với PATH chỉ có thư mục của Windows, và mọi tiến
// trình của nó phải là tệp nằm trong gói. Kỳ vọng viết tay ở đây, không lấy từ ứng dụng.
// Trên Linux driver chạy được để thử chính nó; đó không phải bằng chứng cho Windows.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import { decodePng, findLamp, readBars } from '../../machlab/mcp/integration/png.mjs';
import { context, gone, kill, launch, lockOf, log, manifest, newHome, openBrowser, openPage, out, pause, plainEnv, processes, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections, windows } from './harness.mjs';

const SPEC = { bar: { length: 40, width: 10, gap: 3.6 }, tray: { side: 1.6, wall: 2.4 } };
const DIGIT_RUNS = [
  ['01234567890', [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 63]],
  ['09876543210', [63, 111, 127, 7, 125, 109, 102, 79, 91, 6, 63]],
  ['1881', [6, 127, 127, 6]],
  ['808619', [127, 63, 127, 125, 6, 111]],
];
const LIGHT = [[0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]];

const finish = (port, id) => until(`lần chạy ${id ?? ''} kết thúc`, async () => { const { run } = await stateOf(port); return run && run.id !== id && run.status !== 'running' && run; }, 120000);
/** Nhập và bấm như người dùng, rồi trả kết quả mà ứng dụng ghi. */
async function runDigits(page, port, digits) {
  const before = (await stateOf(port)).run?.id;
  await page.getByRole('link', { name: 'Chữ số lật', exact: true }).click();
  await page.fill('#digits', digits);
  await page.click('#run');
  return finish(port, before);
}
const fileOf = async (port, run, name) => Buffer.from(await (await fetch(`http://127.0.0.1:${port}/runs/${run.id}/${name}`)).arrayBuffer());

await trial(async () => {
  if (windows) {
    const time = (script) => { const from = performance.now(); execFileSync(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], { env: plainEnv(), windowsHide: true }); return Math.round(performance.now() - from); };
    const scripts = { 'không làm gì': 'exit 0', '[Type]::new()': '[void][Diagnostics.ProcessStartInfo]::new()', 'New-Object': '[void](New-Object Diagnostics.ProcessStartInfo)' };
    report.powershellMs = Object.fromEntries(Object.entries(scripts).map(([name, script]) => [name, [time(script), time(script)]]));
    log(`     PowerShell của Windows tự khởi động, ms, hai lần mỗi kiểu: ${JSON.stringify(report.powershellMs)}`);
  }
  await openBrowser();

  // 1. Mở, đủ phần, tiến trình nào cũng là tệp trong gói.
  assert.deepEqual(processes(), [], 'Có tiến trình của gói đang chạy từ trước');
  const home = newHome();
  let app = await start(home);
  report.startupMs.push(app.ms);
  assert.deepEqual(Object.values(app.state.parts).map((p) => p.status), ['ready', 'ready', 'ready', 'ready'], JSON.stringify(app.state.parts));
  const mine = processes();
  assert.deepEqual(mine.map((p) => p.path.replaceAll('\\', '/').replace(/\.exe$/, '')).sort(), ['app/cad3d/cad3d-mcp', 'app/cad3d/cad3d-mcp', 'app/node/node', 'app/node/node']);
  step(`Mở bằng ${windows ? 'Start-Hardware-Studio.cmd' : 'node của gói'}, ${app.state.parts.files.say}`, { ms: app.ms, processes: mine });

  // 2. Chữ số: trạng thái, và từng thanh bằng điểm ảnh.
  const page = await openPage(app.port, '#/chu-so');
  await page.locator('#run:enabled').waitFor();
  const all = [];
  const pictures = [];
  let first;
  for (const [digits, masks] of DIGIT_RUNS) {
    const run = await runDigits(page, app.port, digits);
    assert.equal(run.status, 'done', run.say);
    const [series] = run.series;
    assert.deepEqual([run.digits.join(''), series.source, series.verify.status, series.frames.map((f) => f.mask)], [digits, 'labwired-wasm', 'match', masks]);
    assert.deepEqual([series.elfSha256, series.engineSha256], [manifest.sha256['chu-so.elf'], manifest.sha256.wasm], 'Firmware hoặc engine khác manifest');
    assert.deepEqual(run.project.after, run.project.before);
    for (const f of series.frames) {
      const png = await fileOf(app.port, run, f.image);
      const picture = decodePng(png);
      assert.deepEqual([picture.tags.trace, picture.tags.sample, picture.tags.contentHash], [series.trace, String(f.sample), run.project.before.contentHash]);
      assert.equal(readBars(picture, SPEC), masks[f.sample - 1], `Điểm ảnh ${digits}, mẫu ${f.sample}`);
      const name = `chu-so-${digits}-mau-${String(f.sample).padStart(2, '0')}.png`;
      writeFileSync(join(out, name), png);
      pictures.push({ name, sha256: sha256(png), mask: masks[f.sample - 1] });
    }
    first ??= run;
    all.push(run);
    watchConnections();
  }
  report.pictures = pictures;
  assert.equal(pictures.length, 32);
  step('32 mẫu chữ số: mặt nạ đúng, 32 ảnh đọc bằng điểm ảnh đúng (26 mẫu của ba bài và chuỗi 808619)');

  // 3. Trang hiện đúng ảnh của mẫu được chọn; tải tín hiệu; báo cáo; trang CAD3D.
  await page.locator('#strip button').nth(3).click();
  await page.waitForFunction(() => { const i = document.querySelector('#pictures img'); return i?.complete && i.naturalWidth > 0 && i.src.endsWith('mau-04.png'); });
  assert.match(await page.locator('#caption').innerText(), /Mẫu 4\/6\. Gửi số 6, mặt nạ bảy chân 125, thanh sáng: a c d e f g\. Vừa lật: b\./);
  await page.screenshot({ path: join(out, 'trang-chu-so.png'), fullPage: true });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Tải tín hiệu' }).click()]);
  const traceFile = join(out, 'tin-hieu-808619.json');
  await download.saveAs(traceFile);
  assert.equal(sha256(readFileSync(traceFile)), all.at(-1).series[0].sha256);
  const [reportTab] = await Promise.all([context.waitForEvent('page'), page.click('#report')]);
  await reportTab.locator('table img').last().waitFor();
  assert.match(await reportTab.locator('body').innerText(), /Hoàn tất[\s\S]*Khớp khi chạy lại từng mẫu[\s\S]*không đổi/);
  await reportTab.screenshot({ path: join(out, 'bao-cao.png'), fullPage: true });
  await reportTab.close();
  const [cadTab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Mở mẫu này trong CAD3D' }).click()]);
  await cadTab.getByText(/Mẫu 4\/6.*mặt nạ 125/).first().waitFor({ timeout: 30000 });
  assert.equal(new URL(cadTab.url()).hostname, '127.0.0.1');
  await cadTab.waitForTimeout(1500);
  await cadTab.screenshot({ path: join(out, 'trang-cad3d.png') });
  await cadTab.close();
  step('Trang, tệp tải về, báo cáo và trang CAD3D cùng nói về đúng mẫu');

  // 4. Chạy lại phải giống.
  const beforeAgain = (await stateOf(app.port)).run.id;
  await page.click('#again');
  const again = await finish(app.port, beforeAgain);
  assert.deepEqual([again.status, again.again.sameTrace, again.again.sameProject], ['done', true, true]);
  step('Chạy lại: cùng tín hiệu từng byte, cùng phiên bản và mã nội dung dự án');

  // 5. Tệp sửa một bit ở mẫu 7: SHA tính lại thì firmware chỉ ra; SHA cũ thì không nhận.
  const original = await fileOf(app.port, first, first.series[0].file);
  const trace = JSON.parse(original);
  const forged = join(out, 'tin-hieu-bi-sua-mau-7.json');
  writeFileSync(forged, `${JSON.stringify({ ...trace, masks: trace.masks.with(6, trace.masks[6] ^ 64) })}\n`);
  await page.locator('#check summary').click();
  const verify = async (sha) => {
    const before = (await stateOf(app.port)).run.id;
    await page.setInputFiles('#file', forged);
    await page.fill('#sha', sha);
    await page.click('#verify');
    return finish(app.port, before);
  };
  const bent = await verify('');
  assert.deepEqual([bent.status, bent.series[0].verify.status, bent.series[0].verify.firstMismatch, bent.series[0].unlikeDigits, bent.series[0].frames[6].mask], ['done', 'mismatch', 7, [7], 61]);
  assert.equal(readBars(decodePng(await fileOf(app.port, bent, bent.series[0].frames[6].image)), SPEC), 61);
  await page.locator('#strip button').nth(6).click();
  assert.match(await page.locator('#result').innerText(), /mẫu 7/);
  assert.match(await page.locator('#say').innerText(), /khác kết quả firmware/);
  await page.screenshot({ path: join(out, 'trang-tep-bi-sua.png'), fullPage: true });
  const refused = await verify(first.series[0].sha256);
  assert.equal(refused.status, 'failed');
  assert.match(refused.say, /không khớp mã SHA-256/);
  step('Sửa một bit ở mẫu 7: hiện đúng bit trong tệp, firmware chỉ ra mẫu 7; SHA cũ thì bị từ chối', { refused: refused.say });

  // 6. Đèn: 22 khung, đọc cả bằng điểm ảnh.
  await page.getByRole('link', { name: 'Đèn thông minh', exact: true }).click();
  const beforeLight = (await stateOf(app.port)).run.id;
  await page.click('#run');
  const light = await finish(app.port, beforeLight);
  assert.equal(light.status, 'done', light.say);
  assert.deepEqual(light.series.map((s) => s.frames.map((f) => Number(f.on))), LIGHT);
  for (const [i, series] of light.series.entries()) for (const f of series.frames) {
    const png = await fileOf(app.port, light, f.image);
    const lamp = findLamp(decodePng(png));
    assert.ok(LIGHT[i][f.sample - 1] ? lamp.size >= 300 : lamp.total === 0, `Điểm ảnh ${f.image}`);
    if ([3, 7].includes(f.sample)) writeFileSync(join(out, f.image), png);
  }
  assert.deepEqual([light.samples[2], light.samples[6], light.series[1].frames[2].on, light.series[1].frames[6].on], [51, 51, false, true]);
  await page.locator('#strip button').nth(6).click();
  await page.waitForFunction(() => [...document.querySelectorAll('#pictures img')].filter((i) => i.complete && i.naturalWidth).length === 2);
  await page.screenshot({ path: join(out, 'trang-den.png'), fullPage: true });
  all.push(light, again);
  watchConnections();
  step('22 khung đèn đúng, kể cả điểm ảnh; mẫu 3 và 7 cùng mức 51, 40/60 cho tắt rồi sáng');

  // 7. Đổi dự án giữa chừng.
  await page.getByRole('link', { name: 'Chữ số lật', exact: true }).click();
  await page.fill('#digits', '012345678901234567890123');
  await page.click('#run');
  const leaving = await until('vài khung đầu', async () => { const { run } = await stateOf(app.port); return run.digits?.length === 24 && run.series[0]?.frames.length >= 2 && run; });
  await page.getByRole('link', { name: 'Đèn thông minh', exact: true }).click();
  await until('lần chạy bị bỏ', async () => (await stateOf(app.port)).run.status === 'stopped');
  await page.fill('#samples', '10 90');
  await page.click('#run');
  const short = await finish(app.port, leaving.id);
  assert.deepEqual([short.kind, short.status, short.series.map((s) => s.frames.map((f) => f.on))], ['light', 'done', [[true, false], [true, false]]]);
  assert.equal(await page.locator('#strip button').count(), 2);
  const dropped = JSON.parse(await fileOf(app.port, leaving, 'report.json'));
  assert.equal(dropped.status, 'stopped');
  assert.ok(dropped.series[0].frames.length < 24);
  step('Đổi dự án giữa chừng: khung của dự án cũ không lẫn vào');

  // 8. Mở lần hai.
  const main = lockOf(home);
  const code = await launch(home);
  await pause(3000);
  assert.equal(code, 0);
  assert.deepEqual(lockOf(home), main);
  await until('lần mở thứ hai tự thoát', () => processes().length === 4, 15000);
  step('Mở lần hai: dùng lại ứng dụng đang chạy, không thêm tiến trình');

  // 9. CAD3D chết giữa chừng.
  await page.getByRole('link', { name: 'Chữ số lật', exact: true }).click();
  await page.click('#run');
  await until('vài khung đầu', async () => { const { run } = await stateOf(app.port); return run.status === 'running' && run.kind === 'digit' && run.series[0]?.frames.length >= 1; });
  kill((await stateOf(app.port)).parts.cad.pid);
  await page.locator('[data-part="cad"][data-status="lost"]').waitFor();
  const lost = (await stateOf(app.port)).run;
  assert.equal(lost.status, 'failed');
  await page.screenshot({ path: join(out, 'trang-mat-cad.png'), fullPage: true });
  await page.getByRole('button', { name: 'Mở lại' }).click();
  await page.locator('[data-part="cad"][data-status="ready"]').waitFor();
  const healed = await runDigits(page, app.port, '007');
  assert.deepEqual([healed.status, healed.digits, healed.series[0].frames.map((f) => f.mask)], ['done', [0, 0, 7], [63, 63, 7]]);
  assert.equal(sha256(await fileOf(app.port, first, first.series[0].file)), first.series[0].sha256, 'Dữ liệu cũ bị hỏng');
  step('CAD3D chết giữa chừng: báo mất, mở lại được, dữ liệu cũ còn nguyên, 007 giữ số 0 đầu', { say: lost.say });

  // 10. Ứng dụng bị tắt ngang giữa lúc chạy, rồi mở lại.
  await page.fill('#digits', '0'.repeat(24));
  await page.click('#run');
  await until('đang chạy', async () => (await stateOf(app.port)).run.status === 'running');
  kill(main.pid);
  await gone();
  await page.locator('#alert').filter({ hasText: 'Mất kết nối' }).waitFor();
  await page.close();
  app = await start(home);
  report.startupMs.push(app.ms);
  assert.ok(Object.values(app.state.parts).every((p) => p.status === 'ready'));
  step('Tắt ngang giữa chừng: tiến trình con tự dừng, mở lại được');

  // 11. Tắt đúng cách.
  const last = await openPage(app.port, '#/chu-so');
  await last.locator('#run:enabled').waitFor();
  await last.click('#quit');
  await gone();
  assert.ok(!existsSync(join(home, 'dang-chay.json')));
  await last.close();
  step('Bấm Tắt ứng dụng: không còn tiến trình nào');

  // 12. Không ai mở trang thì tự tắt.
  const quiet = newHome();
  launch(quiet, { env: { HARDWARE_STUDIO_IDLE_SECONDS: '3' } });
  await until('ứng dụng mở cổng', () => lockOf(quiet).port, 60000);
  await until('ứng dụng tự tắt', () => processes().length === 0 && !existsSync(join(quiet, 'dang-chay.json')), 60000);
  step('Không có trang nào mở: ứng dụng tự tắt');

  // 13. Mở bằng trình duyệt mặc định của Windows.
  if (windows) {
    app = await start(newHome(), { env: { HARDWARE_STUDIO_NO_OPEN: '0' } });
    report.startupMs.push(app.ms);
    await until('trình duyệt mặc định mở trang', async () => (await stateOf(app.port)).pages >= 1);
    await fetch(`http://127.0.0.1:${app.port}/api/quit`, { method: 'POST', headers: { origin: `http://127.0.0.1:${app.port}` }, body: '{}' });
    await gone();
    step('Trình duyệt mặc định tự mở trang của ứng dụng');
  }

  // 14. Gói hỏng, thử trên một bản chép.
  const broken = join(out, 'ban hong');
  await cp(root, broken, { recursive: true });
  const elf = join(broken, 'app/lab/apps/machlab/morph-one/firmware/prebuilt/chu-so.elf');
  renameSync(elf, `${elf}.mat`);
  const damaged = async (pattern, name) => {
    const bad = await start(newHome(), { dir: broken });
    assert.match(bad.state.parts.files.say, pattern);
    assert.deepEqual([bad.state.parts.files.status, bad.state.parts.lab.status, bad.state.parts.cad.status, bad.state.parts.store.status], ['error', 'blocked', 'blocked', 'blocked']);
    const tab = await openPage(bad.port, '#/chu-so');
    await tab.locator('#alert').filter({ hasText: pattern }).waitFor();
    assert.ok(await tab.locator('#run').isDisabled());
    assert.equal(await tab.locator('#pictures img').count(), 0);
    assert.match(await tab.locator('#say').innerText(), /^Chưa chạy được/);
    await tab.screenshot({ path: join(out, `${name}.png`) });
    await tab.click('#quit');
    await gone(broken);
    await tab.close();
  };
  await damaged(/thiếu app\/lab\/.*chu-so\.elf/, 'trang-thieu-elf');
  renameSync(`${elf}.mat`, elf);
  const bytes = readFileSync(elf);
  bytes[bytes.length - 1] ^= 1;
  writeFileSync(elf, bytes);
  await damaged(/đã bị đổi: app\/lab\/.*chu-so\.elf/, 'trang-sai-checksum');
  step('Thiếu ELF, hoặc ELF sai mã SHA-256: nói rõ tệp nào, không chạy, không hiện hình');

  // 15. Gói còn nguyên, và không có gì gọi ra ngoài.
  await untouched();

  const at = (values, p) => values.sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * values.length) - 1)];
  const digitsOnly = all.filter((r) => r.kind === 'digit');
  const measured = { 'firmware chữ số': digitsOnly.map((r) => r.ms.firmware), 'chạy lại để kiểm': digitsOnly.map((r) => r.ms.verify), 'CAD3D nhận tín hiệu': digitsOnly.map((r) => r.ms.import), 'một khung chữ số có ảnh': digitsOnly.flatMap((r) => r.series[0].frames.map((f) => f.ms)), 'một khung đèn có ảnh': light.series.flatMap((s) => s.frames.map((f) => f.ms)), 'mở ứng dụng tới khi sẵn sàng, từ lần hai': report.startupMs.slice(1) };
  for (const [name, values] of Object.entries(measured)) report.timings[name] = { n: values.length, p50: at([...values], 50), p95: at([...values], 95) };
  log(`mở lần đầu, chưa có tệp nào trong bộ nhớ đệm: ${report.startupMs[0]} ms`);
  log(`thời gian máy tính, ms: ${JSON.stringify(report.timings)}`);
});
