// SPDX-License-Identifier: MIT
// Trọn một tiết: học sinh vào bài, nộp phiếu, giáo viên mở ở phiên khác.
import test from 'node:test';
import assert from 'node:assert/strict';
import { asFile, firstRun, improve, lab, save, shot, table } from './helpers.js';

test('từ vào bài đến bằng chứng hai lần đọc 51', async (t) => {
  const l = await lab(t);
  const student = await l.session();
  await student.goto(l.url);
  await student.getByText('Đang nạp mô phỏng').waitFor({ state: 'detached' });
  await shot(student, '1-du-doan');

  // Chưa dự đoán thì chưa mở được bước sau và chưa thấy từ khóa đáp án.
  assert.ok(await student.getByRole('button', { name: 'Cải tiến' }).isDisabled());
  assert.equal(await student.getByText(/hai ngưỡng|trễ|60/i).count(), 0);

  await firstRun(student);
  await student.getByRole('button', { name: /Cho nhóm em một gợi ý/ }).click();
  assert.deepEqual(await student.locator('.hints li').allTextContents(), ['Nhìn đoạn quanh 50.']);
  await improve(student, 40, 60);
  await student.getByText('Đèn đổi trạng thái 2 lần, ở mẫu 6, 11.').waitFor();
  const rows = await table(student);
  assert.deepEqual(rows.map((r) => r.length).filter((n, i, a) => n !== a[0]), []);
  for (const n of [3, 7]) {
    await student.locator('.c-hit').nth(n - 1).click();
    await student.locator('.inspector-row', { hasText: 'Lần B' }).getByRole('button', { name: 'Đánh dấu điểm này' }).click();
  }
  await shot(student, '2-cai-tien');

  await student.getByRole('button', { name: 'Sang bước đổi thử thách' }).click();
  await student.getByLabel(/Bí danh nhóm/).fill('Nhóm Đom Đóm');
  await student.getByLabel('Tên thử thách').fill('Mây bay');
  await student.getByLabel(/^Chuỗi ánh sáng/).fill('90 62 58 63 57 10 90');
  await student.getByLabel(/làm lộ một lỗi/).fill('Dao động gần 60');
  const challenge = await save(student, student.getByRole('button', { name: 'Lưu thành tệp thử thách' }));
  assert.equal(challenge.name, 'thu-thach-nhom-dom-dom.json');

  // Nhóm khác nhận thử thách: phải dự đoán trước, rồi mới chạy.
  const peer = await l.session();
  await peer.goto(l.url);
  await firstRun(peer);
  await peer.getByRole('button', { name: 'Sang bước đổi thử thách' }).click();
  await peer.setInputFiles('#nhan-thach', { name: 'hong.json', mimeType: 'application/json', buffer: Buffer.from('{"a"') });
  await peer.getByRole('alert').waitFor();
  await peer.setInputFiles('#nhan-thach', asFile(challenge));
  assert.equal(await peer.getByRole('button', { name: 'Chạy thử thách' }).count(), 0);
  await peer.getByLabel(/Trước khi chạy/).fill('4');
  await peer.locator('.case').getByRole('button', { name: 'Chốt dự đoán' }).click();
  await peer.getByRole('button', { name: 'Chạy thử thách' }).click();
  await peer.getByText(/Đèn đổi trạng thái 2 lần, ở mẫu 6, 7/).waitFor({ timeout: 15000 });

  await student.getByRole('button', { name: 'Sang bước nộp phiếu' }).click();
  await student.getByLabel(/giải thích vì sao/).fill('Mẫu 3 và mẫu 7 cùng là 51. Lần sau đèn đang bật nên vẫn giữ.');
  const paper = await save(student, student.getByRole('button', { name: 'Lưu phiếu JSON' }));
  await shot(student, '3-nop-phieu');

  // Tải lại trang không mất bài.
  await student.reload();
  assert.equal(await student.getByLabel(/Bí danh nhóm/).inputValue(), 'Nhóm Đom Đóm');

  const teacher = await l.session();
  await teacher.goto(`${l.url}#/giao-vien/nhan-phieu`);
  await teacher.setInputFiles('#nhan-phieu', [asFile(paper)]);
  await teacher.getByRole('button', { name: 'Mở ca này' }).click({ timeout: 20000 });
  const evidence = teacher.locator('.evidence');
  await evidence.getByText('Khớp khi chạy lại').waitFor();
  const twins = await evidence.locator('.twins button').allInnerTexts();
  assert.equal(twins.length, 2);
  assert.match(twins[0], /Mẫu 3[\s\S]*51[\s\S]*Trước đó đèn tắt[\s\S]*Đèn tắt/);
  assert.match(twins[1], /Mẫu 7[\s\S]*51[\s\S]*Trước đó đèn bật[\s\S]*Đèn bật/);
  assert.equal(await teacher.getByText('Đom Đóm').count(), 0, 'bí danh ẩn khi chiếu');
  await evidence.getByRole('button', { name: /Phát lại mẫu 3 đến 7/ }).click();
  await teacher.waitForTimeout(1200);
  assert.match(await evidence.locator('.inspector-title').innerText(), /Mẫu [34]/);
  await teacher.waitForTimeout(4500);
  assert.match(await evidence.locator('.inspector-title').innerText(), /Mẫu 7: ánh sáng 51/);
  await shot(teacher, '4-bang-chung-51', { fullPage: true });
  await teacher.getByLabel(/Hiện bí danh/).check();
  await evidence.getByRole('heading', { name: 'Nhóm Đom Đóm' }).waitFor();

  // Xóa bài trên máy học sinh.
  student.on('dialog', (d) => d.accept());
  await student.getByRole('button', { name: 'Xóa bài trên máy này' }).click();
  await student.getByRole('button', { name: 'Chốt dự đoán' }).waitFor();
  assert.ok(!(await student.evaluate(() => JSON.stringify(localStorage))).includes('Đom Đóm'));
  assert.deepEqual(l.problems, []);
});

test('bước từng mẫu, tạm dừng, làm lại từ đầu', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(l.url);
  await page.getByLabel(/mấy lần/).fill('0');
  await page.getByRole('button', { name: 'Chốt dự đoán' }).click();
  const state = page.locator('.run-state');
  const step = page.getByRole('button', { name: 'Bước một mẫu' });
  await step.click();
  await page.getByText('Mẫu 1 trên 11').waitFor();
  await step.click();
  await page.getByText('Mẫu 2 trên 11').waitFor();
  assert.match(await page.locator('.scene').getAttribute('aria-label'), /Ánh sáng 49, A0 đọc 501. Đèn đang bật/);
  await page.getByRole('button', { name: 'Chạy tiếp' }).click();
  await page.getByText('Mẫu 4 trên 11').waitFor();
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.waitForTimeout(300);
  const at = await state.innerText();
  await page.waitForTimeout(1200);
  assert.equal(await state.innerText(), at, 'đã dừng thật');
  await page.getByRole('button', { name: 'Chạy tiếp' }).click();
  await page.getByRole('button', { name: 'Làm lại từ đầu' }).click();
  await page.waitForTimeout(1200);
  assert.equal(await state.innerText(), 'Mẫu 0 trên 11', 'mẫu của lần cũ không lọt sang');
  assert.deepEqual(l.problems, []);
});
