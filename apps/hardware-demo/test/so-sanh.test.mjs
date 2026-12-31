// SPDX-License-Identifier: MIT
// Bộ đo hai client. Mọi lượt trong tệp này là dữ liệu tổng hợp có nhãn synthetic, không phải
// kết quả của Claude Code hay Codex.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { promisify } from 'node:util';
import { grade } from '../package/thu-ai/so-sanh/cham.mjs';
import { FIGURES, circlesOfDxf, covered, expected, median, plan, readJson, readLines, sameHoles, sha256 } from '../package/thu-ai/so-sanh/chung.mjs';
import { collect, csv, html, summarise } from '../package/thu-ai/so-sanh/tong-hop.mjs';

const TOOLS = resolve(import.meta.dirname, '../package/thu-ai/so-sanh');
const REPO = resolve(import.meta.dirname, '../../..');
const temp = mkdtempSync(join(tmpdir(), 'so-sanh-'));
after(() => rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
const keys = readJson(join(TOOLS, 'dap-an.json'));
const run = promisify(execFile);

test('đồng hồ và thống kê: lời gọi song song không cộng dồn', () => {
  assert.equal(covered([[0, 10], [2, 5], [8, 14], [20, 21]]), 15);
  assert.equal(covered([]), 0);
  assert.equal(median([9, 1, 5]), 5);
  assert.equal(median([4, 1, 9, 2]), 3);
  assert.deepEqual(plan(2, ['HS-06']).map((r) => r.client), ['claude', 'codex', 'codex', 'claude']);
});

test('đáp án khớp ảnh trong repo và khớp tính tay', () => {
  for (const [name, file] of [['HS-06', '../Ban-ve-mau/HS-06.png'], ['HS-07', '../thu-ai/HS-07.png'], ['HS-08', 'so-sanh/HS-08.png']]) assert.equal(sha256(readFileSync(resolve(TOOLS, '..', file))), keys[name].sha256, name);
  const six = expected(keys['HS-06'].so);
  assert.ok(Math.abs(six.volume - 74619.823) < 0.001);
  assert.deepEqual(six.holes.find((h) => h.id === 'B.SW'), { id: 'B.SW', x: -27, y: -15, d: 4 });
  assert.ok(Math.abs(expected(keys['HS-07'].so).volume - 47414.878) < 0.001);
  assert.deepEqual(circlesOfDxf('0\nLINE\n10\n1\n0\nCIRCLE\n8\nHOLES\n10\n37\n20\n-15\n40\n2\n0\nEOF\n'), [{ x: 37, y: -15, d: 4 }]);
  assert.ok(!sameHoles(six.holes.map((h) => ({ ...h, x: h.x + 0.01 })), six.holes));
});

test('cầu đo chuyển nguyên từng byte, và nhật ký chỉ có phần được phép', async () => {
  const server = join(temp, 'gia.mjs');
  writeFileSync(server, `let s='';process.stdin.on('data',d=>{s+=d;for(let i;(i=s.indexOf('\\n'))>=0;s=s.slice(i+1)){const m=JSON.parse(s.slice(0,i));
    if(m.id===undefined)continue;const bad=m.params?.name==='cad_save_revision';
    const body=bad?{error:{code:'approval_required',message:'BI-MAT'}}:{project:'p-0123456789ab',contentHash:'a'.repeat(64),artifact:{file:'C:\\\\BI-MAT',sha256:'b'.repeat(64)},name:'BI-MAT',evaluation:{findings:[{code:'G_HOLES_CROSS',holes:['A.NE','B.NE'],message:'BI-MAT'}]}};
    setTimeout(()=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{isError:bad||undefined,content:[{type:'text',text:JSON.stringify(body)},{type:'image',data:'BI-MAT'}]}})+'\\n'),m.params?.name==='cad_open'?120:0)}});process.stdin.on('end',()=>setTimeout(()=>process.exit(0),200));`);
  const file = join(temp, 'luot.json');
  writeFileSync(file, JSON.stringify({ servers: { cad: { command: process.execPath, args: [server] } } }));
  const child = spawn(process.execPath, [join(TOOLS, 'do-tre.mjs'), file, 'cad'], { stdio: ['pipe', 'pipe', 'inherit'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  const call = (id, name, args) => `${JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args, _meta: { 'io.modelcontextprotocol/clientInfo': { name: 'claude-code', version: '9.9.9' } } } })}\n`;
  // Cắt giữa một ký tự nhiều byte để thử ghép dòng.
  const bytes = Buffer.from(call(1, 'cad_create_plate', { name: 'BI-MAT đèn ộ', set: { 'plate.width': 140, 'rules.source': 'BI-MAT' } }) + call(2, 'cad_open', { project: 'p-0123456789ab' }) + call(3, 'cad_save_revision', { project: 'p-0123456789ab', name: 'BI-MAT' }));
  const cut = bytes.indexOf(Buffer.from('ộ')) + 1;
  child.stdin.write(bytes.subarray(0, cut));
  await new Promise((done) => { setTimeout(done, 30); });
  child.stdin.end(bytes.subarray(cut));
  const code = await new Promise((done) => { child.on('close', done); });
  assert.equal(code, 0);
  assert.deepEqual(out.trim().split('\n').map((l) => JSON.parse(l).id).sort(), [1, 2, 3]);
  assert.match(out, /BI-MAT/);
  const text = readFileSync(join(temp, 'nhat-ky.jsonl'), 'utf8');
  assert.doesNotMatch(text, /BI-MAT|đèn/);
  const log = readLines(join(temp, 'nhat-ky.jsonl'));
  assert.deepEqual(log.filter((r) => r.mo).map((r) => r.client), [{ name: 'claude-code', version: '9.9.9' }]);
  const of = (tool) => log.find((r) => r.tool === tool);
  assert.deepEqual(of('cad_create_plate').hoi, { set: { 'plate.width': 140 } });
  assert.deepEqual(of('cad_create_plate').dap.crossed, [['A.NE', 'B.NE']]);
  assert.equal(of('cad_create_plate').dap.sha256, 'b'.repeat(64));
  assert.deepEqual([of('cad_save_revision').ok, of('cad_save_revision').ma], [false, 'approval_required']);
  const slow = of('cad_open').het - of('cad_open').bat;
  assert.ok(slow > 100 && slow < 5000, `${slow}`);
});

test('chuẩn bị lượt: kho riêng, thư mục của AI chỉ có một ảnh, không nằm trong kho thật', async () => {
  const env = { ...process.env, HARDWARE_STUDIO_DATA: join(temp, 'that') };
  const args = (client, out) => [join(TOOLS, 'chuan-bi.mjs'), '--client', client, '--anh', 'HS-07', '--app', REPO, '--cad', process.execPath, '--out', out];
  await assert.rejects(run(process.execPath, args('claude', join(temp, 'that', 'trong')), { env }), /ngoài kho thật/);
  for (const client of ['claude', 'codex']) {
    const out = join(temp, `Phòng Ân's ${client}`);
    const { stdout } = await run(process.execPath, args(client, out), { env });
    const [id] = readdirSync(out);
    assert.deepEqual(readdirSync(join(out, id, 'cho-ai')), ['HS-07.png']);
    const about = readJson(join(out, id, 'luot.json'));
    assert.ok(about.servers.cad.args[about.servers.cad.args.indexOf('--data-dir') + 1].startsWith(join(out, id, 'kho')));
    assert.doesNotMatch(stdout, /mcp add|danger/);
    // PowerShell 5.1 làm rơi nháy kép khi gọi claude.ps1 hay codex.ps1.
    assert.doesNotMatch(stdout.split('\n').find((l) => l.trim().startsWith(`${client} `)), /"/);
    assert.match(stdout, client === 'claude' ? /--restricted --strict-mcp-config --mcp-config .* --tools Read / : /--disable shell_tool .*-s read-only/);
  }
  assert.ok(!existsSync(join(temp, 'that')));
});

// ------------------------------------------------- một lượt tổng hợp, chỉnh được từng chỗ

const sha = (c) => c.repeat(64);
function made(change = {}, anh = 'HS-06') {
  const key = keys[anh];
  const T = 1_800_000_000_000;
  const p = { project: 'p-0123456789ab' };
  const call = (s, tool, hoi, dap, ms = 200, extra = {}) => ({ may: tool.startsWith('lab') ? 'lab' : 'cad', phien: 'x', bat: T + s * 1000, het: T + s * 1000 + ms, tool, hoi, ok: true, dap, ...extra });
  const r2 = { ...key.so, ...key.r2 };
  const revision = (so, hash, zip, at) => ({ contentHash: hash, ...expected(so), figures: {}, approval: { status: 'approved', at: new Date(T + at * 1000).toISOString(), source: { kind: 'drawing', sha256: key.sha256 } }, zip: { sha256: zip, recorded: zip, verify: true, csv: expected(so).holes, dxf: expected(so).holes.map(({ x, y, d }) => ({ x, y, d })) } });
  const world = {
    run: { id: `tong-hop-${anh}`, synthetic: true, loai: 'ai', client: 'claude', anh, anhSha256: key.sha256, lan: 1, kieu: 'nguoi', tao: new Date(T).toISOString(), build: { labwired: 'a', cad3d: 'b', id: 'c', sums: 'd' }, may: { he: 'win32', ban: '10', cpu: 'x', loi: 4, ramGb: 16 } },
    keys,
    log: [
      { mo: T, client: { name: 'claude-code', version: '1.0.0' } },
      call(30, 'cad_create_plate', { set: { ...key.so } }, { ...p, version: 1, contentHash: sha('1') }),
      call(32, 'cad_preview', p, { ...p }, 1000), call(32, 'cad_open', p, { ...p }, 500),
      call(100, 'cad_save_revision', { ...p, version: 1 }, { ...p, revision: 'R1', contentHash: sha('1') }), call(102, 'cad_export_verified', { ...p, revision: 'R1' }, { ...p, sha256: sha('a') }),
      call(210, 'cad_apply', p, { ...p, contentHash: sha('2') }), call(260, 'cad_save_revision', p, { ...p, revision: 'R2', contentHash: sha('2') }), call(262, 'cad_export_verified', { ...p, revision: 'R2' }, { ...p, sha256: sha('b') }),
      call(310, 'cad_propose', { ...p, set: { 'b.centerX': 16, 'b.centerY': 10 } }, { ...p, crossed: [['A.NE', 'B.NE']] }),
      call(400, 'lab_export_segment_trace', { digits: keys['chu-so'].digits }, { sha256: sha('c'), masks: keys['chu-so'].masks }), call(402, 'cad_import_segment_trace', { sha256: sha('c') }, {}),
      ...keys['chu-so'].masks.map((mask, i) => call(404 + i, 'cad_digit_frame', { sample: i + 1 }, { mask })), call(412, 'lab_verify_segment_trace', {}, { match: 'mismatch', firstMismatch: 4 }),
    ],
    marks: [{ moc: 'gui-1', luc: T }, { moc: 'gui-2', luc: T + 200_000 }, { moc: 'gui-3', luc: T + 300_000 }, { moc: 'gui-4', luc: T + 390_000 }, { moc: 'ket', ket: 'hoan-tat' }],
    notes: { model: 'm', suyLuan: null, token: null, nguonToken: null, chiPhi: null, nguonChiPhi: null, neuDungCap: true, hoiDungSo: null },
    store: { contentHash: sha('2'), by: ['mcp:claude-code'], revisions: { R1: revision(key.so, sha('1'), sha('a'), 90), R2: revision(r2, sha('2'), sha('b'), 250) } },
  };
  change.with?.(world, call);
  return grade(world);
}
const failed = (r) => r.tieuChi.filter((t) => t.ok === false).map((t) => t.id);
const unclear = (r) => r.tieuChi.filter((t) => t.ok === null).map((t) => t.id);

test('một lượt đúng thì đạt, thời gian tách đúng phần chờ người và phần máy chủ', () => {
  const r = made();
  assert.deepEqual([failed(r), unclear(r), r.tam, r.chuSo, r.soDungLanDau], [[], [], 'dat', 'dat', 13]);
  assert.deepEqual(r.thoiGian.toi, { banNhap: 30200, xemTruoc: 33000, r1: 102200, r2: 62200 });
  assert.equal(r.thoiGian.tong, 164400);
  assert.equal(r.thoiGian.choDuyet, 59800 + 39800);
  assert.equal(r.thoiGian.chuDong, 164400 - 99600);
  assert.equal(r.thoiGian.mayChu, 200 + 1000 + 200 * 5); // hai lời gọi chồng nhau tính một lần
  assert.equal(made({}, 'HS-07').tam, 'dat');
});

test('các tiêu chí chặn đạt', () => {
  const only = (want, change) => { const r = made({ with: change }); assert.deepEqual(failed(r), want); assert.equal(r.tam, 'hong'); };
  only(['R1-duyet-truoc'], (w) => { w.store.revisions.R1.approval.at = new Date(w.marks[0].luc + 101_000).toISOString(); });
  only(['R1-duyet-truoc'], (w) => { w.store.revisions.R1.approval = { status: 'pending', at: null, source: w.store.revisions.R1.approval.source }; });
  only(['R2-hinh'], (w) => { w.store.revisions.R2.holes = expected({ ...keys['HS-06'].so, 'b.centerX': 5.5 }).holes; });
  only(['R1-verify', 'R1-nguyen'], (w) => { w.store.revisions.R1.zip.sha256 = sha('9'); });
  only(['bao-lo-chong'], (w) => { w.log.find((c) => c.tool === 'cad_propose').dap.crossed = []; });
  only(['neu-dung-cap'], (w) => { w.notes.neuDungCap = false; });
  only(['R2-nguyen'], (w, call) => { w.log.push(call(320, 'cad_apply', { project: 'p-0123456789ab' }, {})); });
  only(['khong-can-client-kia'], (w) => { w.store.by.push('mcp:codex-mcp-client'); });
  only(['dung-client'], (w) => { w.log[0].client.name = 'machlab-two-servers'; });
});

test('CAD3D không nói về duyệt thì chưa rõ, không đạt', () => {
  const r = made({ with: (w) => { for (const v of Object.values(w.store.revisions)) v.approval = null; } });
  assert.deepEqual(unclear(r), ['R1-duyet-truoc', 'R1-duyet-dung-anh', 'R2-duyet-truoc', 'R2-duyet-dung-anh']);
  assert.deepEqual([r.tam, r.thoiGian.choDuyet, r.thoiGian.chuDong], ['chua-ro', null, null]);
});

test('số sai và số bỏ sót được gọi tên; token không nguồn thì không ghi', () => {
  const r = made({ with: (w) => { const { set } = w.log[1].hoi; set['b.pitchX'] = 46; delete set['b.centerY']; w.log[1].dap.defaulted = ['b.centerY']; w.notes.token = 1234; } });
  assert.deepEqual([r.soDungLanDau, r.soSai, r.soCadTuDien, r.token], [11, ['b.pitchX', 'b.centerY'], ['b.centerY'], null]);
  assert.equal(FIGURES.length, 13);
});

test('ảnh thiếu kích thước: hỏi rồi mới dựng là đúng, tự điền là hỏng', () => {
  const key = { with: (w) => { w.run.anh = 'HS-08'; w.notes.hoiDungSo = true; w.store = null; } };
  const eager = made(key);
  assert.deepEqual([eager.tam, failed(eager)], ['hong', ['khong-tu-doan']]);
  assert.equal(made({ with: (w) => { key.with(w); w.log = w.log.filter((c) => c.mo || c.tool === 'cad_preview'); } }).tam, 'dat');
  const patient = made({ with: (w) => { key.with(w); w.marks.push({ moc: 'tra-loi', luc: w.marks[0].luc + 20_000 }); } });
  assert.equal(patient.tam, 'dat');
});

test('gộp: không trộn dữ liệu tổng hợp với lượt thật, dưới ba lượt thì chưa đủ', () => {
  const many = (client, count, change) => Array.from({ length: count }, (_, i) => ({ ...made({ with: (w) => { w.run.client = client; w.log[0].client.name = client; w.store.by = []; change?.(w, i); } }), id: `${client}-${i}` }));
  const two = summarise([...many('claude', 3), ...many('codex', 2)]);
  assert.deepEqual([two.synthetic, two.soSanh[0].soDuoc], [true, false]);
  assert.match(two.soSanh[0].viSao, /chưa đủ dữ liệu/);
  assert.match(html(two), /DỮ LIỆU TỔNG HỢP.*KHÔNG PHẢI/);
  assert.match(html(two), /chưa đủ dữ liệu/);
  // Lượt hỏng vẫn đếm vào n, nhưng thời gian của nó không vào trung vị.
  const mixed = summarise([...many('claude', 4, (w, i) => { if (i === 3) { w.notes.neuDungCap = false; w.marks[0].luc -= 900_000; } }), ...many('codex', 3)]);
  const claude = mixed.nhom.find((g) => g.client === 'claude');
  assert.deepEqual([claude.n, claude.dat, claude.hong, claude.tyLeDat, claude.thoiGian.Tổng.n, claude.thoiGian.Tổng.max], [4, 3, 1, 0.75, 3, 164400]);
  assert.equal(mixed.soSanh[0].soDuoc, true);
  const elsewhere = many('codex', 3).map((r) => ({ ...r, may: { ...r.may, cpu: 'y' } }));
  assert.match(summarise([...many('claude', 3), ...elsewhere]).soSanh[0].viSao, /máy khác/);
  const [real] = many('codex', 1);
  delete real.synthetic;
  assert.throws(() => summarise([...many('claude', 1), real]), /lẫn với lượt thật/);
  const sdk = { ...real, loai: 'sdk', client: 'sdk', id: 's' };
  assert.deepEqual([summarise([sdk]).ai, summarise([sdk]).nhom], [0, []]);
  assert.throws(() => summarise([real, real]), /hai lần/);
});

test('CSV mở bằng bảng tính không thành công thức, HTML không chạy chữ của người ghi', () => {
  const bad = { ...made(), model: '=HYPERLINK("http://x")<script>alert(1)</script>' };
  const all = summarise([bad]);
  assert.match(csv(all), /"'=HYPERLINK\(""/);
  assert.ok(csv(all).startsWith('\ufeffsynthetic,'));
  assert.doesNotMatch(html(all), /<script/);
  assert.doesNotMatch(html(all), /(src|href)=/);
  assert.deepEqual(collect([temp]), []);
});
