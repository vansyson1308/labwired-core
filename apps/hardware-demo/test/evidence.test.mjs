// SPDX-License-Identifier: MIT
// Kiểm hồ sơ và trace gốc. Verifier ở đây là giả, chỉ để thử luật của ứng dụng; phép đối chiếu
// thật bằng plate-studio nằm ở e2e/design.mjs và e2e/personal.mjs, dùng cùng fixture này.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { Evidence, conclude, levels, readPackage, sampleStores, verdict } from '../evidence.mjs';
import { workspace } from '../layout.mjs';
import { Problem } from '../problem.mjs';
import { packageReport } from '../report.mjs';

const FIXTURE = join(import.meta.dirname, '../ho-so-mau');
const ZIP = readFileSync(join(import.meta.dirname, 'ho-so-mau/goi-R1_mask127-63_60deg.zip'));
const TRACE = readFileSync(join(FIXTURE, 'segment-tu-nhap.json'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const dir = mkdtempSync(join(tmpdir(), 'hồ sơ của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));

let count = 0;
/** Verifier giả: `geometry` và `trace` là câu trả lời; mã thoát theo đó. `old` không xét trace, `blind` không xét gì. */
function make({ geometry = true, trace = true, old = false, blind = false } = {}) {
  const base = join(dir, `nhà ${count += 1}`);
  const place = workspace({ HARDWARE_STUDIO_DATA: base });
  const home = join(base, 'phien-2');
  for (const d of [place.cad, home]) mkdirSync(d, { recursive: true });
  const verifier = join(base, 'verifier.cjs');
  writeFileSync(verifier, `#!${process.execPath}
const [, zip, trace] = process.argv.slice(2);
if (!require('fs').existsSync(zip)) process.exit(9);
const is = (file, want) => require('crypto').createHash('sha256').update(require('fs').readFileSync(file)).digest('hex') === want;
if (${blind}) { console.log('Gói nguyên vẹn\\nKhớp tệp trace đi kèm.'); process.exit(0); }
if (!is(zip, '${sha(ZIP)}')) { console.error('Lỗi: tệp đã đổi'); process.exit(1); }
if (!${geometry}) { console.error('Lỗi: khối STEP không khớp\\n\\nPlate Studio: cách dùng'); process.exit(1); }
if (trace && !${old} && (!${trace} || !is(trace, '${sha(TRACE)}'))) { console.error('Lỗi: manifest.json không khớp tệp trace: sai số\\n\\ncách dùng'); process.exit(1); }
console.log('Gói nguyên vẹn');
`);
  chmodSync(verifier, 0o755);
  const open = () => new Evidence({ place, verifier, home, sessions: () => sampleStores(base) });
  return { place, home, base, open, evidence: open() };
}
const help = { find: async () => ({ cad: 'none', project: null }), replay: async () => ({ ok: true, status: 'match', message: 'Khớp khi chạy lại' }) };
const keepIn = (cad) => { mkdirSync(join(cad, 'segment-traces'), { recursive: true }); writeFileSync(join(cad, 'segment-traces', `s-${sha(TRACE).slice(0, 16)}.json`), TRACE); };
const files = (d) => readdirSync(d).sort();

test('fixture chung với CAD3D còn đúng từng byte, và ứng dụng đọc đúng lời của gói', () => {
  assert.equal(sha(ZIP), '784266000d79d2bf19fe6ea145650c1f0ff4a901c4a4696164d1c878eb47b9e5');
  assert.equal(sha(TRACE), 'c4637bf34a8f05bb5422cdb6571b082a46e32b7df2672d60c8bf59221f822eb6');
  const said = readPackage(ZIP);
  assert.deepEqual([said.kind, said.name, said.revision, said.stand], ['digit', 'MORPH ONE', 'R1', { mask: 63, before: 127, turnDegrees: 60 }]);
  assert.deepEqual([said.trace.sha256, said.trace.sample, said.trace.digit], [sha(TRACE), 2, 0]);
});

test('tệp không phải hồ sơ thì bị từ chối bằng một câu, không làm hỏng gì', () => {
  const cut = ZIP.subarray(0, ZIP.length - 40);
  const bent = Buffer.from(ZIP);
  bent.fill(0xff, bent.readUInt32LE(bent.length - 6), bent.length - 22);
  for (const bad of [Buffer.alloc(0), Buffer.from('xin chào'), cut, bent]) assert.throws(() => readPackage(bad), Problem);
});

test('kết luận dùng đúng chữ của cad3d.evidence-check; chỉ đủ nguồn mới là PASS', () => {
  const of = (traceStatus, geometryVerified = true) => { const c = conclude({ traceStatus, geometryVerified }); return [c.verdict, c.traceVerified, c.traceState]; };
  assert.deepEqual(of('match'), ['PASS', true, 'verified']);
  assert.deepEqual(of('mismatch'), ['FAIL', false, 'refused']);
  assert.deepEqual(of('missing'), ['INCOMPLETE', null, 'missing']);
  assert.deepEqual(of('unsupported'), ['PASS', null, 'not-supported']);
  assert.deepEqual(of('none'), ['PASS', null, 'none-named']);
  assert.deepEqual(of('unchecked', false), ['FAIL', null, 'not-checked']);
  // Bản ghi lạ hay thiếu trường: không bao giờ thành đạt.
  assert.deepEqual([of(undefined)[0], of('constructor')[0], of('match', 'true')[0], of('match', null)[0]], ['INCOMPLETE', 'INCOMPLETE', 'FAIL', 'FAIL']);
  assert.equal(verdict({ geometryVerified: true, traceStatus: 'unsupported' })[0], '', 'Chưa hỗ trợ thì không tô như đã đạt');
});

describe('đối chiếu trace', { skip: process.platform === 'win32' && 'verifier giả là script; Windows dùng plate-studio thật trong e2e' }, () => {
  test('chỉ có ZIP: hình học đạt nhưng ghi rõ chưa đối chiếu trace, không phải đạt', async () => {
    const { evidence } = make();
    const r = await evidence.check(ZIP, help);
    assert.deepEqual([r.geometryVerified, r.traceVerified, r.traceStatus, r.firmware], [true, null, 'missing', null]);
    assert.match(verdict(r)[1], /chưa đối chiếu trace/);
    assert.match(packageReport(r), /Chưa đối chiếu trace/);
  });

  test('trace gốc trong kho CAD: tự tìm, khớp, giữ đúng từng byte, còn sau khi mở lại', async () => {
    const { evidence, place, open } = make();
    keepIn(place.cad);
    const r = await evidence.check(ZIP, help);
    assert.deepEqual([r.geometryVerified, r.traceVerified, r.traceStatus, r.firmware.ok], [true, true, 'match', true]);
    assert.deepEqual(readFileSync(join(place.traces, `${sha(TRACE)}.json`)), TRACE);
    rmSync(join(place.cad, 'segment-traces'), { recursive: true });
    const again = open();
    assert.equal(again.get(sha(ZIP)).traceVerified, true);
    assert.equal((await again.check(ZIP, help)).traceStatus, 'match', 'Bản giữ riêng phải dùng được khi kho CAD không còn trace');
  });

  test('trace ở kho bài mẫu của lần mở trước cũng tìm ra', async () => {
    const { evidence, base } = make();
    keepIn(join(base, 'phien-1', 'cad'));
    assert.equal((await evidence.check(ZIP, help)).traceStatus, 'match');
  });

  test('tệp trace khác không bao giờ được gắn vào gói; đúng tệp gốc thì được', async () => {
    const { evidence, place } = make();
    await evidence.check(ZIP, help);
    await assert.rejects(evidence.check(evidence.zipOf(sha(ZIP)), { ...help, given: Buffer.concat([TRACE, Buffer.from('\n')]) }), /Không gắn trace khác vào hồ sơ cũ/);
    assert.equal(evidence.get(sha(ZIP)).traceStatus, 'missing');
    assert.ok(!existsSync(place.traces));
    assert.equal((await evidence.check(evidence.zipOf(sha(ZIP)), { ...help, given: TRACE })).traceStatus, 'match');
  });

  test('tệp trong kho mang tên trace gốc mà sai byte thì bị bỏ qua', async () => {
    const { evidence, place } = make();
    keepIn(place.cad);
    writeFileSync(join(place.cad, 'segment-traces', `s-${sha(TRACE).slice(0, 16)}.json`), `${TRACE} `);
    assert.equal((await evidence.check(ZIP, help)).traceStatus, 'missing');
  });

  test('verifier nói không khớp thì là KHÔNG KHỚP, và trace không được giữ lại như bằng chứng', async () => {
    const { evidence, place } = make({ trace: false });
    keepIn(place.cad);
    const r = await evidence.check(ZIP, help);
    assert.deepEqual([r.geometryVerified, r.traceVerified, r.traceStatus, r.traceSay], [true, false, 'mismatch', 'manifest.json không khớp tệp trace: sai số']);
    assert.ok(levels(r).some(([k, tone]) => k === 'Trace' && tone === 'bad'));
    assert.ok(!existsSync(place.traces));
  });

  test('hình học hỏng thì không xét tới trace; verifier cũ bỏ qua trace thì không được coi là khớp', async () => {
    const broken = make({ geometry: false });
    keepIn(broken.place.cad);
    const r = await broken.evidence.check(ZIP, help);
    assert.deepEqual([r.geometryVerified, r.traceVerified, r.traceStatus, r.say], [false, null, 'unchecked', 'khối STEP không khớp']);
    const old = make({ old: true });
    keepIn(old.place.cad);
    await assert.rejects(old.evidence.check(ZIP, help), /không kiểm/);
    assert.equal(old.evidence.get(sha(ZIP)), null);
  });

  test('verifier luôn thoát 0 và nói đúng câu báo đạt vẫn không được tin', async () => {
    const { evidence, place } = make({ blind: true });
    keepIn(place.cad);
    await assert.rejects(evidence.check(ZIP, help), { code: 'verifier' });
    assert.equal(evidence.list.length, 0);
  });

  test('không chạy được verifier là lỗi của máy, không phải gói hỏng', async () => {
    const { place, home } = make();
    const e = new Evidence({ place, verifier: join(dir, 'không có'), home });
    await assert.rejects(e.check(ZIP, help), (error) => error instanceof Problem && /Gói chưa được kiểm/.test(error.message));
    assert.equal(e.list.length, 0);
  });

  test('không ghi được kết quả thì vẫn kiểm, và nói rõ là chưa lưu', async () => {
    const { evidence, place } = make();
    keepIn(place.cad);
    mkdirSync(`${place.evidence}.moi`); // chỗ ghi tạm bị chiếm: ghi sẽ hỏng, kể cả khi chạy bằng root
    const r = await evidence.check(ZIP, help);
    assert.equal(r.traceStatus, 'match');
    assert.match(evidence.note, /chưa lưu được/);
    assert.ok(!files(place.root).includes('kiem-ho-so.json'));
  });

  test('tệp kết quả hỏng được để riêng, không ghi đè', () => {
    const { place, open } = make();
    writeFileSync(place.evidence, '{hỏng');
    const e = open();
    assert.match(e.note, /Tệp cũ được giữ/);
    assert.equal(readFileSync(join(place.root, files(place.root).find((f) => f.includes('khong-doc-duoc'))), 'utf8'), '{hỏng');
  });
});
