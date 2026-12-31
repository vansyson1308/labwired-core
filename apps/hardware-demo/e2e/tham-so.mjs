// SPDX-License-Identifier: MIT
// Thiết kế tham số nhìn từ phía client, trên gói đã giải nén: chỉ danh sách công cụ, lời khai của
// CAD3D, MCP qua STDIO, và trình duyệt cho người xem và duyệt. Kho bắt đầu trống.
//
//   node tham-so.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG [SEED]
//
// Mô hình do phép thử viết (mo-hinh.mjs), không lấy từ fixture của CAD3D. STEP xuất ra được chép vào
// hinh-hoc/ cùng bai.json để cham-hinh/cham.py, một trình đọc khác hẳn kernel của CAD3D, chấm sau.
// CAD3D của gói chưa khai thiết kế tham số thì phép thử thoát với mã 3: chưa chạy, không phải đạt.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { context, gone, log, manifest, newHome, openBrowser, openPage, out, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections } from './harness.mjs';
import { angle, bite, rezip, stand, unzip, variant, volumes } from './mo-hinh.mjs';

const seed = process.argv[4] ?? process.env.THAM_SO_SEED ?? String(Date.now());
const shapes = join(out, 'hinh-hoc');
mkdirSync(shapes, { recursive: true });
const jobs = [];
const calls = [];
const near = (got, want, tolerance = 1e-6) => assert.ok(Math.abs(got - want) <= tolerance, `${got} khác ${want}`);
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), fullPage: true });

let one = null;
/** Một client ngoài, đúng lệnh mà trang đưa ra. Mọi lần gọi được ghi lại, mô hình thì chỉ ghi mã. */
async function connect(server) {
  const session = new Session('client-doc-lap', { ...server, cwd: out }, { log: join(out, `mcp-${calls.length}.txt`), timeoutMs: 60000, name: 'client-doc-lap' });
  await session.open();
  const [call, refusal] = [session.call.bind(session), session.refusal.bind(session)];
  const brief = ({ model, ...args }) => ({ ...args, ...(model && { model: `sha256 ${createHash('sha256').update(JSON.stringify(model)).digest('hex').slice(0, 16)}, ${JSON.stringify(model).length} byte` }) });
  const kept = async (tool, args, work, tell) => {
    const from = performance.now();
    const line = { at: new Date().toISOString(), tool, args: brief(args ?? {}) };
    calls.push(line);
    try { const v = await work(); Object.assign(line, { ms: Math.round(performance.now() - from), ...tell(v) }); return v; } catch (error) { line.error = error.message.slice(0, 300); throw error; }
  };
  session.call = (tool, args) => kept(tool, args, () => call(tool, args), (v) => Object.fromEntries(['project', 'version', 'contentHash', 'status', 'proposal', 'revision'].filter((k) => typeof v[k] !== 'object' && v[k] !== undefined).map((k) => [k, v[k]])));
  session.refusal = (tool, args) => kept(tool, args, () => refusal(tool, args), (v) => ({ refused: v }));
  one = session;
  return session;
}
const post = async (port, path, body = {}) => {
  const answer = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { origin: `http://127.0.0.1:${port}` }, body: JSON.stringify(body) });
  return { status: answer.status, ...await answer.json() };
};

/** Trang đang mở dự án `id` hiện đúng phiên bản và mã nội dung mà client vừa nhận, không ai bấm đọc lại. */
async function shown(page, o) {
  await page.locator('#pm-head [data-fact="Mã nội dung"]').filter({ hasText: o.contentHash }).waitFor({ timeout: 15000 });
  await until('trang hiện đúng phiên bản', async () => await page.locator('#pm-head [data-fact="Phiên bản"]').innerText() === String((await one.call('cad_open', { project: o.project })).version), 15000);
  assert.equal(await page.locator('#pm-head [data-fact="ID"]').innerText(), o.project);
}
const table = (page, id, attribute) => page.locator(`#${id} tbody tr`).evaluateAll((rows, name) => Object.fromEntries(rows.map((r) => [r.dataset[name], [...r.cells].map((c) => c.textContent)])), attribute);
const bomOf = async (page) => Object.fromEntries(Object.entries(await table(page, 'pm-bom', 'definition')).map(([id, cells]) => [id, Number(cells[1])]));
const countOf = (o) => Object.fromEntries(o.evaluation.parts.map((p) => [p.id, p.quantity]));

/** Người vận hành duyệt trên trang CAD3D; phép thử bấm đúng nút trên đúng trang mà ứng dụng dẫn tới. */
async function approve(page, name) {
  const [cad] = await Promise.all([context.waitForEvent('page'), page.click('#pm-review')]);
  try {
    await cad.locator('#approval-state[data-state="pending"], #approval-state[data-state="stale"]').waitFor({ timeout: 30000 });
    // Người duyệt phải thấy đúng nội dung mà ứng dụng đang hiện, kể cả hình của nó.
    assert.equal(await cad.locator('#approval-hash').innerText(), await page.locator('#pm-head [data-fact="Mã nội dung"]').innerText());
    await cad.locator('#dialog img').waitFor({ timeout: 30000 });
    await cad.locator('#approve:enabled').waitFor({ timeout: 30000 });
    await cad.screenshot({ path: join(out, `cad-duyet-${name}.png`) });
    await cad.click('#approve');
    await cad.locator('#approval-state[data-state="approved"]').waitFor({ timeout: 30000 });
  } finally { await cad.close(); }
  await page.bringToFront();
  await page.locator('#pm-approval[data-approval="approved"]').waitFor({ timeout: 15000 });
}

const save = async (id, name) => {
  const o = await one.call('cad_open', { project: id });
  return one.call('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name });
};
const packed = async (id, revision) => {
  const o = await one.call('cad_open', { project: id });
  const { artifact } = await one.call('cad_export_verified', { project: id, revision, contentHash: o.revisions.find((r) => r.id === revision).contentHash });
  assert.equal(sha256(readFileSync(artifact.file)), artifact.sha256);
  return artifact;
};
/** Chép gói và mọi tệp cần chấm ra hinh-hoc/, kèm lời dặn chấm. */
function hand(key, zip, whole, partOf) {
  writeFileSync(join(shapes, `${key}.zip`), zip);
  const files = Object.fromEntries(unzip(zip));
  const names = {};
  for (const [name, bytes] of Object.entries(files)) {
    const to = `${key}--${name}`;
    writeFileSync(join(shapes, to), bytes);
    names[name] = to;
  }
  for (const [name, to] of Object.entries(names)) {
    const part = /_part-(.+)\.step$/.exec(name)?.[1];
    if (part) jobs.push({ ten: `${key}, chi tiết ${part}`, tep: to, ...partOf(part), mong: 'PASS' });
    else if (name.endsWith('_assembly.step')) jobs.push({ ten: `${key}, cả cụm`, tep: to, ...whole, manifest: names['manifest.json'], bom: names['bom.csv'], mong: 'PASS' });
  }
  return files;
}
const standJob = (so) => [{ loai: 'cum', so }, (goc) => ({ loai: 'chi-tiet', goc, so })];
const FLAT = [{ ten: 'l', truc: [0, 0, 1], do: 0, dich: [0, 0, 0] }];
const angleJob = (dat, day) => [{ loai: 'chu-l', dat, day }, () => ({ loai: 'chu-l', dat: FLAT, day })];

/** Số đo CAD3D trả về so với công thức của đề. Chưa phải phép kiểm độc lập trên STEP, chỉ để hỏng sớm. */
function holds(o, so) {
  assert.equal(o.status, 'ready', JSON.stringify(o.evaluation.problems));
  assert.deepEqual([countOf(o), o.evaluation.occurrences.length, o.evaluation.assembly.size], [{ gia: 1, bich: 1, ong: so.n }, so.n + 2, [148, 100, 14]]);
  const want = volumes(so);
  for (const p of o.evaluation.parts) near(p.measures.volumeMm3, want[p.id], want[p.id] * 1e-9);
}

await trial(async () => {
  log(`     seed ${seed}`);
  report.seed = seed;
  await openBrowser();
  const home = newHome();
  let app = await start(home);
  assert.ok(Object.values(app.state.parts).every((p) => p.status === 'ready'), JSON.stringify(app.state.parts));
  const { parametric, folder, projects } = await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; });
  let page = await openPage(app.port, '#/tham-so');
  if (!parametric.ok) {
    await page.locator('#pm-missing, #pm-outdated').waitFor();
    await shot(page, '00-chua-co');
    log(`CHƯA CHẠY: CAD3D ${manifest.cad3d.sha} của gói ${parametric.there ? `thiếu ${parametric.say.join('; ')}` : 'chưa có thiết kế tham số'}. Ứng dụng nói đúng như vậy.`);
    await page.click('#quit');
    await gone();
    throw Object.assign(new Error('CAD3D của gói chưa có thiết kế tham số'), { blocked: true });
  }

  // 1. Kho trống. Client chỉ biết những gì máy chủ khai.
  assert.deepEqual(projects.filter((p) => p.kind === 'parametric'), []);
  await page.getByText('Chưa có mô hình tham số nào.').waitFor();
  await shot(page, '01-kho-trong');
  const { cad } = (await stateOf(app.port)).connect.servers;
  assert.ok(cad.command.startsWith(root), 'Client phải chạy chương trình trong gói, không phải bản dựng nào khác');
  await connect(cad);
  const can = await one.call('cad_capabilities');
  assert.equal(can.dataFolder, folder);
  const kind = can.projectKinds.find((k) => k.schema === 'hsa.parametric-model/v1');
  for (const tool of ['cad_create_model', 'cad_propose', 'cad_apply', 'cad_preview', 'cad_compare', 'cad_save_revision', 'cad_export_verified']) assert.ok(one.tools.includes(tool), tool);
  report.capability = { tools: one.tools.length, kind: kind.kind, operators: Object.keys(kind.operators), limits: kind.limits, notOffered: Object.keys(kind.notOffered) };
  step(`Kho trống; client tìm thấy ${one.tools.length} công cụ và mô hình ${kind.schema} từ chính lời khai của CAD3D`);

  // 2. Một chi tiết: dựng, xem, duyệt, lưu, xuất, sửa, lại lưu và xuất.
  let l = await one.call('cad_create_model', { name: 'Chữ L có lỗ lệch', model: angle(FLAT) });
  const lId = l.project;
  await page.locator(`#pm-list [data-project="${lId}"]`).waitFor({ timeout: 15000 }); // trang tự thấy
  await page.click(`#pm-list [data-project="${lId}"] a`);
  await shown(page, l);
  assert.deepEqual([await bomOf(page), (await table(page, 'pm-parameter-list', 'parameter')).day[1]], [{ l: 1 }, '7 mm']);
  await page.waitForFunction(() => { const i = document.querySelector('#pm-picture'); return i?.complete && i.naturalWidth > 0; });
  const seen = await one.call('cad_preview', { project: lId, views: ['top', 'iso'] });
  assert.equal(seen.images.length, 2);
  writeFileSync(join(out, 'xem-truoc-chu-l.png'), seen.images[1]);
  assert.ok(await page.locator('#pm-save').isDisabled());
  assert.equal(await one.refusal('cad_save_revision', { project: lId, version: l.version, contentHash: l.contentHash, name: 'sớm' }), 'approval_required');
  assert.equal((await post(app.port, '/api/revision', { project: lId, contentHash: l.contentHash, name: 'sớm' })).code, 'approval_required');
  await shot(page, '02-chu-L-cho-duyet');
  await approve(page, 'chu-L-R1');
  await save(lId, 'Dày 7');
  const l1 = await packed(lId, 'R1');
  hand('chu-L-R1', readFileSync(l1.file), ...angleJob(FLAT, 7));
  step('Một chi tiết: trang tự hiện mô hình client vừa tạo; chưa duyệt thì cả hai đường đều không lưu được; duyệt trên trang CAD3D xong thì lưu và xuất', { project: lId, zip: l1.sha256 });

  // Sửa: dày 9, và đặt thêm hai cái xoay khác nhau. Hình bất đối xứng nên sai thứ tự hay sai dấu là lộ.
  const turned = [...FLAT, { ten: 'dung', truc: [1, 0, 0], do: 90, dich: [60, 0, 0] }, { ten: 'xien', truc: [1, 2, 3], do: 37, dich: [0, 80, 10] }];
  const more = angle(turned, 9);
  l = await one.call('cad_open', { project: lId });
  const grow = await one.call('cad_propose', { project: lId, version: l.version, set: { 'parameters.day.value': 9, 'occurrences.dung': more.occurrences.dung, 'occurrences.xien': more.occurrences.xien }, label: 'Dày 9, ba cái' });
  assert.deepEqual([grow.stored, grow.status, (await one.call('cad_open', { project: lId })).contentHash], [false, 'ready', l.contentHash], 'Đề xuất đã làm đổi dự án');
  l = await one.call('cad_apply', { project: lId, proposal: grow.proposal, version: grow.baseVersion });
  await shown(page, l);
  await page.locator('#pm-approval[data-approval="stale"]').waitFor();
  assert.deepEqual([await bomOf(page), Object.keys(await table(page, 'pm-occurrences', 'occurrence')).sort()], [{ l: 3 }, ['dung', 'l', 'xien']]);
  await approve(page, 'chu-L-R2');
  await save(lId, 'Dày 9, ba cái');
  const l2 = await packed(lId, 'R2');
  hand('chu-L-R2', readFileSync(l2.file), ...angleJob(turned, 9));
  await page.locator('[data-revision="R2"]').waitFor();
  await shot(page, '03-chu-L-ba-cai');
  step('Sửa chi tiết đó: dày 9 và ba lần đặt, hai lần xoay quanh trục khác nhau; trang tự cập nhật và đòi duyệt lại');

  // 3. Cụm giá đỡ, mốc một. Lưu và xuất bằng nút của ứng dụng.
  const r1 = { n: 5, x: -6, d: 20, goc_dau: 13 };
  const r2 = { n: 7, x: 4, d: 24, goc_dau: 13 };
  let from = performance.now();
  let o = await one.call('cad_create_model', { name: 'Giá đỡ, bích và ống lót', model: stand(r1) });
  report.timings.createStandMs = Math.round(performance.now() - from);
  const id = o.project;
  holds(o, r1);
  const gaps = await one.call('cad_evaluate', { project: id, pairs: [['gia', 'ong.1'], ['bich', 'ong.3'], ['gia', 'bich']] });
  near(gaps.measuredPairs[0].gapMm, 0.2); near(gaps.measuredPairs[1].gapMm, 0.2);
  assert.equal(gaps.measuredPairs[2].contact, 'touching');
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${id}`);
  await shown(page, o);
  assert.deepEqual(await bomOf(page), { gia: 1, bich: 1, ong: 5 });
  const figures = await table(page, 'pm-parameter-list', 'parameter');
  assert.deepEqual([figures.step[1], figures.step[2], figures.step[4], figures.N[1], figures.N[4]], ['72°', '360° / N', 'tính theo công thức', '5', 'số ghi thẳng trong mô hình']);
  await shot(page, '04-gia-do-R1-cho-duyet');
  await approve(page, 'gia-do-R1');
  await page.fill('#pm-revision-name', 'Năm ống');
  await page.click('#pm-save');
  await page.click('[data-export="R1"]');
  await page.getByRole('link', { name: /^Tải .*_R1\.zip$/ }).waitFor({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Tải .*_R1\.zip$/ }).click()]);
  await download.saveAs(join(shapes, 'gia-do-R1.zip'));
  const zip1 = readFileSync(join(shapes, 'gia-do-R1.zip'));
  o = await one.call('cad_open', { project: id });
  const first = { contentHash: o.revisions[0].contentHash, zip: sha256(zip1), file: join(can.exportsFolder, o.exports[0].fileName) };
  assert.equal(o.exports[0].packageSha256, first.zip);
  hand('gia-do-R1', zip1, ...standJob(r1));
  const [check] = (await stateOf(app.port)).workshop.evidence.list;
  assert.deepEqual([check.packageSha256, check.kind, check.check], [first.zip, 'parametric', { verdict: 'PASS', geometryVerified: true, traceVerified: null, traceState: 'not-supported', notChecked: ['mechanism', 'observed-faces', 'author'] }]);
  await shot(page, '05-gia-do-R1-da-xuat');
  step('Cụm giá đỡ R1 (N=5, x=−6, D=20): 3 chi tiết gốc, 7 lần đặt, khe 0,2 mm, giá và bích chạm mặt. Duyệt, lưu, xuất và tải bằng nút trên trang', { project: id, r1: first });

  // 4. Mốc hai: một đề xuất cho cả ba số.
  const change = await one.call('cad_propose', { project: id, version: o.version, set: { 'parameters.N.value': 7, 'parameters.x.value': 4, 'parameters.D.value': 24 }, label: 'Bảy ống, dời tâm, lỗ 24' });
  assert.deepEqual(change.changedFigures.map((f) => [f.id, f.before, f.after]).toSorted((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, a, b]) => [k, a, Math.round(b * 1e6) / 1e6]), [['D', 20, 24], ['N', 5, 7], ['step', 72, 51.428571], ['x', -6, 4]]);
  assert.equal((await one.call('cad_open', { project: id })).contentHash, first.contentHash);
  o = await one.call('cad_apply', { project: id, proposal: change.proposal, version: change.baseVersion });
  holds(o, r2);
  await shown(page, o);
  await page.locator('#pm-approval[data-approval="stale"]').waitFor();
  assert.ok(await page.locator('#pm-save').isDisabled());
  assert.equal(await one.refusal('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'chưa duyệt lại' }), 'stale_approval');
  await approve(page, 'gia-do-R2');
  await save(id, 'Bảy ống');
  const zip2 = await packed(id, 'R2');
  hand('gia-do-R2', readFileSync(zip2.file), ...standJob(r2));
  await page.locator('[data-revision="R2"]').waitFor({ timeout: 15000 });
  await page.click('#pm-compare');
  await page.locator('#pm-compared').waitFor();
  const told = await page.locator('#pm-compared').innerText();
  for (const line of [/N 5 thành 7/, /x -6 mm thành 4 mm/, /D 20 mm thành 24 mm/, /ong: số lượng 5 thành 7/, /Số lần đặt trong cụm 7 thành 9/]) assert.match(told, line);
  await shot(page, '06-gia-do-R2-so-R1');
  o = await one.call('cad_open', { project: id });
  assert.deepEqual([o.revisions[0].contentHash, sha256(readFileSync(first.file))], [first.contentHash, first.zip], 'R1 hay ZIP của nó đã bị đụng');
  step('R2 (N=7, x=4, D=24) bằng một đề xuất: bốn số đổi, 9 lần đặt, đòi duyệt lại; R1 và ZIP của nó còn nguyên', { r2: o.contentHash, zip: zip2.sha256 });

  // 5. Sửa từng số một, trên một nháp riêng. Chỉ chi tiết phải đổi mới đổi.
  let draft = await one.call('cad_create_model', { name: 'Nháp để thử từng số', model: stand(r1) });
  const base = volumes(r1);
  const alone = {};
  for (const [path, so, unchanged] of [['N', { ...r1, n: 6 }, []], ['x', { ...r1, x: 3.5 }, ['bich', 'ong']], ['D', { ...r1, d: 25 }, ['ong']], ['start', { ...r1, goc_dau: 41 }, ['ong']]]) {
    const q = await one.call('cad_propose', { project: draft.project, version: draft.version, set: { [`parameters.${path}.value`]: { N: so.n, x: so.x, D: so.d, start: so.goc_dau }[path] } });
    holds(q, so);
    assert.deepEqual(q.difference.unchangedParts.toSorted(), unchanged, path);
    alone[path] = q.difference.parts.map((p) => p.id);
  }
  assert.equal((await one.call('cad_open', { project: draft.project })).contentHash, draft.contentHash);
  step('Sửa riêng N, x, D, góc đầu trên nháp khác: thể tích trùng công thức, chỉ chi tiết phụ thuộc mới đổi', { changed: alone, base });

  // 6. Những thứ phải bị chặn.
  const open = () => one.call('cad_open', { project: draft.project });
  const set = (values) => ({ project: draft.project, version: draft.version, set: values });
  const problems = async (values) => { try { await one.call('cad_propose', set(values)); } catch (error) { const { error: e } = JSON.parse(error.body); return [e.code, ...e.problems.map((p) => p.code)]; } return ['đã nhận']; };
  assert.ok((await problems({ 'parameters.base.value': { add: [{ param: 'tube' }, { mm: 1 }] } })).includes('reference_cycle'));
  assert.ok((await problems({ 'parts.gia.profiles.outline.loops.edge': { path: { start: [-74, -50], segments: [{ line: [74, -50] }, { line: [74, 50] }, { line: [-74, 50] }] } } })).includes('profile_open'));
  assert.ok((await problems({ 'parameters.tube.value': { deg: 14 } })).includes('unit_mismatch'));
  assert.equal((await open()).contentHash, draft.contentHash);
  const [left, right] = [await one.call('cad_propose', set({ 'parameters.D.value': 22 })), await one.call('cad_propose', set({ 'parameters.D.value': 18 }))];
  draft = await one.call('cad_apply', { project: draft.project, proposal: left.proposal, version: left.baseVersion });
  assert.equal(await one.refusal('cad_apply', { project: draft.project, proposal: right.proposal, version: right.baseVersion }), 'conflict');
  assert.equal((await open()).contentHash, draft.contentHash);
  // Một ống dời 1 mm theo X: tách nó khỏi vòng lặp rồi đặt riêng.
  const at = draft.evaluation.occurrences.find((x) => x.id === 'ong.1').origin;
  const shifted = await one.call('cad_propose', set({ 'occurrences.ong.pattern.skip': [1], 'occurrences.ong_lech': { part: 'ong', place: [{ translate: [at[0] + 1, at[1], at[2]] }] } }));
  assert.equal(shifted.status, 'interference');
  const share = shifted.evaluation.problems.filter((p) => p.code === 'interference');
  assert.ok(share.length === 2 && share.every((p) => [p.details.a, p.details.b].includes('ong_lech')), JSON.stringify(share));
  near(share.reduce((sum, p) => sum + p.details.sharedMm3, 0), bite(1) * 14, 1e-4);
  draft = await one.call('cad_apply', { project: draft.project, proposal: shifted.proposal, version: shifted.baseVersion });
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${draft.project}`);
  await shown(page, draft);
  await page.locator('#pm-status[data-status="interference"]').waitFor();
  assert.equal(await page.locator('#pm-problems [data-code="interference"]').count(), 2);
  assert.deepEqual([await page.locator('#pm-save').isDisabled(), await page.locator('#pm-review').count()], [true, 0]);
  assert.equal(await one.refusal('cad_save_revision', { project: draft.project, version: draft.version, contentHash: draft.contentHash, name: 'lấn nhau' }), 'blocked');
  assert.ok(await one.refusal('cad_export_verified', { project: draft.project, revision: 'R1', contentHash: draft.contentHash }));
  await shot(page, '07-ong-lech-1mm');
  step('Bị chặn đúng tên lỗi: vòng tham chiếu, biên dạng hở, sai đơn vị, đề xuất cũ. Ống lệch 1 mm: báo lấn vào giá và bích, thể tích lấn trùng công thức, không duyệt, lưu hay xuất được', { sharedMm3: share.map((p) => p.details.sharedMm3), want: bite(1) * 14 });

  // 7. Gói bị sửa vị trí một ống, mã băm khai lại cho khớp.
  const files = unzip(zip1);
  const whole = files.find(([n]) => n.endsWith('_assembly.step'));
  const text = whole[1].toString('latin1');
  const usage = /#(\d+)=NEXT_ASSEMBLY_USAGE_OCCURRENCE\('[^']*','ong\.2'/.exec(text)[1];
  const shape = new RegExp(`#(\\d+)=PRODUCT_DEFINITION_SHAPE\\('[^']*','[^']*',#${usage}\\)`).exec(text)[1];
  const relation = new RegExp(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION\\(#(\\d+),#${shape}\\)`).exec(text)[1];
  const move = new RegExp(`#${relation}=.*?REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION\\(#(\\d+)\\)`).exec(text)[1];
  const place = new RegExp(`#${move}=ITEM_DEFINED_TRANSFORMATION\\('[^']*','[^']*',#\\d+,#(\\d+)\\)`).exec(text)[1];
  const origin = new RegExp(`#${place}=AXIS2_PLACEMENT_3D\\('[^']*',#(\\d+)`).exec(text)[1];
  const [line, x, rest] = new RegExp(`#${origin}=CARTESIAN_POINT\\('[^']*',\\(([^,]+)(,[^)]*\\))`).exec(text);
  // Điểm riêng cho lần đặt này: điểm cũ có thể còn được chỗ khác dùng.
  const last = Math.max(...[...text.matchAll(/^#(\d+)=/gm)].map((m) => Number(m[1]))) + 1;
  const bent = Buffer.from(text.replace(new RegExp(`(#${place}=AXIS2_PLACEMENT_3D\\('[^']*',)#${origin}`), `$1#${last}`).replace(line, `#${last}=CARTESIAN_POINT('',(${Number(x) + 1}${rest});\n${line}`), 'latin1');
  const said = JSON.parse(files.find(([n]) => n === 'manifest.json')[1]);
  const entry = said.files.find((f) => f.path === whole[0]);
  Object.assign(entry, { sha256: sha256(bent), bytes: bent.length });
  const spoiled = (m) => rezip(files.map(([n, b]) => [n, n === whole[0] ? bent : n === 'manifest.json' ? Buffer.from(`${JSON.stringify(m, null, 2)}\n`) : b]));
  // Bản thứ hai khai luôn vị trí sai trong manifest, để lời khai và STEP khớp nhau.
  const agreed = structuredClone(said);
  agreed.occurrences.find((q) => q.id === 'ong.2').origin[0] += 1;
  assert.equal(sha256(Buffer.concat(unzip(rezip(files)).map(([, b]) => b))), sha256(Buffer.concat(files.map(([, b]) => b))), 'Cách đóng lại ZIP của phép thử sai');
  const send = async (zip) => { const r = await fetch(`http://127.0.0.1:${app.port}/api/package`, { method: 'POST', headers: { origin: `http://127.0.0.1:${app.port}` }, body: zip }); return { status: r.status, ...await r.json() }; };
  const verdictOf = async (zip) => { const r = await send(zip); assert.equal(r.status, 200, JSON.stringify(r)); return (await stateOf(app.port)).workshop.evidence.list.find((e) => e.packageSha256 === sha256(zip)); };
  assert.equal((await verdictOf(rezip(files))).check.verdict, 'PASS', 'Gói đóng lại không sửa gì phải đạt, nếu không thì phép thử sửa nhầm chỗ');
  const caught = {};
  for (const [key, m] of [['sua-step', said], ['sua-step-va-manifest', agreed]]) {
    const zip = spoiled(m);
    const e = await verdictOf(zip);
    assert.deepEqual([e.check.verdict, e.geometryVerified], ['FAIL', false], key);
    assert.match(e.say, key === 'sua-step' ? /step_mismatch/ : /(step|manifest)_mismatch/);
    caught[key] = e.say;
    writeFileSync(join(shapes, `${key}.zip`), zip);
  }
  writeFileSync(join(shapes, 'co-y-sai--ong-2-dich-1mm.step'), bent);
  jobs.push({ ten: 'cố ý sai: ống 2 dịch 1 mm', tep: 'co-y-sai--ong-2-dich-1mm.step', loai: 'cum', so: r1, mong: 'FAIL' });
  await page.goto(`http://127.0.0.1:${app.port}/#/kiem-ho-so/${sha256(spoiled(said)).slice(0, 16)}`);
  await page.locator('[data-check="FAIL"]').waitFor();
  await shot(page, '08-goi-bi-sua');
  step('Dời một ống 1 mm trong STEP rồi khai lại mã băm, có và không sửa manifest theo: đều bị bắt; đóng lại ZIP không sửa gì thì vẫn đạt', caught);

  // 8. Tắt hết, mở lại, cùng một client.
  await one.close();
  await page.click('#quit');
  await gone();
  await page.close();
  app = await start(home);
  page = await openPage(app.port, `#/tham-so/${id}`);
  await connect((await stateOf(app.port)).connect.servers.cad);
  const again = await one.call('cad_open', { project: id });
  assert.deepEqual(again.revisions.map((r) => [r.id, r.contentHash, r.approval.state]), o.revisions.map((r) => [r.id, r.contentHash, 'approved']));
  assert.deepEqual([sha256(readFileSync(first.file)), sha256(readFileSync(zip2.file))], [first.zip, zip2.sha256]);
  await shown(page, again);
  await page.locator('[data-revision="R1"][data-approval="approved"]').waitFor();
  const backTo = await one.call('cad_propose', { project: id, version: again.version, fromRevision: 'R1', label: 'Xem lại R1' });
  assert.equal(backTo.contentHash, first.contentHash, 'R1 mở lại không còn là R1');
  step('Tắt hết rồi mở lại: hai mốc, lần duyệt và hai ZIP còn nguyên; từ R1 dựng lại đúng mã nội dung cũ');

  // 9. Biến thể theo seed: chưa ai viết sẵn đáp án cho bộ số này.
  const so = variant(seed);
  from = performance.now();
  const v = await one.call('cad_create_model', { name: `Biến thể ${seed}`, model: stand(so) });
  report.timings.createVariantMs = Math.round(performance.now() - from);
  holds(v, so);
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${v.project}`);
  await shown(page, v);
  await approve(page, 'bien-the');
  await save(v.project, 'Biến thể');
  from = performance.now();
  const zipV = await packed(v.project, 'R1');
  report.timings.exportVariantMs = Math.round(performance.now() - from);
  hand('bien-the', readFileSync(zipV.file), ...standJob(so));
  await shot(page, '09-bien-the');
  report.variant = { seed, ...so, project: v.project, contentHash: v.contentHash, zip: zipV.sha256 };
  log(`     biến thể: N=${so.n}, x=${so.x}, D=${so.d}, góc đầu ${so.goc_dau}°`);
  step(`Biến thể theo seed ${seed}: dựng, duyệt, lưu, xuất`, report.variant);

  await one.close();
  await page.click('#quit');
  await gone();
  writeFileSync(join(shapes, 'bai.json'), `${JSON.stringify({ seed, cad3d: manifest.cad3d.sha, labwired: manifest.labwired.sha, viec: jobs }, null, 2)}\n`);
  for (const f of readdirSync(shapes).filter((n) => n.endsWith('.step'))) assert.ok(jobs.some((j) => j.tep === f), `${f} không có trong bai.json`);
  cpSync(join(import.meta.dirname, 'mo-hinh.mjs'), join(shapes, 'mo-hinh.mjs'));
  report.toGrade = jobs.length;
  step(`${jobs.length} tệp STEP chờ trình đọc độc lập chấm; phép thử này tự nó chưa nói hình trong STEP đúng`);
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => {
  await one?.close().catch(() => {});
  writeFileSync(join(out, 'lenh-mcp.json'), `${JSON.stringify(calls, null, 2)}\n`);
  if (report.status === 'blocked') process.exitCode = 3;
});
