// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { zipFolder } from '../installer/zip.mjs';
import { finder, scanGit, scanPath } from '../phat-hanh/khong-lo.mjs';
import { insideGit, page, SAY } from '../submissions/ho-tro/dung.mjs';

const MAIL = 'Nguoi.Thu@thu.invalid'; // địa chỉ bịa, chỉ cho phép thử
const temp = (t) => { const d = mkdtempSync(join(tmpdir(), 'khong-lo-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };

test('thấy thông tin riêng ở mọi dạng, cả trong ZIP lồng nhau', async (t) => {
  const d = temp(t); const find = finder([MAIL]); const at = join(d, 'a'); mkdirSync(at);
  for (const [name, body] of Object.entries({ thuong: `x ${MAIL.toLowerCase()} y`, utf16: Buffer.from(MAIL, 'utf16le'), url: encodeURIComponent(MAIL), b0: Buffer.from(MAIL).toString('base64'), b1: Buffer.from(`.${MAIL}..`).toString('base64'), b2: Buffer.from(`..${MAIL}.`).toString('base64') })) {
    writeFileSync(join(at, name), body);
    assert.equal(scanPath(join(at, name), find, { count: 0 }).length, 1, name);
  }
  await zipFolder(at, join(d, 'trong.zip')); mkdirSync(join(d, 'b')); copyFileSync(join(d, 'trong.zip'), join(d, 'b/trong.zip'));
  await zipFolder(join(d, 'b'), join(d, 'ngoai.zip'));
  const seen = { count: 0 }; assert.equal(scanPath(join(d, 'ngoai.zip'), find, seen).length, 6); assert.equal(seen.count, 8);
  writeFileSync(join(d, 'sach'), 'nguoi thu thu'); assert.deepEqual(scanPath(join(d, 'sach'), find, { count: 0 }), []);
});

test('thấy cả trong commit đã xóa và trong tên người ghi', async (t) => {
  const d = temp(t); const git = (mail, ...a) => execFileSync('git', ['-C', d, '-c', 'user.name=Thu', '-c', `user.email=${mail}`, '-c', 'commit.gpgsign=false', ...a], { stdio: 'ignore' });
  git('a@b.c', 'init'); writeFileSync(join(d, 'f'), 'sạch'); git('a@b.c', 'add', '.'); git('a@b.c', 'commit', '-m', 'một');
  assert.deepEqual(await scanGit(d, finder([MAIL]), { count: 0 }), []);
  writeFileSync(join(d, 'f'), MAIL); git('a@b.c', 'add', '.'); git('a@b.c', 'commit', '-m', 'hai');
  writeFileSync(join(d, 'f'), 'sạch lại'); git('a@b.c', 'add', '.'); git(MAIL, 'commit', '-m', 'ba');
  const hits = await scanGit(d, finder([MAIL]), { count: 0 });
  assert.deepEqual(hits.map((h) => h.split(' ')[1]).sort(), ['blob', 'commit']);
});

test('trang hỗ trợ: địa chỉ chép được, mailto đúng, không nạp gì ngoài', () => {
  for (const lang of Object.keys(SAY)) {
    const html = page(lang, { name: 'A <b>', mail: 'a@thu.invalid' });
    assert.match(html, /href="mailto:a@thu\.invalid"/); assert.match(html, /<dd id="address">a@thu\.invalid<\/dd>/);
    assert.ok(html.includes('A &lt;b&gt;')); assert.doesNotMatch(html, /https?:\/\//); assert.doesNotMatch(html, /undefined/);
  }
  assert.deepEqual(Object.keys(SAY.vi), Object.keys(SAY.en)); assert.equal(SAY.vi.rows.length, SAY.en.rows.length);
  // Tên nút trong trang phải có thật trong Studio.
  const web = readFileSync(join(import.meta.dirname, '../../hardware-demo/web/diagnose.js'), 'utf8');
  for (const name of ['Bản đang chạy', 'Kiểm lại', 'Báo cáo để gửi']) for (const lang of ['vi', 'en']) { assert.ok(web.includes(name)); assert.ok(SAY[lang].steps.join().includes(name)); }
});

test('tệp riêng nằm trong cây git thì bị từ chối', (t) => {
  assert.equal(insideGit(join(import.meta.dirname, 'chu.json')), true);
  assert.equal(insideGit(join(temp(t), 'chu.json')), false);
});
