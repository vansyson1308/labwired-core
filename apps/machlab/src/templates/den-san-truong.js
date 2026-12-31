// SPDX-License-Identifier: MIT
export default {
  schema: 'machlab.lesson',
  version: 1,
  id: 'den-san-truong',
  title: 'Đèn sân trường lúc chạng vạng',
  question: 'Vì sao đèn sân trường nhấp nháy lúc chạng vạng?',
  grade: 8,
  subject: 'Công nghệ',
  series: null,
  objectives: [
    'Đọc được đồ thị tín hiệu cảm biến và trạng thái đèn trên cùng một trục.',
    'Giải thích được vì sao một ngưỡng làm đèn nhấp nháy khi ánh sáng dao động quanh ngưỡng đó.',
    'Cải tiến bộ điều khiển và dùng số liệu để chứng minh cải tiến có tác dụng.',
  ],
  request: '',
  setting: 'san-truong',
  experiment: { family: 'threshold-controller', boardId: 'arduino-nano', sensorId: 'anh-sang', actuatorId: 'den', sense: 0 },
  main: { title: 'Chạng vạng', samples: [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80] },
};
