// SPDX-License-Identifier: MIT
// Đáp án chép tay từ đề bài, KHÔNG sinh từ mã. Ứng dụng không nạp tệp này.
export const EXPECTED = {
  'bat50-tat50': [
    { name: 'Cơ bản', in: [80, 20, 80], out: [0, 1, 0] },
    { name: 'Chạng vạng', in: [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80], out: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], changes: 10 },
    { name: 'Chống mẹo', in: [20, 80, 20, 80], out: [1, 0, 1, 0] },
  ],
  'bat40-tat60': [
    { name: 'Cơ bản', in: [80, 20, 80], out: [0, 1, 0] },
    { name: 'Chạng vạng', in: [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80], out: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0], changes: 2, at: [6, 11] },
    { name: 'Cùng ánh sáng, khác lịch sử', in: [80, 51, 20, 51, 80], out: [0, 0, 1, 1, 0] },
    { name: 'Chống mẹo', in: [20, 80, 20, 80], out: [1, 0, 1, 0] },
  ],
};
