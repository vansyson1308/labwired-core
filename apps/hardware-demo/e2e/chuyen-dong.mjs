// SPDX-License-Identifier: MIT
// Chuyển động nhìn từ phía client, trên gói đã giải nén: MCP qua STDIO như một client bình thường, và
// trình duyệt cho người xem. Mô hình, dãy góc và biến thể do Lab viết (co-cau.mjs), số của biến thể sinh từ seed.
//
//   node chuyen-dong.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG [SEED]
//
// Phép thử này KHÔNG biết đáp án động học. Nó ghi mọi câu trả lời, CSV và STEP ra dong-hoc/ cùng bai.json;
// dong-hoc/kiem.py, bằng công thức riêng và Open CASCADE, mới nói đúng hay sai. Ở đây chỉ kiểm cách ứng dụng
// và CAD3D cư xử: không ghi gì khi hỏi góc, bỏ câu trả lời cũ, chặn mô hình chưa giải được, giữ mốc.
// CAD3D của gói chưa có chuyển động thì thoát với mã 3: chưa chạy, không phải đạt.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { R1, R2, POST, angles, joints, shape, variants } from './co-cau.mjs';
import { gone, kill, log, manifest, newHome, openBrowser, openPage, out, processes, program, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections, context } from './harness.mjs';
import { rezip, unzip } from './mo-hinh.mjs';
import { plateModel, plates } from './lo.mjs';
import { capture, schedule } from './truc-buoc/chay.mjs';
import { approve, calls, connect, one, post, save, shown } from './khach.mjs';
import * as man from './man-chuyen-dong.mjs';
import * as cad from './noi-cad.mjs';

const seed = process.argv[4] ?? process.env.THAM_SO_SEED ?? String(Date.now());
const folder = join(out, 'dong-hoc');
mkdirSync(folder, { recursive: true });
const day = angles(seed);
const bai = { seed, cad3d: manifest.cad3d.sha, labwired: manifest.labwired.sha, day, bat_buoc: [], kem: [], viec: [] };
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
const put = (name, value) => { writeFileSync(join(folder, name), typeof value === 'string' || Buffer.isBuffer(value) ? value : `${JSON.stringify(value)}\n`); return name; };
const model = (co_cau) => cad.withMotion(shape(co_cau), joints(co_cau));
/** Góc lẻ để xuất STEP: ba góc đầu của dãy lẻ, khác nhau. */
const odd = [...new Set(day.le)].slice(0, 3);

/** Các tư thế ở một danh sách góc, đi hết mọi trang, kèm phép đặt của từng vật. */
async function walk(o, list, of = {}) {
  const all = [];
  for (let offset = 0; offset !== null;) {
    const a = await one.call(cad.TOOL.solve, { project: o.project, contentHash: o.contentHash, ...of, angles: list, offset, limit: cad.PAGE.transforms, transforms: true });
    assert.deepEqual([a.contentHash, a.asked.count, a.asked.offset, a.asked.given], [o.contentHash, list.length, offset, a.poses.length]);
    assert.ok(a.asked.next === null || a.asked.next > offset, 'Trang kế không đi tới');
    all.push(...cad.poses(a));
    offset = a.asked.next;
  }
  return all;
}
const ask = async (o, angle, of) => (await walk(o, [angle], of))[0];
/** Phần mà CAD3D của gói chưa có công cụ. Có một phần như vậy thì cả lượt là CHƯA CHẠY ĐỦ, không phải đạt. */
let tools = [];
const lacks = (tool) => { if (tools.includes(tool)) return false; report.missing = [...new Set([...(report.missing ?? []), tool])]; return true; };
async function record(nhom, o, co_cau, names) {
  for (const name of names) {
    const from = performance.now();
    const poses = await walk(o, day[name]);
    (report.timings.poses ??= []).push({ nhom, day: name, count: poses.length, ms: Math.round(performance.now() - from) });
    const who = { model: o.contentHash, revision: poses[0]?.revision ?? null };
    bai.viec.push({ ten: `${nhom}, dãy ${name}`, loai: 'quy-dao', nhom, day: name, goc: day[name], co_cau, ...who, tep: put(`${nhom}--${name}.json`, cad.travel(poses, who)), mong: 'PASS' });
  }
}
const verify = (name, zip) => {
  const file = join(out, name);
  writeFileSync(file, zip);
  const r = spawnSync(program('plate-studio'), ['verify', file, '--json'], { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 26 });
  const j = JSON.parse(r.stdout);
  assert.equal(j.exitCode, r.status);
  return { verdict: j.verdict, geometryVerified: j.geometryVerified, codes: j.problems.map((p) => p.code), motion: j.holds?.motion ?? null };
};
/** Duyệt trên trang CAD3D rồi lưu mốc, như người dùng. Trả tên mốc và phiên bản đã được duyệt. */
async function sign(page, app, o, name) {
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${o.project}`);
  await shown(page, o);
  const { version } = await now(o);
  const from = performance.now();
  await approve(page, `chuyen-dong-${name}`);
  (report.timings.approve ??= []).push({ name, ms: Math.round(performance.now() - from) });
  await save(o.project, `Mốc ${name}`);
  return { revision: (await now(o)).revisions.at(-1).id, version };
}
/** Hồ sơ hành trình của một mốc: STEP cả cụm ở từng góc, và bảng tư thế. Tên tệp, lời khai góc và khối bên trong đều để bộ kiểm đối chiếu. */
async function steps(nhom, o, co_cau, list, { revision, version }) {
  if (lacks(cad.TOOL.export)) return null;
  const from = performance.now();
  const got = await cad.pack(one, o, { revision, steps: list });
  (report.timings.packs ??= []).push({ nhom, steps: list.length, ms: Math.round(performance.now() - from) });
  assert.equal(sha256(got.zip), got.sha256);
  assert.deepEqual(got.steps.map((s) => s.angle), list, 'Gói không đủ góc đã xin, hoặc sai thứ tự');
  for (const { angle, step: bytes, label } of got.steps) {
    const ten = `${nhom}--goc-${String(angle).replace('.', ',')}`;
    put(`${ten}.step`, bytes);
    put(`${ten}.nhan.json`, label);
    const p = await ask(o, angle, { revision });
    put(`${ten}.tu-the.json`, { model: p.model, revision: p.revision, solver: p.solver, tu_the: [p] });
    bai.viec.push({ ten: `${nhom}, STEP ở ${angle}°`, loai: 'step', nhom, goc: angle, co_cau, model: o.contentHash, revision, version, tep: `${ten}.step`, nhan: `${ten}.nhan.json`, tu_the: `${ten}.tu-the.json`, seed, mong: 'PASS' });
  }
  const tu_the = got.poses();
  bai.viec.push({ ten: `${nhom}, bảng tư thế trong hồ sơ`, loai: 'quy-dao', nhom, day: 'ho-so', goc: day.xuoi, co_cau, model: o.contentHash, revision, tep: put(`${nhom}--ho-so.json`, cad.travel(tu_the, { model: got.manifest.contentHash, revision: got.manifest.revision })), mong: 'PASS' });
  put(`${nhom}--ho-so.zip`, got.zip); bai.kem.push(`${nhom}--ho-so.zip`);
  const said = verify(`${nhom}.zip`, got.zip);
  assert.deepEqual([said.verdict, said.geometryVerified], ['PASS', true], JSON.stringify(said));
  return got;
}
async function sweep(nhom, o, co_cau, tu, den) {
  if (lacks(cad.TOOL.scan)) return;
  const from = performance.now();
  const said = await cad.scan(one, o, tu, den);
  (report.timings.sweeps ??= []).push({ nhom, ms: Math.round(performance.now() - from), pathCoverage: said.pathCoverage, chua_xac_minh: said.chua_xac_minh });
  bai.viec.push({ ten: `${nhom}, va chạm từ ${tu}° tới ${den}°`, loai: 'va-cham', nhom, tu, den, co_cau, model: o.contentHash, tep: put(`${nhom}--va-cham.json`, said), mong: 'PASS' });
}
const openMotion = async (page, app, o) => {
  await page.goto(`http://127.0.0.1:${app.port}/#/chuyen-dong/${o.project}`);
  await page.locator('#mo-head [data-fact="Mã nội dung"]').filter({ hasText: o.contentHash }).waitFor({ timeout: 20000 });
  await man.fresh(page);
};
const send = async (app, zip) => (await fetch(`http://127.0.0.1:${app.port}/api/package`, { method: 'POST', headers: { origin: `http://127.0.0.1:${app.port}` }, body: zip })).json();
/** Sửa bên trong một gói rồi tính lại mọi mã băm trong manifest cho khớp. */
function tamper(zip, bend) {
  const files = new Map(unzip(zip));
  const m = JSON.parse(files.get('manifest.json').toString('utf8'));
  bend(files, m);
  for (const f of m.files) { const bytes = files.get(f.path); f.bytes = bytes.length; f.sha256 = sha256(bytes); }
  files.set('manifest.json', Buffer.from(`${JSON.stringify(m, null, 2)}\n`));
  return rezip([...files]);
}
const BENT = {
  'mot-so-trong-bang': (files) => { const j = JSON.parse(files.get('poses.json').toString('utf8')); j.poses[45].probes[0].world[0] += 1e-4; files.set('poses.json', Buffer.from(JSON.stringify(j, null, 2))); },
  'doi-cho-hai-step': (files) => { const [x, y] = [...files.keys()].filter((f) => /\.step$/i.test(f)); const keep = files.get(x); files.set(x, files.get(y)); files.set(y, keep); },
  'nhan-goc-khac': (files, m) => { [m.poses[0].angle, m.poses[1].angle] = [m.poses[1].angle, m.poses[0].angle]; },
  'bo-mot-goc': (files) => { const j = JSON.parse(files.get('poses.json').toString('utf8')); j.poses.splice(100, 1); files.set('poses.json', Buffer.from(JSON.stringify(j, null, 2))); },
};
const make = async (name, co_cau, change = (m) => m) => one.call('cad_create_model', { name, model: change(model(co_cau)) });
const now = (o) => one.call('cad_open', { project: o.project });

await trial(async () => {
  log(`     seed ${seed}`);
  report.seed = seed;
  await openBrowser();
  const home = newHome();
  let app = await start(home);
  const { motion } = await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; });
  let page = await openPage(app.port, '#/ban-dang-chay');
  await page.locator('#diagnosis-rows [data-row="Chuyển động"]').filter({ hasText: motion.ok ? 'có hsa.motion/v1' : motion.there ? 'thiếu' : 'chưa có' }).waitFor({ timeout: 90000 });
  await shot(page, '00-ban-dang-chay');
  if (!motion.ok) {
    log(`CHƯA CHẠY: CAD3D ${manifest.cad3d.sha} của gói ${motion.there ? `thiếu ${motion.say.join('; ')}` : 'chưa có chuyển động'}. Ứng dụng nói đúng như vậy và không coi là lỗi.`);
    await page.click('#quit');
    await gone();
    throw Object.assign(new Error('CAD3D của gói chưa có chuyển động'), { blocked: true });
  }

  // 1. Bài công khai A, mốc R1.
  await connect((await stateOf(app.port)).connect.servers.cad);
  const can = cad.capability(await one.call('cad_capabilities'));
  tools = can.tools;
  put('can.json', can);
  bai.kem.push('can.json');
  let a = await make('Hai con trượt trên một trục', R1);
  put('mo-hinh-R1.json', model(R1)); bai.kem.push('mo-hinh-R1.json');
  assert.equal(a.status, 'ready', JSON.stringify(a.evaluation?.problems));
  const m = cad.motionOf(await now(a));
  assert.deepEqual([m.solved, m.freedomWithoutDriver], [true, 1], 'Bỏ trục dẫn thì phải còn đúng một bậc tự do');
  const asked = await now(a);
  bai.bat_buoc.push('R1');
  await record('R1', a, R1, Object.keys(day));
  const after = await now(a);
  assert.deepEqual([after.version, after.contentHash, after.approval], [asked.version, asked.contentHash, asked.approval], 'Hỏi góc mà phiên bản, mã hay việc duyệt đổi');
  step(`Bài A, R1: sáu dãy góc, ${Object.values(day).flat().length} tư thế, còn một bậc tự do khi bỏ trục dẫn; hỏi góc không đổi phiên bản hay việc duyệt`);

  // 2. Duyệt, lưu mốc, STEP ở nhiều góc, và màn Chuyển động trên đúng mô hình đó.
  assert.equal(a.approval?.state === 'approved', false);
  const r1 = await sign(page, app, a, 'R1');
  a = await now(a);
  const first = { contentHash: a.contentHash, revision: a.revisions[0].contentHash };
  const pack1 = await steps('R1', a, R1, [0, 90, 180, 270, ...odd], r1);
  await page.click('#pm-motion');
  await openMotion(page, app, a);
  const seenBy = await man.watch(page);
  for (const g of [0, 90, odd[0], 270]) {
    await man.goTo(page, g);
    assert.deepEqual(await man.probesOn(page), (await ask(a, g)).do, `Trang và MCP nói khác nhau ở ${g}°`);
  }
  await shot(page, '01-R1-270');
  await man.scrub(page, seenBy);
  await man.play(page, seenBy);
  step('Trang và MCP cho cùng một số ở cùng góc; tua nhanh, chạy, đổi tốc độ, dừng: không lần nào số của góc khác đứng dưới nhãn mới');

  // 3. Hành trình và lịch lệnh từ trang.
  const probes = Object.keys((await ask(a, 0)).do);
  const cot = { goc: 'angle_deg', model: 'model_sha256', ma: 'pose_sha256', do: Object.fromEntries(probes.map((k) => [k, ['x', 'y', 'z'].map((x) => `${k}_${x}_mm`)])) };
  await man.route(page, { from: 0, to: 360, step: 1 }, join(folder, 'R1--trang.csv'));
  bai.viec.push({ ten: 'R1, CSV tải từ trang', loai: 'csv', nhom: 'R1', goc: day.xuoi, co_cau: R1, model: a.contentHash, tep: 'R1--trang.csv', cot, quy_dao: 'R1--xuoi.json', mong: 'PASS' });
  await shot(page, '02-R1-hanh-trinh');
  const plan = { stepsPerTurn: 3200, every: 40, speed: 45, direction: -1 };
  const sent = await man.schedule(page, join(folder, 'R1--lich.json'), plan);
  bai.kem.push('R1--lich.json');
  const told = JSON.parse(sent.text);
  assert.deepEqual([sent.sha, told.source, told.homeDeg, told.direction, told.samples.length], [sha256(sent.text), 'test', 360, -1, 81]);
  assert.equal(await page.locator('[data-level="physicallyMeasured"]').getAttribute('data-value'), 'false');
  const [down] = await Promise.all([page.waitForEvent('download'), page.click('#mo-csv')]);
  await down.saveAs(join(folder, 'R1--lich.csv'));
  bai.viec.push({ ten: 'R1, CSV theo lịch bước thử', loai: 'csv', nhom: 'R1', goc: told.samples.map((s) => told.homeDeg + (told.direction * s.step * 360) / told.stepsPerTurn), co_cau: R1, model: a.contentHash, tep: 'R1--lich.csv', cot, mong: 'PASS' });
  step('Hành trình 361 góc và lịch bước thử tải từ trang; mã SHA-256 của lịch tính lại trùng, nguồn khai là test');

  // 4. Mất kho giữa lúc tua, rồi mở lại.
  const store = () => processes().filter((p) => /cad3d-mcp/.test(p.path));
  await one.close();
  await man.loseStore(page, seenBy, { lose: async () => { for (const p of store()) kill(p.pid); }, restore: async () => { await page.locator('[data-part="store"] button').click(); const cadButton = page.locator('[data-part="cad"] button'); if (await cadButton.count()) await cadButton.click(); } });
  await connect((await stateOf(app.port)).connect.servers.cad);
  assert.equal((await now(a)).contentHash, a.contentHash);
  step('Mất kho giữa chừng: số đang hiện thành số cũ, không góc nào được coi là mới; mở lại thì trang tự hỏi lại đúng góc');

  // 5. R2 áp vào khi câu trả lời của R1 còn đang bay.
  const old = await man.changeMidway(page, seenBy, async () => {
    const q = await one.call('cad_propose', { project: a.project, version: a.version, set: { 'parameters.rB.value': R2.rB, 'parameters.phaB.value': { deg: R2.phaB } }, label: 'R2' });
    return (await one.call('cad_apply', { project: a.project, proposal: q.proposal, version: q.baseVersion })).contentHash;
  });
  assert.equal(old, a.contentHash);
  const b = await now(a);
  assert.equal(await one.refusal(cad.TOOL.solve, { project: a.project, contentHash: a.contentHash, angles: [10] }), 'stale_content');
  assert.equal(b.approval.state, 'stale');
  assert.equal(await one.refusal('cad_save_revision', { project: b.project, version: b.version, contentHash: b.contentHash, name: 'chưa duyệt lại' }), 'stale_approval');
  bai.bat_buoc.push('R2');
  await record('R2', b, R2, Object.keys(day));
  const r2 = await sign(page, app, b, 'R2');
  const both = await now(b);
  assert.deepEqual([both.revisions.length, both.revisions[0].contentHash], [2, first.revision], 'R1 không còn nguyên');
  await steps('R2', both, R2, [0, 90, 180, 270, ...odd], r2);
  if (pack1) assert.equal((await cad.pack(one, { project: a.project, contentHash: a.contentHash }, { revision: r1.revision, steps: [0, 90, 180, 270, ...odd] })).sha256, pack1.sha256, 'Xuất lại R1 sau khi có R2 mà ra gói khác');
  put('mo-hinh-R2.json', model(R2)); bai.kem.push('mo-hinh-R2.json');
  step('R2 (bán kính B 10, pha −15°): câu trả lời muộn của R1 bị bỏ, đòi duyệt lại, R1 còn nguyên');

  // Nguồn góc thứ ba: firmware mô phỏng phát lệnh cho đúng một trục. Bước đếm trên chân, không theo lời firmware;
  // con trượt đứng đâu vẫn do CAD3D giải và bộ kiểm độc lập chấm. Vẫn là lệnh, không phải phép đo.
  const lab = join(root, 'app/lab');
  const back = 100 + (Number.parseInt(sha256(Buffer.from(seed)).slice(0, 6), 16) % 600);
  const vet = await capture(lab, ['+800', `-${back}`]);
  assert.equal(JSON.stringify(await capture(lab, vet.commands)), JSON.stringify(vet), 'Chạy lại firmware mà ra vết khác');
  const { readSchedule } = await import(pathToFileURL(join(lab, 'apps/hardware-demo/angle-source.mjs')));
  const lich = readSchedule(schedule(vet, { axis: 'truc', homeDeg: 0, direction: 1, stepsPerTurn: 800, every: 8 }), { joint: 'truc', min: 0, max: 360 });
  put('firmware--vet-chan.json', vet); put('firmware--lich.json', lich.text); bai.kem.push('firmware--vet-chan.json', 'firmware--lich.json');
  const theo = await walk(a, lich.angles, { revision: r1.revision, contentHash: first.revision });
  bai.viec.push({ ten: 'R1, lịch do firmware mô phỏng phát', loai: 'quy-dao', nhom: 'R1', day: 'firmware', goc: lich.samples.map((x) => (x.step * 360) / 800), co_cau: R1, model: first.revision, revision: r1.revision, tep: put('R1--firmware.json', cad.travel(theo, { model: first.revision, revision: r1.revision })), mong: 'PASS' });
  report.firmware = { commands: vet.commands, said: vet.said, pulses: vet.edges.filter(([, pin, v]) => pin === 'STEP' && v).length, samples: lich.samples.length, elfSha256: vet.elfSha256, engineSha256: vet.engineSha256, scheduleSha256: lich.sha256 };
  step('Lịch bước do firmware mô phỏng phát trên engine của gói: số xung trên chân, số firmware trả lời và lệnh gửi đi khớp nhau; chạy lại ra đúng từng byte', report.firmware);

  // 6. Va chạm nằm giữa hai góc.
  const post1 = await make('Chốt đi ngang trụ', POST);
  await sweep('tru-2,5', post1, POST, 0, 5);
  // Hai đầu không cho thấy gì; đúng góc 2,5° thì khối lấn vào nhau. Hỏi riêng từng góc phải nói được điều đó.
  const near = (await one.call(cad.TOOL.solve, { project: post1.project, contentHash: post1.contentHash, angles: [0, 2.5, 5], geometry: true })).poses.map(cad.overlaps);
  assert.deepEqual(near, [[], [['rotor', 'tru1']], []]);
  await openMotion(page, app, post1);
  await man.goTo(page, 2.5);
  await page.locator('#mo-contacts [data-state="overlap"]').waitFor();
  assert.equal(await page.locator('[data-level="geometryVerified"]').getAttribute('data-value'), 'false');
  await shot(page, '03-va-cham-giua-hai-goc');
  if (!lacks(cad.TOOL.scan)) {
    await page.selectOption('#mo-source', 'range');
    await page.fill('#mo-from', '0'); await page.fill('#mo-to', '5');
    await page.click('#mo-sweep');
    await page.locator('#mo-coverage').waitFor({ timeout: 90000 });
    await shot(page, '03b-quet-ca-doan');
    // Đã xét hết đoạn, nhưng có lấn: không chỗ nào trên trang được đọc thành "sạch".
    for (const id of ['#mo-coverage', '[data-level="pathCoverage"] td:last-child']) assert.match(await page.locator(id).textContent(), /KHÔNG ĐẠT/);
    const hit = page.locator('#mo-pairs [data-state="overlap"]');
    await hit.waitFor();
    const witness = Number(await hit.getAttribute('data-witness'));
    await hit.getByRole('button', { name: 'Tới góc này' }).click();
    await man.fresh(page);
    assert.ok(Math.abs(Number(await page.locator('#mo-status').getAttribute('data-angle')) - witness) < 1e-9);
    await page.locator('#mo-contacts [data-state="overlap"]').waitFor();
  }
  step(`Bài B: hai đầu sạch, 2,5° thì lấn, trang và MCP nói như nhau${tools.includes(cad.TOOL.scan) ? '; quét cả đoạn báo đúng cặp và nút đưa tới góc chứng kiến' : ''}`);

  // Còn va chạm thì không ai duyệt được, dù người hay MCP; dữ liệu chẩn đoán thì xuất được, nhưng không bao giờ là hồ sơ đạt.
  if (!lacks(cad.TOOL.export) && !lacks(cad.TOOL.scan)) {
    const at = await now(post1);
    assert.ok(await one.refusal('cad_save_revision', { project: at.project, version: at.version, contentHash: at.contentHash, name: 'không được' }));
    assert.ok(await one.refusal(cad.TOOL.export, { project: at.project, contentHash: at.contentHash }));
    const cadPage = await context.newPage();
    await cadPage.goto(at.approval.page);
    await cadPage.locator('#approval-state[data-state="blocked"], #approval-state[data-state="refused"], #approval-state[data-state="faulty"], #approval-state:not([data-state="sweeping"])').first().waitFor({ timeout: 120000 });
    report.barred = await cadPage.locator('#approval-state').getAttribute('data-state');
    assert.equal(await cadPage.locator('#approve:enabled').count(), 0, 'Trang CAD3D vẫn cho duyệt mô hình có va chạm');
    await cadPage.screenshot({ path: join(out, 'cad-khong-cho-duyet.png') });
    await cadPage.close();
    const only = await cad.pack(one, at, { diagnostic: true });
    assert.deepEqual([only.approval, only.steps.length, [...only.files.keys()].some((f) => /\.step$/i.test(f)), /CHƯA ĐẠT/.test(only.label)], [null, 0, false, true]);
    put('chan-doan.zip', only.zip); bai.kem.push('chan-doan.zip');
    const said = verify('chan-doan.zip', only.zip);
    assert.deepEqual([said.verdict, said.geometryVerified], ['INCOMPLETE', false]);
    const post2 = await send(app, only.zip);
    await page.goto(`http://127.0.0.1:${app.port}/#/kiem-ho-so/${post2.package.slice(0, 16)}`);
    await page.locator('[data-check="INCOMPLETE"]').filter({ hasText: 'CHƯA ĐẠT' }).waitFor({ timeout: 15000 });
    await shot(page, '03c-chan-doan');
    // Gói R1 bị sửa rồi khai lại mã băm cho khớp: đổi một số trong bảng tư thế, đổi chỗ hai STEP cho nhau, bỏ một góc.
    report.bent = {};
    for (const [name, bend] of Object.entries(BENT)) {
      const bent = verify(`sua-${name}.zip`, tamper(pack1.zip, bend));
      assert.equal(bent.verdict, 'FAIL', `${name}: ${JSON.stringify(bent)}`);
      report.bent[name] = bent.codes;
    }
    assert.equal(verify('dong-lai.zip', tamper(pack1.zip, () => {})).verdict, 'PASS', 'Chỉ đóng lại ZIP mà bị báo sai: phép thử sửa gói ở trên không chứng minh gì');
    // Xuất hồ sơ hành trình bằng nút trên trang.
    await openMotion(page, app, await now(a));
    await page.selectOption('#mo-revision', 'R2');
    await page.fill('#mo-steps', '0; 37,5');
    await page.click('#mo-pack');
    await page.locator('#mo-packed[data-revision="R2"]').filter({ hasText: 'đạt' }).waitFor({ timeout: 120000 });
    await shot(page, '03d-ho-so-hanh-trinh');
    step('Có va chạm: người và MCP đều không duyệt được; gói chẩn đoán không có STEP, mang nhãn chưa đạt ở CLI lẫn trang. Gói R1 sửa rồi khai lại mã băm: đều bị bắt. Xuất hồ sơ R2 bằng nút trên trang', report.bent);
  }

  // 7. Biến thể theo seed.
  report.variants = variants(seed);
  put('bien-the.json', report.variants); bai.kem.push('bien-the.json');
  for (const [name, co_cau] of Object.entries(report.variants)) {
    const o = await make(`Biến thể ${name}`, co_cau);
    if (co_cau.loai === 'chot-tru') { await sweep(name, o, co_cau, 0, 5); continue; }
    if (o.status !== 'ready' || !cad.motionOf(await now(o)).solved) {
      const why = cad.problems(await now(o));
      assert.ok(why.length, `${name}: không giải mà cũng không nói vì sao`);
      report.outside = { ...report.outside, [name]: why };
      log(`     ${name}: CAD3D nói ngoài phạm vi, ${why.join(', ')}`);
      continue;
    }
    await record(name, o, co_cau, ['nhay', 'le', 'lap']);
    await sweep(name, o, co_cau, 0, 360);
    await steps(name, o, co_cau, [0, odd[0]], await sign(page, app, o, name));
  }
  assert.ok(!report.outside?.['quay-ca-cum'] && !report.outside?.['dao-chieu'], 'Cùng cơ cấu mà quay cả cụm hay đảo chiều thì không giải được');
  step(`Biến thể theo seed ${seed}${report.outside ? `; ngoài phạm vi CAD3D khai: ${Object.keys(report.outside).join(', ')}` : ''}`);

  // 8. Những mô hình không được nhận là đã giải.
  report.refused = {};
  for (const [name, { change, codes, over, stands }] of Object.entries(cad.WRONG)) {
    const o = await make(`Cố ý sai: ${name}`, R1, change);
    const state = { solved: cad.motionOf(await now(o)).solved, codes: cad.problems(await now(o)) };
    assert.ok(state.codes.some((c) => codes.includes(c)), `${name}: đợi ${codes.join(' hoặc ')}, nhận ${JSON.stringify(state)}`);
    const answer = await one.call(cad.TOOL.solve, { project: o.project, contentHash: o.contentHash, angles: [over ?? 33] });
    const [p] = answer.poses;
    // Vượt hành trình thì vẫn có tư thế để người ta nhìn, nhưng phải ghi là vượt; các lỗi khác thì không được có tư thế đạt nào.
    if (stands) assert.equal(cad.pose(answer, p).kinematicSolved, true);
    else if (over === undefined) assert.equal(cad.pose(answer, p).kinematicSolved, false, `${name}: vẫn trả một tư thế ghi là đã giải`);
    else assert.equal(p.limits, 'exceeded', `${name}: vượt hành trình mà không ghi`);
    state.at = { angle: p.angle, solved: p.solved, limits: p.limits ?? null, problem: p.problem?.code ?? null };
    // Khối vẫn dựng được, nên theo hợp đồng là "unmet": điều buộc phải đúng thì chưa đúng.
    // Vật đặt lệch có thể lấn vào vật khác ngay lúc vẽ; khi đó "interference" đứng trước.
    state.status = (await now(o)).status;
    assert.ok(['unmet', 'interference'].includes(state.status), `${name}: ${state.status}`);
    assert.ok(await one.refusal('cad_save_revision', { project: o.project, version: o.version, contentHash: o.contentHash, name: 'không được' }));
    // Trang phải nói cùng điều đó, không hiện như một tư thế tốt.
    await openMotion(page, app, o);
    await page.locator('#mo-problems li').first().waitFor();
    await man.goTo(page, over ?? 33);
    if (stands) assert.equal(await page.locator('#mo-problems [data-code="placement_off"]').count(), 1);
    else if (over === undefined) assert.equal(await page.locator('[data-level="kinematicSolved"]').getAttribute('data-value'), 'false');
    else await page.locator('#mo-limits [data-ok="false"]').first().waitFor();
    if (name === 'khop-trai-nhau' || name === 'qua-hanh-trinh') await shot(page, `05-${name}`);
    report.refused[name] = state;
  }
  step('Bỏ khớp rãnh, ràng buộc trái nhau, sai trục, quá hành trình, chốt ra khỏi rãnh, đặt lệch chỗ: CAD3D nói đúng loại lỗi, không cho lưu mốc, trang không hiện như tư thế đạt', report.refused);

  // Lỗ và rãnh có đúng ý định không: CAD3D phải đếm lỗ thật, không đếm dao cắt.
  report.intent = {};
  for (const [name, plate] of Object.entries(plates(seed))) {
    const o = await one.call('cad_create_model', { name: `Tấm thử: ${name}`, model: cad.withIntent(plateModel(plate), plate.yDinh) });
    const got = cad.intentOf(await now(o));
    report.intent[name] = got;
    assert.equal(got.through, plate.xuyen, `${name}: số lỗ xuyên`);
    assert.ok(Math.abs(got.volume - plate.theTich) < 1e-6 * plate.theTich, `${name}: thể tích ${got.volume}, đợi ${plate.theTich}`);
    assert.equal(got.status, plate.dat ? 'ready' : 'unmet', `${name}: ${JSON.stringify(got)}`);
    const refused = await one.refusal('cad_save_revision', { project: o.project, version: o.version, contentHash: o.contentHash, name: 'thử' });
    assert.ok(refused, name);
    if (!plate.dat) assert.ok(cad.HOLE_WRONG[name].some((c) => got.codes.includes(c)), `${name}: đợi ${cad.HOLE_WRONG[name]}, nhận ${got.codes}`);
    if (!['dung', 'ho-ra-mep', 'khong-khai'].includes(name)) continue;
    await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${o.project}`);
    await shown(page, o);
    await page.locator(`#pm-status[data-status="${plate.dat ? 'ready' : 'unmet'}"]`).waitFor();
    assert.equal(await page.locator(`#pm-requirement-list [data-state="${plate.dat ? 'met' : 'failed'}"]`).count(), plate.yDinh.length);
    assert.equal(await page.locator('#pm-review').count(), Number(plate.dat));
    await shot(page, `06-lo-${name}`);
  }
  step('Mười tấm thử ý định của lỗ: số lỗ thật và thể tích trùng công thức; sai mục đích thì đúng mã lỗi, không duyệt, không lưu; không khai gì thì dùng như trước', report.intent);

  // Ai cho một số: chỉ theo chứng cứ. Đổi chỗ đặt mà thể tích như cũ thì vẫn phải thấy.
  const traced = await one.call('cad_create_model', { name: 'Nguồn của số', model: shape(R1), sources: { 'parameters.rA': { by: 'user', evidence: 'người dùng viết: chốt A bán kính 12' }, 'parameters.phaB': { by: 'agent', evidence: 'tự chọn' } } });
  assert.equal(await one.refusal('cad_propose', { project: traced.project, version: traced.version, set: { 'parameters.rB.value': 9 }, sources: { 'parameters.rB': { by: 'user' } } }), 'invalid_sources');
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${traced.project}`);
  await shown(page, traced);
  const giver = async (id) => page.locator(`#pm-parameter-list [data-parameter="${id}"] [data-giver]`).getAttribute('data-giver');
  assert.deepEqual([await giver('rA'), await giver('rB'), await giver('phaB')], ['user', 'unknown', 'agent']);
  const moved = await one.call('cad_propose', { project: traced.project, version: traced.version, model: { ...shape(R1), occurrences: { ...shape(R1).occurrences, truotB: { part: 'truotB', place: [{ translate: [0, 5, 0] }] } } }, label: 'dời' });
  const place = moved.difference.occurrences.find((x) => x.id === 'truotB');
  assert.deepEqual([place.change, moved.difference.occurrences.length], ['moved', 1]);
  report.sources = { moved: place };
  step('Nguồn của số chỉ theo chứng cứ, không có thì ghi là chưa rõ; dời một chi tiết mà thể tích như cũ vẫn được nêu tên và quãng dời', report.sources);

  // 9. Mô hình đứng yên, và tắt mở lại.
  const still = await one.call('cad_create_model', { name: 'Cụm đứng yên', model: shape(R1) });
  assert.equal(still.status, 'ready');
  await page.goto(`http://127.0.0.1:${app.port}/#/chuyen-dong/${still.project}`);
  await page.locator('#mo-none').filter({ hasText: 'đứng yên' }).waitFor({ timeout: 15000 });
  await one.close();
  await page.click('#quit');
  await gone();
  await page.close();
  app = await start(home);
  page = await openPage(app.port, `#/chuyen-dong/${b.project}`);
  await connect((await stateOf(app.port)).connect.servers.cad);
  const again = await now(b);
  assert.deepEqual([again.contentHash, again.revisions.map((r) => r.contentHash)], [both.contentHash, both.revisions.map((r) => r.contentHash)]);
  await man.goTo(page, odd[1]);
  assert.deepEqual(await man.probesOn(page), (await ask(again, odd[1])).do);
  await shot(page, '04-mo-lai');
  // Trang khác gửi mã nội dung cũ thì ứng dụng cũng phải từ chối.
  assert.equal((await post(app.port, '/api/pose', { project: b.project, contentHash: first.contentHash, angle: 10 })).status, 409);
  await one.close();
  await page.click('#quit');
  await gone();
  step('Cụm không khai khớp vẫn dùng như trước; tắt hết rồi mở lại ra cùng mô hình, cùng số');

  put('bai.json', `${JSON.stringify(bai, null, 1)}\n`);
  for (const f of readdirSync(folder).filter((n) => /\.(step|csv)$/.test(n))) assert.ok(bai.viec.some((v) => v.tep === f), `${f} không có trong bai.json`);
  for (const f of ['co-cau.mjs', 'noi-cad.mjs']) cpSync(join(import.meta.dirname, f), join(folder, f));
  report.toGrade = bai.viec.length;
  report.schedule = { sha256: createHash('sha256').update(sent.text).digest('hex'), ...plan };
  step(`${bai.viec.length} việc chờ bộ kiểm độc lập; phép thử này tự nó chưa nói tư thế nào đúng`);
  if (report.missing) throw Object.assign(new Error(`CAD3D của gói chưa có ${report.missing.join(', ')}: các phần cần công cụ đó CHƯA CHẠY`), { blocked: true });
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => {
  await one?.close().catch(() => {});
  writeFileSync(join(out, 'lenh-mcp.json'), `${JSON.stringify(calls, null, 2)}\n`);
  if (report.status === 'blocked') process.exitCode = 3;
});
