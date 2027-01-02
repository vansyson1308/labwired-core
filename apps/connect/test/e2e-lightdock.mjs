// SPDX-License-Identifier: MIT
// Bài LightDock trọn vẹn qua đúng đường kết nối mà người dùng có: tiện ích một cửa, và hai mục MCP đã ghi vào client.
//
//   node e2e-lightdock.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Kỳ vọng ở luat-den.mjs, viết riêng và chỉ dùng trong phép thử; ứng dụng không biết nó.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SERIES, lights, rule } from './luat-den.mjs';
import { launch } from './trinh-duyet.mjs';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { storeHash } from '../../hardware-demo/layout.mjs';

const [gift, extension, out] = process.argv.slice(2).map((p) => resolve(p));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, base, step, state, lock } = p;
Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA }); // Session chỉ chuyển các biến hệ thống này
delete process.env.XDG_DATA_HOME;
const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
const setup = (...args) => { const r = spawnSync(node, [cai, ...args], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout); };
const sha = (data) => createHash('sha256').update(data).digest('hex');
const store = join(base, 'workspaces/v1/cad');

const open = async (name, command) => { const s = new Session(name, { ...command, cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 60000, name }); await s.open(); return s; };
/** Hai cách nối, cùng một cách gọi. */
const ways = {
  'tien-ich': async (name) => { const s = await open(name, { command: process.execPath, args: [JSON.parse(readFileSync(join(extension, 'manifest.json'))).server.mcp_config.args[0].replace('${__dirname}', extension)] }); return { cad: s, lab: s, close: () => s.close() }; },
  'hai-muc': async (name) => { const { cad, lab } = state().clients.codex; const [a, b] = [await open(`${name}-cad`, cad), await open(`${name}-lab`, lab)]; return { cad: a, lab: b, close: () => Promise.all([a.close(), b.close()]) }; },
};

async function lesson(way, connect) {
  // 1. Câu kiểm tra: chỉ đọc, kho không đổi một byte và không có bản nháp nào.
  let c = await connect(`${way}-1`);
  const before = storeHash(store);
  const can = await c.cad.call('cad_capabilities');
  await c.lab.call('lab_capabilities');
  const had = (await c.cad.call('cad_list_projects')).projects.length;
  assert.deepEqual(storeHash(store), before);
  assert.equal(can.dataFolder, '<workspace>');

  // 2. Bản nháp riêng, có nhãn.
  const { presets } = await c.lab.call('lab_list_presets');
  const preset = presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60);
  const dock = await c.cad.call('cad_create_lightdock', { name: `LightDock chạy thử (${way})` });
  assert.notDeepEqual(storeHash(store), before, 'Bản nháp phải nằm đúng trong kho của Studio trên đĩa');
  assert.equal((await c.cad.call('cad_list_projects')).projects.length, had + 1);
  const runs = [];
  for (const [samples, want] of SERIES) {
    assert.deepEqual(rule(samples, 40, 60), want);
    const file = await c.lab.call('lab_export_trace', { preset: preset.id, samples });
    assert.deepEqual([file.trace.samples, file.trace.outputs], [samples, want]);
    assert.equal(sha(file.text), file.sha256);
    assert.equal((await c.lab.call('lab_verify_trace', { trace: file.trace })).status, 'match');
    const kept = await c.cad.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
    assert.equal(kept.sha256, file.sha256);
    const leds = [];
    for (let sample = 1; sample <= samples.length; sample += 1) {
      const f = await c.cad.call('cad_light_frame', { project: dock.project, trace: kept.trace, sample, stateOnly: true });
      assert.equal(f.contentHash, dock.contentHash);
      leds.push(Number(f.led.on));
    }
    lights(samples, want, leds);
    runs.push({ samples, outputs: leds, trace: kept.trace, sha256: file.sha256, text: file.text });
  }
  const [first] = runs;
  assert.deepEqual([first.samples[1], first.samples[3], first.outputs[1], first.outputs[3]], [51, 51, 0, 1]);
  for (const sample of [2, 4]) {
    const { images } = await c.cad.call('cad_light_frame', { project: dock.project, trace: first.trace, sample, stateOnly: false });
    writeFileSync(join(out, `${way}-mau-${sample}.png`), images[0]);
  }

  // 3. Những ca hỏng cố ý: đảo một mẫu, thiếu số 0 cuối, tráo tín hiệu của dãy khác, sai mã. Không ca nào vào được kho.
  const held = async () => (await (await fetch(`${new URL(can.workbench.url).origin}/api/traces`)).json()).traces.map((x) => x.sha256).sort();
  const keptBefore = await held();
  const broken = (change) => { const x = JSON.parse(first.text); change(x); return `${JSON.stringify(x)}\n`; };
  const t = JSON.parse(broken((x) => { x.outputs[3] = 0; }));
  const refused = [];
  for (const [name, json, sha256] of [
    ['đảo mẫu 4, mã cũ', broken((x) => { x.outputs[3] = 0; }), first.sha256],
    ['thiếu số 0 cuối, mã cũ', broken((x) => { x.outputs.pop(); }), first.sha256],
    ['thiếu số 0 cuối, mã tính lại', broken((x) => { x.outputs.pop(); }), null],
    ['tráo sang dãy hai, mã của dãy một', runs[1].text, first.sha256],
    ['đúng tệp, sai mã', first.text, 'f'.repeat(64)],
  ]) { const code = await c.cad.refusal('cad_import_light_trace', { json, sha256: sha256 ?? sha(json) }); assert.ok(code, `${name} mà CAD3D vẫn nhận`); refused.push([name, code]); }
  assert.equal(refused[0][1], 'traceAltered');
  assert.deepEqual(await held(), keptBefore);
  // Đủ mẫu, mã tính lại, chỉ sai một đầu ra: CAD3D không chạy firmware nên nhận; Mạch Lab chạy lại thì bắt được.
  const caught = await c.lab.call('lab_verify_trace', { trace: t });
  assert.deepEqual([caught.status, caught.firstMismatch], ['mismatch', 4]);
  assert.ok(await c.lab.refusal('lab_export_trace', { preset: 'khong-co', samples: [80] }));
  await c.close();
  return { dock, runs, had, refused };
}

const report = {};
let browser;
try {
  setup('install');
  for (const [way, connect] of Object.entries(ways)) {
    if (way === 'hai-muc') { setup('connect', 'codex', '--dong-y'); }
    const done = await lesson(way, connect);
    // 4. Mở lại, bằng client khác và bằng đường kia nếu có: đúng dự án, đúng tín hiệu, đúng mã.
    for (const again of way === 'hai-muc' ? Object.values(ways) : [connect]) {
      const c = await again(`${way}-sau`);
      const o = await c.cad.call('cad_open', { project: done.dock.project });
      assert.deepEqual([o.version, o.contentHash], [done.dock.version, done.dock.contentHash]);
      const f = await c.cad.call('cad_light_frame', { project: done.dock.project, trace: done.runs[0].trace, sample: 4, stateOnly: true });
      assert.deepEqual([f.led.on, f.sensor.reading], [true, 51]);
      await c.close();
    }
    report[way] = { project: done.dock.project, contentHash: done.dock.contentHash, runs: done.runs.map(({ text, ...r }) => r), refused: done.refused };
    step(`${way}: kiểm chỉ đọc, 51 lần đầu tắt và lần sau sáng, ba dãy đủ mẫu, năm ca hỏng, mở lại`);
  }
  // 5. Mở đúng dự án trong ứng dụng đang chạy.
  const { port } = lock();
  const url = `http://127.0.0.1:${port}`;
  const ids = Object.keys(ways).map((way) => report[way].project);
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(url); // ứng dụng chỉ đọc lại kho theo chu kỳ khi có trang đang mở
  let workshop;
  for (let i = 0; i < 60; i += 1) {
    ({ workshop } = await (await fetch(`${url}/api/state`)).json());
    if (ids.every((id) => workshop.projects.some((x) => x.id === id))) break;
    await new Promise((done) => { setTimeout(done, 250); });
  }
  assert.ok(ids.every((id) => workshop.projects.some((x) => x.id === id)), 'Ứng dụng không thấy bản nháp');
  for (const [i, way] of Object.keys(ways).entries()) {
    await page.goto('about:blank');
    await page.goto(`${workshop.url}dock.html#project=${ids[i]}`);
    await page.getByText(`LightDock chạy thử (${way})`).first().waitFor({ timeout: 15000 });
    // Từng mẫu: câu trên trang, hàng đèn, bảng số và màu đèn trong hình 3D phải nói đúng điều cad_light_frame đã trả.
    for (const { samples, outputs, trace } of report[way].runs) {
      const amber = [];
      for (let n = 1; n <= samples.length; n += 1) {
        await page.goto(`${workshop.url}dock.html#project=${ids[i]}&trace=${trace}&sample=${n}`);
        const lit = outputs[n - 1] === 1;
        await page.waitForFunction((want) => document.getElementById('trace-now')?.textContent === want, `Mẫu ${n}/${samples.length} • ánh sáng ${samples[n - 1]} • đèn ${lit ? 'BẬT' : 'TẮT'}`, { timeout: 15000 });
        // Chữ đổi ngay, hình thì phải chờ nhân dựng xong. Chỉ đo khi chính hình đã có và mang nhãn đèn của mẫu này.
        await page.getByText(`PB5 ${lit ? 'BẬT' : 'TẮT'}`, { exact: true }).waitFor({ timeout: 30000 });
        await page.getByText('Kernel đang dựng').first().waitFor({ state: 'hidden', timeout: 30000 });
        if (n === 1) {
          const rows = await page.locator('#player table tbody tr').evaluateAll((all) => all.map((r) => [...r.cells].map((c) => Number(c.textContent))));
          assert.deepEqual(rows, samples.map((v, k) => [k + 1, v, outputs[k]]));
          lights(samples, outputs, await page.locator('#player svg g.cell').evaluateAll((all) => all.map((g) => Number(g.textContent))));
        }
        await page.evaluate(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }));
        if (n === 4 && trace === report[way].runs[0].trace) await page.screenshot({ path: join(out, `trang-${way}.png`) }); // lần đọc 51 thứ hai, đèn sáng
        const shot = (await page.locator('canvas').first().screenshot()).toString('base64');
        amber.push(await page.evaluate(async (b64) => {
          const image = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
          const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
          g.drawImage(image, 0, 0);
          const { data } = g.getImageData(0, 0, image.width, image.height);
          let count = 0;
          for (let k = 0; k < data.length; k += 4) if (data[k] > 200 && data[k + 1] > 120 && data[k + 1] < 215 && data[k + 2] < 90) count += 1;
          return count;
        }, shot).catch((e) => { throw new Error(`Không đọc được hình: ${e.message}`); }));
      }
      assert.ok(amber.every((v, k) => (outputs[k] ? v > 20 : v === 0)), `Màu đèn trong hình 3D lệch với đầu ra: ${amber} và ${outputs}`);
      (report[way].screen ??= []).push({ trace, amberPixels: amber });
    }
  }
  step('Trang CAD3D thấy đúng hai bản nháp; cả ba dãy, từng mẫu, chữ, bảng số và màu đèn 3D đều khớp với cad_light_frame');
  Object.assign(p.report, report);
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); }
if (process.exitCode) process.exit(); // ca hỏng giữa chừng còn phiên MCP mở; để đó thì phép thử treo tới hết giờ
