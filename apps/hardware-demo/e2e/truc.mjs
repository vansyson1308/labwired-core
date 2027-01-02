// SPDX-License-Identifier: MIT
// Trục mô phỏng trong gói đã giải nén, với CAD3D thật: một client qua STDIO làm trọn việc, rồi người dùng
// làm lại trên trang. Cơ cấu là bài hai rãnh của vòng 9, đầu A đi theo X = 12·cos θ.
//
//   node truc.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
//
// Con số phải ra được tính ở đây bằng tay từ X = 12·cos θ, không lấy từ báo cáo của ứng dụng.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { R1, joints, shape } from './co-cau.mjs';
import { gone, log, newHome, openBrowser, openPage, out, report, sha256, start, stateOf, step, trial, untouched } from './harness.mjs';
import { calls, connect } from './khach.mjs';
import * as cad from './noi-cad.mjs';

const folder = join(out, 'truc');
mkdirSync(folder, { recursive: true });
const put = (name, value) => writeFileSync(join(folder, name), typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
const X = (deg) => 12 * Math.cos((deg * Math.PI) / 180);
const HOME = { do: 'home' };
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a}, chờ ${b}`);
const lost = (count, afterPulse = 50) => ({ kind: 'lost_steps', afterPulse, count });

const asked = new Map();
/** Một client: chạy trục, lấy các góc, hỏi CAD3D đúng các góc đó, gửi lại tư thế để nhận báo cáo. */
async function whole(lab, store, o, config) {
  const run = await lab.call('lab_run_axis', config);
  const angles = [];
  for (let offset = 0; offset !== null;) { const p = await lab.call('lab_read_axis_run', { run: run.run, what: 'angles', offset, limit: 400 }); angles.push(...p.rows.flat()); offset = p.next; }
  const mechanism = { contentHash: o.contentHash };
  let told = await lab.call('lab_report_axis_run', { run: run.run, mechanism });
  // Tư thế đã gửi được giữ theo mã nội dung của cơ cấu, nên lần chạy sau chỉ còn thiếu góc chưa từng hỏi.
  const before = asked.get(o.contentHash) ?? new Set();
  assert.equal(told.angles.missing, angles.filter((a) => !before.has(a)).length, 'báo cáo không nói đúng số góc còn thiếu');
  asked.set(o.contentHash, new Set([...before, ...angles]));
  const poses = [];
  for (let k = 0; k < angles.length; k += cad.PAGE.poses) {
    const a = await store.call(cad.TOOL.solve, { project: o.project, contentHash: o.contentHash, angles: angles.slice(k, k + cad.PAGE.poses), limit: cad.PAGE.poses });
    assert.equal(a.contentHash, o.contentHash);
    poses.push(...a.poses.map((p) => [p.angle, ...p.probes.find((x) => x.id === 'A').at]));
  }
  for (let k = 0; k < poses.length; k += 400) told = await lab.call('lab_report_axis_run', { run: run.run, mechanism, poses: poses.slice(k, k + 400) });
  assert.equal(told.angles.missing, 0);
  return { run, told, poses };
}
const layer = (page, id, state) => page.locator(`#dr-layer-list tr[data-layer="${id}"][data-state="${state}"]`);
const now = async (page, id) => page.locator(`#dr-now [data-now="${id}"]`).getAttribute('data-exact');

await trial(async () => {
  await openBrowser();
  const home = newHome();
  const app = await start(home);
  const { servers } = (await stateOf(app.port)).connect;
  const store = await connect(servers.cad);
  const lab = await connect(servers.lab);
  const can = await lab.call('lab_capabilities');
  assert.ok(can.contracts.some((c) => c.schema === 'hsa.drive-trace/v1' && c.produces));
  put('kha-nang-lab.json', can);

  const co_cau = { ...R1, rA: 12, phaA: 0 };
  const o = await store.call('cad_create_model', { name: 'Trục thử X = 12 cos θ', model: cad.withMotion(shape(co_cau), joints(co_cau)) });

  const config = { stepsPerTurn: 800, speedDegPerS: 360, program: [HOME, { do: 'move', steps: 200 }] };
  const clean = await whole(lab, store, o, config);
  for (const [deg, x] of clean.poses) near(x, X(deg), 1e-6, `đầu A ở ${deg}°`);
  assert.deepEqual([clean.told.layers.stepLoss.state, clean.told.layers.stepLoss.worst.mm, clean.told.layers.drive.state], ['PASS', 0, 'PASS']);
  const one = await whole(lab, store, o, { ...config, fault: lost(1) });
  assert.equal(one.run.commandSha256, clean.run.commandSha256, 'mất bước trong mô hình đã làm đổi lệnh');
  near(one.told.layers.stepLoss.worst.mm, Math.abs(X(90) - X(89.55)), 1e-6, 'lệch ở 90°');
  assert.deepEqual([one.told.layers.stepLoss.worst.commandDeg, one.told.layers.stepLoss.state, one.run.audit.controller.noticed, one.run.final.homed], [90, 'PASS', false, true]);
  const many = await whole(lab, store, o, { ...config, fault: lost(20) });
  assert.deepEqual([many.told.layers.stepLoss.state, many.told.overall, many.run.commandSha256 === clean.run.commandSha256], ['FAIL', 'FAIL', true]);
  near(many.told.layers.stepLoss.worst.mm, Math.abs(X(90) - X(81)), 1e-6, 'mất 20 bước, lệch ở 90°');
  // Không có đường mục tiêu thì không lần nào được gọi là đạt cả chuỗi.
  assert.deepEqual([clean.told.overall, one.told.overall], ['BLOCKED', 'BLOCKED']);
  report.oneStepMm = one.told.layers.stepLoss.worst.mm;
  put('client.json', { sach: clean.told, mat_1: one.told, mat_20: many.told });
  step(`Client qua MCP: 800 bước, mất một bước lệch ${report.oneStepMm.toFixed(5)} mm ở 90°, mã lệnh không đổi; mất 20 bước thì KHÔNG ĐẠT`);

  // Phát hiện của bộ điều khiển, và hồi phục: chỉ khi gặp gốc nó mới biết, lúc đó nó mất gốc.
  const back = await lab.call('lab_run_axis', { ...config, speedDegPerS: 720, program: [HOME, { do: 'turn', degrees: 360 }, { do: 'turn', degrees: 90 }, { do: 'turn', degrees: 90 }, HOME, { do: 'turn', degrees: 90 }], fault: lost(20) });
  const failed = back.results.findIndex((r) => r.outcome === 'failed');
  assert.ok(failed > 0 && back.results[failed].reason === 'home_not_where_expected', JSON.stringify(back.results));
  assert.ok(back.audit.controller.noticed && back.audit.controller.delayUs > 0 && back.audit.controller.homedAgain && back.final.homed);
  near(back.final.modelDegMod360, 90, 1e-9, 'sau khi về gốc lại');
  const stuck = await lab.call('lab_run_axis', { ...config, program: [HOME], fault: { kind: 'home_stuck', afterPulse: -1, level: 0 } });
  assert.deepEqual([stuck.results[0].outcome, stuck.final.homed, stuck.final.position], ['failed', false, null]);
  assert.match(await lab.refusal('lab_run_axis', { ...config, port: 'COM3' }), /^invalid-arguments/, 'không có tham số nào mở cổng thật');
  put('phat-hien.json', { back: back.results, audit: back.audit, stuck: stuck.results });
  step(`Bộ điều khiển chỉ nhận ra khi gặp gốc, trễ ${(back.audit.controller.delayUs / 1000).toFixed(1)} ms; về gốc lại thì đúng chỗ; công tắc hỏng thì không bao giờ báo đã về gốc`);

  // Trên trang, không cần AI.
  const page = await openPage(app.port, `#/truc/${o.project}`);
  await page.locator('#dr-run:enabled').waitFor({ timeout: 20000 });
  assert.match(await page.locator('#dr-want').innerText(), /không có đường mục tiêu/);
  const go = async (fault, more = {}) => {
    await page.selectOption('#dr-fault', fault);
    for (const [id, v] of Object.entries(more)) await page.fill(`#${id}`, String(v));
    const from = performance.now();
    const [answer] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/axis'), { timeout: 120000 }), page.click('#dr-run')]);
    assert.equal(answer.status(), 200, await answer.text());
    const { axis } = await answer.json();
    await page.locator('#dr-overall').waitFor();
    (report.timings.axis ??= []).push({ fault, ms: Math.round(performance.now() - from) });
    return axis;
  };
  const a = await go('none', { 'dr-after': 50 });
  assert.equal(await page.locator('#dr-lost').count(), 0);
  await layer(page, 'stepLoss', 'PASS').waitFor();
  await layer(page, 'mechanical', 'BLOCKED').waitFor();
  await layer(page, 'timing', 'PASS').waitFor();
  for (const l of Object.values(a.report.layers)) assert.ok(l.state === 'PASS' || l.why.length, `không đạt mà không nói vì sao: ${JSON.stringify(l)}`);
  assert.notEqual(await page.locator('#dr-overall').getAttribute('data-state'), 'PASS');
  const b = await go('one');
  assert.equal(b.commandSha256, a.commandSha256);
  assert.equal(await page.locator('#dr-command').getAttribute('title'), a.commandSha256);
  assert.deepEqual([await page.locator('#dr-lost').getAttribute('data-lost'), await page.locator('#dr-lost').getAttribute('data-noticed')], ['1', 'false']);
  const missed = await go('many');
  await layer(page, 'stepLoss', 'FAIL').waitFor();
  await page.click('#dr-worst');
  // Mọi thứ trên trang phải là của cùng một xung: đối con trỏ với chính bảng tải về.
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#dr-csv')]);
  const text = readFileSync(await file.path(), 'utf8');
  const [head, ...rows] = text.trim().split('\n').map((l) => l.split(','));
  const c = Object.fromEntries(head.map((name, i) => [name, i]));
  assert.equal(rows.length, missed.rows.length);
  const agrees = async (what) => {
    const at = Number(await now(page, 'time'));
    const i = Number(await now(page, 'pulse'));
    const r = rows[i];
    assert.ok(Number(r[c.tUs]) <= at && !(rows[i + 1] && Number(rows[i + 1][c.tUs]) <= at), `${what}: xung ${i} không phải xung gần nhất trước ${at}`);
    assert.deepEqual([await now(page, 'command'), await now(page, 'model'), await now(page, 'home')], [r[c.commandDeg], r[c.modelDeg], r[c.home]], what);
    assert.deepEqual([JSON.parse(await now(page, 'tip-command')), JSON.parse(await now(page, 'tip-model'))].flat(), ['commandX', 'commandY', 'commandZ', 'modelX', 'modelY', 'modelZ'].map((k) => Number(r[c[k]])), what);
    near(JSON.parse(await now(page, 'tip-model'))[0], X(Number(r[c.modelDeg])), 1e-6, `${what}, đầu công tác của mô hình`);
    return { i, gap: Number(await now(page, 'gap')) };
  };
  const top = await agrees('chỗ lệch nhất');
  near(top.gap, Math.max(...rows.filter((r) => r[c.commandDeg] !== '').map((r) => Math.abs(X(Number(r[c.commandDeg])) - X(Number(r[c.modelDeg]))))), 1e-6, 'nút tới chỗ lệch nhất');
  await page.screenshot({ path: join(out, 'truc-mat-buoc.png'), fullPage: true });
  await page.click('#dr-next'); assert.equal((await agrees('xung sau')).i, top.i + 1);
  await page.click('#dr-back'); await page.click('#dr-back'); assert.equal((await agrees('xung trước')).i, top.i - 1);
  await page.locator('#dr-cursor').fill(String(Math.round((Number(rows[400][c.tUs]) + Number(rows[401][c.tUs])) / 2)));
  assert.equal((await agrees('giữa hai xung')).i, 400);
  put('truc-mat-20.csv', text);
  step(`Trang: chạy không lỗi, mất 1, mất 20 bước; con trỏ, xung trước và sau đều khớp bảng tải về (${rows.length} xung), chỗ lệch nhất ${top.gap.toFixed(4)} mm`);

  await go('open');
  assert.equal(await page.locator('#dr-home').getAttribute('data-homed'), 'false');
  await layer(page, 'drive', 'FAIL').waitFor();
  await page.screenshot({ path: join(out, 'truc-khong-thay-goc.png'), fullPage: true });
  for (const width of [1366, 390]) { await page.setViewportSize({ width, height: 900 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `tràn ngang ở ${width}`); }
  await page.setViewportSize({ width: 1366, height: 900 });
  // Mô hình đổi thì số cũ phải biến mất, không ở lại dưới nội dung mới.
  const seen = await store.call('cad_open', { project: o.project });
  const q = await store.call('cad_propose', { project: o.project, version: seen.version, set: { 'parameters.rA.value': 11 }, label: 'ngắn lại' });
  await store.call('cad_apply', { project: o.project, version: q.baseVersion, proposal: q.proposal });
  await page.locator('#dr-layers').filter({ hasText: 'Chưa chạy lần nào' }).waitFor({ timeout: 20000 });
  step('Trang: công tắc hỏng thì ghi không biết trục ở đâu; mô hình đổi thì số cũ biến mất; không tràn ở 390 px');

  put('lenh-mcp.json', calls);
  await Promise.all([store.close(), lab.close()]);
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-dang-chay`);
  await page.click('#quit');
  await gone();
  await untouched({ connections: false });
  log(`     ${sha256(Buffer.from(text)).slice(0, 12)} bảng từng xung`);
});
