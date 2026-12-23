// SPDX-License-Identifier: MIT
// Ánh xạ chương trình. Mỗi mục phải có nguồn và trạng thái đối chiếu.
//
//   verified   đã có người đối chiếu với văn bản chương trình hoặc bản in SGK;
//              bắt buộc có checkedBy, checkedOn và quote.
//   secondary  chỉ thấy trên trang tham khảo của bên thứ ba.
//
// Hiện CHƯA có mục nào ở mức verified. Giao diện phải nói đúng như vậy.

export const CURRICULUM = [
  {
    id: 'cn8-ctd-14', grade: 8, subject: 'Công nghệ', series: 'Cánh Diều', status: 'secondary',
    lesson: 'Bài 14. Lắp ráp mạch điện điều khiển đơn giản sử dụng mô đun cảm biến',
    source: 'https://loigiaihay.com/giai-bai-14-sgk-cong-nghe-8-canh-dieu-a150486.html', seenOn: '2026-12-23',
    sensors: ['anh-sang'],
  },
  {
    id: 'cn8-kntt-16', grade: 8, subject: 'Công nghệ', series: 'Kết nối tri thức với cuộc sống', status: 'secondary',
    lesson: 'Bài 16. Mạch điện điều khiển sử dụng mô đun cảm biến',
    source: 'https://loigiaihay.com/giai-bai-16-sgk-cong-nghe-8-ket-noi-tri-thuc-a149997.html', seenOn: '2026-12-23',
    sensors: ['anh-sang'],
  },
];

export const SERIES = ['Kết nối tri thức với cuộc sống', 'Chân trời sáng tạo', 'Cánh Diều'];
export const SUBJECTS = ['Công nghệ', 'Khoa học tự nhiên', 'Tin học', 'Vật lí', 'Hóa học', 'Sinh học', 'Toán'];

/** Mục liên quan tới một bài. Không suy rộng sang lớp, môn hay cảm biến khác. */
export function findReferences({ grade, subject, series, sensorId }) {
  return CURRICULUM.filter((c) => c.grade === grade && c.subject === subject && (!series || c.series === series) && c.sensors.includes(sensorId));
}

export function curriculumStatement(refs) {
  if (!refs.length) return 'Chưa có tham chiếu chương trình cho bài này.';
  if (refs.every((r) => r.status === 'verified')) return 'Đã đối chiếu với nguồn ghi bên dưới. Không phải phê duyệt của cơ quan giáo dục.';
  return 'Có thể liên quan tới bài dưới đây. Thông tin lấy từ trang tham khảo của bên thứ ba, chưa đối chiếu với sách giáo khoa hay chương trình.';
}
