// SPDX-License-Identifier: MIT
// Bộ kiểm gói phải bắt được gói sai. Phần với gói thật cần GOI trỏ tới một gói đã giải nén.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { zipFolder } from '../installer/zip.mjs';
import { embedded } from '../phat-hanh/chu-ky-pe.mjs';
import { judge, readVerify } from '../phat-hanh/kiem-chu-ky.mjs';
import { inspectBundle, violations } from '../phat-hanh/kiem-phat-hanh.mjs';
import { openZip, sha256 } from '../phat-hanh/mo-zip.mjs';

const rooms = [];
const room = () => { const at = mkdtempSync(join(tmpdir(), 'phat-hanh-')); rooms.push(at); return at; };
after(() => { for (const at of rooms) rmSync(at, { recursive: true, force: true }); });
test('ZIP: chỉ mở khi đúng đủ 64 ký tự; tiền tố, sai mã, tệp cụt và thư mục có sẵn đều bị từ chối, không ghi gì', () => {
  const at = room();
  mkdirSync(join(at, 'v/a'), { recursive: true });
  writeFileSync(join(at, 'v/a/đèn.txt'), 'sáng');
  const zip = join(at, 'x.zip');
  zipFolder(join(at, 'v'), zip, { under: 'gói' });
  const right = sha256(readFileSync(zip));
  for (const [want, why] of [[right.slice(0, 8), /đủ 64/], [undefined, /đủ 64/], ['0'.repeat(64), /Sai mã/]]) assert.throws(() => openZip(zip, join(at, 'ra'), want), why);
  assert.equal(existsSync(join(at, 'ra')), false);
  const cut = join(at, 'cut.zip');
  writeFileSync(cut, readFileSync(zip).subarray(0, -30));
  assert.throws(() => openZip(cut, join(at, 'ra'), sha256(readFileSync(cut))), /ZIP không dùng được/);
  const r = openZip(zip, join(at, 'ra'), right.toUpperCase());
  assert.deepEqual([r.files, basename(r.top), readFileSync(join(r.top, 'a/đèn.txt'), 'utf8')], [1, 'gói', 'sáng']);
  assert.throws(() => openZip(zip, join(at, 'ra'), right), /đã có tệp/);
});
test('mẫu của phat-hanh.json: thừa, thiếu, sai dạng đều bị nêu', () => {
  const s = JSON.parse(readFileSync(new URL('../phat-hanh/phat-hanh.schema.json', import.meta.url), 'utf8'));
  assert.ok(violations(s, {}).length >= 15);
  assert.deepEqual(violations(s.properties.payload, { kind: 'INTERNAL_PREVIEW', sums: 'a'.repeat(63), files: 0, bytes: 1, la: 1 }, s), ['$.sums sai dạng', '$.files nhỏ hơn 1', '$.la không có trong mẫu']);
});
test('chữ ký: chưa ký là SIGNING_BLOCKED, sai người, hết dấu thời gian hay tệp bên thứ ba mất chữ ký là FAIL', () => {
  const pe = (signed) => { const b = Buffer.alloc(512); b.write('MZ'); b.writeUInt32LE(64, 0x3c); b.write('PE\0\0', 64, 'latin1'); b.writeUInt16LE(0x20b, 88); if (signed) { b.writeUInt32LE(400, 88 + 112 + 32); b.writeUInt32LE(64, 88 + 112 + 36); } return b; };
  assert.deepEqual([embedded(pe(true)), embedded(pe(false)), embedded(Buffer.from('#!/bin/sh'))], ['có chữ ký nhúng', 'không có', 'không áp dụng']);
  const said = (who, stamp = true, code = 0) => () => ({ code, said: `Signing Certificate Chain:\n    Issued to: ${who}\n${stamp ? 'The signature is timestamped: Mon\n' : 'File is not timestamped.\n'}` });
  assert.deepEqual(readVerify(said('OpenJS Foundation')()), { valid: true, signers: ['OpenJS Foundation'], timestamped: true });
  const one = (name, signed, verify, publisher = 'Chủ dự án') => judge([{ name, path: name, bytes: pe(signed) }], { verify, publisher })[0].status;
  assert.equal(one('cad3d-mcp.exe', false), 'SIGNING_BLOCKED');
  assert.equal(one('node.exe', false), 'FAIL');
  assert.equal(one('node.exe', true, said('OpenJS Foundation')), 'PASS');
  assert.equal(one('node.exe', true, said('Chủ dự án')), 'FAIL');
  assert.equal(one('cad3d-mcp.exe', true, said('Chủ dự án')), 'PASS');
  assert.equal(one('cad3d-mcp.exe', true, said('Ai đó')), 'FAIL');
  assert.equal(one('cad3d-mcp.exe', true, said('Chủ dự án', false)), 'FAIL');
  assert.equal(one('cad3d-mcp.exe', true, said('Chủ dự án', true, 1)), 'FAIL');
  assert.equal(one('cad3d-mcp.exe', true, said('Chủ dự án'), undefined), 'PASS');
  assert.equal(judge([{ name: 'cad3d-mcp.exe', path: '', bytes: pe(true) }], { verify: said('Chủ dự án') })[0].status, 'FAIL', 'Không nói nhà phát hành thì không được nhận');
});
test('gói thật: đúng thì qua, từng chỗ sửa đều bị nêu đúng tên', { skip: !process.env.GOI && 'cần GOI' }, () => {
  const REPO = fileURLToPath(new URL('../../..', import.meta.url));
  const good = inspectBundle(process.env.GOI, { source: REPO });
  assert.deepEqual(good.wrong, []);
  assert.ok(good.open.some((t) => /chưa ký/.test(t)));
  const copy = join(room(), 'goi');
  cpSync(process.env.GOI, copy, { recursive: true });
  /** Sửa một tệp, xem bộ kiểm nói gì, rồi trả lại nguyên cũ. */
  const spoil = (path, change, want, { resum } = {}) => {
    const [file, sums] = [join(copy, path), join(copy, 'SHA256SUMS')];
    const [had, old] = [existsSync(file) ? readFileSync(file) : null, readFileSync(sums)];
    change(file);
    if (resum) writeFileSync(sums, old.toString().replace(new RegExp(`^[0-9a-f]{64}(?=  ${path.replaceAll('.', '\\.')}$)`, 'm'), sha256(readFileSync(file))));
    const { wrong } = inspectBundle(copy, { source: REPO });
    assert.ok(wrong.some((w) => want.test(w)), `${path}: ${wrong.join('; ')}`);
    if (had) writeFileSync(file, had); else rmSync(file);
    writeFileSync(sums, old);
  };
  spoil('Cai-dat.cmd', (f) => appendFileSync(f, 'rem\r\n'), /sai mã: Cai-dat\.cmd/);
  spoil('Cai-dat.cmd', (f) => appendFileSync(f, 'rem\r\n'), /không rõ nguồn: Cai-dat\.cmd/, { resum: true });
  spoil('them.exe', (f) => writeFileSync(f, 'MZ'), /không có trong danh mục: them\.exe/);
  spoil('ung-dung/app/lab/apps/hardware-demo/web/app.js', (f) => appendFileSync(f, '\n'), /sai mã: app\/lab\/apps\/hardware-demo\/web\/app\.js/, { resum: true });
  spoil('phat-hanh.json', (f) => { const m = JSON.parse(readFileSync(f)); m.lab.sha = m.cad.sha; m.programs.pop(); writeFileSync(f, JSON.stringify(m)); }, /tệp chạy không được khai/, { resum: true });
  spoil('LICENSE.txt', (f) => copyFileSync(join(copy, 'Cai-dat.cmd'), f), /không rõ nguồn: LICENSE\.txt/);
  assert.deepEqual(inspectBundle(copy, { source: REPO }).wrong, []);
});
test('lệnh kiểm trả mã thoát đúng', { skip: !process.env.GOI && 'cần GOI' }, () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL('../phat-hanh/kiem-phat-hanh.mjs', import.meta.url)), ...a], { encoding: 'utf8' });
  assert.equal(run(process.env.GOI).status, 3);
  assert.equal(run(join(process.env.GOI, 'phat-hanh.json'), '--tam', join(room(), 'x'), '--sha256', 'abc').status, 1);
});
