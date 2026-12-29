// SPDX-License-Identifier: MIT
// Bài LightDock trọn vẹn qua đúng đường kết nối mà người dùng có: tiện ích một cửa, và hai mục MCP đã ghi vào client.
//
//   node e2e-lightdock.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Kỳ vọng ở đây tính bằng một quy tắc hai ngưỡng viết riêng, chỉ dùng trong phép thử; ứng dụng không biết nó.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
const rule = (samples, low, high) => { let on = 0; return samples.map((v) => (on = v < low ? 1 : v >= high ? 0 : on)); };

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
  assert.equal(resolve(can.dataFolder), resolve(store));

  // 2. Bản nháp riêng, có nhãn.
  const { presets } = await c.lab.call('lab_list_presets');
  const preset = presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60);
  const dock = await c.cad.call('cad_create_lightdock', { name: `LightDock chạy thử (${way})` });
  assert.equal((await c.cad.call('cad_list_projects')).projects.length, had + 1);
  const runs = [];
  for (const samples of [[80, 51, 20, 51, 80], [80, 40, 39, 40, 59, 60, 59]]) {
    const want = rule(samples, 40, 60);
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
    assert.deepEqual(leds, want);
    runs.push({ samples, outputs: leds, trace: kept.trace, sha256: file.sha256, text: file.text });
  }
  const [first] = runs;
  assert.deepEqual([first.samples[1], first.samples[3], first.outputs[1], first.outputs[3]], [51, 51, 0, 1]);
  for (const sample of [2, 4]) {
    const { images } = await c.cad.call('cad_light_frame', { project: dock.project, trace: first.trace, sample, stateOnly: false });
    writeFileSync(join(out, `${way}-mau-${sample}.png`), images[0]);
  }

  // 3. Một ca hỏng cố ý: đảo một mẫu.
  const t = JSON.parse(first.text);
  t.outputs[3] = 0;
  assert.equal(await c.cad.refusal('cad_import_light_trace', { json: `${JSON.stringify(t)}\n`, sha256: first.sha256 }), 'traceAltered');
  const caught = await c.lab.call('lab_verify_trace', { trace: t });
  assert.deepEqual([caught.status, caught.firstMismatch], ['mismatch', 4]);
  assert.ok(await c.lab.refusal('lab_export_trace', { preset: 'khong-co', samples: [80] }));
  await c.close();
  return { dock, runs, had };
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
    report[way] = { project: done.dock.project, contentHash: done.dock.contentHash, runs: done.runs.map(({ text, ...r }) => r) };
    step(`${way}: kiểm chỉ đọc, 51 lần đầu tắt và lần sau sáng, dãy mới, ca hỏng cố ý, mở lại`);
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
    await page.screenshot({ path: join(out, `trang-${way}.png`) });
  }
  step('Ứng dụng và trang CAD3D thấy đúng hai bản nháp');
  Object.assign(p.report, report);
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); }
