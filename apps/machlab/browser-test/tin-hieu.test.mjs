// SPDX-License-Identifier: MIT
// Nút "Xuất tín hiệu cho CAD3D". Tệp trình duyệt lưu phải giống từng byte với tệp
// của dòng lệnh: cùng engine, cùng ELF, cùng dãy đo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP, lab, save, shot } from './helpers.js';

const CLI = join(APP, 'tools/light-trace.mjs');
const EXPORT = { name: 'Xuất tín hiệu cho CAD3D' };

async function build(page, l, request) {
  await page.goto(`${l.url}#/giao-vien`);
  await page.getByLabel('Thầy cô muốn dạy bài gì hôm nay?').fill(request);
  await page.getByRole('button', { name: 'Đọc yêu cầu' }).click();
  const main = page.locator('.architect');
  await main.getByRole('button', { name: 'Dựng và kiểm chứng' }).click();
  await main.getByRole('button', { name: 'Lưu tệp giao bài' }).waitFor({ timeout: 60000 });
  return main;
}

test('xuất hai tệp, mất mạng vẫn xuất được, giống tệp của dòng lệnh', async (t) => {
  const out = mkdtempSync(join(tmpdir(), 'tin-hieu-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, [CLI, 'export', '--out', out]);

  const l = await lab(t);
  const page = await l.session();
  const main = await build(page, l, 'Lớp 8, đèn bật khi trời tối');
  const box = main.getByRole('region', { name: 'Tín hiệu cho mô hình CAD3D' });
  l.server.closeAllConnections();
  await new Promise((r) => l.server.close(r));
  await page.context().setOffline(true);

  const wide = await save(page, box.getByRole('button', EXPORT));
  await box.getByText('Đã lưu light-40-60.json. 11 mẫu, đèn đổi trạng thái 2 lần, ở mẫu 6, 11.').waitFor();
  await box.scrollIntoViewIfNeeded();
  await shot(page, '17-xuat-tin-hieu');
  await box.getByLabel('Bật khi dưới').selectOption('50');
  await box.getByLabel('Tắt khi từ').selectOption('50');
  const fifty = await save(page, box.getByRole('button', EXPORT));
  assert.deepEqual([wide.name, fifty.name], ['light-40-60.json', 'light-50.json']);
  for (const file of [wide, fifty]) assert.equal(file.buffer.toString(), readFileSync(join(out, file.name), 'utf8'), `${file.name}: trình duyệt khác dòng lệnh`);

  const trace = JSON.parse(wide.buffer);
  assert.equal(trace.source, 'labwired-wasm');
  assert.deepEqual(trace.outputs, [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]);
  assert.doesNotMatch(wide.buffer.toString(), /[Ll]ớp|giáo|\/home|\/Users|@/);

  // Sửa một đầu ra trong tệp trình duyệt vừa lưu: chạy lại phải phát hiện.
  const edited = join(out, 'sua.json');
  writeFileSync(edited, JSON.stringify({ ...trace, outputs: trace.outputs.with(2, 1) }));
  const kept = join(process.env.TRACES ?? out, 'tu-trinh-duyet');
  mkdirSync(kept, { recursive: true });
  for (const file of [wide, fifty]) writeFileSync(join(kept, file.name), file.buffer);
  assert.equal(spawnSync(process.execPath, [CLI, 'verify', join(kept, wide.name), join(kept, fifty.name)]).status, 0);
  assert.equal(spawnSync(process.execPath, [CLI, 'verify', edited]).status, 1);
  assert.deepEqual(l.problems, []);
});

test('bản một tệp, mở bằng file:// không mạng, khung điện thoại', async (t) => {
  const l = await lab(t);
  const page = await l.session({ offline: true, viewport: { width: 390, height: 844 } });
  const main = await build(page, { url: pathToFileURL(join(APP, 'dist/mach-lab-mot-tep.html')).href }, 'Lớp 8, đèn bật khi trời tối');
  const file = await save(page, main.getByRole('button', EXPORT));
  assert.deepEqual(JSON.parse(file.buffer).outputs, [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'không tràn ngang');
  assert.deepEqual(l.problems, []);
});

test('chỉ bài đèn mới có nút; đổi lựa chọn giữa chừng thì bỏ lần xuất', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  let main = await build(page, l, 'Lớp 8, quạt chạy khi trời nóng');
  assert.equal(await main.getByRole('button', EXPORT).count(), 0, 'bài quạt không có tín hiệu đèn');

  // Giữ câu trả lời của worker lại, để chắc chắn đổi lựa chọn khi đang chạy.
  await page.addInitScript(() => {
    const Real = Worker;
    globalThis.held = [];
    globalThis.Worker = class extends Real {
      set onmessage(fn) { super.onmessage = (e) => (globalThis.hold ? globalThis.held.push(() => fn(e)) : fn(e)); }
    };
  });
  await page.reload();
  main = await build(page, l, 'Lớp 8, đèn bật khi trời tối');
  const box = main.getByRole('region', { name: 'Tín hiệu cho mô hình CAD3D' });
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.evaluate(() => { globalThis.hold = true; });
  await box.getByRole('button', EXPORT).click();
  await box.getByText(/Đang chạy firmware/).waitFor();
  await box.getByLabel('Bật khi dưới').selectOption('30');
  await box.getByText('Đã bỏ lần xuất đang dở vì lựa chọn thay đổi.').waitFor();
  await page.evaluate(() => { globalThis.hold = false; for (const go of globalThis.held.splice(0)) go(); });
  const file = await save(page, box.getByRole('button', EXPORT));
  assert.equal(file.name, 'light-30-60.json');
  assert.equal(JSON.parse(file.buffer).onBelow, 30);
  assert.deepEqual(downloads, ['light-30-60.json'], 'lần xuất bị bỏ không được lưu tệp');
  assert.deepEqual(l.problems, []);
});
