// SPDX-License-Identifier: MIT
// Đầu ra phụ thêm tay trên cùng trục, chạy qua đúng hai MCP của gói như một AI ngoài làm, và qua trang như một
// người làm. Điều phải đúng: đầu chính đạt mà KHÔNG chỗ nào nói cả máy đạt; đầu phụ được nêu tên là chưa chấm ở
// CAD3D, ở báo cáo tích hợp, ở câu trả lời MCP và ở trang, trước khi duyệt và trước khi chạy; tổng hợp lại đường
// chính không lặng lẽ xóa phần thêm tay. Lời duyệt do phép thử bấm trên trang CAD3D: mô phỏng thao tác của người.
//
//   node dau-phu.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { gone, log, manifest, newHome, openBrowser, openPage, out, report, root, sha256, start, stateOf, step, trial, until, untouched, watchConnections } from './harness.mjs';
import { approve, connect, one, save, shown } from './khach.mjs';
import * as duong from './noi-duong.mjs';

const TARGET = {
  schema: 'hsa.path-target/v1', title: 'Chữ L', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
  start: { angle: 0, at: [-2, 3, 2.5] },
  segments: [
    { id: 'ha', kind: 'lower', to: 40, at: [-2, 3, 0] }, { id: 'net-doc', kind: 'draw', to: 110, at: [-2, -3, 0] }, { id: 'net-ngang', kind: 'draw', to: 170, at: [2, -3, 0] },
    { id: 'nhac', kind: 'lift', to: 210, at: [2, -3, 2.5] }, { id: 've', kind: 'travel', to: 330, at: [-2, 3, 2.5] }, { id: 'nghi', kind: 'dwell', to: 360, at: [-2, 3, 2.5] },
  ],
  levels: { drawing: 0, clear: 2 }, tolerance: { xyMax: 0.1, xyRms: 0.05, zMax: 0.1, zDrawing: 0.05, xyLifting: 0.05, closing: 0.01 },
};
const SOURCES = { target: { by: 'agent', evidence: 'đề thử của Mạch Lab' } };
/** Cam tròn lệch tâm 4 mm trên cùng trục, con lăn, con trượt chạy theo X. Mỗi khớp khai tay, không ray đỡ. */
const phu = (x) => ({
  'parts.shaft.features.bar.to': 94.5,
  'parts.cam_phu': { title: 'Cam lệch tâm của đầu ra phụ', body: 'disc', features: { disc: { op: 'extrude', profile: 'disc', to: 6 } }, profiles: { disc: { loops: { edge: { circle: { center: [4, 0], diameter: 24 } }, bore: { circle: { center: [0, 0], diameter: 10 } } } } } },
  'parts.truot_phu': {
    title: 'Con trượt của đầu ra phụ', body: 'made', features: { bar: { op: 'extrude', profile: 'bar', from: 2, to: 8 }, pin: { op: 'extrude', profile: 'pin', from: -7, to: 3 }, made: { op: 'union', of: ['bar', 'pin'] } },
    profiles: { bar: { loops: { edge: { polygon: [[-4, -5], [60, -5], [60, 5], [-4, 5]] } } }, pin: { loops: { edge: { circle: { center: [0, 0], diameter: 4 } } } } },
  },
  'occurrences.cam_phu': { part: 'cam_phu', title: 'Cam phụ', place: [{ translate: [x, 0, 96] }] },
  'occurrences.roller_phu': { part: 'roller', title: 'Con lăn phụ', place: [{ translate: [x + 20, 0, 96] }] },
  'occurrences.truot_phu': { part: 'truot_phu', title: 'Con trượt phụ', place: [{ translate: [x + 20, 0, 103] }] },
  'motion.joints.key_phu': { title: 'Cam phụ gắn cứng trên trục', type: 'fixed', base: { on: 'shaft' }, moving: { on: 'cam_phu' } },
  'motion.joints.axle_phu': { title: 'Con lăn phụ trên chốt', type: 'fixed', base: { on: 'truot_phu' }, moving: { on: 'roller_phu' } },
  'motion.joints.guide_phu': { title: 'Con trượt phụ chạy theo X', type: 'prismatic', base: { on: 'khung', origin: [x, 0, 103], axis: [1, 0, 0], x: [0, 1, 0] }, moving: { on: 'truot_phu', axis: [1, 0, 0], x: [0, 1, 0] } },
  'motion.joints.push_phu': { title: 'Cam phụ đẩy con lăn', type: 'cam_roller', cam: { on: 'cam_phu', origin: [0, 0, 3] }, roller: { on: 'roller_phu', origin: [0, 0, 3] }, radius: { param: 'roller_r' }, maxPressureAngle: { param: 'pressure_max' }, kept: 'ideal_return' },
  'motion.contacts.key_phu': { title: 'Lỗ cam phụ ôm trục', between: ['cam_phu', 'shaft'], depth: 0.001, region: { on: 'cam_phu', radius: 5.5, from: -0.5, to: 6.5 } },
  'motion.contacts.axle_phu': { title: 'Lỗ con lăn phụ ôm chốt', between: ['roller_phu', 'truot_phu'], depth: 0.001, region: { on: 'roller_phu', radius: 2.5, from: -0.5, to: 6.5 } },
  'motion.probes.phu': { title: 'Đầu ra phụ', on: 'truot_phu', in: 'khung' },
});

/** Đếm lượt và số byte đi qua hai MCP. Chỉ đếm phần của đường làm thật, từ lúc tổng hợp tới báo cáo tích hợp. */
const cost = {};
const counted = async (server, tool, args) => {
  const a = await server.call(tool, args);
  const c = (cost[tool] ??= { calls: 0, sent: 0, got: 0 });
  c.calls += 1; c.sent += Buffer.byteLength(JSON.stringify(args)); c.got += Buffer.byteLength(JSON.stringify(a));
  return a;
};

await trial(async () => {
  await openBrowser();
  const home = newHome();
  const app = await start(home);
  await until('ứng dụng đọc kho', async () => { const { workshop } = await stateOf(app.port); return workshop.readAt && workshop; });
  const page = await openPage(app.port, '#/ban-dang-chay');
  const { servers } = (await stateOf(app.port)).connect;
  await connect(servers.cad);
  const lab = new Session('client-doc-lap', { ...servers.lab, cwd: out }, { log: join(out, 'mcp-lab.txt'), timeoutMs: 60000, name: 'client-doc-lap' });
  await lab.open();
  const { scopeOf } = await import(pathToFileURL(join(root, 'app/lab/apps/machlab/truc/pham-vi.js')));
  const now = (project) => one.call('cad_open', { project });

  // 1. Tổng hợp đường chính, rồi thêm đầu ra phụ bằng một đề xuất.
  const made = await counted(one, duong.TOOL.synthesize, { name: 'Chữ L và một đầu ra phụ', target: TARGET, sources: SOURCES });
  const { project } = made;
  let o = await now(project);
  assert.deepEqual(scopeOf(o.draft.model, TARGET).notJudged, [], 'Cơ cấu vừa tổng hợp chỉ có một đầu công tác');
  const x = o.draft.model.occurrences.shaft.place.find((p) => p.translate).translate[0];
  const p = await counted(one, 'cad_propose', { project, version: o.version, set: phu(x), label: 'thêm một đầu ra phụ trên cùng trục' });
  await counted(one, 'cad_apply', { project, proposal: p.proposal, version: p.baseVersion });
  o = await now(project);
  const own = scopeOf(o.draft.model, TARGET);
  assert.ok(own.notJudged.includes('truot_phu') && ['guide_phu', 'push_phu'].every((j) => own.unverifiedJoints.includes(j)), JSON.stringify(own));

  // 2. Đầu phụ đi đâu: so với công thức tay của cam tròn lệch tâm, ở nhiều góc. Không ai chấm nó, nhưng số phải đúng.
  const angles = Array.from({ length: 73 }, (_, k) => (k * 360) / 73);
  const solved = await counted(one, duong.TOOL.solve, { project, contentHash: o.contentHash, angles, limit: 100 });
  const off = solved.poses.map((s) => { const t = (s.angle * Math.PI) / 180; return Math.abs(s.probes.find((q) => q.id === 'phu').at[0] - (x + 4 * Math.cos(t) + Math.sqrt(256 - (4 * Math.sin(t)) ** 2))); });
  assert.ok(off.length === 73 && Math.max(...off) < 1e-6, `Đầu phụ lệch công thức ${Math.max(...off)} mm`);
  let scan = await counted(one, duong.TOOL.scan, { project, contentHash: o.contentHash, waitSeconds: 20 });
  while (['waiting', 'running'].includes(scan.scan.state)) scan = await counted(one, duong.TOOL.scan, { project, scan: scan.scan.id, waitSeconds: 20 });
  assert.equal(scan.conclusion.status, 'PASS', JSON.stringify(scan.conclusion));

  // 3. Trước khi duyệt, trang phải nói đầu phụ chưa chấm, và có chỗ bấm tới chi tiết.
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${project}`);
  await shown(page, o);
  const line = page.locator('#pm-outside-line');
  await line.waitFor({ timeout: 20000 });
  assert.match(await line.innerText(), /CHƯA CHẤM: .*Đầu ra phụ.*Duyệt không làm chúng đạt/s);
  await line.locator('button').click();
  assert.match(await page.locator('#pm-outside [data-part=truot_phu]').innerText(), /CHƯA CHẤM: Con trượt phụ \(đầu đo Đầu ra phụ\)/);
  await page.locator('#pm-outside').screenshot({ path: join(out, 'chua-cham-truoc-duyet.png') });
  await page.screenshot({ path: join(out, 'man-duyet.png'), fullPage: true });
  await approve(page, 'dau-phu');
  const { revision: { id: revision } = {} } = await save(project, 'có đầu ra phụ');
  o = await now(project);
  const at = o.revisions.at(-1);
  if (revision) assert.equal(at.id, revision);
  step('Thêm đầu ra phụ bằng tay: số khớp công thức tay, trang nói chưa chấm trước khi duyệt', { angles: off.length, worstMm: Math.max(...off), notJudged: own.notJudged });

  // 4. Ba lần gọi của bài trục: chạy, hỏi tư thế cả lưới một lần, báo cáo.
  const packed = await counted(one, 'cad_motion_export', { project, revision: at.id, contentHash: at.contentHash });
  const run = await counted(lab, 'lab_run_axis', { stepsPerTurn: 3200, speedDegPerS: 360, startDeg: 36, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] });
  assert.deepEqual([run.angles.others, run.physicallyMeasured], [[], false]);
  assert.match(run.before.join(), /gốc/);
  const { num, den, count } = run.angles.grid;
  const checked = await counted(one, duong.TOOL.check, { project, contentHash: at.contentHash, grid: { num, den, count } });
  assert.ok(checked.scope, 'CAD3D của gói không trả scope');
  assert.ok(checked.scope.notJudged.some((n) => n.part === 'truot_phu' && n.probes.includes('phu')), 'CAD3D không nêu đầu phụ là chưa chấm');
  assert.deepEqual(checked.scope.notJudged.map((n) => n.part).sort(), own.notJudged, 'Hai phần mềm nói khác nhau về phần chưa chấm');
  const mechanism = { contentHash: at.contentHash, revision: at.id, packageSha256: packed.artifact.sha256, targetSha256: packed.path.targetSha256, proofSha256: packed.path.proofSha256 };
  const ask = { run: run.run, mechanism, target: TARGET, proof: { status: checked.proof.status, xyMmPerDeg: checked.proof.fastest?.xyMmPerDeg ?? null }, scope: checked.scope };
  const told = await counted(lab, 'lab_report_axis_run', { ...ask, grid: checked.atGrid });
  writeFileSync(join(out, 'bao-cao-tich-hop.json'), `${JSON.stringify(told.integration, null, 1)}\n`);
  assert.deepEqual([told.overall, told.onPath, told.onTime, told.integrationProblem, told.programsFrom], ['PASS', 'PASS', 'PASS', null, 'build']);
  assert.deepEqual([told.integration.scope.machine, told.integration.scope.notJudged, told.integration.programs.cad3dCommit, told.integration.programs.labCommit], ['NOT_JUDGED', own.notJudged, manifest.cad3d.sha, manifest.labwired.sha]);
  assert.match(told.outside.says.join('\n'), /CHƯA CHẤM/);
  assert.ok(told.outside.notJudged.some((n) => n.part === 'truot_phu'));
  step('Đầu chính đạt qua hai MCP của gói; báo cáo ghi đầu phụ và cả máy là chưa chấm', { cost });
  report.cost = Object.fromEntries(Object.entries(cost));
  report.costTotal = Object.values(cost).reduce((a, c) => ({ calls: a.calls + c.calls, sent: a.sent + c.sent, got: a.got + c.got }), { calls: 0, sent: 0, got: 0 });
  log(`     ${report.costTotal.calls} lần gọi, gửi ${report.costTotal.sent} byte, nhận ${report.costTotal.got} byte`);

  // 5. Thiếu hay sai thì không thành đạt: thiếu tư thế, giấu đầu phụ, phạm vi của mô hình khác, mã phần mềm khác.
  const other = (c) => ({ ...ask, mechanism: { ...mechanism, contentHash: c }, scope: { ...checked.scope, contentHash: c } });
  const none = await lab.call('lab_report_axis_run', { ...other('e'.repeat(64)) });
  assert.deepEqual([none.overall, none.layers.geometry.state, none.onPath, none.integration === null || none.integration.overall !== 'PASS'], ['BLOCKED', 'BLOCKED', 'INCONCLUSIVE', true]);
  assert.match(await lab.refusal('lab_report_axis_run', { ...ask, grid: checked.atGrid, scope: { ...checked.scope, contentHash: 'e'.repeat(64) } }), /bad-scope/);
  assert.match(await lab.refusal('lab_report_axis_run', { ...ask, programs: { cad3dCommit: manifest.cad3d.sha, labCommit: manifest.labwired.sha, contractSha256: 'e'.repeat(64) } }), /programs-mismatch/);
  step('Thiếu tư thế thì BLOCKED; phạm vi của mô hình khác hay mã phần mềm khác thì bị từ chối');

  // 6. Trên trang trục: nói trước khi chạy, và nói lại cạnh kết quả.
  await page.goto(`http://127.0.0.1:${app.port}/#/truc/${project}`);
  await page.locator('#dr-run:enabled').waitFor({ timeout: 20000 });
  assert.match(await page.locator('#dr-outside-before [data-part=truot_phu]').innerText(), /CHƯA CHẤM/);
  assert.match(await page.locator('#dr-homing').innerText(), /gốc/);
  await page.fill('#dr-spt', '3200');
  await page.click('#dr-run');
  await page.locator('#dr-overall').waitFor({ timeout: 120000 });
  assert.match(await page.locator('#dr-outside').innerText(), /CHƯA CHẤM.*truot_phu/s);
  await page.screenshot({ path: join(out, 'truc-dau-phu.png'), fullPage: true });
  step('Trang trục nói phần chưa chấm trước khi chạy và cạnh kết quả');

  // 7. Đổi đường chính: không được lặng lẽ xóa phần thêm tay.
  const seen = await now(project);
  const longer = structuredClone(TARGET);
  longer.segments[1].at[1] = longer.segments[2].at[1] = longer.segments[3].at[1] = -3.4;
  let refused = null;
  try { await one.call(duong.TOOL.synthesize, { project, version: seen.version, target: longer, sources: SOURCES }); } catch (error) { if (!error.body) throw error; refused = JSON.parse(error.body); }
  assert.ok(refused, 'Tổng hợp lại đã nhận thay cả mô hình có phần thêm tay');
  const code = refused.code ?? refused.error?.code;
  assert.equal(code, 'would_lose_work', JSON.stringify(refused).slice(0, 800));
  const lost = JSON.stringify(refused);
  for (const name of ['cam_phu', 'truot_phu', 'roller_phu', 'guide_phu', 'push_phu']) assert.ok(lost.includes(name), `Lời từ chối không nêu ${name}`);
  const after = await now(project);
  assert.deepEqual([after.contentHash, after.version, after.revisions.length, Boolean(after.draft.model.parts.truot_phu)], [seen.contentHash, seen.version, 1, true]);
  step('Tổng hợp lại bị từ chối có nêu từng phần sẽ mất; bản nháp và mốc còn nguyên', { code, sha256: sha256(lost) });

  // 8. Ca khó thấy: con trượt phụ cưỡi trên con trượt của đầu chính, thêm một đầu đo trên chính con trượt đó. Tự tính từ
  // khớp thì tưởng cả hai có phần đưa đầu công tác đi; trang vẫn phải nêu tên chúng, nhờ danh sách của CAD3D.
  const slide = after.draft.model.occurrences.slide_x.place.find((s) => s.translate).translate;
  const guide = after.draft.model.motion.joints.guide_phu;
  const rides = { 'motion.joints.guide_phu': { ...guide, base: { ...guide.base, on: 'slide_x', origin: [x, 0, 103].map((v, k) => v - slide[k]) } }, 'motion.probes.khuyu': { title: 'Khuỷu trên con trượt chính', on: 'slide_x', in: 'khung' } };
  const q = await one.call('cad_propose', { project, version: after.version, set: rides, label: 'đầu ra phụ cưỡi trên con trượt chính' });
  await one.call('cad_apply', { project, proposal: q.proposal, version: q.baseVersion });
  const riding = await now(project);
  assert.ok(!scopeOf(riding.draft.model, TARGET).notJudged.includes('truot_phu'), 'Ca này phải là ca mà riêng sơ đồ khớp không thấy được');
  assert.ok(riding.scope.notJudged.some((n) => n.part === 'truot_phu'), 'CAD3D không nêu đầu phụ cưỡi trên con trượt chính');
  assert.deepEqual(riding.scope.otherProbes, [{ probe: 'khuyu', part: 'slide_x' }]);
  await page.goto(`http://127.0.0.1:${app.port}/#/tham-so/${project}`);
  await until('trang đọc bản mới', async () => { const w = (await stateOf(app.port)).workshop.projects.find((v) => v.id === project)?.wanted; return w?.scope?.watched?.length === 1 && w; });
  await page.locator('#pm-outside [data-probe=khuyu]').waitFor({ timeout: 20000 });
  assert.match(await page.locator('#pm-outside [data-part=truot_phu]').innerText(), /CHƯA CHẤM: Con trượt phụ/);
  assert.match(await page.locator('#pm-outside [data-probe=khuyu]').innerText(), /CHƯA CHẤM: đầu đo Khuỷu trên con trượt chính/);
  assert.equal(await page.getByText('CAD3D kể phạm vi không khớp mô hình').count(), 0);
  await page.locator('#pm-outside').screenshot({ path: join(out, 'cuoi-tren-con-truot-chinh.png') });
  step('Đầu phụ cưỡi trên con trượt chính và đầu đo trên con trượt đó vẫn được nêu là chưa chấm');

  await lab.close();
  await one.close();
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-dang-chay`);
  await page.click('#quit');
  await gone();
  watchConnections();
  await untouched({ connections: false });
}).finally(async () => { await one?.close().catch(() => {}); });
