// SPDX-License-Identifier: MIT
// Đối chiếu tĩnh gói ZIP và cổng giao. Mỗi ZIP ở đây được viết từng byte để hỏng đúng một chỗ.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { SCHEMA, compare, inspect } from '../package/audit.mjs';
import { kindOf, nameProblems, readZip, sha256, windowsKey } from '../package/audit-zip.mjs';
import { decide } from '../package/gate.mjs';

/** Một ZIP tối thiểu. Mỗi mục nhận các trường để làm hỏng. */
function zip(items, { before = '', middle = '', after = '', comment = '' } = {}) {
  const parts = [Buffer.from(before)];
  const list = [];
  let at = parts[0].length;
  const push = (b) => { parts.push(b); at += b.length; };
  for (const { name, text = '', local = {}, mode = 0, attributes = 0, flags = 0x800, stored = false, tail = '', later = false, claim } of items) {
    const data = Buffer.from(text);
    const packed = Buffer.concat([stored ? data : deflateRawSync(data), Buffer.from(tail)]);
    const full = claim ?? data.length;
    const f = flags | (later ? 8 : 0);
    const head = (names, size, central) => {
      const b = Buffer.alloc(central ? 46 : 30);
      let o = central ? 6 : 4;
      if (central) { b.writeUInt32LE(0x02014b50, 0); b.writeUInt16LE(0x314, 4); } else b.writeUInt32LE(0x04034b50, 0);
      b.writeUInt16LE(20, o); b.writeUInt16LE(f, o + 2); b.writeUInt16LE(stored ? 0 : 8, o + 4);
      o += 10;
      const blank = later && !central;
      b.writeUInt32LE(blank ? 0 : (central ? undefined : local.crc) ?? crc32(data), o); b.writeUInt32LE(blank ? 0 : packed.length, o + 4); b.writeUInt32LE(blank ? 0 : size, o + 8);
      b.writeUInt16LE(names.length, o + 12);
      if (central) { b.writeUInt32LE((((mode << 16) >>> 0) + attributes) >>> 0, 38); b.writeUInt32LE(offset, 42); }
      return Buffer.concat([b, names]);
    };
    const offset = at;
    push(head(Buffer.from(local.name ?? name), local.size ?? full, false));
    push(packed);
    if (later) { const d = Buffer.alloc(16); d.writeUInt32LE(0x08074b50, 0); d.writeUInt32LE(crc32(data), 4); d.writeUInt32LE(packed.length, 8); d.writeUInt32LE(full, 12); push(d); }
    list.push(head(Buffer.from(name), full, true));
  }
  push(Buffer.from(middle));
  const start = at;
  for (const c of list) push(c);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(at - start, 12); end.writeUInt32LE(start, 16); end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([...parts, end, Buffer.from(comment), Buffer.from(after)]);
}
const says = (bytes, pattern) => { const { problems } = readZip(bytes); assert.ok(problems.some((p) => pattern.test(p)), `Cần ${pattern}, được ${JSON.stringify(problems)}`); };

test('ZIP lành: đọc đủ nội dung, không báo gì, cả khi độ dài ghi sau dữ liệu', () => {
  for (const later of [false, true]) {
    const { entries, problems } = readZip(zip([{ name: 'a/', stored: true }, { name: 'a/Phòng STEM.txt', text: 'xin chào'.repeat(50), later }, { name: 'a/b.txt', text: 'b', stored: true, later }]));
    assert.deepEqual(problems, []);
    assert.equal(entries[1].data.toString(), 'xin chào'.repeat(50));
  }
});

test('Tên nguy hiểm hoặc hai tên Windows coi là một đều bị chỉ ra', () => {
  for (const [name, pattern] of [['../x', /thoát ra/], ['a/../../x', /thoát ra/], ['a\\..\\x', /thoát ra/], ['/x', /tuyệt đối/], ['C:/x', /tuyệt đối/], ['a\\b', /dấu \\/], ['CON', /dành riêng/], ['a/nul.txt', /dành riêng/], ['a/lpt1 .js', /dành riêng/], ['a/x.', /cắt/], ['a /x', /cắt/], ['a.txt:evil.exe', /luồng/], ['a/\u202egnp.exe', /đảo chiều/], ['a//b', /rỗng/], ['e\u0302.txt', /NFC/]]) assert.match(nameProblems(name).join(), pattern, name);
  assert.deepEqual(nameProblems('Hardware-Studio-AI/app/Phòng Ân/.gitkeep'), []);
  says(zip([{ name: 'A/x.txt' }, { name: 'a/X.TXT' }]), /trùng với/);
  says(zip([{ name: 'a/x' }, { name: 'a/x/y' }]), /vừa là tệp vừa là thư mục/);
  assert.equal(windowsKey('Đ/Ấ.'), windowsKey('đ/A\u0302\u0301'));
});

test('Cấu trúc bất thường: hai bản khai, liên kết, mã hóa, bom nén, dữ liệu thừa', () => {
  const one = (extra, options) => zip([{ name: 'a.txt', text: 'nội dung', ...extra }], options);
  says(one({ local: { name: 'b.txt' } }), /tên trước dữ liệu khác/);
  says(one({ local: { size: 3 } }), /trước dữ liệu khác mục lục/);
  says(one({ local: { crc: 1 } }), /trước dữ liệu khác mục lục/);
  says(one({ mode: 0o120777 }), /liên kết tượng trưng/);
  says(one({ attributes: 0x400 }), /reparse/);
  says(one({ flags: 0x801 }), /mã hóa/);
  says(one({ claim: 4 }), /không giải nén được|sai CRC/);
  says(one({ claim: 400 }), /sai độ dài/);
  says(one({ tail: 'giấu' }), /sau chỗ kết thúc dữ liệu nén/);
  says(one({ text: '\0'.repeat(3 << 20) }), /tỷ lệ nén/);
  says(one({}, { before: 'MZ' }), /không ai khai/);
  says(one({}, { middle: 'giấu' }), /không ai khai/);
  says(one({}, { after: 'đuôi' }), /thừa/);
  says(one({}, { comment: 'chào' }), /ghi chú/);
  says(zip([{ name: 'Phòng.txt', flags: 0 }]), /không đánh dấu UTF-8/);
  assert.match(readZip(Buffer.from('không phải zip, chỉ là chữ thường')).problems[0], /Không phải tệp ZIP/);
});

test('Loại tệp xét theo nội dung, không theo đuôi', () => {
  const pe = Buffer.alloc(200); pe.write('MZ'); pe.writeUInt32LE(0x80, 0x3c); pe.write('PE\0\0', 0x80, 'latin1');
  assert.match(kindOf('anh.png', pe).problem, /nội dung là pe/);
  assert.match(kindOf('ghi-chu.txt', pe).problem, /nội dung là pe/);
  assert.match(kindOf('node.exe', Buffer.from('chữ')).problem, /nội dung là chữ/);
  assert.match(kindOf('x.dat', Buffer.from('PK\x03\x04')).problem, /không được có/);
  assert.match(kindOf('x.dat', Buffer.from([1, 2, 3, 255])).problem, /không được có/);
  assert.deepEqual(kindOf('mo.cmd', Buffer.from('@echo off')), { kind: 'script cmd', problem: null });
});

test('Tệp không khai, tệp bị đổi, tệp thiếu và tệp không rõ nguồn đều là lỗi', () => {
  const bytes = zip([{ name: 'a.txt', text: 'a' }, { name: 'b.txt', text: 'b' }]);
  const { files } = inspect(bytes);
  const declared = (list) => ({ schema: SCHEMA, version: 1, sources: { build: {} }, files: list });
  const row = (path, text, from = 'build') => ({ path, bytes: Buffer.byteLength(text), sha256: sha256(Buffer.from(text)), from });
  assert.deepEqual(compare(files, declared([row('a.txt', 'a'), row('b.txt', 'b')])), []);
  assert.deepEqual(compare(files, declared([row('a.txt', 'a')])), ['b.txt: không được khai báo']);
  assert.deepEqual(compare(files, declared([row('a.txt', 'a'), row('b.txt', 'c')])), ['b.txt: khác bản đã khai']);
  assert.deepEqual(compare(files, declared([row('a.txt', 'a'), row('b.txt', 'b', 'la'), row('c.txt', 'c')])), ['b.txt: không khai nguồn', 'c.txt: đã khai mà không có trong ZIP']);
});

test('Cổng giao: hiện đang BLOCKED; chỉ mở khi mọi bằng chứng nói về đúng một ZIP đã có người duyệt', async () => {
  const { readFileSync } = await import('node:fs');
  const { against, judge, NAMES } = await import('../package/gate.mjs');
  const real = decide(JSON.parse(readFileSync(new URL('../package/phan-phoi.json', import.meta.url), 'utf8')));
  assert.deepEqual(real.errors, []);
  if (!real.trial.ok) assert.ok(real.trial.missing.length);

  const zipSha = 'a'.repeat(64);
  const pass = { status: 'PASS', by: 'người thử', at: '2026-12-25T00:00:00Z', source: 'dữ liệu tổng hợp', sha256: zipSha };
  const full = () => ({ schema: 'hardware-studio.distribution', version: 1, run: 1, sha256: zipSha, evidence: Object.fromEntries(Object.keys(NAMES).map((k) => [k, { ...pass }])), approval: { by: 'chủ dự án', at: '2026-12-25T00:00:00Z', sha256: zipSha } });
  assert.equal(decide(full()).trial.ok, true);
  assert.equal(decide(full()).public.ok, true);
  const but = (change) => { const d = full(); change(d); return decide(d); };
  for (const change of [
    (d) => { d.evidence.chromeWindows11 = { status: 'BLOCKED' }; }, (d) => { d.evidence.defender.status = 'FAIL'; }, (d) => { d.evidence.static.sha256 = 'b'.repeat(64); },
    (d) => { d.approval = null; }, (d) => { d.approval.sha256 = 'b'.repeat(64); }, (d) => { d.run = null; }, (d) => { delete d.evidence.cadContract; },
  ]) assert.equal(but(change).trial.ok, false, String(change));
  // PASS trống là khai sai, không phải chỉ là thiếu.
  assert.match(but((d) => { d.evidence.aiCodex = { status: 'PASS' }; }).errors[0], /thiếu người/);
  // Chưa ký thì dùng thử được, phát hành thì không.
  const unsigned = but((d) => { d.evidence.signature = { status: 'BLOCKED', note: 'UNSIGNED' }; });
  assert.deepEqual([unsigned.trial.ok, unsigned.public.ok], [true, false]);

  const report = { audit: { schema: 'hardware-studio.static-audit', status: 'passed', zip: { sha256: zipSha } }, defender: { status: 'PASS', zipSha256: zipSha }, manifest: { designContract: { ok: true } } };
  assert.deepEqual(against(full(), report), []);
  assert.equal(against(full(), { ...report, defender: { status: 'BLOCKED', zipSha256: zipSha } }).length, 1);
  assert.equal(against(full(), {}).length, 3);

  // Lời khai đủ mà không có báo cáo của máy: không mức nào đủ.
  const alone = judge(full(), null);
  assert.deepEqual([alone.claimed, alone.trial.ok, alone.public.ok], [true, false, false]);
  const both = judge(full(), report);
  assert.deepEqual([both.claimed, both.trial.ok, both.public.ok], [true, true, true]);
  // Báo cáo nói khác lời khai thì cả hai mức đều chặn, và phát hành thiếu ít nhất những gì bản dùng thử thiếu.
  for (const wrong of [{}, { ...report, audit: null }, { ...report, defender: { status: 'FAIL', zipSha256: zipSha } }, { ...report, manifest: { designContract: { ok: false } } }]) {
    const said = judge(full(), wrong);
    assert.deepEqual([said.trial.ok, said.public.ok], [false, false]);
    assert.deepEqual(said.trial.missing.filter((m) => !said.public.missing.includes(m)), []);
  }
});

test('bộ khung ký số: tắt sẵn, từ chối khi thiếu chứng thư, không ký đè node.exe', async () => {
  const { readConfig, sign } = await import('../package/sign.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'ký '));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const thumbprint = 'AB'.repeat(20);
  const good = { enabled: true, signtool: 'signtool.exe', thumbprint, timestampUrl: 'http://timestamp.example' };
  const cert = { key: true, until: '2099-01-01T00:00:00Z', subject: 'CN=Dữ liệu tổng hợp' };
  const signed = [];
  const system = { windows: true, exists: () => true, certificate: () => cert, sign: (c, path) => signed.push(path), signature: () => ({ status: 'Valid', thumbprint, timestamp: 'CN=giờ' }) };
  const config = (change = {}, sys = {}) => { const file = join(dir, 'ky.json'); writeFileSync(file, JSON.stringify({ ...good, ...change })); return readConfig(file, { ...system, ...sys }); };
  assert.equal(config().thumbprint, thumbprint);
  for (const [change, sys, why] of [
    [{ enabled: false }, {}, /chưa bật/], [{ thumbprint: '' }, {}, /Chưa có chứng thư/], [{ timestampUrl: undefined }, {}, /dấu thời gian/], [{}, { exists: () => false }, /signtool/],
    [{}, { certificate: () => null }, /không có chứng thư/], [{}, { certificate: () => ({ ...cert, key: false }) }, /khóa riêng/], [{}, { certificate: () => ({ ...cert, until: '2020-01-01T00:00:00Z' }) }, /hết hạn/], [{}, { windows: false }, /Windows/],
  ]) assert.throws(() => config(change, sys), why);
  assert.throws(() => readConfig(join(dir, 'khong-co.json'), system), /Không đọc được/);

  const paths = ['cad3d-mcp.exe', 'plate-studio.exe'].map((f) => join(dir, f));
  assert.deepEqual(sign(paths, config(), system).files, ['cad3d-mcp.exe', 'plate-studio.exe']);
  assert.deepEqual(signed, paths);
  signed.length = 0;
  assert.throws(() => sign([...paths, join(dir, 'node.exe')], config(), system), /Không được ký node.exe/);
  assert.deepEqual(signed, [], 'Đã ký vài tệp trước khi từ chối');
  for (const [bad, why] of [[{ status: 'NotSigned' }, /không hợp lệ/], [{ status: 'Valid', thumbprint: 'CD'.repeat(20), timestamp: 'x' }, /không hợp lệ/], [{ status: 'Valid', thumbprint, timestamp: null }, /dấu thời gian/]]) assert.throws(() => sign(paths, config(), { ...system, signature: () => bad }), why);
});
