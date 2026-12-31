// SPDX-License-Identifier: MIT
// Kho thiết kế, bản vẽ, lệnh kết nối. Phần cần CAD3D thật nằm ở e2e/design.mjs.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fromNetstat, fromProcNet, fromTasklist } from '../at-work.mjs';
import { commands, lastWrites, mcpConfig, ps, readGet, sameServer, toml } from '../clients.mjs';
import { Drawings, readPng, safeName } from '../drawings.mjs';
import { servers, workspace } from '../layout.mjs';
import { oldStores } from '../old-data.mjs';
import { Problem } from '../problem.mjs';
import { FIGURES, FILLED, Workshop } from '../workshop.mjs';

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
function shop({ fail } = {}) {
  const spec = { plate: { width: 1 } };
  const project = { project: 'p-aaaaaa', kind: 'plate', name: 'Tấm', version: 1, contentHash: 'a'.repeat(64) };
  const studio = { fail, project, async call(_, tool) {
    if (this.fail) throw new Problem('lost', 'Kho thiết kế không trả lời');
    if (tool === 'cad_capabilities') return { workbench: { url: 'http://127.0.0.1:9/' }, exportsFolder: dir };
    if (tool === 'cad_list_projects') return { projects: [project] };
    if (tool === 'cad_open') return { ...project, savedAt: '', revisions: [], recentChanges: [], draft: { spec }, evaluation: { holes: [], headline: { lead: '' }, findings: [], expectedVolumeMm3: 1 } };
    throw new Error(tool);
  } };
  const w = new Workshop({ studio, place: place(), verifier: '' });
  return { w, studio, project };
}
const sampleSaid = (t, sample) => t.mock.method(globalThis, 'fetch', async () => ({ json: async () => ({ project: { sample } }) }));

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
  test('duyệt gắn với đúng mã nội dung; số đổi rồi thì không duyệt, không lưu mốc', async (t) => {
    sampleSaid(t, false);
    const { w, project } = shop();
    await w.refresh();
    const d = w.addDrawing('a.png', PNG);
    w.link({ drawing: d.id, project: 'p-aaaaaa' });
    const seen = project.contentHash;
    Object.assign(project, { version: 2, contentHash: 'b'.repeat(64) });
    await assert.rejects(w.approve({ drawing: d.id, project: 'p-aaaaaa', contentHash: seen }), { code: 'conflict' });
    await assert.rejects(w.saveRevision({ project: 'p-aaaaaa', contentHash: seen, name: 'R' }), { code: 'conflict' });
    await w.approve({ drawing: d.id, project: 'p-aaaaaa', contentHash: project.contentHash });
    assert.equal(w.drawings.get(d.id).approved.contentHash, project.contentHash);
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
  test('nhập tay thiếu số thì gọi tên số thiếu, không gọi CAD3D', async () => {
    const { w } = shop();
    const set = Object.fromEntries(Object.keys(FIGURES).map((k) => [k, 1]));
    await assert.rejects(w.create({ name: 'x', set: { ...set, 'plate.thickness': null } }), /Chưa có số: Tấm, dày\./);
    assert.deepEqual(Object.keys(FILLED), Object.keys(FIGURES));
  });
});

describe('lệnh kết nối', () => {
  const s = { cad: { command: "C:\\Phòng Ân's 8\\app\\cad3d-mcp.exe", args: ['--data-dir', 'C:\\Users\\Bé Ân\\cad'] }, lab: { command: 'C:\\n\\node.exe', args: ['C:\\n\\server.mjs'] } };
  test('launcher và client dùng cùng một lệnh, cùng một kho', () => {
    const env = { HARDWARE_STUDIO_DATA: dir };
    assert.deepEqual(servers({ cad: '/x/cad3d-mcp', env }).cad.args, ['--data-dir', workspace(env).cad]);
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
    const seen = lastWrites([{ id: 'p-1', name: 'x', changes: [at('mcp:hardware-studio', '3'), at('mcp:claude-code', '1'), at('mcp:claude-code', '2'), at('browser', '4')] }]);
    assert.deepEqual([seen.claude.at, seen.codex], ['2', undefined]);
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

test('kho cũ: chỉ kể dự án tấm không phải mẫu, không đụng tới tệp', () => {
  const env = { HARDWARE_STUDIO_DATA: join(dir, 'cũ'), LOCALAPPDATA: join(dir, 'app'), XDG_DATA_HOME: join(dir, 'app'), HOME: dir };
  const folder = join(env.HARDWARE_STUDIO_DATA, 'phien-20260101000000000', 'cad');
  mkdirSync(join(folder, 'projects'), { recursive: true });
  mkdirSync(join(folder, 'digits'));
  const put = (id, project) => writeFileSync(join(folder, 'projects', `${id}.json`), JSON.stringify({ project }));
  put('p-aaaaaa', { name: 'Của tôi', revisions: [1, 2] });
  put('p-bbbbbb', { name: 'Mẫu', revisions: [], sample: true });
  writeFileSync(join(folder, 'digits', 'm-cccccc.json'), '{}');
  const [store, ...rest] = oldStores(join(dir, 'x'), env);
  assert.deepEqual([rest, store.plates, store.others], [[], [{ id: 'p-aaaaaa', name: 'Của tôi', revisions: 2 }], 1]);
  assert.ok(existsSync(folder));
});
