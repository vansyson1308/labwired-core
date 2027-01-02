// SPDX-License-Identifier: MIT
// Kho thiết kế, bản vẽ, lệnh kết nối. Phần cần CAD3D thật nằm ở e2e/design.mjs.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fromNetstat, fromProcNet, fromTasklist } from '../at-work.mjs';
import { commands, lastWrites, mcpConfig, ps, readGet, sameServer, toml } from '../clients.mjs';
import { CONTRACT, NEEDED, SCHEMA, readApproval, readContract, readOrigins } from '../contract.mjs';
import { createHash } from 'node:crypto';
import { Connect } from '../connect.mjs';
import { Drawings, readPng, safeName } from '../drawings.mjs';
import { natives, onFolder, servers, workspace } from '../layout.mjs';
import { importCopy, oldStores } from '../old-data.mjs';
import { Problem } from '../problem.mjs';
import { FIGURES, Workshop } from '../workshop.mjs';

const dir = mkdtempSync(join(tmpdir(), 'kho của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));
const PNG = readFileSync(join(import.meta.dirname, '../package/Ban-ve-mau/HS-06.png'));
let count = 0;
const place = () => workspace({ HARDWARE_STUDIO_DATA: join(dir, `nhà ${count += 1}`) });

describe('ảnh bản vẽ', () => {
  test('nhận ảnh còn nguyên, từ chối ảnh cụt, ảnh hỏng và tệp khác', () => {
    assert.deepEqual(readPng(PNG), { width: 1440, height: 940 });
    const bent = Buffer.from(PNG);
    bent[5000] ^= 1;
    for (const bad of [PNG.subarray(0, PNG.length - 20), bent, Buffer.from('<svg/>'), Buffer.alloc(0)]) assert.throws(() => readPng(bad), Problem);
  });
  test('tên tệp dùng được trên Windows, không ra khỏi thư mục', () => {
    assert.equal(safeName('Tấm gá số 2.PNG'), 'Tấm gá số 2.png');
    for (const [from, want] of [['../../x.png', 'x.png'], ['C:\\a\\b.png', 'b.png'], ['con.png', 'ban-ve.png'], ['***.png', 'ban-ve.png'], ['a<b>.png', 'a-b-.png']]) assert.equal(safeName(from), want);
  });
  test('ảnh nằm một mình trong thư mục; liên kết ghi theo ID và còn sau khi mở lại', () => {
    const at = place();
    const d = new Drawings(at);
    const one = d.add('HS-06.png', PNG);
    assert.deepEqual(readdirSync(join(at.drawings, one.id)), ['HS-06.png']);
    assert.equal(d.add('tên khác.png', PNG), one, 'Chọn lại cùng ảnh đang chờ không đẻ thêm bản');
    d.link(one, 'p-123456', 'người dùng chọn');
    assert.notEqual(d.add('HS-06.png', PNG).id, one.id, 'Ảnh đã có dự án thì mở việc mới');
    const again = new Drawings(at);
    assert.equal(again.get(one.id).project, 'p-123456');
    writeFileSync(again.pathOf(one), 'khác');
    assert.equal(again.read(one), null);
  });
  test('danh sách không đọc được thì để riêng, không ghi đè', () => {
    const at = place();
    mkdirSync(at.root, { recursive: true });
    writeFileSync(at.links, '{hỏng');
    const d = new Drawings(at);
    assert.match(d.note, /Tệp cũ được giữ/);
    assert.equal(readFileSync(join(at.root, readdirSync(at.root).find((f) => f.includes('khong-doc-duoc'))), 'utf8'), '{hỏng');
  });
});

/** CAD3D giả, đủ để thử luật của ứng dụng: không dùng để nói gì về CAD3D. */
function shop({ fail, contract } = {}) {
  const spec = { plate: { width: 1 } };
  const project = { project: 'p-aaaaaa', kind: 'plate', name: 'Tấm', version: 1, contentHash: 'a'.repeat(64) };
  const calls = [];
  const studio = { fail, project, calls, async call(_, tool) {
    calls.push(tool);
    if (this.fail) throw new Problem('lost', 'Kho thiết kế không trả lời');
    if (tool === 'cad_capabilities') return { workbench: { url: 'http://127.0.0.1:9/' }, workspace: { id: 'kho-thu' }, exportsFolder: dir, ...(contract && { contract }) };
    if (tool === 'cad_list_projects') return { projects: [project] };
    if (tool === 'cad_open') return { ...project, savedAt: '', revisions: project.revisions ?? [], recentChanges: [], draft: { spec }, evaluation: { holes: [], headline: { lead: '' }, findings: [], expectedVolumeMm3: 1 } };
    if (tool === 'cad_save_revision') return { revision: 'R1' };
    throw new Error(tool);
  } };
  const w = new Workshop({ studio, place: place(), verifier: '' });
  return { w, studio, project };
}
const META = { place: 'kho-thu', run: 'lan-1' };
const answer = (value) => ({ ok: true, status: 200, json: async () => value });
const sampleSaid = (t, sample, meta = META) => t.mock.method(globalThis, 'fetch', async (url) => answer(url.endsWith('/api/meta') ? meta : { project: { sample } }));

describe('kho thiết kế', () => {
  test('đọc hỏng thì nói là hỏng, không đưa danh sách cũ ra như mới', async (t) => {
    sampleSaid(t, false);
    const { w, studio } = shop();
    await w.refresh();
    assert.deepEqual([w.state.trouble, w.state.projects.length], ['', 1]);
    studio.fail = true;
    await w.refresh();
    assert.match(w.state.trouble, /không trả lời/);
    studio.fail = false;
    await w.refresh();
    assert.equal(w.state.trouble, '');
  });
  test('chủ kho bị tắt rồi mở lại: lệnh từ trang cũ bị chặn, đọc lại rồi mới ghi được', async (t) => {
    const meta = { ...META };
    sampleSaid(t, false, meta);
    const { w } = shop();
    await w.refresh();
    const { line } = w.state;
    await w.hold(line);
    meta.run = 'lan-2';
    await assert.rejects(w.hold(line), { code: 'restarted' });
    assert.notEqual(w.state.line, line);
    await w.hold(w.state.line);
  });
  test('cổng cũ nay thuộc kho khác: không nhận số của kho đó, không ghi', async (t) => {
    const meta = { ...META };
    sampleSaid(t, false, meta);
    const { w } = shop();
    await w.refresh();
    const { line, projects, readAt } = w.state;
    for (const place of ['kho-khac', undefined]) {
      meta.place = place;
      await assert.rejects(w.hold(line), { code: 'lost' });
      assert.match(w.state.trouble, /kho khác/);
      assert.deepEqual([w.state.projects, w.state.readAt], [projects, readAt], 'Vẫn là lần đọc trước, có ghi giờ');
    }
    meta.place = 'kho-thu';
    await w.hold(line);
    assert.equal(w.state.trouble, '');
  });
  const full = { schema: SCHEMA, version: CONTRACT, ...Object.fromEntries(Object.keys(NEEDED).map((k) => [k, true])) };
  const save = (w, contentHash) => w.saveRevision({ project: 'p-aaaaaa', contentHash, name: 'R' });
  test('chỉ lưu mốc khi CAD3D nói đúng nội dung này đã duyệt; duyệt không đổi phiên bản vẫn thấy', async (t) => {
    sampleSaid(t, false);
    const { w, project, studio } = shop({ contract: full });
    const now = project.contentHash;
    const approved = { state: 'approved', contentHash: now, approvedAt: '2026-12-25T00:00:00Z' };
    for (const [approval, code] of [[undefined, 'approval_required'], [{ state: 'pending' }, 'approval_required'], [{ state: 'legacy' }, 'approval_required'], [{ state: 'stale', contentHash: now }, 'stale_approval'], [{ state: 'approved' }, 'stale_approval'], [{ ...approved, contentHash: 'b'.repeat(64) }, 'stale_approval'], [{ state: true, contentHash: now }, 'approval_required'], [{ approved: true }, 'approval_required']]) {
      project.approval = approval;
      await assert.rejects(save(w, now), { code }, JSON.stringify(approval));
    }
    assert.ok(!studio.calls.includes('cad_save_revision'));
    project.approval = approved;
    await assert.rejects(save(w, 'c'.repeat(64)), { code: 'conflict' });
    assert.deepEqual(await save(w, now), { revision: 'R1' });
    assert.equal(w.approve, undefined, 'Ứng dụng không có đường tự duyệt');
  });
  test('duyệt của R1 không dùng được cho R2; mốc cũ không có dữ liệu thì không tự thành đã duyệt', async (t) => {
    sampleSaid(t, false);
    const { w, project } = shop({ contract: full });
    const [one, two] = ['1', '2'].map((c) => c.repeat(64));
    project.revisions = [{ id: 'R1', contentHash: one, approval: { state: 'approved' } }, { id: 'R2', contentHash: two, approval: { state: 'stale' } }, { id: 'R3', contentHash: two }, { id: 'R4', contentHash: two, approval: { state: 'legacy' } }];
    project.approval = { state: 'approved', contentHash: project.contentHash };
    for (const [revision, code] of [['R2', 'stale_approval'], ['R3', 'approval_required'], ['R4', 'approval_required']]) {
      await assert.rejects(w.export({ project: 'p-aaaaaa', revision }), { code });
      await assert.rejects(w.packageOf('p-aaaaaa', revision), { code });
    }
    await assert.rejects(w.export({ project: 'p-aaaaaa', revision: 'R1' }), /cad_export_verified/, 'R1 phải đi tới CAD3D');
  });
  test('CAD3D thiếu khả năng: vẫn đọc, không lưu, không xuất, nói thiếu gì', async (t) => {
    sampleSaid(t, false);
    const { w, project } = shop({ contract: { ...full, approvalInWorkbench: false } });
    project.approval = { state: 'approved', contentHash: project.contentHash };
    await assert.rejects(save(w, project.contentHash), { code: 'outdated', message: /duyệt trên trang CAD3D/ });
    assert.equal(w.state.projects.length, 1);
    assert.deepEqual(w.state.contract.say, ['duyệt trên trang CAD3D']);
  });
  test('đọc hợp đồng: thiếu hay lạ là chưa rõ, không suy từ con số', () => {
    assert.deepEqual(readContract({}), { ok: false, version: null, missing: Object.keys(NEEDED), imports: [] });
    assert.ok(readContract({ contract: { ...full, version: CONTRACT + 1, moi: 1 } }).ok, 'Bản sau và trường lạ vẫn dùng được');
    for (const wrong of [{ schema: 'khac/v1' }, { version: 0 }, { version: '1' }, { fieldOrigins: 'true' }]) assert.equal(readContract({ contract: { ...full, ...wrong } }).ok, false, JSON.stringify(wrong));
    assert.deepEqual(readOrigins({ fieldOrigins: { a: 'defaulted', b: 'chắc' } }, ['a', 'b', 'constructor']), { a: 'defaulted', b: 'unknown', constructor: 'unknown' });
    const base = 'http://127.0.0.1:9/';
    const seen = (approval, source) => readApproval({ contentHash: 'x', approval: { state: 'approved', contentHash: 'x', ...approval }, source }, base).draft;
    assert.equal(seen({}, { kind: 'drawing', sha256: 'tên-tệp.png' }).source, null);
    assert.equal(seen({ page: `${base}approve.html#project=p-a` }).page, `${base}approve.html#project=p-a`);
    assert.equal(seen({ page: 'https://noi-khac.example/approve.html' }).page, null);
  });
  test('dự án có mã bản vẽ trong tên thì tự gắn; dự án mẫu thì không', async (t) => {
    for (const sample of [false, true]) {
      sampleSaid(t, sample);
      const { w, project } = shop();
      const d = w.addDrawing('a.png', PNG);
      project.name = `Khách ${d.id}`;
      await w.refresh();
      assert.equal(w.drawings.get(d.id).project, sample ? null : 'p-aaaaaa');
    }
  });
  test('ảnh gốc được đưa cho CAD3D một lần, không ghi đè nguồn khác, bị từ chối thì nói ra', async (t) => {
    const { w, project } = shop({ contract: full });
    const sent = [];
    let answer = 200;
    t.mock.method(globalThis, 'fetch', async (url, { method, body, headers } = {}) => {
      if (method !== 'PUT') return { ok: true, json: async () => (url.endsWith('/api/meta') ? META : { project: { sample: false } }) };
      const said = JSON.parse(body);
      sent.push([url, headers.origin, said.version, said.none ?? false]);
      assert.equal(headers['x-run'], 'lan-1');
      if (answer !== 200) return { ok: false, status: answer, json: async () => ({ error: { code: 'badImage', message: 'Ảnh hỏng' } }) };
      project.version += 1;
      project.source = said.none ? { kind: 'none' } : { kind: 'drawing', sha256: createHash('sha256').update(Buffer.from(said.image, 'base64')).digest('hex') };
      return { ok: true, json: async () => ({}) };
    });
    const d = w.addDrawing('a.png', PNG);
    Object.assign(project, { name: `Khách ${d.id}`, source: { kind: 'none' } });
    answer = 422;
    await w.refresh();
    await w.refresh();
    assert.deepEqual([sent.length, w.state.projects[0].sourceTrouble], [1, 'Ảnh hỏng'], 'Không gửi lại mãi');
    answer = 200;
    await w.link({ drawing: d.id, project: 'p-aaaaaa' });
    await w.refresh();
    assert.deepEqual(sent.slice(1), [['http://127.0.0.1:9/api/projects/p-aaaaaa/source', 'http://127.0.0.1:9', 1, false]]);
    assert.equal(w.state.projects[0].source.sha256, d.sha256);
    project.source = { kind: 'manual', id: 'manual-1' };
    await w.refresh();
    assert.equal(sent.length, 2, 'Người dùng đã chọn nguồn khác ở trang CAD3D');
    project.source = { kind: 'drawing', sha256: d.sha256 };
    await w.refresh();
    await w.link({ drawing: d.id, project: null });
    assert.deepEqual([sent.at(-1)[3], w.drawings.get(d.id).project, project.source.kind], [true, null, 'none']);
  });
  test('nhập tay thiếu số thì gọi tên số thiếu, không gọi CAD3D', async () => {
    const { w } = shop();
    const set = Object.fromEntries(Object.keys(FIGURES).map((k) => [k, 1]));
    await assert.rejects(w.create({ name: 'x', set: { ...set, 'plate.thickness': null } }), /Chưa có số: Tấm, dày\./);
  });
});

test('chọn một cách làm: nhớ qua lần mở sau, chỉ kiểm client đã chọn', async () => {
  const { w } = shop();
  const make = () => Object.assign(new Connect({ workshop: w, servers: { cad: { command: 'c', args: [] }, lab: { command: 'l', args: [] } }, home: dir, program: '' }), { selfTest: async () => {} });
  mkdirSync(w.place.root, { recursive: true });
  const c = make();
  assert.equal(c.state.way, null);
  await assert.rejects(c.ready(), Problem);
  assert.throws(() => c.choose({ way: 'gemini' }), Problem);
  for (const [way, want] of [['codex', ['codex']], ['claude', ['claude']], ['desktop', ['desktop']], ['tay', []]]) {
    c.choose({ way });
    const again = make();
    const asked = [];
    again.check = async ({ client }) => { asked.push(client); };
    await again.ready();
    assert.deepEqual([again.state.way, asked], [way, want]);
  }
});

describe('lệnh kết nối', () => {
  const s = { cad: { command: "C:\\Phòng Ân's 8\\app\\cad3d-mcp.exe", args: ['--data-dir', 'C:\\Users\\Bé Ân\\cad'] }, lab: { command: 'C:\\n\\node.exe', args: ['C:\\n\\server.mjs'] } };
  test('launcher và client dùng cùng một lệnh, cùng một kho', () => {
    const env = { HARDWARE_STUDIO_DATA: dir };
    const store = ['--data-dir', workspace(env).cad];
    assert.deepEqual(natives({ cad: '/x/cad3d-mcp', env }).cad, { command: '/x/cad3d-mcp', args: store });
    const given = servers({ cad: '/x/cad3d-mcp', env });
    assert.equal(given.cad.command, process.execPath);
    assert.match(given.cad.args[0], /relay\.mjs$/);
    assert.deepEqual(given.cad.args.slice(1), ['cad', ...store, '--cad', '/x/cad3d-mcp']);
    assert.deepEqual(given.lab, { command: process.execPath, args: [given.cad.args[0], 'lab'] });
    assert.deepEqual(onFolder(given.cad, '/kho khac').args.slice(1, 4), ['cad', '--data-dir', '/kho khac']);
  });
  test('PowerShell: nháy đơn và nháy cong được nhân đôi, dấu -- nằm trong nháy', () => {
    assert.equal(ps("a'b\u2019c"), "'a''b\u2019\u2019c'");
    const { claude, codex } = commands(s, { windows: true, mcpFile: 'C:\\m.json' });
    assert.equal(claude.add.split('\n')[0], "claude mcp add --scope user hardware-studio-cad '--' 'C:\\Phòng Ân''s 8\\app\\cad3d-mcp.exe' '--data-dir' 'C:\\Users\\Bé Ân\\cad'");
    assert.match(codex.add, /^codex mcp add hardware-studio-cad '--' /);
    assert.equal(toml('C:\\a b'), "'C:\\a b'");
    assert.equal(toml("C:\\Ân's"), '"C:\\\\Ân\'s"');
    assert.equal(JSON.parse(mcpConfig(s)).mcpServers['hardware-studio-cad'].command, s.cad.command);
  });
  test('đọc câu trả lời của client, không lấy biến môi trường', () => {
    const claude = readGet('claude', 'hardware-studio-lab:\n  Scope: User\n  Status: ✓ Connected\n  Type: stdio\n  Command: C:\\n\\node.exe\n  Args: C:\\n\\server.mjs\n  Environment:\n    KEY=bi-mat\n');
    assert.ok(sameServer(claude, s.lab, true));
    assert.doesNotMatch(JSON.stringify(claude), /bi-mat/);
    const codex = (o) => readGet('codex', JSON.stringify({ enabled: true, transport: { type: 'stdio', ...s.cad, env: { KEY: 'bi-mat' } }, ...o }));
    assert.ok(sameServer(codex(), s.cad, true));
    assert.ok(!sameServer(codex({ enabled: false }), s.cad, true));
    assert.doesNotMatch(JSON.stringify(codex()), /bi-mat/);
    assert.ok(!sameServer({ ...claude, command: 'D:\\n\\node.exe' }, s.lab, true));
  });
  test('cuộc gọi từ client chỉ tính theo tên client tự khai trong kho', () => {
    const at = (by, time) => ({ by, at: time, what: 'Lưu' });
    const seen = lastWrites([{ id: 'p-1', name: 'x', changes: [at('mcp:hardware-studio', '3'), at('mcp:claude-ai', '5'), at('mcp:claude-code', '1'), at('mcp:claude-code', '2'), at('browser', '4')] }]);
    assert.deepEqual([seen.claude.at, seen.desktop.at, seen.codex], ['2', '5', undefined]);
  });
});

test('còn ai đang dùng kho', () => {
  assert.deepEqual(fromTasklist('"cad3d-mcp.exe","812","Console","1","9,000 K"\r\n"node.exe","9","Console","1","1 K"\r\n'), [812]);
  assert.deepEqual(fromTasklist('INFO: No tasks are running which match the specified criteria.\r\n'), []);
  const row = (there, pid) => `  TCP    127.0.0.1:50001    ${there}    HERGESTELLT     ${pid}\r\n`;
  assert.ok(fromNetstat(row('127.0.0.1:7413', 77), [7413], [5]));
  assert.ok(!fromNetstat(row('127.0.0.1:7413', 5), [7413], [5]), 'Chính ứng dụng');
  assert.ok(!fromNetstat(row('127.0.0.1:7413', 0), [7413], [5]), 'Kết nối đã đóng');
  assert.ok(!fromNetstat(row('127.0.0.1:9999', 77), [7413], [5]));
  assert.ok(fromProcNet('đầu\n 0: 0100007F:1CF5 0100007F:C351 01 0\n', [7413]));
  assert.ok(!fromProcNet('đầu\n 0: 0100007F:1CF5 00000000:0000 0A 0\n', [7413]));
});

test('kho cũ: chỉ kể dự án không phải mẫu, không đụng tới tệp; vỏ đèn và chữ số chờ CAD3D có chỗ nhập', async (t) => {
  const env = { HARDWARE_STUDIO_DATA: join(dir, 'cũ'), LOCALAPPDATA: join(dir, 'app'), XDG_DATA_HOME: join(dir, 'app'), HOME: dir };
  const folder = join(env.HARDWARE_STUDIO_DATA, 'phien-20260101000000000', 'cad');
  mkdirSync(join(folder, 'projects'), { recursive: true });
  mkdirSync(join(folder, 'digits'));
  const put = (id, project) => writeFileSync(join(folder, 'projects', `${id}.json`), JSON.stringify({ project }));
  put('p-aaaaaa', { name: 'Của tôi', revisions: [1, 2] });
  put('p-bbbbbb', { name: 'Mẫu', revisions: [], sample: true });
  const digit = JSON.stringify({ project: { name: 'Số cửa', revisions: [] } });
  writeFileSync(join(folder, 'digits', 'm-cccccc.json'), digit);
  writeFileSync(join(folder, 'digits', 'm-dddddd.json'), '{hỏng');
  const [store, ...rest] = oldStores(join(dir, 'x'), env);
  assert.deepEqual([rest, store.items], [[], [{ id: 'p-aaaaaa', kind: 'plate', name: 'Của tôi', revisions: 2 }, { id: 'm-cccccc', kind: 'digit', name: 'Số cửa', revisions: 0 }]]);
  const posted = [];
  const said = { ok: true, status: 200, value: { id: 'm-eeeeee' } };
  t.mock.method(globalThis, 'fetch', async (url, { body }) => { posted.push([url, body]); return { ok: said.ok, status: said.status, json: async () => said.value }; });
  const copy = (imports, project = 'm-cccccc') => importCopy({ store, project, url: 'http://127.0.0.1:9/', cad: '', home: dir, imports });
  await assert.rejects(copy([]), { code: 'outdated' });
  await assert.rejects(copy(['digit'], 'm-ffffff'), { code: 'input' }, 'ID không thuộc kho này');
  assert.equal(posted.length, 0);
  assert.deepEqual([await copy(['digit']), posted], [{ project: 'm-eeeeee' }, [['http://127.0.0.1:9/api/digits/import', digit]]]);
  Object.assign(said, { ok: false, status: 409, value: { error: { code: 'conflict', message: 'Trùng' } } });
  await assert.rejects(copy(['digit']), { code: 'conflict' });
  // Hợp đồng khai là nhập được mà CAD3D không có địa chỉ đó: lỗi của bản đi kèm, không phải của tệp.
  Object.assign(said, { ok: false, status: 404, value: { error: { code: 'notFound', message: 'Không có địa chỉ này.' } } });
  await assert.rejects(copy(['digit']), { code: 'outdated' });
  assert.equal(readFileSync(join(folder, 'digits', 'm-cccccc.json'), 'utf8'), digit);
});
