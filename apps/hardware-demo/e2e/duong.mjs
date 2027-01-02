// SPDX-License-Identifier: MIT
// Từ đường mong muốn tới cơ cấu một trục, nhìn từ một client ngoài và một người trước trình duyệt, trên gói
// đã giải nén với CAD3D thật.
//
//   node duong.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG THƯ_MỤC_ĐỀ
//
// THƯ_MỤC_ĐỀ do `cham.py sinh SEED` viết ra. Phép thử này KHÔNG chấm hình: nó ghi câu trả lời, hồ sơ và lần
// chạy trục ra duong/ cùng bai.json, rồi ve-duong/kiem_duong.py mới nói đúng hay sai. Ở đây chỉ kiểm cách
// CAD3D và ứng dụng cư xử: từ chối đúng chỗ, người mới duyệt được, mốc cũ không đổi, lỗi được chèn thì thấy.
// CAD3D của gói chưa có công cụ thì thoát với mã 3: chưa chạy, không phải đạt.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gone, log, manifest, newHome, openBrowser, openPage, out, program, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections } from './harness.mjs';
import { approve, calls, connect, one, post, save, shown } from './khach.mjs';
import { retold } from './mo-hinh.mjs';
import * as duong from './noi-duong.mjs';
import { againstPackage } from './phan-vi-du.mjs';
import { readZip } from '../package/audit-zip.mjs';

const from = process.argv[4];
const folder = join(out, 'duong');
mkdirSync(folder, { recursive: true });
const load = (name) => JSON.parse(readFileSync(join(from, name), 'utf8'));
const put = (name, value) => { writeFileSync(join(folder, name), typeof value === 'string' || Buffer.isBuffer(value) ? value : `${JSON.stringify(value, null, 1)}\n`); return name; };
const now = (project) => one.call('cad_open', { project });
const bai = { ban: { cad3d: manifest.cad3d.sha, labwired: manifest.labwired.sha }, bai: [], tu_choi: [], lech_pha: null, truc: [] };
/** Lỗi có cấu trúc của một lần gọi phải bị từ chối. */
async function refusal(tool, args) {
  try { await one.call(tool, args); } catch (error) { if (!error.body) throw error; return duong.refused(error); }
  throw new Error(`${tool} phải từ chối mà lại làm`);
}
async function scan(o) {
  let a = await one.call(duong.TOOL.scan, { project: o.project, contentHash: o.contentHash, waitSeconds: 20 });
  while (['waiting', 'running'].includes(a.scan.state)) a = await one.call(duong.TOOL.scan, { project: o.project, scan: a.scan.id, waitSeconds: 20 });
  return a;
}
/** Hỏi CAD3D đúng những góc mà bộ chấm đòi, ghi nguyên các số nó trả. */
async function solve(name, o) {
  const angles = readFileSync(join(from, `${name}.goc.csv`), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => Number(l.split(',')[0]));
  const rows = [];
  for (let k = 0; k < angles.length; k += duong.PAGE) {
    const some = angles.slice(k, k + duong.PAGE);
    const a = await one.call(duong.TOOL.solve, { project: o.project, contentHash: o.contentHash, angles: some, limit: duong.PAGE });
    assert.deepEqual([a.contentHash, a.poses.map((p) => p.angle)], [o.contentHash, some]);
    rows.push(...duong.tips(a));
  }
  return put(`${name}.cad.csv`, `goc,x,y,z\n${rows.map((r) => r.map((v) => v ?? '').join(',')).join('\n')}\n`);
}
/** Người duyệt trên trang, lưu mốc, xuất hồ sơ bằng ứng dụng. */
async function keep(app, page, name, project, steps) {
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${project}`);
  await shown(page, await now(project));
  await approve(page, `duong-${name}`);
  await save(project, name);
  const o = await now(project);
  const { id: revision, contentHash } = o.revisions.at(-1);
  const at = performance.now();
  const { travel, error } = await post(app.port, '/api/travel', { project, revision, steps });
  assert.ok(travel, error);
  const zip = readFileSync(travel.file);
  const file = put(`${name}.zip`, zip);
  const r = spawnSync(program('plate-studio'), ['verify', join(folder, file), '--json'], { encoding: 'utf8' });
  put(`${name}.verify.json`, r.stdout);
  (report.timings.keep ??= []).push({ name, exportMs: Math.round(performance.now() - at), verify: JSON.parse(r.stdout).verdict });
  return { o, revision, contentHash, goi: file, goi_sha256: sha256(zip) };
}
const problem = (name) => { for (const ext of ['json', 'goc.csv']) copyFileSync(join(from, `${name}.${ext}`), join(folder, `${name}.${ext}`)); return { ten: name, de: `${name}.json`, goc: `${name}.goc.csv` }; };

await trial(async () => {
  await openBrowser();
  const home = newHome();
  let app = await start(home);
  await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; });
  let page = await openPage(app.port, '#/ban-dang-chay');
  await connect((await stateOf(app.port)).connect.servers.cad);
  const can = await one.call('cad_capabilities');
  const missing = duong.lacking(can);
  if (missing.length) {
    report.missing = missing;
    log(`CHƯA CHẠY: CAD3D ${manifest.cad3d.sha} của gói thiếu ${missing.join('; ')}`);
    await one.close();
    await page.click('#quit');
    await gone();
    throw Object.assign(new Error('CAD3D của gói chưa dựng được cơ cấu từ đường mong muốn'), { blocked: true });
  }
  const { seed, lam_duoc, khong_the } = load('muc-luc.json');
  bai.seed = seed; report.seed = seed;
  put('kha-nang.json', can.projectKinds.find((k) => k.kind === 'parametric').path);
  const synth = async (args) => { const at = performance.now(); const a = await one.call(duong.TOOL.synthesize, args); (report.timings.synth ??= []).push({ ms: Math.round(performance.now() - at), search: a.search }); return a; };

  // 1. Đề không làm được thì phải bị từ chối, nêu lý do và chỗ.
  const before = (await one.call('cad_list_projects')).projects.length;
  for (const { de, doan, goc, vi_sao } of khong_the) {
    const said = await refusal(duong.TOOL.synthesize, { name: `Không thể: ${de.ten}`, target: duong.target(de), sources: duong.givers(duong.target(de), seed).sources });
    bai.tu_choi.push({ ten: de.ten, vi_sao, doan, goc, cad: said });
    assert.ok(said.problems.length && said.problems.every((p) => p.reason), `${de.ten}: từ chối mà không nói vì sao`);
  }
  assert.equal((await one.call('cad_list_projects')).projects.length, before, 'Bị từ chối mà vẫn tạo dự án');
  step('Đề không làm được đều bị từ chối, không tạo dự án nào', bai.tu_choi.map((t) => t.cad));

  // 2. Bài công khai và các biến thể: dựng, giải ở mọi góc bộ chấm đòi, quét, người duyệt, lưu, xuất.
  const made = {};
  for (const name of lam_duoc.filter((n) => n !== 'chuan-r2')) {
    const wanted = duong.target(load(`${name}.json`));
    const { sources, khai } = duong.givers(wanted, seed);
    const a = await synth({ name: `Bài vẽ ${name}`, target: wanted, sources });
    assert.equal(a.status, 'synthesized');
    put(`${name}.dung.json`, a);
    const o = await now(a.project);
    assert.notEqual(o.approval.state, 'approved', 'Dựng xong mà đã được duyệt');
    assert.deepEqual(duong.gaveWrong(khai, duong.toldGivers(o)), [], `${name}: kho ghi nguồn khác điều đã khai`);
    const b = { ...problem(name), cad: await solve(name, o), moc: null, nguon_khai: khai };
    const told = await one.call(duong.TOOL.check, { project: o.project, contentHash: o.contentHash, angles: [0.05, 45.6, 123.457], tell: true });
    put(`${name}.duong.json`, told);
    assert.deepEqual(duong.askedWrong(told), [], `${name}: lời tóm tắt các góc đã hỏi không đúng với chính các góc đó`);
    put(`${name}.quet.json`, await scan(o));
    const kept = await keep(app, page, name, o.project, name === 'chuan' ? [0, 15, 37.3, 75, 105, 135, 190, 285.5] : [0, 90, 200]);
    assert.equal(kept.contentHash, o.contentHash);
    Object.assign(b, { moc: kept.contentHash, goi: kept.goi, goi_sha256: kept.goi_sha256 });
    bai.bai.push(b);
    made[name] = { project: o.project, cams: a.cams, ...kept };
    step(`${name}: dựng, giải, quét, người duyệt, lưu và xuất`, a.search);
  }

  // 3. Chạy trục có firmware trên mốc đã xuất: hai mức bước, ba vòng, cùng tốc độ đã chốt trong tieu-chi.json.
  const { chay_theo_thoi_gian: truc } = JSON.parse(readFileSync(new URL('../ve-duong/tieu-chi.json', import.meta.url), 'utf8'));
  const first = made.chuan;
  let sound = null;
  await page.goto(`http://127.0.0.1:${app.port}/#/truc/${first.project}`);
  await page.locator('#dr-run:enabled').waitFor({ timeout: 20000 });
  for (const stepsPerTurn of truc.buoc_moi_vong) {
    for (const [ten, fault] of [['sach', null], ['mat-1', { kind: 'lost_steps', afterPulse: Math.round(stepsPerTurn / 4), count: 1 }], ['mat-nhieu', { kind: 'lost_steps', afterPulse: Math.round(stepsPerTurn / 4), count: stepsPerTurn / 40 }]]) {
      if (fault && stepsPerTurn !== truc.buoc_moi_vong[0]) continue;
      const at = performance.now();
      const r = await post(app.port, '/api/axis', { project: first.project, contentHash: first.contentHash, probe: 'dau', stepsPerTurn, speedDegPerS: truc.do_moi_giay, startDeg: 36, turns: truc.so_vong, direction: 1, fault });
      assert.equal(r.status, 200, r.error);
      const { axis } = r;
      const tep = {};
      for (const what of ['trace', 'config', 'integration']) {
        const g = await fetch(`http://127.0.0.1:${app.port}/truc/${axis.run}.${what}`);
        assert.equal(g.status, 200, `${what}: ${axis.withoutIntegration}`);
        // Lưu đúng tên mà ứng dụng đặt: báo cáo tích hợp gọi trace bằng tên đó.
        tep[what] = put(/filename="([\w.-]+)"/.exec(g.headers.get('content-disposition'))[1], await g.text());
      }
      const bao = put(`truc-${stepsPerTurn}-${ten}.bao.json`, axis.report);
      bai.truc.push({ ten: `${stepsPerTurn} bước, ${ten}`, buoc: stepsPerTurn, loi: fault, lenh: axis.commandSha256, tang: Object.fromEntries(Object.entries(axis.report.layers).map(([n, l]) => [n, l.state])), chung: axis.report.overall, tep, bao });
      if (!fault) sound = axis; // lần sạch sau cùng là mức bước mịn nhất
      (report.timings.axis ??= []).push({ stepsPerTurn, ten, ms: Math.round(performance.now() - at) });
    }
  }
  // Lịch mà firmware không bao giờ phát: dời giờ một cụm xung của vòng đầu, lúc bút đang hạ. Chính mã chấm trong gói
  // đọc trace đó và phải thấy Z lệch lịch. Đây là NGUỒN THỬ, dựng ngoài ứng dụng; ứng dụng không có chỗ nào nhận nó.
  {
    const lab = (name) => import(pathToFileURL(join(root, 'app/lab/apps/machlab/truc', name)));
    const [{ integration, poseTable, report: judge }, { named, runOf }, { sheetWrong }] = [await lab('bao-cao.js'), await lab('hsa-trace.js'), await lab('doi-chieu.js')];
    const spt = truc.buoc_moi_vong.at(-1);
    const [trace, config, sheet] = ['trace', 'config', 'integration'].map((w) => readFileSync(join(folder, bai.truc.find((t) => t.ten === `${spt} bước, sach`).tep[w]), 'utf8'));
    const late = duong.lateBunch(JSON.parse(trace));
    const text = `${JSON.stringify(late)}\n`;
    const poseOf = poseTable(sound.rows.flatMap((r, i) => (r[2] !== null && sound.tip.command[i] ? [[r[3], ...sound.tip.command[i]]] : [])));
    const told = judge(runOf(late, config, sha256), { poseOf, target: duong.target(load('chuan.json')), proof: sound.proof });
    const was = JSON.parse(sheet);
    const name = `truc-${spt}-tre-133`;
    const made = integration(told, { proof: was.proof, programs: was.programs, scope: was.scope, traces: [named(late, `${name}.trace.json`, sha256(text))] });
    const tep = { trace: put(`${name}.trace.json`, text), config: put(`${name}.config.json`, config), integration: put(`${name}.integration.json`, made.text) };
    bai.truc.push({ ten: `${spt} bước, TEST dời cụm xung quanh bước 133`, buoc: spt, loi: null, nguon: 'schedule', tang: Object.fromEntries(Object.entries(told.layers).map(([n, l]) => [n, l.state])), chung: told.overall, tep, bao: put(`${name}.bao.json`, told) });
    assert.deepEqual([made.doc.overall, Object.entries(made.doc.checks).filter(([, c]) => c.status !== 'PASS').map(([n]) => n)], ['FAIL', ['zMax']], 'Dời giờ lúc hạ bút mà mã trong gói không bắt đúng vì Z');
    assert.equal(was.overall, 'PASS', 'đối chứng cùng cấu hình phải đạt');
    // Chín ca sửa một chỗ rồi băm lại, chấm bằng mã trong gói. Mã để đối lấy từ gói hồ sơ và release-manifest, không từ báo cáo.
    const inside = (n) => sha256(readZip(readFileSync(join(folder, first.goi))).entries.find((e) => e.name === n).data);
    const known = {
      proof: { sha256: inside('path-proof.json'), packageSha256: first.goi_sha256, contentHash: first.contentHash, targetSha256: inside('target.json'), revision: first.revision },
      programs: { cad3dCommit: manifest.cad3d.sha, labCommit: manifest.labwired.sha, contractSha256: manifest.pathContract.sha256 }, scope: was.scope,
    };
    const again = (t, c) => { const told2 = judge(runOf(t, c, sha256), { poseOf, target: duong.target(load('chuan.json')), proof: sound.proof }); return integration(told2, { proof: was.proof, programs: was.programs, scope: was.scope, traces: [named(t, was.traces[0].file, sha256(trace))] }); };
    const cases = againstPackage({ trace, config, sheet, known, judge: again, sheetWrong, sha256 });
    put('phan-vi-du.json', { schema: 'hardware-studio.phan-vi-du/v1', about: 'Mỗi ca sửa một chỗ của lần chạy 3200 bước sạch rồi băm lại, chấm bằng mã JS trong gói. Lỗi tiêm vào để thử.', physicallyMeasured: false, cases });
    const [control, ...bad] = cases;
    assert.deepEqual([control.blocked, control.says, control.fields], [false, 'PASS', []], 'Đối chứng phải đạt và không có chỗ sai');
    for (const c of bad) assert.ok(c.blocked && (!c.want || c.fields.some((f) => f.field === c.want)), `Mã trong gói để lọt: ${JSON.stringify(c).slice(0, 600)}`);
    assert.deepEqual([bad.find((c) => c.want === 'checks.deadline.status').failing, bad.find((c) => c.want === 'checks.phase.status').failing], [['deadline'], ['phase']]);
    step(`Mã trong gói chặn cả ${bad.length} phản ví dụ, đối chứng đạt`, cases.map((c) => ({ name: c.name, refused: c.refused, fields: c.fields.map((f) => f.field).slice(0, 3) })));
  }
  const run = (ten) => bai.truc.find((t) => t.ten === `${truc.buoc_moi_vong[0]} bước, ${ten}`);
  // Mất bước chỉ nằm trong mô hình. Mọi xung trước lần qua gốc đầu tiên phải trùng từng micro giây; sau đó công
  // tắc gốc đổi lúc khác, ngắt của nó chen vào lúc khác, nên vài xung xê dịch, không quá một ngắt ngắn.
  const pulses = (ten) => JSON.parse(readFileSync(join(folder, run(ten).tep.trace), 'utf8')).events.filter((e) => e.kind === 'step').map((e) => e.tUs);
  const clean = pulses('sach');
  const oneTurn = truc.buoc_moi_vong[0];
  for (const ten of ['mat-1', 'mat-nhieu']) {
    const got = pulses(ten);
    assert.deepEqual(got.slice(0, oneTurn), clean.slice(0, oneTurn), `${ten}: lỗi của mô hình đã làm đổi lệnh trước khi qua gốc`);
    assert.ok(Math.max(...got.map((t, i) => Math.abs(t - clean[i]))) <= 5, `${ten}: xung lệch quá 5 µs`);
  }
  assert.equal(pulses('mat-1').length, clean.length);
  assert.equal(run('mat-nhieu').tang.stepLoss, 'FAIL');
  await page.fill('#dr-spt', String(truc.buoc_moi_vong.at(-1)));
  await page.click('#dr-run');
  await page.locator('#dr-overall').waitFor({ timeout: 120000 });
  assert.match(await page.locator('#dr-layer-list [data-layer=mechanical]').innerText(), /chưa kiểm then, chốt hay lực kẹp/, 'Trang gọi cơ khí là đạt mà không nói phần chưa kiểm');
  // Người đọc phải thấy từng điều kiện, không chỉ một chữ đạt: bước mịn đạt cả bảng, bước thô trượt đúng ở XY.
  const missed = () => page.locator('#dr-checks tbody tr').evaluateAll((rows) => rows.filter((r) => r.dataset.state !== 'PASS').map((r) => r.dataset.check));
  assert.deepEqual([await page.locator('#dr-checks tbody tr').count(), await missed()], [11, []], 'Trang không nói đạt đủ mười một điều kiện ở bước mịn');
  await page.screenshot({ path: join(out, 'truc-bai-ve.png'), fullPage: true });
  await page.fill('#dr-spt', String(oneTurn));
  await page.click('#dr-run');
  await page.locator('#dr-checks [data-check=xyMax][data-state=FAIL]').waitFor({ timeout: 120000 });
  assert.deepEqual(await missed(), ['xyMax'], 'Trang phải nói bước thô trượt đúng vì XY');
  await page.screenshot({ path: join(out, 'truc-bai-ve-800.png'), fullPage: true });
  step('Firmware mô phỏng chạy ba vòng trên cơ cấu vừa dựng', bai.truc.map(({ ten, chung, tang }) => ({ ten, chung, tang })));

  // 4. Lệch pha một cam mà giữ nguyên đường mục tiêu: đường thật phải bị báo sai.
  const draft = (await now(first.project)).draft.model;
  const bent = duong.wrongPhase(draft, first.cams);
  const copy = await one.call('cad_create_model', { name: 'Lệch pha một cam', model: bent.model });
  let said;
  try { said = (await one.call(duong.TOOL.check, { project: copy.project, contentHash: copy.contentHash })).proof; } catch (error) { if (!error.body) throw error; said = duong.refused(error); }
  bai.lech_pha = { cam: bent.cam, neu_ten: duong.blamed(said), cad: put('lech-pha.json', said) };
  assert.notEqual(said.status, 'PASS', 'Lệch pha 10° mà vẫn PASS');
  assert.ok(await one.refusal('cad_save_revision', { project: copy.project, version: copy.version, contentHash: copy.contentHash, name: 'không được' }));
  step(`Lệch pha ${bent.cam} 10°, giữ nguyên đường mục tiêu: CAD3D không cho đạt, không lưu được`, { status: said.status, code: said.code, cams: bai.lech_pha.neu_ten });

  // 5. R2 đổi đúng một điểm: đề xuất, áp, duyệt lại, xuất, tắt hết rồi mở lại; R1 còn nguyên từng byte.
  const r1 = { ...first, zip: readFileSync(join(folder, first.goi)) };
  const seen = await now(first.project);
  const r2 = duong.target(load('chuan-r2.json'));
  const g2 = duong.givers(r2, seed);
  const q = await synth({ project: first.project, version: seen.version, target: r2, sources: g2.sources });
  assert.equal((await now(first.project)).contentHash, seen.contentHash, 'Đề xuất mà bản nháp đã đổi');
  await one.call('cad_apply', { project: first.project, proposal: q.proposal, version: seen.version });
  const o2 = await now(first.project);
  assert.equal(o2.approval.state, 'stale');
  assert.ok(await one.refusal('cad_save_revision', { project: o2.project, version: o2.version, contentHash: o2.contentHash, name: 'chưa duyệt lại' }));
  const b2 = { ...problem('chuan-r2'), cad: await solve('chuan-r2', o2), nguon_khai: g2.khai };
  put('chuan-r2.quet.json', await scan(o2));
  const second = await keep(app, page, 'chuan-r2', o2.project, [0, 90, 200]);
  bai.bai.push({ ...b2, moc: second.contentHash, goi: second.goi, goi_sha256: second.goi_sha256, cu: r1.goi });
  const table = (o) => o.revisions.map((r) => [r.id, r.contentHash, r.approval.state]);
  const was = table(second.o);
  assert.deepEqual(was, [['R1', r1.contentHash, 'approved'], ['R2', second.contentHash, 'approved']]);
  await one.close();
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-dang-chay`);
  await page.click('#quit');
  await gone();
  app = await start(home);
  page = await openPage(app.port, `#/tham-so/${first.project}`);
  await connect((await stateOf(app.port)).connect.servers.cad);
  assert.deepEqual(table(await now(first.project)), was);
  const { travel } = await post(app.port, '/api/travel', { project: first.project, revision: 'R1', steps: [0, 15, 37.3, 75, 105, 135, 190, 285.5] });
  assert.equal(travel.sha256, r1.goi_sha256, 'Mở lại rồi xuất R1 ra gói khác');
  bai.r1 = { goi_sha256: r1.goi_sha256, xuat_lai_sau_khi_mo_lai: travel.sha256 };
  step('R2 đổi một điểm: đòi duyệt lại; tắt hết rồi mở lại, R1 xuất lại đúng từng byte');

  // 6. Ai cho đoạn nào: trang nói đúng từng ô, đổi nguồn mà không đổi hình thì mất lời duyệt, sửa trong gói thì bị bắt.
  {
    const name = lam_duoc.find((n) => !n.startsWith('chuan'));
    const { project } = made[name];
    const khai = bai.bai.find((b) => b.ten === name).nguon_khai;
    const cells = () => page.locator('#pm-target [data-place]').evaluateAll((all) => Object.fromEntries(all.map((c) => [c.dataset.place, c.dataset.by])));
    await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${project}`);
    await page.locator('#pm-target-segments').waitFor({ timeout: 20000 });
    assert.deepEqual(duong.gaveWrong(khai, await cells()), [], 'Trang hiện nguồn khác điều đã khai');
    await page.locator('#pm-target').screenshot({ path: join(out, 'nguon-tung-doan.png') });
    const was6 = await now(project);
    const [swapped] = Object.keys(khai).filter((p) => p.endsWith('.xy') && khai[p] === 'user' && p.startsWith('segments.'));
    const p = await one.call('cad_propose', { project, version: was6.version, set: {}, sources: { [`target.${swapped}`]: { by: 'agent', evidence: 'thật ra là chương trình chọn' } }, label: 'chỉ đổi ai cho một điểm' });
    await one.call('cad_apply', { project, proposal: p.proposal, version: p.baseVersion });
    const o6 = await now(project);
    assert.deepEqual([o6.contentHash, o6.approval.state, o6.approval.reason, o6.revisions[0].approval.state], [was6.contentHash, 'stale', 'sourcesChanged', 'approved']);
    assert.deepEqual(duong.gaveWrong({ ...khai, [swapped]: 'agent' }, duong.toldGivers(o6)), [], 'Đổi nguồn của một chỗ mà chỗ khác đổi theo');
    assert.equal(await one.refusal('cad_save_revision', { project, version: o6.version, contentHash: o6.contentHash, name: 'chưa duyệt lại' }), 'stale_approval');
    await page.locator(`#pm-target [data-place="${swapped}"][data-by=agent]`).waitFor({ timeout: 20000 });
    await page.locator('#pm-approval[data-approval="stale"][data-why="sourcesChanged"]').waitFor({ timeout: 20000 });
    const again = await post(app.port, '/api/travel', { project, revision: 'R1', steps: [0, 90, 200] });
    assert.equal(again.travel.sha256, made[name].goi_sha256, 'Đổi nguồn ở bản nháp mà gói của mốc đã lưu đổi theo');
    const zip = readFileSync(join(folder, made[name].goi));
    const told = JSON.parse(readZip(zip).entries.find((e) => e.name === 'sources.json').data.toString('utf8'));
    assert.deepEqual([told.schema, told.identityVerified], ['hsa.sources/v2', false]);
    const verdicts = {};
    for (const [bend, change] of Object.entries({
      'dong-lai': () => {},
      'doi-nguoi-cho': (f) => { f[`target.${swapped}`].source = { by: 'agent', evidence: { kind: 'told', words: 'x' } }; },
      'gia-go-tren-trang': (f) => { f[`target.${swapped}`].source = { by: 'user', evidence: { kind: 'page' } }; },
      'sua-tri': (f) => { f[`target.${swapped}`].value[0] += 1; },
      'bo-mot-cho': (f) => { delete f[`target.${swapped}`]; },
    })) {
      // Tính lại mọi mã băm, cả mã mà path-proof.json ghi, để chỉ nội dung còn nói lên chỗ sai.
      const file = put(`${name}.nguon-${bend}.zip`, retold(zip, (files) => {
        const put2 = (n, j) => files.set(n, Buffer.from(`${JSON.stringify(j, null, 2)}\n`));
        const s = JSON.parse(files.get('sources.json').toString('utf8'));
        change(s.figures);
        put2('sources.json', s);
        const proof = JSON.parse(files.get('path-proof.json').toString('utf8'));
        proof.sources.sha256 = sha256(files.get('sources.json'));
        put2('path-proof.json', proof);
      }));
      const r = spawnSync(program('plate-studio'), ['verify', join(folder, file), '--json'], { encoding: 'utf8' });
      const v = JSON.parse(r.stdout);
      verdicts[bend] = { verdict: v.verdict, codes: v.problems.map((x) => x.code) };
      assert.equal(v.verdict, bend === 'dong-lai' ? 'PASS' : 'FAIL', `${bend}: ${r.stdout.slice(0, 600)}`);
    }
    bai.nguon = { ten: name, doi: swapped, sua_goi: verdicts };
    step('Nguồn từng đoạn: người cho điểm, chương trình chia góc và tự thêm đoạn về; chỉ đổi nguồn thì phải duyệt lại, sửa nguồn trong gói thì bị bắt', bai.nguon);
  }

  put('bai.json', bai);
  await one.close();
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-dang-chay`);
  await page.click('#quit');
  await gone();
  step(`${bai.bai.length} bài chờ bộ chấm độc lập; phép thử này tự nó chưa nói đường nào đúng`);
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => {
  await one?.close().catch(() => {});
  writeFileSync(join(out, 'lenh-mcp.json'), `${JSON.stringify(calls, null, 2)}\n`);
  if (report.status === 'blocked') process.exitCode = 3;
});
