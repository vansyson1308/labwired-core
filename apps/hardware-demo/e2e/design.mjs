// SPDX-License-Identifier: MIT
// Bài thiết kế chung trên gói đã giải nén: trang của ứng dụng và hai tiến trình MCP độc lập
// cùng làm trên một kho, qua tắt và mở lại.
//
// Hai client ở đây là SDK MCP, tên "khach-mot" và "khach-hai". Số của bản vẽ do người viết
// phép thử đọc và gõ vào: phép này không chứng minh rằng Claude Code hay Codex đọc được ảnh.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { context, exported, gone, kill, lockOf, log, newHome, openBrowser, openPage, out, pause, program, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections, windows } from './harness.mjs';

const HS06 = join(root, 'Ban-ve-mau/HS-06.png');
const HS07 = join(import.meta.dirname, 'drawings/HS-07.png');
const SET06 = { 'plate.width': 140, 'plate.height': 90, 'plate.thickness': 6, 'a.diameter': 6, 'a.pitchX': 100, 'a.pitchY': 60, 'a.centerX': 0, 'a.centerY': 0, 'b.diameter': 4, 'b.pitchX': 64, 'b.pitchY': 36, 'b.centerX': 5, 'b.centerY': 3 };
const HOLES06 = { 'A.NE': [50, 30, 6], 'A.NW': [-50, 30, 6], 'A.SW': [-50, -30, 6], 'A.SE': [50, -30, 6], 'B.NE': [37, 21, 4], 'B.NW': [-27, 21, 4], 'B.SW': [-27, -15, 4], 'B.SE': [37, -15, 4] };
const SET07 = { 'plate.width': 120, 'plate.height': 80, 'plate.thickness': 5, 'a.diameter': 5, 'a.pitchX': 90, 'a.pitchY': 50, 'a.centerX': -3, 'a.centerY': 2, 'b.diameter': 3.5, 'b.pitchX': 40, 'b.pitchY': 22, 'b.centerX': -8, 'b.centerY': -4 };
const HOLES07 = { 'A.NE': [42, 27, 5], 'A.NW': [-48, 27, 5], 'A.SW': [-48, -23, 5], 'A.SE': [42, -23, 5], 'B.NE': [12, 7, 3.5], 'B.NW': [-28, 7, 3.5], 'B.SW': [-28, -15, 3.5], 'B.SE': [12, -15, 3.5] };
const holesOf = (o) => Object.fromEntries(o.evaluation.holes.map((h) => [h.id, [h.x, h.y, h.d]]));
const close = (got, want) => assert.ok(Math.abs(got - want) < 0.001, `${got} khác ${want}`);
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
const verify = (zip) => execFileSync(program('plate-studio'), ['verify', zip], { encoding: 'utf8' });

const clients = new Set();
/** Một client ngoài: tiến trình mới, chạy đúng lệnh mà trang đưa ra. */
async function client(name, server, folder = out) {
  const session = new Session(name, { ...server, cwd: folder }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 30000, name });
  await session.open();
  clients.add(session);
  return Object.assign(session, { bye: async () => { clients.delete(session); await session.close(); } });
}
const post = async (port, path, body = {}) => {
  const answer = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { origin: `http://127.0.0.1:${port}` }, body: JSON.stringify(body) });
  return { status: answer.status, ...await answer.json() };
};
const cardOf = async (port, id) => (await stateOf(port)).workshop.projects.find((p) => p.id === id);
/** Ứng dụng, client và trang phải nói cùng ID, phiên bản, mã nội dung và mốc. */
async function agree(port, page, session, id) {
  const o = await session.call('cad_open', { project: id });
  const same = (p) => p && p.version === o.version && p.contentHash === o.contentHash && p.revisions.length === o.revisions.length;
  const card = await until(`ứng dụng thấy phiên bản ${o.version} của ${id}`, async () => { const p = await cardOf(port, id); return same(p) && p; }, 15000);
  assert.deepEqual(card.revisions.map((r) => [r.id, r.contentHash]), o.revisions.map((r) => [r.id, r.contentHash]));
  if (page) {
    await page.locator('[data-fact="Mã nội dung"]').filter({ hasText: o.contentHash }).waitFor({ timeout: 10000 });
    assert.deepEqual([await page.locator('[data-fact="ID"]').innerText(), await page.locator('[data-fact="Phiên bản"]').innerText()], [id, String(o.version)]);
  }
  return o;
}
async function holesOnPage(page, want) {
  const rows = await page.locator('#holes tbody tr').evaluateAll((list) => list.map((r) => [...r.cells].map((c) => c.textContent)));
  const read = (t) => Number(t.replace('−', '-').replace(',', '.'));
  assert.deepEqual(Object.fromEntries(rows.map(([id, ...n]) => [id, n.map(read)])), want);
}

/** Người vận hành duyệt trên trang CAD3D, rồi trang của ứng dụng tự thấy. */
async function approve(page, id) {
  // Phép thử đứng thay người bấm, đúng theo hợp đồng của CAD3D: bấm nút thật trên trang thật.
  const [cad] = await Promise.all([context.waitForEvent('page'), page.click('#review')]);
  try {
    await cad.locator('#state[data-state="pending"], #state[data-state="stale"]').waitFor({ timeout: 15000 });
    for (const box of await cad.locator('input[data-confirm]').all()) await box.check();
    await shot(cad, `trang-duyet-${id}`);
    await cad.click('#approve');
    await cad.locator('#state[data-state="approved"]').waitFor({ timeout: 15000 });
  } finally { await cad.close(); }
  await page.bringToFront();
  await page.locator('#approval.good').waitFor({ timeout: 15000 });
}

await trial(async () => {
  await openBrowser();
  const home = newHome();
  report.home = home;

  // 0. Kho của bản trước, có một tấm hai mốc. Dựng bằng chính CAD3D của gói.
  const oldFolder = join(home, 'phien-20260101000000000', 'cad');
  mkdirSync(join(home, 'phien-20260101000000000'), { recursive: true });
  const old = await client('kho-cu', { command: program('cad3d-mcp'), args: ['--data-dir', oldFolder] });
  const before = await old.call('cad_create_plate', { name: 'Tấm cũ của bé Ân', set: { 'plate.thickness': 7 } });
  // CAD3D có luật duyệt thì không lưu được mốc ở đây; khi đó dự án cũ chỉ có bản nháp.
  const kept0 = await old.refusal('cad_save_revision', { project: before.project, version: before.version, contentHash: before.contentHash, name: 'Mốc cũ' }) ? 0 : 1;
  await old.bye();
  const oldBytes = () => readdirSync(join(oldFolder, 'projects')).sort().map((f) => [f, sha256(readFileSync(join(oldFolder, 'projects', f)))]);
  const oldBefore = oldBytes();
  // Kho do chính CAD3D của gói vòng 6 (51fcfc20) ghi: tấm, đèn, chữ số, mỗi loại một mốc, chưa có luật duyệt.
  const r6Folder = join(home, 'phien-20260102000000000', 'cad');
  cpSync(join(import.meta.dirname, 'kho-r6'), r6Folder, { recursive: true });
  const r6Files = [['plate', 'projects', 'Tấm R6 của bé Ân'], ['lightdock', 'docks', 'Đèn R6'], ['digit', 'digits', 'Chữ số R6']].map(([kind, dir, name]) => { const [f] = readdirSync(join(r6Folder, dir)); const file = join(r6Folder, dir, f); return { kind, name, file, id: f.slice(0, -5), was: sha256(readFileSync(file)) }; });

  // 1. Đưa ảnh vào. Ứng dụng chỉ giữ ảnh, không nói số nào.
  let app = await start(home);
  assert.ok(Object.values(app.state.parts).every((p) => p.status === 'ready'), JSON.stringify(app.state.parts));
  // CAD3D có đủ hợp đồng R7 hay không quyết định hai luồng khác nhau. Thiếu thì phép này chỉ
  // chứng minh ứng dụng khóa lưu và xuất, không chứng minh luồng duyệt.
  const { contract } = await until('ứng dụng đọc khả năng của CAD3D', async () => { const { workshop } = await stateOf(app.port); return workshop.contract && workshop; });
  const r7 = contract.ok;
  report.contract = contract;
  log(`     hợp đồng R7 của CAD3D: ${r7 ? 'đủ' : `THIẾU ${contract.say.join('; ')}`}`);
  const folder = join(home, 'workspaces', 'v1', 'cad');
  assert.equal(app.state.workshop.folder, folder);
  let page = await openPage(app.port);
  // Màn Thiết kế tham số nói đúng điều cad_capabilities khai, và CAD3D cũ vẫn dùng được mọi việc cũ.
  const { parametric } = app.state.workshop.readAt ? app.state.workshop : (await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; }));
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so`);
  await page.locator(parametric.there ? '#pm-words' : '#pm-missing').waitFor();
  assert.equal(await page.locator(parametric.there ? '#pm-missing' : '#pm-words').count(), 0);
  report.parametric = parametric;
  step(parametric.there ? `CAD3D của gói khai thiết kế tham số${parametric.ok ? '' : `, nhưng thiếu ${parametric.say.join('; ')}`}` : 'CAD3D của gói chưa có thiết kế tham số: màn đó nói rõ là chưa có');
  await page.goto(`http://127.0.0.1:${app.port}/#/`);
  // Chưa chọn cách làm thì chưa có gì khác; chọn Claude Code, máy này không có nó.
  assert.ok(await page.locator('#next').isHidden());
  await page.click('[data-way="claude"]');
  await page.locator('#next').waitFor();
  await page.click('#ready');
  await page.locator('#ready-mcp.good').waitFor({ timeout: 60000 });
  await page.locator('#ready-client').filter({ hasText: 'Không chạy được lệnh claude' }).waitFor({ timeout: 60000 });
  assert.deepEqual(Object.keys((await stateOf(app.port)).connect.clients), ['claude'], 'Chọn Claude Code mà lại hỏi client khác');
  await shot(page, '00-chon-cach-lam');
  step('Chọn một cách làm: chỉ kiểm đúng client đó và hai MCP; thiếu client vẫn vào được mọi màn');
  await page.getByRole('link', { name: /Thiết kế từ bản vẽ/ }).click();
  await page.locator('#picture').waitFor(); // điền được cả ô còn ẩn, trước khi trang nghe
  await page.setInputFiles('#picture', HS06);
  await page.locator('#waiting').waitFor();
  const [drawing] = (await stateOf(app.port)).workshop.drawings;
  assert.deepEqual([drawing.sha256, readdirSync(drawing.folder), sha256(readFileSync(drawing.path))], [sha256(readFileSync(HS06)), ['HS-06.png'], sha256(readFileSync(HS06))]);
  assert.equal(await page.locator('#figures').count(), 0);
  assert.match(await page.locator('#drawing-head').innerText(), /chưa đọc số nào trong ảnh/);
  // Lệnh gửi ảnh cho AI chỉ hiện sau khi đồng ý, và chỉ của client đã chọn.
  assert.ok(await page.locator('#way-ai pre').first().isHidden());
  await page.check('[data-agree="claude"]');
  const asked = await page.locator('#way-ai').innerText();
  assert.match(asked, /Anthropic/);
  assert.match(asked, /Đợi tôi duyệt trên app/);
  assert.doesNotMatch(asked, /codex|OpenAI/i);
  await shot(page, '01-ban-ve');
  step('Ảnh PNG được chép nguyên từng byte vào một thư mục chỉ có nó; trang không hiện số nào', { sha256: drawing.sha256 });

  // 2. Client thứ nhất, bằng đúng lệnh trang đưa ra, lập dự án từ các số trên bản vẽ.
  const { cad, lab } = (await stateOf(app.port)).connect.servers;
  assert.ok(existsSync(cad.command) && cad.command.startsWith(root) && lab.command.startsWith(root) && lab.args[0].startsWith(root) && cad.args[0].startsWith(root));
  let one = await client('khach-mot', cad, drawing.folder);
  const can = await one.call('cad_capabilities');
  assert.equal(can.dataFolder, '<workspace>');
  assert.equal(can.workspace.id, (await stateOf(app.port)).workshop.storeId);
  assert.equal(can.workbench.url, (await stateOf(app.port)).workshop.url);
  const made = await one.call('cad_create_plate', { name: `HS-06 ${drawing.id}`, set: SET06 });
  const id = made.project;
  await page.locator('#figures').waitFor({ timeout: 15000 }); // trang tự chuyển sang dự án
  assert.ok(page.url().endsWith(`#/du-an/${id}`));
  let o = await agree(app.port, page, one, id);
  assert.deepEqual(holesOf(o), HOLES06);
  await holesOnPage(page, HOLES06);
  close(o.evaluation.expectedVolumeMm3, 74619.823);
  close(o.evaluation.tightestBetweenHoles.value, Math.sqrt(250) - 5);
  close(o.evaluation.tightestToEdge.value, 12);
  assert.equal(await page.locator('#figures tbody tr').count(), 13);
  const origins = () => page.locator('#figures tbody tr').evaluateAll((rows) => Object.fromEntries(rows.map((r) => [r.dataset.figure, r.dataset.origin])));
  assert.deepEqual([...new Set(Object.values(await origins()))], [r7 ? 'provided' : 'unknown']);
  assert.match(await page.locator('#numbers').innerText(), /X sang phải, Y lên trên/);
  await page.waitForFunction(() => { const i = document.querySelector('#model-picture'); return i?.complete && i.naturalWidth > 0; });
  step('Client lập dự án, trang tự nhận ra theo mã bản vẽ: đủ 8 tâm lỗ, thể tích, khoảng cách', { project: id, version: o.version, contentHash: o.contentHash, volume: o.evaluation.expectedVolumeMm3 });

  // 3. Chưa duyệt đủ bảng thì chưa lưu được mốc.
  assert.ok(await page.locator('#save-revision').isDisabled());
  assert.equal(await page.locator('#approve').count(), 0, 'Ứng dụng không được tự duyệt thay CAD3D');
  await shot(page, '02-bang-so-can-duyet');
  const early = await post(app.port, '/api/revision', { project: id, contentHash: o.contentHash, name: 'sớm' });
  assert.deepEqual([early.status, early.code], [409, r7 ? 'approval_required' : 'outdated']);
  if (r7) {
    assert.equal(await one.refusal('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'sớm' }), 'approval_required');
    assert.equal((await one.call('cad_open', { project: id })).revisions.length, 0);
    await approve(page, id);
    assert.ok(await page.locator('#save-revision').isEnabled());
    o = await agree(app.port, page, one, id);
  } else await page.locator('#outdated').waitFor();
  const saved = await one.call('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'Bản đầu' });
  assert.equal(saved.revision, 'R1');
  o = await agree(app.port, page, one, id);
  const [r1] = o.revisions;
  const zip1 = (await one.call('cad_export_verified', { project: id, revision: 'R1', contentHash: r1.contentHash })).artifact;
  zip1.file = exported(cad, zip1.file);
  assert.equal(sha256(readFileSync(zip1.file)), zip1.sha256);
  verify(zip1.file);
  await page.click('[data-recheck="R1"]');
  await page.locator('[data-check="true"]').waitFor();
  if (r7) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Tải .*_R1\.zip$/ }).click()]);
    await download.saveAs(join(out, 'HS-06-R1.zip'));
    assert.equal(sha256(readFileSync(join(out, 'HS-06-R1.zip'))), zip1.sha256);
  } else {
    assert.equal(await page.getByRole('link', { name: /^Tải / }).count(), 0);
    assert.equal((await fetch(`http://127.0.0.1:${app.port}/ho-so/${id}/R1`)).status, 409);
    assert.equal((await post(app.port, '/api/export', { project: id, revision: 'R1' })).code, 'outdated');
  }
  await shot(page, '03-R1-da-xuat');
  step(r7 ? 'Chưa duyệt thì trang và MCP đều không lưu được; duyệt ở CAD3D xong R1 lưu và xuất, verify đạt, tệp tải về đúng SHA-256' : 'CAD3D THIẾU hợp đồng R7: ứng dụng nói cần cập nhật, không cho lưu, xuất hay tải; chưa chứng minh được luồng duyệt', { r1: r1.contentHash, zip: zip1.sha256 });

  // 4. Màn Kết nối: tự kiểm bằng tiến trình mới, và khi trỏ sai thì chỉ đúng chỗ sai.
  await page.getByRole('link', { name: 'Kết nối AI', exact: true }).click();
  await page.click('#run-test');
  await page.locator('#test-result').waitFor({ timeout: 60000 });
  assert.match(await page.locator('#test-result').innerText(), /^MCP tự kiểm OK/);
  assert.ok(await page.locator('#codex').isHidden(), 'Đã chọn Claude Code thì không bày Codex ra');
  assert.match(await page.locator('#claude [data-status="Đã cài"]').innerText(), /Không chạy được lệnh claude/);
  assert.match(await page.locator('[data-status="Lần ghi gần nhất"]').first().innerText(), /Chưa thấy lần ghi nào/);
  await shot(page, '04-ket-noi');
  const { selfTest } = await import(pathToFileURL(join(root, 'app/lab/apps/hardware-demo/self-test.mjs')));
  const now = (await stateOf(app.port)).workshop;
  const trialOf = async (servers) => (await selfTest({ servers, folder: now.folder, home: out, mine: async () => ({ dataFolder: now.folder, workspace: { id: now.storeId }, workbench: { url: now.url, servedByThisProcess: true } }), projects: now.projects })).steps.filter((s) => !s.ok).map((s) => s.say);
  const wrongPlace = await trialOf({ lab, cad: { ...cad, args: cad.args.map((a, i) => (cad.args[i - 1] === '--data-dir' ? join(out, 'kho nham') : a)) } });
  assert.match(wrongPlace[0], /^Hai bên mở hai kho khác nhau/);
  const noFile = await trialOf({ lab, cad: { ...cad, command: join(root, 'app/cad3d/khong-co.exe') } });
  assert.match(noFile[0], /^Thiếu tệp .*khong-co\.exe/);
  const wrongTool = await trialOf({ lab, cad: { command: lab.command, args: lab.args } });
  assert.match(wrongTool[0], /^Lệch phiên bản: thiếu công cụ cad_/);
  step('Tự kiểm sáu bước đạt; trỏ nhầm kho, thiếu tệp, nhầm máy chủ đều bị nói đúng tên lỗi', { wrongPlace: wrongPlace[0], noFile: noFile[0], wrongTool: wrongTool[0] });

  // 5. Tắt hết. Client thứ hai tìm lại dự án khi chưa mở ứng dụng, rồi ứng dụng mở vào cùng kho.
  await one.bye();
  await page.click('#quit');
  await gone();
  await page.close();
  let two = await client('khach-hai', cad);
  const found = (await two.call('cad_list_projects')).projects.find((p) => p.name.includes('HS-06'));
  assert.equal(found.project, id);
  app = await start(home);
  assert.equal((await stateOf(app.port)).workshop.url, (await two.call('cad_capabilities')).workbench.url, 'Ứng dụng không dùng chung bàn làm việc với client đã mở trước');
  page = await openPage(app.port, `#/du-an/${id}`);
  o = await agree(app.port, page, two, id);
  assert.deepEqual([o.revisions.length, o.revisions[0].contentHash], [1, r1.contentHash]);
  if (r7) {
    await page.locator('#approval.good').waitFor();
    assert.deepEqual([...new Set(Object.values(await origins()))], ['provided'], 'Mở lại thì mất nguồn của số');
  }

  // Chỉ đổi độ dày, xem trước khi áp dụng.
  const thick = await two.call('cad_propose', { project: id, version: o.version, set: { 'plate.thickness': 8 }, unlock: ['thickness'], label: 'Dày 8 mm' });
  assert.equal((await two.call('cad_open', { project: id })).contentHash, r1.contentHash, 'Đề xuất đã làm đổi dự án');
  await two.call('cad_apply', { project: id, proposal: thick.proposal, version: thick.baseVersion });
  o = await agree(app.port, page, two, id);
  assert.deepEqual(holesOf(o), HOLES06);
  assert.deepEqual({ ...o.draft.spec, plate: { ...o.draft.spec.plate, thickness: 6 } }, made.draft.spec);
  close(o.evaluation.expectedVolumeMm3, 99493.097);
  assert.ok(await page.locator('#save-revision').isDisabled());
  if (r7) {
    await page.locator('#approval[data-approval="stale"]').waitFor();
    assert.equal(await two.refusal('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'Dày 8 mm' }), 'stale_approval');
    assert.equal((await origins())['plate.thickness'], 'edited');
    await approve(page, id);
    o = await agree(app.port, page, two, id);
  }
  await two.call('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'Dày 8 mm' });
  o = await agree(app.port, page, two, id);
  const [, r2] = o.revisions;
  const zip2 = (await two.call('cad_export_verified', { project: id, revision: 'R2', contentHash: r2.contentHash })).artifact;
  zip2.file = exported(cad, zip2.file);
  verify(zip2.file);
  verify(zip1.file);
  assert.deepEqual([o.revisions[0].contentHash, sha256(readFileSync(zip1.file))], [r1.contentHash, zip1.sha256], 'R1 bị đụng');
  cpSync(zip2.file, join(out, 'HS-06-R2.zip'));
  await page.locator('[data-revision="R2"]').waitFor();
  await page.click('#compare');
  assert.match(await page.locator('#compared').innerText(), /^R1 sang R2: [^;]*6[^;]*8[^;]*\. Không lỗ nào dịch chỗ\.$/);
  if (r7) assert.deepEqual(await page.locator('#revision-list tr').evaluateAll((rows) => rows.map((r) => r.dataset.approval)), ['approved', 'approved']);
  await shot(page, '05-R1-R2');
  step('Tắt cả hai rồi mở lại: client kia thấy R1, chỉ đổi độ dày thành 8, R2 xuất được, R1 còn nguyên từng byte', { r2: r2.contentHash, zip: zip2.sha256, volume: o.evaluation.expectedVolumeMm3 });

  // 6. Cụm B tới (16, 10): phải gọi đúng tên cặp lỗ, không xuất, không đụng R2.
  o = await agree(app.port, page, two, id); // xuất hồ sơ cũng là một lần lưu, phiên bản đã tăng
  const bad = await two.call('cad_propose', { project: id, version: o.version, set: { 'b.centerX': 16, 'b.centerY': 10 }, unlock: ['b_pattern'] });
  assert.match(JSON.stringify(bad), /A\.NE cắt vào B\.NE/);
  await two.call('cad_apply', { project: id, proposal: bad.proposal, version: bad.baseVersion });
  o = await agree(app.port, page, two, id);
  assert.match(await page.locator('#findings').innerText(), /A\.NE[\s\S]*B\.NE/);
  await shot(page, '06-hai-lo-cat-nhau');
  if (r7) { await approve(page, id); o = await agree(app.port, page, two, id); }
  await two.call('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name: 'Thử dời cụm B' });
  o = await agree(app.port, page, two, id);
  assert.equal(await two.refusal('cad_export_verified', { project: id, revision: 'R3', contentHash: o.revisions[2].contentHash }), 'blocked');
  await page.locator('[data-revision="R3"]').waitFor();
  assert.equal(await page.locator('[data-export="R3"]').count(), 0);
  assert.deepEqual([o.revisions[1].contentHash, sha256(readFileSync(zip2.file))], [r2.contentHash, zip2.sha256], 'R2 bị đụng');
  const back = await two.call('cad_propose', { project: id, version: o.version, fromRevision: 'R2', unlock: ['b_pattern'] });
  await two.call('cad_apply', { project: id, proposal: back.proposal, version: back.baseVersion });
  o = await agree(app.port, page, two, id);
  assert.equal(o.contentHash, r2.contentHash);
  step('Dời cụm B tới (16, 10): báo A.NE cắt vào B.NE, không xuất được, R2 còn nguyên, quay lại được');

  // 7. Hai client cùng áp dụng từ một phiên bản.
  one = await client('khach-mot-lan-hai', cad);
  const [left, right] = await Promise.all([[one, 9], [two, 7]].map(([s, t]) => s.call('cad_propose', { project: id, version: o.version, set: { 'plate.thickness': t }, unlock: ['thickness'] })));
  await one.call('cad_apply', { project: id, proposal: left.proposal, version: left.baseVersion });
  assert.equal(await two.refusal('cad_apply', { project: id, proposal: right.proposal, version: right.baseVersion }), 'conflict');
  o = await agree(app.port, page, two, id);
  assert.equal(o.draft.spec.plate.thickness, 9);
  const again = await two.call('cad_propose', { project: id, version: o.version, set: { 'plate.thickness': 8 }, unlock: ['thickness'] });
  await two.call('cad_apply', { project: id, proposal: again.proposal, version: again.baseVersion });
  o = await agree(app.port, page, one, id);
  assert.equal(o.contentHash, r2.contentHash);
  // Trang cũng vậy: duyệt hay lưu theo số cũ thì bị từ chối.
  const late = await post(app.port, '/api/revision', { project: id, contentHash: r1.contentHash, name: 'muộn' });
  assert.deepEqual([late.status, late.error], [409, 'Số trong dự án vừa đổi. Xem lại rồi lưu mốc.']);
  step('Hai client áp dụng từ cùng phiên bản: người sau nhận conflict, đọc lại rồi mới làm tiếp được');

  // 8. Thiếu số.
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-ve`);
  await page.locator('#picture').waitFor();
  await page.setInputFiles('#picture', HS07);
  await page.locator('#waiting').waitFor();
  const variant = (await stateOf(app.port)).workshop.drawings.find((d) => d.file === 'HS-07.png');
  await page.click('#way-hand summary');
  for (const [k, v] of Object.entries(SET07)) if (k !== 'plate.thickness') await page.fill(`#manual [name="${k}"]`, String(v).replace('.', ','));
  await page.click('#manual button');
  await page.locator('#wrong').filter({ hasText: 'Chưa có số: Tấm, dày. Hỏi lại người vẽ' }).waitFor();
  assert.equal((await stateOf(app.port)).workshop.projects.filter((p) => p.name.includes(variant.id)).length, 0);
  await shot(page, '07-thieu-so');
  const forgot = await one.call('cad_create_plate', { name: `HS-07 ${variant.id}`, set: { ...SET07, 'plate.thickness': undefined } });
  const invented = Object.keys(forgot.startingValues);
  assert.ok(invented.includes('plate.thickness') && !invented.some((k) => k !== 'plate.thickness' && k in SET07), JSON.stringify(invented));
  await page.locator('#figures').waitFor({ timeout: 15000 });
  assert.deepEqual([(await origins())['plate.thickness'], (await origins())['a.pitchX']], r7 ? ['defaulted', 'provided'] : ['unknown', 'unknown']);
  step('Nhập tay thiếu độ dày: gọi đúng tên số thiếu, không tạo gì. Client bỏ sót: CAD3D nêu tên số nó tự điền, bảng số lấy nguồn từ CAD3D, thiếu dữ liệu thì ghi chưa rõ', { filled: forgot.draft.spec.plate.thickness });

  // 9. Chiều ngược lại, trên bản vẽ biến thể, trong khi HS-06 vẫn mở ở thẻ khác.
  const other = forgot.project;
  const hs06 = await openPage(app.port, `#/du-an/${id}`);
  await page.bringToFront(); // trình duyệt bóp nhịp của thẻ nằm sau
  let v = await agree(app.port, page, two, other);
  const fix = await two.call('cad_propose', { project: other, version: v.version, set: { 'plate.thickness': 5 }, unlock: ['thickness'] });
  await two.call('cad_apply', { project: other, proposal: fix.proposal, version: fix.baseVersion });
  v = await agree(app.port, page, one, other);
  assert.deepEqual(holesOf(v), HOLES07);
  await holesOnPage(page, HOLES07);
  close(v.evaluation.expectedVolumeMm3, 5 * (120 * 80 - 4 * Math.PI * (2.5 ** 2 + 1.75 ** 2)));
  await holesOnPage(hs06, HOLES06);
  if (r7) {
    await approve(page, other);
    await page.fill('#revision-name', 'Biến thể');
    await page.click('#save-revision');
    await page.locator('[data-export="R1"]').click();
    await page.locator('[data-check="true"]').waitFor();
  } else {
    const kept = await one.call('cad_save_revision', { project: other, version: v.version, contentHash: v.contentHash, name: 'Biến thể' });
    await one.call('cad_export_verified', { project: other, revision: kept.revision, contentHash: v.contentHash });
  }
  await agree(app.port, page, one, other);
  const [cadTab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Mở trong CAD3D' }).click()]);
  await cadTab.waitForLoadState();
  assert.equal(cadTab.url(), `${(await stateOf(app.port)).workshop.url}#${other}`);
  await cadTab.getByText('120').first().waitFor();
  await cadTab.waitForTimeout(1500);
  await cadTab.screenshot({ path: join(out, '08-trang-cad3d.png') });
  await cadTab.close();
  await page.bringToFront();
  await shot(page, '08-HS-07');
  step('Bản vẽ biến thể, chiều ngược lại: hai dự án mở song song không lẫn; trang CAD3D mở đúng dự án', { project: other });

  // 10. Đổi tên dự án và đổi tên tệp ảnh không làm mất liên kết.
  const { url } = (await stateOf(app.port)).workshop;
  const whole = await (await fetch(`${url}api/projects/${other}`)).json();
  const renamed = await fetch(`${url}api/projects/${other}/name`, { method: 'PUT', headers: { origin: url.slice(0, -1), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Khách Bình, đợt 3', version: whole.version }) });
  assert.equal(renamed.status, 200, await renamed.text());
  await page.locator('#project-head h2').filter({ hasText: 'Khách Bình, đợt 3' }).waitFor({ timeout: 10000 });
  await agree(app.port, page, two, other);
  assert.equal((await stateOf(app.port)).workshop.drawings.find((d) => d.id === variant.id).project, other);
  renameSync(variant.path, join(variant.folder, 'ten khac.png'));
  assert.equal((await fetch(`http://127.0.0.1:${app.port}/ban-ve/${variant.id}`)).status, 409);
  renameSync(join(variant.folder, 'ten khac.png'), variant.path);
  assert.equal((await fetch(`http://127.0.0.1:${app.port}/ban-ve/${variant.id}`)).status, 200);
  assert.equal((await stateOf(app.port)).workshop.drawings.find((d) => d.id === variant.id).project, other);
  step('Đổi tên dự án: liên kết với bản vẽ còn nguyên vì ghi theo ID');

  // 11. Kho chỉ đọc: không ai được nói là đã lưu.
  if (windows) {
    const icacls = (...args) => execFileSync(join(process.env.SystemRoot, 'System32/icacls.exe'), args, { encoding: 'utf8' });
    const files = join(folder, 'projects');
    icacls(files, '/deny', '*S-1-1-0:(OI)(CI)(WD,AD,WEA,WA,DE,DC)');
    try {
      const had = await two.call('cad_open', { project: id });
      const p = await two.call('cad_propose', { project: id, version: had.version, set: { 'plate.thickness': 12 }, unlock: ['thickness'] });
      const why = await two.refusal('cad_apply', { project: id, proposal: p.proposal, version: p.baseVersion });
      assert.ok(why, 'Kho chỉ đọc mà vẫn báo đã áp dụng');
      const web = await post(app.port, '/api/create', { name: 'Không lưu được', set: SET07 });
      assert.equal(web.status, 409);
      const seen = await two.call('cad_open', { project: id });
      assert.deepEqual([seen.version, seen.contentHash], [had.version, had.contentHash]);
      report.readOnly = { why, web: web.error };
    } finally { icacls(files, '/remove:d', '*S-1-1-0'); }
    await agree(app.port, hs06, two, id);
    step('Kho chỉ đọc: client và trang đều báo lỗi, phiên bản và mã nội dung không đổi', report.readOnly);
  } else { report.skipped = ['Kho chỉ đọc: chỉ thử trên Windows']; log('bỏ qua  kho chỉ đọc, chỉ thử trên Windows'); }

  // 12. Tín hiệu đi hai chiều, trên một dự án chữ số trong kho của người dùng.
  const signal = await client('khach-lab', lab);
  const file = await signal.call('lab_export_segment_trace', { digits: [8, 0, 8, 6, 1, 9] });
  assert.deepEqual(file.trace.masks, [127, 63, 127, 125, 6, 111]);
  const digit = await one.call('cad_create_digit', { name: 'Chữ số để thử tín hiệu' });
  const kept = await one.call('cad_import_segment_trace', { json: file.text, sha256: file.sha256 });
  const masks = [];
  for (let i = 1; i <= 6; i += 1) masks.push((await two.call('cad_digit_frame', { project: digit.project, trace: kept.trace, sample: i, stateOnly: true })).mask);
  assert.deepEqual(masks, file.trace.masks);
  const digitTab = await context.newPage();
  await digitTab.goto(`${url}digit.html#project=${digit.project}&trace=${kept.trace}&sample=4`);
  await digitTab.getByText(/Mẫu 4\/6.*mặt nạ 125/).first().waitFor({ timeout: 30000 });
  await digitTab.waitForTimeout(1500);
  await digitTab.screenshot({ path: join(out, '09-chu-so-808619.png') });
  await digitTab.close();
  await page.bringToFront();
  const bent = await signal.call('lab_verify_segment_trace', { trace: { ...file.trace, masks: file.trace.masks.with(3, 124) } });
  assert.deepEqual([bent.status, bent.firstMismatch], ['mismatch', 4]);
  await signal.bye();
  await until('trang thấy dự án chữ số', async () => (await stateOf(app.port)).workshop.projects.some((p) => p.id === digit.project && p.kind === 'digit'), 15000);
  step('808619 từ Mạch Lab sang CAD3D đúng sáu mẫu, hiện đúng trên trang; đổi một bit thì firmware chỉ ra mẫu 4');

  // 13. Nhập bản sao từ kho cũ; kho cũ không đổi một byte.
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://127.0.0.1:${app.port}/#/du-an`);
  await page.click('#find-old');
  const plate = page.locator('#old li').filter({ hasText: `“Tấm cũ của bé Ân”, ${kept0} mốc` });
  await plate.getByRole('button', { name: 'Nhập bản sao' }).click();
  await page.locator('#project-head h2').filter({ hasText: 'Tấm cũ của bé Ân' }).waitFor({ timeout: 30000 });
  const copy = page.url().split('/').at(-1);
  assert.notEqual(copy, before.project);
  const brought = await two.call('cad_open', { project: copy });
  assert.deepEqual([brought.revisions.length, brought.contentHash, brought.draft.spec.plate.thickness], [kept0, before.contentHash, 7]);
  assert.deepEqual(oldBytes(), oldBefore, 'Kho cũ đã bị sửa');
  step('Nhập bản sao từ phiên cũ: giữ mốc và mã nội dung, có ID mới, kho cũ không đổi');

  if (r7) {
    for (const f of r6Files) {
      await page.goto(`http://127.0.0.1:${app.port}/#/du-an`);
      await page.click('#find-old');
      await page.locator('#old li').filter({ hasText: `“${f.name}”, 1 mốc` }).getByRole('button', { name: 'Nhập bản sao' }).click();
      const card = await until(`thấy bản nhập của ${f.name}`, async () => (await stateOf(app.port)).workshop.projects.find((p) => p.name.startsWith(f.name)), 30000);
      assert.equal(card.kind, f.kind);
      assert.notEqual(card.id, f.id);
      const o6 = await two.call('cad_open', { project: card.id });
      const kept = JSON.parse(readFileSync(f.file, 'utf8'));
      assert.deepEqual(o6.revisions.map((x) => x.contentHash), (kept.project ?? kept).revisions.map((x) => x.contentHash));
      assert.equal(sha256(readFileSync(f.file)), f.was, `${f.file} đã bị sửa`);
      if (f.kind !== 'plate') continue;
      // Mốc của kho cũ không tự thành đã duyệt, dù ai hỏi.
      assert.equal(card.revisions[0].approval.status, 'legacy');
      await page.goto(`http://127.0.0.1:${app.port}/#/du-an/${card.id}`);
      await page.locator('[data-revision="R1"][data-approval="legacy"]').waitFor();
      assert.equal(await page.locator('[data-export="R1"]').count(), 0);
      await shot(page, '11-moc-cu-chua-duyet');
      assert.equal((await post(app.port, '/api/export', { project: card.id, revision: 'R1' })).code, 'approval_required');
      assert.equal(await two.refusal('cad_export_verified', { project: card.id, revision: 'R1', contentHash: card.revisions[0].contentHash }), 'approval_required');
    }
    // Tệp hỏng thì CAD3D từ chối và kho đang dùng không thêm gì.
    const count = async () => (await two.call('cad_list_projects')).projects.length;
    const had = await count();
    const lamp = r6Files[1];
    const torn = JSON.parse(readFileSync(lamp.file, 'utf8'));
    torn.revisions[0].contentHash = '0'.repeat(64);
    const refused = await fetch(`${url}api/docks/import`, { method: 'POST', headers: { origin: url.slice(0, -1), 'content-type': 'application/json' }, body: JSON.stringify(torn) });
    assert.ok(refused.status >= 400, 'Mốc sai mã băm mà vẫn nhập được');
    assert.equal(await count(), had);
    step('Nhập tấm, đèn, chữ số từ kho do bản vòng 6 ghi: mốc giữ mã nội dung, ID mới, tệp cũ còn nguyên. Mốc cũ của tấm vẫn là chưa duyệt, không xuất được. Tệp sửa mã băm bị từ chối');
  }

  // 14. Tiến trình giữ kho chết: trang nói mất, mở lại thì dữ liệu còn, client đang mở làm tiếp được.
  await one.bye();
  kill((await stateOf(app.port)).parts.store.pid);
  await page.locator('[data-part="store"][data-status="lost"]').waitFor();
  assert.equal(await page.evaluate(() => document.body.dataset.stale), 'true');
  await shot(page, '10-mat-kho');
  assert.equal((await two.call('cad_open', { project: id })).contentHash, r2.contentHash);
  await page.locator('[data-part="store"] button').click();
  await page.locator('[data-part="store"][data-status="ready"]').waitFor();
  await agree(app.port, null, two, id);
  step('Kho mất tiến trình: trang làm mờ số cũ và báo; client vẫn đọc được; mở lại thì khớp');

  // 15. Tắt ứng dụng không tắt client. Tự tắt thì chờ client.
  await hs06.close();
  await page.click('#quit');
  await until('ứng dụng tắt', () => !existsSync(join(home, 'dang-chay.json')));
  await pause(1500);
  assert.equal((await two.call('cad_open', { project: id })).contentHash, r2.contentHash);
  await page.close();
  app = await start(home, { env: { HARDWARE_STUDIO_IDLE_SECONDS: '3' } });
  await pause(12000);
  assert.equal(lockOf(home).port, app.port, 'Ứng dụng tự tắt khi client còn mở');
  assert.equal((await two.call('cad_open', { project: id })).revisions.length, 3);
  await two.bye();
  await gone();
  step('Bấm tắt: client ngoài vẫn làm việc. Không có trang: còn client thì chưa tự tắt, client đóng thì tắt');

  // 16. Mở lần cuối, chỉ để đọc lại mọi thứ từ đĩa.
  const last = await client('khach-cuoi', cad);
  const end = await last.call('cad_open', { project: id });
  assert.deepEqual(end.revisions.map((r) => r.contentHash).slice(0, 2), [r1.contentHash, r2.contentHash]);
  assert.equal((await last.call('cad_open', { project: other })).name, 'Khách Bình, đợt 3');
  writeFileSync(join(out, 'du-an-cuoi.json'), `${JSON.stringify({ project: end.project, version: end.version, contentHash: end.contentHash, revisions: end.revisions.map(({ id: r, contentHash }) => ({ r, contentHash })), exports: end.exports, recentChanges: end.recentChanges }, null, 2)}\n`);
  await last.bye();
  await gone();

  // 17. Script gom bằng chứng cho lượt thử AI. Nhật ký ở đây là bịa, để thử phần lọc.
  const journal = join(out, 'nhat-ky-bia.jsonl');
  const said = (content) => JSON.stringify({ timestamp: '2026-01-01T00:00:00Z', message: { content } });
  writeFileSync(journal, [said([{ type: 'text', text: 'LỜI-RIÊNG' }, { type: 'tool_use', name: 'mcp__hardware-studio-cad__cad_open', input: { project: id, name: 'TÊN-KHÁCH' } }]), said([{ type: 'tool_use', name: 'Bash', input: { command: 'KHÓA-BÍ-MẬT' } }]), '{dở'].join('\n'));
  execFileSync(join(root, 'app/node', windows ? 'node.exe' : 'node'), [join(root, '../thu-ai/thu-bang-chung.mjs'), id, other, '--app', root, '--out', join(out, 'bang-chung'), '--claude', journal], { env: { ...process.env, HARDWARE_STUDIO_DATA: home }, encoding: 'utf8' });
  const proof = readFileSync(join(out, 'bang-chung', 'bang-chung.json'), 'utf8');
  const { projects, clients: seenBy } = JSON.parse(proof);
  assert.doesNotMatch(proof, /LỜI-RIÊNG|TÊN-KHÁCH|KHÓA-BÍ-MẬT|Khách Bình/);
  assert.deepEqual(seenBy.claude.calls, [{ at: '2026-01-01T00:00:00Z', tool: 'mcp__hardware-studio-cad__cad_open', args: { project: id } }]);
  assert.deepEqual([projects[0].contentHash, projects[0].exports.map((e) => [e.revision, e.onDisk, e.verify]), projects[1].drawing.sha256], [end.contentHash, end.exports.map((e) => [e.revision, true, 'đạt']), sha256(readFileSync(HS07))]);
  await gone();
  step('Script gom bằng chứng: đúng dự án và mã băm, không lấy lời thoại, tên khách hay lệnh khác');
  step('Đọc lại từ đĩa sau khi mọi tiến trình đã tắt: R1 và R2 đúng mã nội dung ban đầu');
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => { for (const session of clients) await session.close(); });
