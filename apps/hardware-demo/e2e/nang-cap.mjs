// SPDX-License-Identifier: MIT
// Nâng cấp thật: cài đúng cặp Personal cũ bằng chính bộ cài của nó, làm dữ liệu trong đó, rồi
// nâng lên commit đang thử, đổi client, đổi phạm vi, quay lại, và đi tới lần nữa. Mọi thứ nằm
// trong một hồ sơ người dùng tạm; không đụng bản cài, kho hay cấu hình nào của máy đang chạy.
//
//   node nang-cap.mjs REPO THƯ_MỤC_RA THƯ_MỤC_CÓ_LỆNH_CLAUDE [7.1|7.2|8|9|10|10.1]
//
// Client đầu là Claude Desktop, sau đó thêm Claude Code. Không đăng nhập, không gọi AI. Trang
// duyệt của CAD3D do phép thử bấm thay người. Cần playwright-core, xem harness.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { R1, joints, shape } from './co-cau.mjs';
import { angle, stand } from './mo-hinh.mjs';
import { pack as travel, withMotion } from './noi-cad.mjs';
import { profile, sha256, windows } from './profile.mjs';

/** Các cặp đã bàn giao cho chủ dự án. `trace` là plate-studio của cặp đó có đối chiếu được trace không. */
const PAIRS = {
  7.1: { lab: '41f516f940a881a39a83770f684300ede842a3b5', cad: '722e364c94152e11e545f2a4bf0257655f45578c', trace: false },
  7.2: { lab: '038826f247bd25e55fc877fb0a5c1f9a2433d9e1', cad: 'bb2e5b8cb6cc6799dff623092983e37ce004f59f', trace: true },
  8: { lab: 'f6e00575c08fbc3f93c141d07b7d2fcf5de717ee', cad: '1ee641896dc4c731adff2a60ca924a8215c6e637', trace: true, model: true },
  9: { lab: 'ebd8803df77f19732e8b12c89035b798795f3c97', cad: '7627a2774b43c6f652308255710e2e666381e238', trace: true, model: true, motion: true },
  10: { lab: '13a7c61b4936e1095e18b7e25e42abc216995faf', cad: 'e8ae2bdeeb4cbfe3747f501568bdaf694f5b9a7a', trace: true, model: true, motion: true, path: true },
  10.1: { lab: 'c96eaaa17657bbafd8f1b4981f468486a13bbeb9', cad: 'eaaaa94a93a7a8c2e8084ee118b93682aa8b8633', trace: true, model: true, motion: true, path: true, places: true },
};
/** Chữ L của tài liệu, để kho cũ có một cơ cấu tổng hợp từ đường. */
const CHU_L = {
  schema: 'hsa.path-target/v1', title: 'Chữ L của Ân', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345', start: { angle: 0, at: [-2, 3, 2.5] },
  segments: [{ id: 'ha', kind: 'lower', to: 40, at: [-2, 3, 0] }, { id: 'net_doc', kind: 'draw', to: 110, at: [-2, -3, 0] }, { id: 'net_ngang', kind: 'draw', to: 170, at: [2, -3, 0] }, { id: 'nhac', kind: 'lift', to: 210, at: [2, -3, 2.5] }, { id: 've', kind: 'travel', to: 330, at: [-2, 3, 2.5] }, { id: 'nghi', kind: 'dwell', to: 360, at: [-2, 3, 2.5] }],
  levels: { drawing: 0, clear: 2 }, tolerance: { xyMax: 0.1, xyRms: 0.05, zMax: 0.1, zDrawing: 0.05, xyLifting: 0.05, closing: 0.01 },
};
/**
 * Dạng của tệp dự án trong kho CAD3D. Tệp không ghi số dạng; dạng là điều nó chứa: 2 có lời duyệt gắn với nguồn số,
 * 3 có nguồn của từng chỗ trên đường, hay lời rằng số là trị thường dùng hoặc tính theo số khác.
 */
const formOf = (path) => {
  const v = JSON.parse(readFileSync(path, 'utf8')), all = [v, ...(v.revisions ?? []), ...(v.undo ?? []), ...(v.redo ?? [])];
  if (all.some((x) => Object.entries(x.sources ?? {}).some(([k, w]) => k.startsWith('.target.') || ['usual', 'follows'].includes(w.kind)))) return 3;
  return [v, ...(v.revisions ?? [])].some((x) => x.approval?.sourcesSha256) ? 2 : 1;
};
/** Ai cho từng chỗ của đường, theo lời `cad_open`. */
const givers = (o) => Object.fromEntries(o.targetSources.flatMap((g) => g.places.map((p) => [p, g.by])));
/** Người cho hai điểm, chương trình chọn phần còn lại. */
const TUNG_CHO = { target: { by: 'agent', evidence: 'chương trình chia góc và tự thêm nhấc, hạ' }, 'target.segments.net_doc.xy': { by: 'user', evidence: 'điểm (-2; -3)' }, 'target.segments.net_ngang.xy': { by: 'user', evidence: 'điểm (2; -3)' } };
const HOLES = { 'plate.width': 140, 'plate.height': 90, 'plate.thickness': 6, 'a.diameter': 6, 'a.pitchX': 100, 'a.pitchY': 60, 'a.centerX': 0, 'a.centerY': 0, 'b.diameter': 4, 'b.pitchX': 64, 'b.pitchY': 36, 'b.centerX': 5, 'b.centerY': 3 };

const [repo, outArg, binArg, round = '7.2'] = process.argv.slice(2);
const OLD = PAIRS[round];
const from = resolve(repo);
const out = resolve(outArg);
const { user, code, base, PS7, report, log, step, expect, handsOf, state, lock, alive, git, kill, store, sameMachine, finish } = profile({ out, bin: resolve(binArg), client: 'desktop' });
const [desktop, claude, codex] = ['desktop', 'claude', 'codex'].map(handsOf);
const kho = join(base, 'workspaces');

/**
 * Không phải dữ liệu thiết kế: khóa phiên, cổng, khóa tệp của bàn làm việc (mới mỗi lần mở, theo
 * tài liệu của CAD3D; Windows không cho đọc app.lock khi nó đang mở); lệnh MCP của bản đang dùng;
 * và ba thứ bản mới ghi cạnh kho CAD.
 */
const BOOK = /^v1\/(?:cad\/app\.(?:key|lock|port|run-[0-9a-f]+)|claude-mcp\.json|chan-doan\.json|kiem-ho-so\.json|trace-goc\/.*)$/;
/** Mọi tệp thiết kế của một kho: đường dẫn trong kho và SHA-256. */
const design = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).map((p) => [relative(dir, p).replaceAll('\\', '/'), p]).filter(([name]) => !BOOK.test(name)).map(([name, p]) => [name, sha256(readFileSync(p))]).sort());
const app = async (path = '/api/state', body) => {
  const at = `http://127.0.0.1:${lock().port}`;
  const raw = Buffer.isBuffer(body);
  const answer = await fetch(at + path, body === undefined ? {} : { method: 'POST', headers: { origin: at, ...(raw && { 'x-ten-tep': encodeURIComponent('HS-06 của Ân.png') }) }, body: raw ? body : JSON.stringify(body) });
  const value = await answer.json();
  assert.ok(answer.ok, `${path}: ${JSON.stringify(value)}`);
  return value;
};
async function until(what, check) {
  for (const end = Date.now() + 20000; Date.now() < end; await new Promise((r) => { setTimeout(r, 150); })) { const v = await check(); if (v) return v; }
  throw new Error(`Hết giờ chờ: ${what}`);
}
/** Từ vòng 10, lời duyệt đi kèm nguồn số và giả định. Bản nháp duyệt trước đó được hỏi lại; mốc đã lưu thì không. */
const CU = 'duyệt trước khi có nguồn số';
/** Bảng mốc và hồ sơ của các dự án, đọc qua MCP. */
const table = (ids) => store(async (s) => {
  const rows = {};
  for (const id of ids) { const o = await s.call('cad_open', { project: id }); rows[id] = { version: o.version, contentHash: o.contentHash, approval: o.approval?.reason === 'sourcesUnseen' ? CU : o.approval?.state, revisions: o.revisions.map((r) => [r.id, r.contentHash, r.approval?.state]), exports: o.exports.map((e) => [e.revision, e.packageSha256]) }; }
  return rows;
});
const timed = async (name, ...args) => { const r = await expect(...args); report.times[name] = r.ms; return r; };

let browser;
try {
  execFileSync('git', ['clone', '-q', '-c', 'core.longpaths=true', from, code]);
  const now = git('rev-parse', 'HEAD');
  const cadNow = readFileSync(join(code, 'apps/hardware-demo/package/cad-sha.txt'), 'utf8').trim();
  git('remote', 'set-url', 'origin', 'https://github.com/vansyson1308/labwired-core.git');
  try { git('cat-file', '-e', `${OLD.lab}^{commit}`); } catch { git('fetch', '-q', '--depth=1', 'origin', OLD.lab); }
  mkdirSync(dirname(desktop.configFile), { recursive: true });
  writeFileSync(desktop.configFile, '{"preferences":{"cua":"Ân"}}');
  for (const c of [desktop, claude]) c.theirs.add('cua-nguoi-dung', 'chuong-trinh-khac');
  writeFileSync(codex.configFile, '# của người dùng\n[mcp_servers.khac]\ncommand = "chuong-trinh-khac"\n');
  const codexWas = readFileSync(codex.configFile, 'utf8');

  // 1. Cặp cũ, cài bằng bộ cài của chính nó.
  git('checkout', '-q', '--detach', OLD.lab);
  await timed('oldSetup', 0, 'Setup');
  const a = state().current;
  assert.deepEqual([a.lab, a.cad], [OLD.lab, OLD.cad]);
  step('Cài cặp Personal cũ bằng bộ cài của chính nó', `${a.id}, ${report.times.oldSetup} ms`);

  // 2. Dữ liệu làm bằng cặp cũ: ảnh gắn dự án, tấm R1 và R2 đã duyệt, chữ số có trace, vỏ đèn.
  const png = readFileSync(join(a.root, 'Ban-ve-mau/HS-06.png'));
  const { drawing } = await app('/api/drawing', png);
  const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright-core');
  browser = await chromium.launch(windows ? { channel: 'msedge' } : { executablePath: '/opt/pw-browsers/chromium' });
  // Ứng dụng chỉ đọc lại kho khi có trang đang mở, nên mở trang như người dùng.
  await (await browser.newPage()).goto(`http://127.0.0.1:${lock().port}/`);
  const approve = async (id) => {
    const { url } = (await app()).workshop;
    const page = await browser.newPage();
    await page.goto(`${url}approve.html#project=${id}`);
    await page.locator('#state[data-state="pending"], #state[data-state="stale"]').waitFor({ timeout: 20000 });
    for (const box of await page.locator('input[data-confirm]').all()) await box.check();
    await page.click('#approve');
    await page.locator('#state[data-state="approved"]').waitFor({ timeout: 20000 });
    await page.close();
  };
  /** Mô hình tham số được duyệt trên trang mô hình của CAD3D. */
  const approveModel = async (id) => {
    const page = await browser.newPage();
    await page.goto(`${(await app()).workshop.url}model.html#project=${id}&approve=draft`);
    await page.locator('#approve:enabled').waitFor({ timeout: 120000 }); // có khớp thì CAD3D quét cả hành trình trước
    await page.click('#approve');
    await page.locator('#approval-state[data-state="approved"]').waitFor({ timeout: 30000 });
    await page.close();
  };
  const signal = await store((s) => s.call('lab_export_segment_trace', { digits: [8, 0, 8, 6, 1, 9] }), 'desktop', 'lab');
  const made = await store(async (s) => {
    const save = async (project, name) => { const o = await s.call('cad_open', { project }); return s.call('cad_save_revision', { project, version: o.version, contentHash: o.contentHash, name }); };
    const pack = async (project, revision, more = {}) => { const o = await s.call('cad_open', { project }); return (await s.call('cad_export_verified', { project, revision, contentHash: o.revisions.find((r) => r.id === revision).contentHash, ...more })).artifact; };
    const plate = (await s.call('cad_create_plate', { name: `HS-06 ${drawing}`, set: HOLES })).project;
    // Ứng dụng chép ảnh vào dự án rồi mới duyệt: lời duyệt gắn với đúng ảnh.
    await until('ứng dụng gắn ảnh vào dự án', async () => { const { workshop } = await app(); return workshop.projects.find((p) => p.id === plate)?.source?.kind === 'drawing' && workshop.drawings.find((d) => d.id === drawing)?.project === plate; });
    await approve(plate);
    await save(plate, 'Dày 6');
    await pack(plate, 'R1');
    const before = await s.call('cad_open', { project: plate });
    const thick = await s.call('cad_propose', { project: plate, version: before.version, set: { 'plate.thickness': 8 }, unlock: ['thickness'], label: 'Dày 8 mm' });
    await s.call('cad_apply', { project: plate, proposal: thick.proposal, version: thick.baseVersion });
    await approve(plate);
    await save(plate, 'Dày 8');
    await pack(plate, 'R2');
    const digit = (await s.call('cad_create_digit', { name: 'Số lật của Ân' })).project;
    const kept = await s.call('cad_import_segment_trace', { json: signal.text, sha256: signal.sha256 });
    await save(digit, 'Mốc đầu');
    const flap = await pack(digit, 'R1', { stand: { trace: kept.trace, sample: 2, turn: 60 } });
    const light = (await s.call('cad_create_lightdock', { name: 'Đèn của Ân' })).project;
    await save(light, 'Mốc đầu');
    const shell = await pack(light, 'R1');
    if (!OLD.model) return { plate, digit, light, trace: kept.trace, flap: flap.sha256, shell: shell.sha256 };
    // Cặp vòng 8 đã có thiết kế tham số: giá đỡ có hai mốc đã duyệt và hai hồ sơ.
    const model = (await s.call('cad_create_model', { name: 'Giá đỡ của Ân', model: stand({ n: 5, x: -6, d: 20, goc_dau: 13 }) })).project;
    await approveModel(model);
    await save(model, 'Năm ống');
    const five = await pack(model, 'R1');
    const at = await s.call('cad_open', { project: model });
    const more = await s.call('cad_propose', { project: model, version: at.version, set: { 'parameters.N.value': 7, 'parameters.D.value': 24 }, label: 'Bảy ống' });
    await s.call('cad_apply', { project: model, proposal: more.proposal, version: more.baseVersion });
    await approveModel(model);
    await save(model, 'Bảy ống');
    await pack(model, 'R2');
    const old = { plate, digit, light, model, five: five.sha256, trace: kept.trace, flap: flap.sha256, shell: shell.sha256 };
    if (!OLD.motion) return old;
    // Cặp vòng 9 đã có khớp: một cơ cấu có mốc đã duyệt và hồ sơ hành trình.
    const mover = (await s.call('cad_create_model', { name: 'Hai con trượt của Ân', model: withMotion(shape(R1), joints(R1)) })).project;
    await approveModel(mover);
    await save(mover, 'Mốc đầu');
    const { contentHash } = await s.call('cad_open', { project: mover });
    const moved = { ...old, mover, trip: (await travel(s, { project: mover, contentHash }, { revision: 'R1', steps: [0, 37.5] })).sha256 };
    if (!OLD.path) return moved;
    // Cặp vòng 10 đã tổng hợp cơ cấu từ đường, với một lời nguồn cho cả đường; cặp 10.1 thì từng chỗ một lời.
    const drawn = (await s.call('cad_path_synthesize', { name: 'Chữ L của Ân', target: CHU_L, sources: OLD.places ? TUNG_CHO : { target: { by: 'user', evidence: 'cả bảng là của người dùng' } } })).project;
    await approveModel(drawn);
    await save(drawn, 'Mốc đầu');
    const at10 = await s.call('cad_open', { project: drawn });
    return { ...moved, drawn, givers: at10.targetSources && givers(at10), way: (await travel(s, { project: drawn, contentHash: at10.contentHash }, { revision: 'R1', steps: [0, 75] })).sha256 };
  });
  const ids = [made.plate, made.digit, made.light, ...(made.model ? [made.model] : []), ...(made.mover ? [made.mover] : []), ...(made.drawn ? [made.drawn] : [])];
  await until('ảnh được gắn với dự án', async () => (await app()).workshop.drawings.find((d) => d.id === drawing)?.project === made.plate);
  const rows = await table(ids);
  assert.deepEqual(rows[made.plate].revisions.map(([r, , approval]) => [r, approval]), [['R1', 'approved'], ['R2', 'approved']]);
  if (made.model) assert.deepEqual(rows[made.model].revisions.map(([r, , approval]) => [r, approval]), [['R1', 'approved'], ['R2', 'approved']]);
  const files = design(kho);
  const formWas = Object.fromEntries(Object.keys(files).filter((p) => /\/cad\/models\/[^/]+\.json$/.test(p)).map((p) => [p, formOf(join(kho, p))]));
  const original = Object.entries(files).find(([p, sha]) => p.includes('/segment-traces/') && sha === signal.sha256);
  assert.ok(original, 'Kho cũ không giữ trace đúng từng byte');
  report.before = { rows, files };
  step(`Kho của cặp cũ có dữ liệu thật: ảnh gắn dự án, HS-06 R1 và R2, chữ số có trace, vỏ đèn${made.model ? `, cụm tham số R1 và R2${made.mover ? `, cơ cấu có khớp${made.drawn ? ', cơ cấu từ đường vẽ, tám' : ', bảy'}` : ', sáu'} hồ sơ` : ', bốn hồ sơ'}`, `${Object.keys(files).length} tệp`);

  // 3. Nâng cấp: chỉ đổi commit rồi chạy Setup.
  git('checkout', '-q', '--detach', now);
  const doctor = await timed('doctor', 0, 'Doctor');
  assert.match(doctor.said, /cặp commit khác; Setup sẽ dựng bản mới và giữ bản cũ/);
  assert.ok(doctor.said.includes(`labwired-core: ${OLD.lab}`), 'Báo cáo phải nói bản đang cài, không phải commit đang checkout');
  assert.match(doctor.said, OLD.trace ? /Đối chiếu trace: Làm được/ : /Đối chiếu trace: plate-studio của bản này KHÔNG đối chiếu được trace/);
  // Phiên client cũ còn mở MCP của bản cũ trong lúc nâng cấp, và vẫn đọc được kho sau đó.
  await store(async (s) => {
    await s.call('cad_open', { project: made.plate });
    await timed('upgrade', 0, 'Setup');
    assert.equal((await s.call('cad_open', { project: made.plate })).contentHash, rows[made.plate].contentHash, 'Phiên cũ đọc ra dự án khác');
  });
  const b = state().current;
  assert.deepEqual([b.lab, b.cad, state().previous.id], [now, cadNow, a.id]);
  // Chỉ bản nháp có tham số mới có thể bị hỏi lại, và chỉ vì đúng lý do đó. Bản cũ thì phải y nguyên.
  const modelled = [made.model, made.mover, made.drawn].filter(Boolean);
  const asksAgain = (await table(modelled))[modelled[0]]?.approval === CU;
  const after = Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, asksAgain && modelled.includes(id) ? { ...r, approval: CU } : r]));
  report.asksAgain = asksAgain;
  const same = async (what, want = after) => {
    const have = design(kho);
    for (const [p, sha] of Object.entries(files)) assert.equal(have[p], sha, `${what}: ${p} đã đổi hoặc mất`);
    assert.deepEqual(await table(ids), want, what);
    const shop = (await app()).workshop;
    assert.equal(shop.drawings.find((d) => d.id === drawing)?.project, made.plate, `${what}: mất liên kết ảnh`);
    assert.equal(sha256(readFileSync(shop.drawings.find((d) => d.id === drawing).path)), sha256(png));
  };
  await same('Sau nâng cấp');
  assert.deepEqual(Object.keys(design(kho)), Object.keys(files), 'Kho có thêm tệp lạ');
  const pid = lock().pid;
  await timed('secondSetup', 0, 'Setup', { shell: PS7 });
  assert.equal(lock().pid, pid, 'Setup lần hai đã mở lại ứng dụng');
  const verified = await timed('verify', 0, 'Verify');
  for (const line of [`labwired-core: ${now}`, `cad3d: ${cadNow}`, 'Đối chiếu trace: Làm được']) assert.ok(verified.said.includes(line), line);
  const sent = verified.said.slice(verified.said.indexOf('Báo cáo để gửi'), verified.said.indexOf('BƯỚC CUỐI'));
  for (const secret of ['Ân', user, 'HS-06', made.plate, made.digit, 'Giá đỡ', 'cua-nguoi-dung']) assert.ok(!sent.includes(secret), `Báo cáo để gửi lộ ${secret}`);
  // Trang "Bản đang chạy" phải nói cùng hai commit, và biết đã tự kiểm.
  await app('/api/diagnose', {});
  const { diagnosis } = await until('trang Bản đang chạy kiểm xong', async () => { const x = await app(); return x.diagnosis.text && !x.diagnosis.busy && x; });
  for (const line of [`labwired-core: ${now}`, `cad3d: ${cadNow}`, 'Đối chiếu trace: Làm được', 'Client đã chọn: Claude Desktop', '2. Cấu hình client: Đã ghi đúng hai mục']) assert.ok(diagnosis.text.includes(line), `${line}\n${diagnosis.text}`);
  writeFileSync(join(out, 'ban-dang-chay.txt'), diagnosis.text);
  await same('Sau Setup lần hai và Verify');
  report.after = { rows: await table(ids), files: design(kho) };
  step('Nâng cấp hai lần Setup và Verify: mọi tệp thiết kế cũ còn đúng từng byte, R1 và R2 không đổi, ảnh vẫn gắn dự án', `${report.times.upgrade}, ${report.times.secondSetup}, ${report.times.verify} ms`);

  // 4. Hồ sơ cũ dưới bản mới: chữ số được đối chiếu với đúng trace gốc trong kho cũ.
  const checks = {};
  for (const [project, revision, sha] of [[made.plate, 'R1', rows[made.plate].exports.find(([r]) => r === 'R1')[1]], [made.plate, 'R2', rows[made.plate].exports.find(([r]) => r === 'R2')[1]], [made.digit, 'R1', made.flap], [made.light, 'R1', made.shell], ...(made.model ? [[made.model, 'R1', made.five]] : [])]) {
    await app('/api/check', { project, revision, sha256: sha });
    const r = await until('kết quả kiểm', async () => (await app()).workshop.evidence.list.find((x) => x.packageSha256 === sha));
    checks[`${r.kind} ${revision}`] = [r.geometryVerified, r.traceStatus, r.trace?.sha256 ?? null];
  }
  // Hồ sơ hành trình không nằm trong danh sách xuất của dự án, nên kiểm bằng cách đưa tệp vào.
  for (const [name, sent] of Object.entries({ 'motion R1': made.trip, 'motion từ đường R1': made.way })) {
    if (!sent) continue;
    const zip = Object.keys(files).find((p) => files[p] === sent);
    const { package: sha } = await app('/api/package', readFileSync(join(kho, zip)));
    const r = await until('kết quả kiểm hồ sơ hành trình', async () => (await app()).workshop.evidence.list.find((x) => x.packageSha256 === sha));
    checks[name] = [r.geometryVerified, r.traceStatus, r.trace?.sha256 ?? null];
    // Hồ sơ vòng 10 chỉ có một lời cho cả đường: phải nói thiếu chi tiết, không được bịa ra từng đoạn.
    // Từ 10.1 hồ sơ có lời của từng chỗ: đúng hai chỗ người dùng cho là của người dùng, chỗ không ai khai vẫn là chưa rõ.
    if (sent !== made.way) continue;
    const said = r.sources?.target;
    assert.equal(said?.detail, OLD.places ? 'places' : 'whole', JSON.stringify(r.sources));
    if (OLD.places) {
      const by = Object.fromEntries(said.rows.flatMap((row) => Object.values(row)).filter((v) => v?.place).map((v) => [v.place, v.by]));
      assert.deepEqual(Object.keys(by).filter((k) => by[k] === 'user').sort(), ['target.segments.net_doc.xy', 'target.segments.net_ngang.xy'], JSON.stringify(by));
      assert.equal(by['target.start.xy'], 'unknown', 'Lời cho cả đường đã bị trải ra từng chỗ');
    }
  }
  assert.deepEqual(checks, { 'plate R1': [true, 'plate', null], 'plate R2': [true, 'plate', null], 'digit R1': [true, 'match', signal.sha256], 'lightdock R1': [true, 'unsupported', null], ...(made.model && { 'parametric R1': [true, 'still', null] }), ...(made.mover && { 'motion R1': [true, 'moving', null] }), ...(made.drawn && { 'motion từ đường R1': [true, 'moving', null] }) });
  await same('Sau khi kiểm hồ sơ');
  report.checks = checks;
  step('Hồ sơ xuất từ bản cũ, kiểm bằng bản mới: tấm và đèn đạt hình học, chữ số khớp trace gốc, đèn ghi chưa hỗ trợ trace');

  // 5. Đổi client: thêm Claude Code, phạm vi hẹp chỉ khi được bảo, ngắt đúng một client.
  const outsider = (c) => { assert.match(c.theirs.get('cua-nguoi-dung').said, /chuong-trinh-khac/); };
  const untouched = () => { outsider(desktop); outsider(claude); assert.equal(readFileSync(codex.configFile, 'utf8'), codexWas, 'Cấu hình Codex đã đổi'); };
  await timed('secondClient', 0, 'Setup', { who: 'claude' });
  assert.deepEqual([desktop.entry('cad').code, claude.entry('cad').code], [0, 0]);
  untouched();
  const folder = join(user, 'Dự án của Ân');
  mkdirSync(folder);
  const inFolder = () => JSON.parse(readFileSync(claude.configFile, 'utf8')).projects ?? {};
  const narrow = () => Object.entries(inFolder()).filter(([, p]) => p.mcpServers?.['hardware-studio-cad']).map(([p]) => p.replaceAll('/', '\\').split('\\').pop());
  await expect(3, 'Connect', { scope: folder }); // desktop chỉ có một phạm vi
  await expect(0, 'Connect', { who: 'claude', scope: folder });
  assert.deepEqual([claude.entry('cad').code, narrow()], [1, ['Dự án của Ân']], 'Phạm vi hẹp mà nơi khác vẫn thấy');
  await expect(0, 'Connect', { who: 'claude' });
  assert.deepEqual(narrow(), ['Dự án của Ân'], 'Connect không kèm -Scope đã đổi ngầm phạm vi');
  await expect(0, 'Verify', { who: 'claude' });
  await expect(0, 'Connect', { who: 'claude', scope: 'user' });
  assert.deepEqual([claude.entry('cad').code, narrow()], [0, []]);
  await expect(0, 'Disconnect');
  assert.deepEqual([desktop.entry('cad').code, desktop.entry('lab').code, claude.entry('cad').code], [1, 1, 0]);
  await expect(0, 'Verify', { who: 'claude' });
  await expect(0, 'Connect');
  assert.equal(desktop.entry('cad').code, 0);
  untouched();
  await same('Sau khi đổi client');
  step('Thêm client, phạm vi một thư mục, trả về mọi thư mục, ngắt và nối lại: client khác và mục của người dùng không đổi');

  // 6. Mất một tệp của bản mới, kho chỉ đọc, tắt ngang.
  const victim = join(b.root, 'app/lab/apps/hardware-demo/evidence.mjs');
  renameSync(victim, `${victim}.mat`);
  assert.match((await expect(1, 'Verify')).said, /Thiếu: app\/lab\/apps\/hardware-demo\/evidence\.mjs/);
  renameSync(`${victim}.mat`, victim);
  kill(lock().pid);
  await until('ứng dụng tắt', async () => !alive(pid));
  if (windows) {
    const all = '*S-1-1-0';
    execFileSync('icacls.exe', [kho, '/deny', `${all}:(OI)(CI)(WD,AD,WEA,WA,DE,DC)`]);
    try {
      for (const action of ['Start', 'Setup', 'Rollback']) assert.match((await expect(3, action, { who: action === 'Setup' ? 'desktop' : null })).said, /Không ghi được vào kho/);
    } finally { execFileSync('icacls.exe', [kho, '/remove:d', all, '/T', '/C', '/Q']); }
    assert.equal(state().current.id, b.id);
  } else log('BỎ QUA  Kho chỉ đọc: phép này đổi quyền bằng icacls, chỉ chạy trên Windows');
  await timed('reopen', 0, 'Start', { who: null });
  await same('Sau khi tắt ngang và mở lại');
  assert.deepEqual(readdirSync(join(kho, 'v1')).filter((n) => n.startsWith('.thu-ghi')), [], 'Phép thử quyền ghi để lại tệp trong kho');
  step(`Mất tệp thì Verify nói đúng tên; tắt ngang rồi mở lại dữ liệu còn nguyên${windows ? '; kho chỉ đọc thì mọi lệnh dừng trước khi đổi gì' : ''}`);

  // 7. Việc làm sau nâng cấp, rồi quay lại: bản cũ chỉ mở kho sao lưu, không mở kho mới.
  const later = await store((s) => s.call('cad_create_plate', { name: 'Tấm làm sau nâng cấp', set: { 'plate.thickness': 5 } }));
  // Loại dự án mà cặp cũ không có. CAD3D đang ghim chưa khai thì bỏ qua, và nói rõ là bỏ qua.
  const model = await store(async (s) => (s.tools.includes('cad_create_model') ? s.call('cad_create_model', { name: 'Chữ L làm sau nâng cấp', model: angle([{ ten: 'l', truc: [0, 0, 1], do: 0, dich: [0, 0, 0] }]) }) : null));
  report.parametric = model ? { project: model.project, contentHash: model.contentHash } : 'bỏ qua: CAD3D đang ghim chưa có thiết kế tham số';
  if (!model) log('BỎ QUA  Mô hình tham số qua Rollback: CAD3D đang ghim chưa có');
  // Vừa thêm dự án mà không có trang nào mở: Verify không được lấy danh sách cũ của ứng dụng.
  await expect(0, 'Verify');
  const newer = design(kho);
  const snapshot = state().previous.store;
  assert.deepEqual(design(snapshot), files, 'Bản sao lưu lúc nâng cấp không đúng từng byte');
  const wentBack = await timed('rollback', 0, 'Rollback', { who: null });
  assert.deepEqual([state().current.id, state().previous.id], [a.id, b.id]);
  await same('Sau khi quay lại', rows);
  assert.ok(!existsSync(join(kho, 'v1/cad/projects', `${later.project}.json`)), 'Bản cũ đang mở kho mà bản mới đã ghi');
  const listed = await store((s) => s.call('cad_list_projects'));
  for (const gone of [later, model]) assert.ok(!gone || !listed.projects.some((p) => p.project === gone.project), 'Bản cũ thấy dự án của bản mới');
  const aside = state().previous.store;
  assert.ok(wentBack.said.includes(aside));
  assert.deepEqual(design(aside), newer, 'Kho của bản mới không được giữ nguyên');
  for (const c of [desktop, claude]) assert.ok(c.mcpPart().includes(a.id) && !c.mcpPart().includes(b.id));
  step('Rollback: bản cũ mở đúng kho sao lưu từng byte; kho của bản mới được giữ riêng, có cả dự án làm sau', `${report.times.rollback} ms`);

  // 8. Đi tới lần nữa: việc làm sau nâng cấp trở lại.
  await timed('forward', 0, 'Rollback', { who: null });
  assert.equal(state().current.id, b.id);
  await same('Sau khi đi tới lần nữa');
  const again = await store((s) => s.call('cad_open', { project: later.project }));
  assert.deepEqual([again.version, again.contentHash], [later.version, later.contentHash]);
  if (model) {
    const back = await store((s) => s.call('cad_open', { project: model.project }));
    assert.deepEqual([back.version, back.contentHash, back.status], [model.version, model.contentHash, 'ready']);
  }
  await expect(0, 'Verify');
  untouched();
  sameMachine();
  step(`Rollback lần nữa: về bản mới với đúng kho của nó, dự án làm sau còn nguyên${model ? ', kể cả mô hình tham số' : ''}`, `${report.times.forward} ms`);

  // 9. Duyệt lại bằng bản mới: tệp dự án sang dạng mới, tệp dạng cũ được giữ nguyên từng byte trước khi ghi.
  // Kho vòng 10 đã có nguồn số; ở đó dạng mới là nguồn từng đoạn, và chỉ có từ lần khai đầu tiên.
  if (asksAgain || made.drawn) {
    const id = made.drawn ?? made.mover ?? made.model;
    const name = Object.keys(files).find((p) => p.endsWith(`/models/${id}.json`) && !p.includes('/backup/'));
    await (await browser.newPage()).goto(`http://127.0.0.1:${lock().port}/`);
    if (made.drawn) {
      const was = await store((s) => s.call('cad_open', { project: id }));
      if (OLD.places) {
        // Bảng nguồn mà chính bản cũ đọc ra, từng chỗ một, gồm cả những chỗ nó nói là chưa rõ.
        assert.deepEqual([made.givers['segments.net_doc.xy'], made.givers['segments.net_ngang.xy']], ['user', 'user']);
        assert.deepEqual(givers(was), made.givers, 'Nâng cấp làm đổi lời ai cho từng chỗ');
      }
      else assert.equal(was.targetSources, undefined, 'Kho cũ không ghi từng đoạn mà bản mới tự kể ra');
      await store(async (s) => { const p = await s.call('cad_propose', { project: id, version: was.version, set: {}, sources: { 'target.segments.net_doc.xy': { by: OLD.places ? 'agent' : 'user', evidence: 'điểm (-2; -3)' } }, label: 'khai một điểm' }); await s.call('cad_apply', { project: id, proposal: p.proposal, version: p.baseVersion }); });
      const told = givers(await store((s) => s.call('cad_open', { project: id })));
      assert.deepEqual([told['segments.net_doc.xy'], told['segments.net_ngang.xy']], OLD.places ? ['agent', 'user'] : ['user', 'unknown'], 'Đổi lời của một chỗ mà chỗ khác đổi theo');
    }
    await approveModel(id);
    const now2 = (await table([id]))[id];
    assert.deepEqual([now2.approval, now2.contentHash, now2.revisions], ['approved', rows[id].contentHash, rows[id].revisions]);
    const have = design(kho);
    assert.notEqual(have[name], files[name]);
    // Kho vòng 10 đã có sẵn bản sao của dạng cũ hơn nữa. Chỉ bản vừa sinh ra mới là bản của lần ghi này.
    const fresh = Object.keys(have).filter((p) => p.includes('/backup/models/') && p.includes(id) && !(p in files));
    // Bản sao có khi, và chỉ khi, tệp sang dạng mà bản cũ không đọc được nữa. Kho 10.1 đã ở dạng mới nhất.
    const formNow = formOf(join(kho, name));
    assert.deepEqual([formNow, formNow > formWas[name]], [made.drawn ? 3 : formNow, !OLD.places], `Dạng tệp ${formWas[name]} → ${formNow}`);
    report.form = { was: formWas[name], now: formNow };
    assert.equal(fresh.length, formNow > formWas[name] ? 1 : 0, `Dạng tệp ${formWas[name]} → ${formNow}, có ${fresh.length} bản sao mới`);
    const [keptAt] = fresh;
    if (!keptAt) {
      step(`Duyệt lại một dự án cũ: dạng tệp vẫn là ${formNow} nên không cần bản sao; mốc, mã nội dung và hồ sơ cũ còn nguyên`);
    } else {
      assert.equal(have[keptAt], files[name], 'Tệp dạng cũ không được giữ nguyên trước khi ghi dạng mới');
      log(`      đã duyệt lại; tệp dạng cũ nằm ở ${keptAt}`);
      // Phục hồi trên một bản chép: tệp cũ đặt về chỗ cũ là đúng tệp mà cặp cũ đã ghi. Chép từng tệp thiết kế:
      // tệp khóa của bàn làm việc đang mở thì Windows không cho đọc, và cpSync đệ quy không đáng tin với đường dẫn có dấu.
      const copy = join(out, 'phuc-hoi');
      for (const p of Object.keys(have)) { mkdirSync(dirname(join(copy, p)), { recursive: true }); copyFileSync(join(kho, p), join(copy, p)); }
      copyFileSync(join(copy, keptAt), join(copy, name));
      assert.equal(design(copy)[name], files[name]);
      // Sổ đề xuất đang chờ không phải thiết kế: chính lời đề xuất ở trên vừa ghi vào nó. Mọi tệp khác phải như cũ.
      const restored = design(copy);
      const changed = Object.entries(files).filter(([p, sha]) => restored[p] !== sha).map(([p]) => p);
      assert.deepEqual(changed, made.drawn ? ['v1/cad/proposals/models.json'] : [], 'Phục hồi: có tệp khác bản cũ');
      step('Duyệt lại một dự án cũ: tệp dạng cũ được giữ nguyên trong kho trước lần ghi đầu; chép về chỗ cũ trên một bản sao thì đủ từng byte', keptAt);
    }
  }
  await browser.close();
  copyFileSync(desktop.configFile, join(out, 'cau-hinh-desktop.json.txt'));
  finish();
} catch (error) {
  finish(error);
  await browser?.close(); // trình duyệt còn mở thì tiến trình không thoát, và lỗi chỉ hiện ra lúc hết giờ
}
