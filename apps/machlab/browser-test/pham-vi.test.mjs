// SPDX-License-Identifier: MIT
// Ba câu QC tái hiện ở commit 41705a14, chạy trên giao diện giáo viên. Điều phải
// giữ: không có nút giao hay in nào khi giáo viên chưa biết rõ phạm vi bài.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lab, save, shot } from './helpers.js';

const BUILD = { name: 'Dựng và kiểm chứng' };
const HAND_OUT = /Mở thử bài|Mở bài chiếu lớp|Lưu tệp giao bài|Phiếu in một trang/;

async function open(t) {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(`${l.url}#/giao-vien`);
  const main = page.locator('.architect'); // không tính cột bên của bài mẫu
  return {
    l, page, main,
    async ask(text) {
      await page.getByLabel('Thầy cô muốn dạy bài gì hôm nay?').fill(text);
      await page.getByRole('button', { name: 'Đọc yêu cầu' }).click();
      await main.locator('.spec').first().waitFor();
    },
    async closed(why) {
      assert.equal(await main.getByRole('button', BUILD).count(), 0, `${why}: chưa được có nút dựng`);
      assert.equal(await main.getByRole('link', { name: HAND_OUT }).count(), 0, `${why}: chưa được mở hay in`);
      assert.equal(await main.getByRole('button', { name: HAND_OUT }).count(), 0, `${why}: chưa được giao`);
    },
    async verified(sheet = main) {
      await sheet.getByRole('button', BUILD).click();
      await sheet.getByRole('button', { name: 'Lưu tệp giao bài' }).waitFor({ timeout: 60000 });
      assert.equal(await sheet.locator('.checks .is-ok').count(), 8);
    },
  };
}
const selected = (scope, label) => scope.getByLabel(label).evaluate((s) => s.selectedOptions[0].textContent);

test('QC 1: Bài 16 Công nghệ 8, sửa phiếu thì bỏ kiểm chứng cũ', async (t) => {
  const { l, page, main, ask, closed, verified } = await open(t);
  await ask('Tôi muốn dạy Bài 16 Công nghệ 8, bộ Kết nối tri thức. Hãy tạo một mạch điện sử dụng cảm biến ánh sáng để tự động bật tắt đèn khi trời tối.');
  assert.equal(await selected(main, 'Lớp'), '8');
  assert.equal(await selected(main, 'Môn'), 'Công nghệ');
  assert.equal(await selected(main, 'Bộ sách'), 'Kết nối tri thức với cuộc sống');
  assert.equal(await selected(main, 'Cảm biến'), 'Cảm biến ánh sáng');
  assert.equal(await selected(main, 'Thiết bị điều khiển'), 'Đèn');
  await main.getByText('Đèn bật khi trời tối, tắt khi trời sáng.').waitFor();
  await main.locator('.spec').getByText(/chưa đối chiếu với sách giáo khoa/).waitFor();
  await verified();
  await shot(page, '11-qc1-bai-16-lop-8', { fullPage: true });

  // Mọi ô đều làm mất kiểm chứng cũ.
  await main.getByLabel('Lớp').selectOption('7');
  assert.equal(await main.locator('.verify').count(), 0);
  await verified();
  await main.getByLabel(/Mục tiêu/).fill('Đọc được đồ thị');
  assert.equal(await main.locator('.verify').count(), 0);
  await verified();
  const file = JSON.parse((await save(page, main.getByRole('button', { name: 'Lưu tệp giao bài' }))).buffer);
  assert.deepEqual([file.grade, file.objectives], [7, ['Đọc được đồ thị']]);
  // Sửa câu yêu cầu cũng vậy, và phiếu cũ không dùng được nữa.
  await page.getByLabel('Thầy cô muốn dạy bài gì hôm nay?').fill('Quạt chạy khi trời nóng');
  await main.getByText(/Yêu cầu đã đổi/).waitFor();
  await closed('câu yêu cầu đã đổi');

  // Hai lớp mâu thuẫn: phải chọn.
  await ask('Lớp 7 học Công nghệ 8, đèn bật khi trời tối');
  await main.getByText('Yêu cầu nhắc tới lớp 7, 8. Chọn một lớp.').waitFor();
  await closed('hai lớp');
  await main.getByLabel(/^Lớp/).selectOption('8');
  await main.getByRole('button', BUILD).waitFor();
  assert.deepEqual(l.problems, []);
});

test('QC 2: hai thí nghiệm, chọn một hoặc tách hai phiếu', async (t) => {
  const { l, page, main, ask, closed, verified } = await open(t);
  const request = 'Lớp 8: đo nhiệt độ bật quạt và đo độ ẩm đất bật máy bơm';
  await ask(request);
  await main.getByText(/Yêu cầu này có 2 thí nghiệm/).waitFor();
  assert.deepEqual((await main.locator('.pick b').allInnerTexts()).sort(), ['Máy bơm theo độ ẩm đất.', 'Quạt theo nhiệt độ.']);
  await closed('hai thí nghiệm');
  await shot(page, '12-qc2-hai-thi-nghiem', { fullPage: true });

  // Chọn một: vẫn phải xác nhận phần bị bỏ.
  await main.locator('.pick li', { hasText: 'Quạt' }).getByRole('button', { name: 'Chỉ làm bài này' }).click();
  await main.getByText('Không có trong bài: máy bơm theo độ ẩm đất.').waitFor();
  await closed('chưa xác nhận phần bị bỏ');
  await main.getByLabel(/Tôi đã đọc và đồng ý/).check();
  await verified();
  // Đổi thiết bị thì xác nhận cũ cũng mất.
  await main.getByLabel('Thiết bị điều khiển').selectOption('suoi');
  assert.equal(await main.getByLabel(/Tôi đã đọc và đồng ý/).isChecked(), false);
  await closed('đổi thiết bị');

  // Tách hai phiếu: mỗi phiếu xác nhận, kiểm chứng và giao riêng.
  await main.getByRole('button', { name: 'Tách thành 2 phiếu riêng' }).click();
  const sheets = main.locator('.spec');
  assert.equal(await sheets.count(), 2);
  await closed('hai phiếu chưa xác nhận');
  const files = [];
  for (const i of [0, 1]) {
    const sheet = sheets.nth(i);
    await sheet.getByLabel(/Tôi đã đọc và đồng ý/).check();
    await verified(sheet);
    if (i === 0) assert.equal(await sheets.nth(1).getByRole('button', { name: 'Lưu tệp giao bài' }).count(), 0, 'phiếu 2 không ăn theo phiếu 1');
    files.push(await save(page, sheet.getByRole('button', { name: 'Lưu tệp giao bài' })));
  }
  const lessons = files.map((f) => JSON.parse(f.buffer));
  assert.deepEqual(lessons.map((x) => x.experiment.actuatorId).sort(), ['bom', 'quat']);
  assert.notEqual(lessons[0].id, lessons[1].id);
  assert.notEqual(files[0].name, files[1].name);
  assert.deepEqual(lessons.map((x) => x.grade), [8, 8]);
  await shot(page, '13-qc2-tach-hai-phieu', { fullPage: true });
  assert.deepEqual(l.problems, []);
});

test('QC 3: "không dùng đèn" thì không chọn đèn, và hỏi lại', async (t) => {
  const { l, page, main, ask, closed } = await open(t);
  await ask('Lớp 8 không dùng đèn, dùng cảm biến ánh sáng');
  await main.getByText(/Yêu cầu ghi không dùng đèn\. Thầy cô muốn điều khiển thiết bị nào\?/).waitFor();
  assert.equal(await selected(main, 'Thiết bị điều khiển'), 'Chưa chọn');
  assert.equal(await selected(main, 'Cảm biến'), 'Cảm biến ánh sáng');
  await closed('thiết bị bị phủ định');
  await shot(page, '14-qc3-khong-dung-den', { fullPage: true });
  // Sửa tay thành đèn được, nhưng phải xác nhận điều trái với câu gốc.
  await main.getByLabel('Thiết bị điều khiển').selectOption('den');
  await main.getByText('Yêu cầu ghi không dùng đèn. Phiếu này đang dùng đèn.').waitFor();
  await closed('trái với câu gốc');

  await ask('không dùng quạt, dùng máy sưởi');
  assert.equal(await selected(main, 'Thiết bị điều khiển'), 'Máy sưởi');
  await closed('chưa có cảm biến');
  await main.getByLabel('Cảm biến').selectOption('nhiet-do');
  assert.equal(await selected(main, 'Thiết bị điều khiển'), 'Máy sưởi');
  await main.getByRole('button', BUILD).waitFor();

  await ask('không bật đèn khi trời sáng, dùng cảm biến ánh sáng');
  assert.equal(await selected(main, 'Thiết bị điều khiển'), 'Đèn');
  await main.getByText('Đèn bật khi trời tối, tắt khi trời sáng.').waitFor();
  await main.getByRole('button', BUILD).waitFor();

  await ask('Đèn bật khi trời sáng');
  await main.getByText(/ngược với quy tắc của bài/).waitFor();
  await closed('điều kiện ngược');
  assert.deepEqual(l.problems, []);
});

test('Công nghệ 8 đèn: hỏi lớp 8 hay 8 đèn, không tự gán', async (t) => {
  const { l, page, main, ask, closed, verified } = await open(t);
  const request = 'Công nghệ 8 đèn tự bật khi trời tối';
  await ask(request);
  await main.getByText('Yêu cầu ghi "8 đèn". Thầy cô muốn nói lớp 8 hay 8 đèn?').waitFor();
  assert.equal(await selected(main, 'Lớp'), 'Chưa chọn');
  await closed('chưa rõ lớp hay số lượng');
  await shot(page, '15-hoi-lop-8-hay-8-den', { fullPage: true });

  await main.getByRole('button', { name: 'Lớp 8', exact: true }).click();
  assert.equal(await selected(main, 'Lớp'), '8');
  await verified();
  assert.equal(JSON.parse((await save(page, main.getByRole('button', { name: 'Lưu tệp giao bài' }))).buffer).grade, 8);

  // Trả lời "8 đèn": lớp để trống, và phải đồng ý rằng bài chỉ có một đèn.
  await ask(`${request}.`);
  await main.getByRole('button', { name: '8 đèn, không phải lớp' }).click();
  await main.getByRole('heading', { name: 'Mạch Lab chưa mô phỏng được' }).waitFor();
  await main.getByText(/Yêu cầu nêu "8 đèn"\. Bài chỉ có một cảm biến và một thiết bị/).waitFor();
  await closed('chưa nhận phạm vi một đèn');
  await main.getByLabel(/Tôi đã đọc và đồng ý/).check();
  await verified();
  assert.deepEqual(l.problems, []);
});

test('"sau 5 giây": nói rõ chưa mô phỏng thời gian, chặn tới khi giáo viên xác nhận', async (t) => {
  const { l, page, main, ask, closed, verified } = await open(t);
  await ask('Lớp 8 đèn tự bật khi trời tối sau 5 giây');
  assert.equal(await selected(main, 'Lớp'), '8');
  await main.getByRole('heading', { name: 'Mạch Lab chưa mô phỏng được' }).waitFor();
  await main.getByText(/Yêu cầu có "sau 5 giây"\. Mạch Lab chưa mô phỏng thời gian/).waitFor();
  await closed('chưa xác nhận thời gian');
  await shot(page, '16-chua-mo-phong-thoi-gian', { fullPage: true });
  await main.getByLabel(/Tôi đã đọc và đồng ý/).check();
  await verified();
  // Sửa phiếu thì xác nhận cũ hết hiệu lực.
  await main.getByLabel('Lớp').selectOption('7');
  assert.equal(await main.getByLabel(/Tôi đã đọc và đồng ý/).isChecked(), false);
  await closed('đã sửa phiếu');
  // Bỏ phần thời gian khỏi yêu cầu thì không còn gì phải xác nhận.
  await ask('Lớp 8 đèn tự bật khi trời tối, để học sinh thảo luận 5 phút');
  assert.equal(await main.getByText(/chưa mô phỏng thời gian/).count(), 0);
  await main.getByRole('button', BUILD).waitFor();
  assert.deepEqual(l.problems, []);
});
