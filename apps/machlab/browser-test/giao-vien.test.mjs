// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { APP, asFile, firstRun, improve, lab, save, shot } from './helpers.js';

test('mô tả bằng lời, kiểm chứng, giao tệp, học sinh mở ở máy khác', async (t) => {
  const l = await lab(t);
  const teacher = await l.session();
  await teacher.goto(`${l.url}#/giao-vien`);
  const ask = teacher.getByLabel('Thầy cô muốn dạy bài gì hôm nay?');
  const read = teacher.getByRole('button', { name: 'Đọc yêu cầu' });
  await teacher.getByText('Chưa nối mô hình AI').waitFor();

  // Yêu cầu ngoài khả năng: nói rõ, không có nút dựng.
  await ask.fill('Cánh tay robot dùng servo và cảm biến siêu âm, lớp 9');
  await read.click();
  await teacher.getByText(/nằm ngoài những gì Mạch Lab đã kiểm chứng/).waitFor();
  const refused = await teacher.getByRole('list', { name: 'Phần chưa làm được' }).innerText();
  assert.match(refused, /siêu âm[\s\S]*Servo/, 'nêu tên và lí do từng phần');
  assert.equal(await teacher.getByRole('button', { name: 'Dựng và kiểm chứng' }).count(), 0);
  assert.equal(await teacher.getByRole('link', { name: 'Mở thử bài' }).count(), 0);
  await shot(teacher, '5-ngoai-kha-nang', { fullPage: true });

  await ask.fill('Lớp 8 Công nghệ, tưới cây tự động khi đất khô, thêm màn hình LCD. Mục tiêu: giải thích vì sao bơm đóng ngắt liên tục');
  await read.click();
  await teacher.getByText(/Không có trong bài: màn hình LCD/i).waitFor();
  assert.equal(await teacher.getByRole('button', { name: 'Dựng và kiểm chứng' }).count(), 0, 'chưa xác nhận thì chưa dựng');
  await teacher.getByLabel(/Tôi đã đọc và đồng ý/).check();
  await teacher.getByRole('button', { name: 'Dựng và kiểm chứng' }).click();
  await teacher.getByRole('link', { name: 'Mở thử bài' }).waitFor({ timeout: 30000 });
  assert.equal(await teacher.locator('.checks .is-ok').count(), 8);
  assert.equal(await teacher.locator('.checks .is-bad').count(), 0);
  await shot(teacher, '6-kien-truc-su', { fullPage: true });
  const file = await save(teacher, teacher.getByRole('button', { name: 'Lưu tệp giao bài' }));

  const student = await l.session();
  await student.goto(l.url);
  const cheat = JSON.parse(file.buffer);
  cheat.experiment.sensorId = 'hc-sr04';
  await student.setInputFiles('#mo-bai-giao', { ...asFile(file), buffer: Buffer.from(JSON.stringify(cheat)) });
  await student.getByText(/chưa được kiểm chứng/).waitFor();
  await student.setInputFiles('#mo-bai-giao', asFile(file));
  await student.waitForURL(/#\/hoc\/bai/, { timeout: 30000 });
  await firstRun(student, '10');
  await improve(student, 40, 60);
  await student.getByText(/Máy bơm đổi trạng thái 2 lần/).waitFor();
  assert.equal(await student.getByText(/đèn sân trường/i).count(), 0, 'câu chữ không dính bài đèn');
  await shot(student, '7-bai-tuoi-cay');
  assert.deepEqual(l.problems, []);
});

test('nhập 20 phiếu thử và các tệp lỗi', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(`${l.url}#/giao-vien/nhan-phieu`);
  const dir = join(APP, 'samples');
  const list = (d) => readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => join(d, f));
  await page.getByText('Chọn mọi tệp phiếu').waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  const t0 = performance.now();
  await page.setInputFiles('#nhan-phieu', [...list(dir), ...list(join(dir, 'loi'))]);
  await page.getByText('Đã nhận 20 trên 24 tệp.').waitFor({ timeout: 30000 });
  await page.locator('.group').first().waitFor({ timeout: 30000 });
  t.diagnostic(`nhập và chạy lại 24 tệp: ${Math.round(performance.now() - t0)} ms`);
  await page.getByText('Có dữ liệu thử, không phải bài của học sinh').waitFor();
  const groups = Object.fromEntries(await page.locator('.group').evaluateAll((g) => g.map((x) => [x.querySelector('span').textContent, Number(x.querySelector('b').textContent)])));
  t.diagnostic(JSON.stringify(groups));
  assert.equal(Object.values(groups).reduce((a, b) => a + b, 0), 20);
  assert.deepEqual(Object.values(groups).sort(), [1, 2, 2, 2, 3, 3, 7]);

  // Mở được một ca để thảo luận chỉ bằng một lần bấm.
  await page.getByRole('button', { name: 'Mở ca này' }).click();
  await page.locator('.twins').waitFor();
  assert.ok(performance.now() - t0 < 60000);
  await shot(page, '8-nhan-20-phieu', { fullPage: true });

  // Phiếu khai sai: không vẽ số trong tệp mà vẽ số chạy lại.
  await page.locator('.group', { hasText: /chạy lại/i }).click();
  await page.locator('.evidence .alert').waitFor();
  assert.match(await page.locator('.evidence .lines').innerText(), /10 lần/);
  await shot(page, '9-phieu-sai-lech', { fullPage: true });
  assert.deepEqual(l.problems, []);
});

test('thử thách chuyển giao, bài chiếu và phiếu in', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(`${l.url}#/giao-vien`);
  await page.getByText('Tạo thử thách chuyển giao').click();
  const f = await save(page, page.getByRole('button', { name: 'Lưu thành tệp thử thách' }));
  assert.equal(JSON.parse(f.buffer).kind, 'thu-thach');
  await page.goto(`${l.url}#/chieu/den-san-truong`);
  assert.equal(await page.getByText(/thẻ quy tắc/i).count(), 0, 'chưa chạy thì chưa mở thẻ');
  await page.getByRole('button', { name: 'Chạy cả chuỗi' }).click();
  await page.getByRole('button', { name: 'Mở thẻ quy tắc' }).click({ timeout: 20000 });
  await page.getByLabel('Ngưỡng bật').selectOption('40');
  await page.getByLabel('Ngưỡng tắt').selectOption('60');
  await page.getByRole('button', { name: 'Chạy cả chuỗi' }).click();
  await page.getByText('Xong 11 mẫu').waitFor({ timeout: 20000 });
  await shot(page, '10-chieu-lop');
  await page.goto(`${l.url}#/phieu-in/den-san-truong`);
  await page.getByRole('heading', { name: '5. Thử thách cho nhóm khác' }).waitFor();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g).length, 1, 'phiếu in vừa một trang');
  assert.deepEqual(l.problems, []);
});
