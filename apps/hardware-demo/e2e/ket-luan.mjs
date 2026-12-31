// SPDX-License-Identifier: MIT
// Duyệt là lời của người; đạt là điều phép quét chứng minh được. Trên gói đã giải nén, với CAD3D thật.
//
//   node ket-luan.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
//
// Bài: một chốt đi ngang trụ với khe 0,00001 mm. Góc nào thử cũng sạch, nhưng khoảng giữa hai góc thì phép
// quét không chứng minh được. Người vẫn được duyệt và lưu để tìm lỗi; không chỗ nào được gọi nó là đạt.
// Rồi: đổi nguồn của số, đổi pha, và sửa hồ sơ rồi tính lại mọi mã băm.
// CAD3D của gói chưa nói kết luận riêng thì thoát với mã 3: chưa chạy, không phải đạt.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { POST, R1, joints, shape } from './co-cau.mjs';
import { gone, newHome, openBrowser, openPage, out, program, report, start, stateOf, step, trial, until, untouched, watchConnections } from './harness.mjs';
import { approve, calls, connect, one, save, shown } from './khach.mjs';
import * as cad from './noi-cad.mjs';
import { retold } from './mo-hinh.mjs';

const model = (c) => cad.withMotion(shape(c), joints(c));
const now = (o) => one.call('cad_open', { project: o.project });
const make = (name, c, more = {}) => one.call('cad_create_model', { name, model: model(c), ...more });
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
async function scan(o) {
  let a = await one.call(cad.TOOL.scan, { project: o.project, contentHash: o.contentHash, waitSeconds: 20 });
  while (['waiting', 'running'].includes(a.scan.state)) a = await one.call(cad.TOOL.scan, { project: o.project, scan: a.scan.id, waitSeconds: 20 });
  return a;
}
/** Kiểm một gói bằng dòng lệnh của CAD3D và bằng ứng dụng, trả cả hai. */
async function both(app, page, name, zip) {
  const file = join(out, `${name}.zip`);
  writeFileSync(file, zip);
  const r = spawnSync(program('plate-studio'), ['verify', file, '--json'], { encoding: 'utf8' });
  const j = JSON.parse(r.stdout);
  assert.equal(j.exitCode, r.status);
  const url = `http://127.0.0.1:${app.port}`;
  const said = await (await fetch(`${url}/api/package`, { method: 'POST', headers: { origin: url }, body: zip })).json();
  await page.goto(`${url}/#/kiem-ho-so/${(said.package ?? '').slice(0, 16)}`);
  return { verdict: j.verdict, codes: j.problems.map((p) => p.code), motion: j.holds?.motion ?? null, app: said };
}
/** Duyệt trên trang CAD3D rồi lưu mốc. */
async function sign(app, page, o, name) {
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${o.project}`);
  await shown(page, await now(o));
  await approve(page, name);
  await save(o.project, name);
  return now(o);
}
const edit = (name, work) => (files) => { const j = JSON.parse(files.get(name).toString('utf8')); work(j); files.set(name, Buffer.from(`${JSON.stringify(j, null, 2)}\n`)); };

await trial(async () => {
  await openBrowser();
  const app = await start(newHome());
  await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; });
  const page = await openPage(app.port, '#/ban-dang-chay');
  await connect((await stateOf(app.port)).connect.servers.cad);
  const url = `http://127.0.0.1:${app.port}`;

  // 1. Chưa chứng minh hết: người duyệt được, nhưng không ai gọi là đạt.
  const near = { ...POST, vat_can: [{ ...POST.vat_can[0], rho: 101 + 1e-5 }] };
  let a = await make('Khe rất hẹp', near);
  const swept = await scan(a);
  if (swept.conclusion === undefined) {
    await page.click('#quit'); await gone();
    throw Object.assign(new Error('CAD3D của gói chưa tách kết luận kỹ thuật khỏi lời duyệt'), { blocked: true });
  }
  assert.deepEqual([swept.scan.state, swept.conclusion.status, swept.result.counts.overlap], ['done', 'INCONCLUSIVE', 0]);
  const clean = await one.call(cad.TOOL.solve, { project: a.project, contentHash: a.contentHash, angles: [0, 1, 2.4, 2.5, 2.6, 4, 90], geometry: true });
  assert.deepEqual(clean.poses.map(cad.overlaps).flat(), [], 'Bài này phải sạch ở mọi góc thử');
  a = await sign(app, page, a, 'khe-hep');
  const way = page.locator('#pm-revision-list [data-revision="R1"] [data-way]');
  await way.waitFor();
  assert.deepEqual([await page.locator('#pm-revision-list [data-revision="R1"]').getAttribute('data-approval'), await way.getAttribute('data-way')], ['approved', 'INCONCLUSIVE']);
  assert.doesNotMatch(await way.innerText(), /một phần/, 'Đã quét đủ cả khoảng mà trang nói mới một phần');
  await shot(page, '01-da-duyet-chua-dat');
  const open = await cad.pack(one, a, { revision: 'R1', steps: [0, 2.5] });
  assert.match(open.label, /CHƯA CHỨNG MINH/);
  const kept = await both(app, page, 'chua-chung-minh', open.zip);
  assert.deepEqual([kept.verdict, kept.codes, kept.motion.approved, kept.motion.conclusion.status], ['INCOMPLETE', ['path_not_proven'], true, 'INCONCLUSIVE']);
  await page.locator('[data-check="INCOMPLETE"]').first().waitFor({ timeout: 15000 });
  assert.doesNotMatch(await page.locator('#examine').innerText(), /hành trình lý tưởng đạt|ĐẠT cả hành trình/);
  await shot(page, '02-ho-so-chua-chung-minh');
  step('Khe 0,00001 mm: góc nào thử cũng sạch mà cả đoạn chưa chứng minh được. Người duyệt và lưu được; MCP, trang, hồ sơ và bộ kiểm gói đều nói CHƯA KẾT LUẬN');

  // 2. Nguồn của số đi cùng lời duyệt.
  const words = 'người dùng viết: chốt A bán kính 12';
  let b = await make('Nguồn đi cùng lời duyệt', R1, { sources: { 'parameters.rA': { by: 'user', evidence: words }, 'parameters.phaB': { by: 'agent', evidence: 'tự chọn' } } });
  b = await sign(app, page, b, 'nguon');
  const good = await cad.pack(one, b, { revision: 'R1', steps: [0, 90] });
  const pass = await both(app, page, 'du-bang-chung', good.zip);
  assert.deepEqual([pass.verdict, pass.motion.conclusion.status, pass.motion.sourcesSha256], ['PASS', 'PASS', good.manifest.files.find((f) => f.path === 'sources.json').sha256]);
  await page.locator('[data-check="PASS"]').first().waitFor({ timeout: 15000 });
  const shownText = await page.locator('#examine').innerText();
  assert.match(shownText, /1 người dùng cho/); assert.match(shownText, /1 chương trình tự chọn/); assert.match(shownText, /2 CHƯA RÕ NGUỒN \(phaA, rB\)/); assert.match(shownText, /khớp lý tưởng/);
  await shot(page, '03-ho-so-du-bang-chung');
  const q = await one.call('cad_propose', { project: b.project, version: b.version, set: {}, sources: { 'parameters.rB': { by: 'agent', evidence: 'chọn cho vừa khung' } }, label: 'chỉ đổi nguồn' });
  await one.call('cad_apply', { project: b.project, proposal: q.proposal, version: q.baseVersion });
  const c = await now(b);
  assert.deepEqual([c.contentHash, c.approval.state, c.approval.reason, c.revisions[0].approval.state], [b.contentHash, 'stale', 'sourcesChanged', 'approved']);
  assert.equal(await one.refusal('cad_save_revision', { project: c.project, version: c.version, contentHash: c.contentHash, name: 'chưa duyệt lại' }), 'stale_approval');
  await page.goto(`${url}/#/tham-so/${c.project}`);
  await page.locator('#pm-approval[data-approval="stale"][data-why="sourcesChanged"]').filter({ hasText: 'nguồn của số' }).waitFor({ timeout: 15000 });
  assert.equal((await scan(c)).conclusion.status, 'PASS', 'Đổi nguồn không đổi hình nào, phép quét phải còn dùng được');
  assert.equal((await cad.pack(one, c, { revision: 'R1', steps: [0, 90] })).sha256, good.sha256, 'Mốc R1 đổi theo bản nháp');
  step('Ai cho số nào đi cùng lời duyệt và hồ sơ; chỉ đổi nguồn thì mất lời duyệt, còn phép quét, mốc R1 ra lại đúng từng byte');

  // 3. Đổi pha: bằng chứng cũ không theo sang.
  const p = await one.call('cad_propose', { project: c.project, version: c.version, set: { 'parameters.phaB.value': { deg: 33 } }, label: 'đổi pha' });
  await one.call('cad_apply', { project: c.project, proposal: p.proposal, version: p.baseVersion });
  const d = await now(c);
  assert.deepEqual([d.approval.state, d.approval.reason], ['stale', 'edited']);
  await page.goto(`${url}/#/chuyen-dong/${d.project}`);
  await page.locator('#mo-head [data-fact="Mã nội dung"]').filter({ hasText: d.contentHash }).waitFor({ timeout: 20000 });
  await page.locator('[data-level="wayVerdict"][data-value="INCONCLUSIVE"]').waitFor({ timeout: 20000 });
  assert.equal(await page.locator('[data-level="approval"]').getAttribute('data-value'), 'none');
  step('Đổi pha: lời duyệt và phép quét cũ đều không còn là bằng chứng cho bản nháp');

  // 4. Sửa trong hồ sơ rồi tính lại mọi mã băm, để chỉ còn nội dung nói lên chỗ sai.
  report.bent = {};
  const PASSED = { of: 'wholeRange', status: 'PASS', layers: { freedom: { status: 'PASS', codes: [] }, clearance: { status: 'PASS', codes: [] } } };
  for (const [name, zip, bend, mong] of [
    ['nguon-chua-ro-thanh-cua-nguoi', good.zip, edit('sources.json', (s) => { s.figures['parameters.rB'].source = { by: 'user', evidence: { kind: 'page' } }; }), 'sources_mismatch'],
    ['bo-gia-dinh', good.zip, edit('sources.json', (s) => { s.assumptions = []; }), 'sources_mismatch'],
    ['mat-tep-nguon', good.zip, (files, m) => { files.delete('sources.json'); m.files = m.files.filter((f) => f.path !== 'sources.json'); }],
    ['ket-luan-thanh-dat', open.zip, (files, m) => { m.conclusion = PASSED; }],
    ['quet-thanh-sach', open.zip, (files, m) => { m.conclusion = PASSED; edit('scan.json', (s) => { s.unproved = { intervals: 0, degrees: 0 }; s.proved = true; s.verdict = 'clear'; s.coverage = 'continuous'; s.counts.clear += s.counts.inconclusive; s.counts.inconclusive = 0; for (const x of s.pairs) if (x.status === 'inconclusive') { x.status = 'clear'; x.intervals = []; } })(files); }],
    ['mat-phep-quet', good.zip, (files, m) => { files.delete('scan.json'); m.files = m.files.filter((f) => f.path !== 'scan.json'); }],
  ]) {
    const r = await both(app, page, `sua-${name}`, retold(zip, bend));
    assert.equal(r.verdict, 'FAIL', `${name}: ${JSON.stringify(r)}`);
    if (mong) assert.ok(r.codes.includes(mong), `${name}: ${r.codes}`);
    assert.notEqual(r.app.checked?.verdict ?? r.app.verdict, 'PASS');
    assert.equal(await page.locator('[data-check="PASS"]').count(), 0, `${name}: trang ghi đạt`);
    report.bent[name] = { codes: r.codes, app: r.app.error ?? r.app.message ?? 'nhận để báo sai' };
  }
  assert.equal((await both(app, page, 'dong-lai', retold(good.zip, () => {}))).verdict, 'PASS', 'Chỉ đóng lại ZIP mà bị báo sai: phép thử ở trên không chứng minh gì');
  step('Sáu cách sửa hồ sơ rồi tính lại mã băm đều bị bắt; chỉ đóng lại ZIP thì vẫn đạt', report.bent);

  await one.close();
  await page.goto(`${url}/#/ban-dang-chay`);
  await page.click('#quit');
  await gone();
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => {
  await one?.close().catch(() => {});
  writeFileSync(join(out, 'lenh-mcp.json'), `${JSON.stringify(calls, null, 2)}\n`);
  if (report.status === 'blocked') process.exitCode = 3;
});
