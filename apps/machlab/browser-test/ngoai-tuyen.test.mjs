// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP, firstRun, improve, lab } from './helpers.js';

test('tải bộ bài một lần, tắt hẳn máy chủ, vẫn mở lại và chạy được', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(`${l.url}#/giao-vien`);
  await page.getByRole('button', { name: 'Tải bộ bài học về máy này' }).click();
  await page.getByText(/Đã lưu \d+ tệp/).waitFor({ timeout: 40000 });
  const context = page.context();
  await page.close();
  l.server.closeAllConnections();
  await new Promise((r) => l.server.close(r));
  await assert.rejects(fetch(l.url));
  await context.setOffline(true);
  const again = await context.newPage();
  await again.goto(l.url);
  await firstRun(again);
  await improve(again, 40, 60);
  await again.getByText('Đèn đổi trạng thái 2 lần, ở mẫu 6, 11.').waitFor();
});

test('bản một tệp mở bằng file://, không mạng', async (t) => {
  const l = await lab(t);
  const page = await l.session({ offline: true });
  await page.goto(pathToFileURL(join(APP, 'dist/mach-lab-mot-tep.html')).href);
  await firstRun(page);
  await improve(page, 40, 60);
  await page.getByText('Đèn đổi trạng thái 2 lần, ở mẫu 6, 11.').waitFor();
  assert.deepEqual(l.problems, []);
});
