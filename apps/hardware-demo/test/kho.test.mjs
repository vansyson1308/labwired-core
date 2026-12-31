// SPDX-License-Identifier: MIT
// Đổi chỗ kho và trả về bản trước, kể cả khi hỏng ở giữa.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { swapStore, undo } from '../personal/kho.mjs';
import { Stop } from '../personal/place.mjs';

const dir = mkdtempSync(join(tmpdir(), 'kho của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));

function home() {
  const data = mkdtempSync(join(dir, 'nhà '));
  for (const [folder, text] of [['workspaces', 'mới'], ['sao-luu', 'cũ']]) { mkdirSync(join(data, folder, 'v1'), { recursive: true }); writeFileSync(join(data, folder, 'v1/a.json'), text); }
  const read = (folder = 'workspaces') => readFileSync(join(data, folder, 'v1/a.json'), 'utf8');
  return { data, read, from: join(data, 'sao-luu') };
}
/** Đổi tên thật, trừ những lần thứ `bad` thì hỏng như Windows khi còn chương trình giữ thư mục. */
const failing = (...bad) => { let n = 0; return (a, b) => { n += 1; if (bad.includes(n)) throw Object.assign(new Error('giữ'), { code: 'EPERM' }); renameSync(a, b); }; };

test('đổi kho: kho cũ được dời, bản sao vào chỗ của nó', () => {
  const { data, read, from } = home();
  const aside = swapStore(data, from);
  assert.deepEqual([read(), readFileSync(join(aside, 'v1/a.json'), 'utf8'), readFileSync(join(from, 'v1/a.json'), 'utf8')], ['cũ', 'mới', 'cũ']);
});

test('hỏng ở lần đổi tên nào thì kho đang dùng cũng còn ở đúng chỗ', () => {
  for (const at of [1, 2]) {
    const { data, read, from } = home();
    assert.throws(() => swapStore(data, from, failing(at)), (e) => e instanceof Stop && /EPERM/.test(e.message));
    assert.equal(read(), 'mới', `lần ${at}`);
    assert.deepEqual(readdirSync(data).sort(), ['sao-luu', 'workspaces']);
  }
});

test('trả lại cũng hỏng thì nói đúng chỗ kho đang nằm, và không xóa gì', () => {
  const { data, from } = home();
  let said;
  try { swapStore(data, from, failing(2, 3)); } catch (error) { said = error; }
  const aside = readdirSync(data).find((f) => /^workspaces-\d+$/.test(f));
  assert.ok(said.message.includes(join(data, aside)) && said.level === 'FAIL', said.message);
  assert.equal(readFileSync(join(data, aside, 'v1/a.json'), 'utf8'), 'mới');
  assert.ok(existsSync(join(data, 'workspaces.dang-chep')), 'dấu để ứng dụng không lập kho rỗng');
});

test('trả về bản trước: giữ nguyên lỗi ban đầu; trả về không trọn thì nói cả hai', async () => {
  const first = new Stop('phép kiểm không đạt', 'FAIL');
  await assert.rejects(undo(async () => [], first), (e) => e === first);
  await assert.rejects(undo(async () => ['Codex chưa trỏ lại'], first), (e) => e.level === 'FAIL' && /phép kiểm không đạt[^]*Codex chưa trỏ lại/.test(e.message));
  await assert.rejects(undo(async () => { throw new Stop('còn chương trình giữ kho'); }, first), (e) => /phép kiểm không đạt[^]*còn chương trình giữ kho/.test(e.message));
});
