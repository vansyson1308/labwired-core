// SPDX-License-Identifier: MIT
// Danh mục năng lực. Đây là nơi DUY NHẤT quyết định bài học được dùng gì.
//
//   verified     có mô hình trong LabWired VÀ có kiểm thử đầu cuối của Mạch Lab
//                (ELF thật, engine thật). Được phép dựng bài.
//   engine-only  LabWired có mô hình, Mạch Lab chưa kiểm chứng. Không dựng.
//   unsupported  ngoài khả năng hoặc ngoài phạm vi an toàn. Không dựng.
//
// Thêm linh kiện: viết kiểm thử trước, rồi mới chuyển sang verified và ghi
// tệp kiểm thử vào evidence. Trong match, viết đủ dấu: bộ đọc tự nhận bản gõ
// không dấu; dấu = ở đầu nghĩa là chỉ nhận khi gõ đúng dấu.
// test/platform.test.mjs kiểm tra evidence có thật.

const EVIDENCE = ['test/engine.test.mjs', 'test/platform.test.mjs'];
const ANALOG_NOTE = 'Thang quy ước 0 đến 100, nối tuyến tính với 0 đến 5 V ở A0. Không mô phỏng đặc tính của cảm biến thật.';
const OUTPUT_NOTE = 'LED D13 đại diện cho thiết bị. Không mô phỏng mạch công suất.';

export const BOARDS = {
  'arduino-nano': {
    id: 'arduino-nano', status: 'verified', name: 'Arduino Nano', chip: 'ATmega328P, 16 MHz',
    system: 'configs/systems/arduino-nano.yaml', evidence: EVIDENCE,
    pins: { A0: { peripheral: 'adc', channel: 0 }, D13: { peripheral: 'portb', pin: 5, boardIo: 'status_led' } },
  },
};

const sensor = (id, name, words) => ({ id, name, status: 'verified', pin: 'A0', signal: 'analog-0-5v', evidence: EVIDENCE, note: ANALOG_NOTE, ...words });
export const SENSORS = {
  'anh-sang': sensor('anh-sang', 'Cảm biến ánh sáng', { quantity: 'Ánh sáng', low: 'Trời tối', high: 'Trời sáng', match: ['ánh sáng', 'độ sáng', 'cường độ sáng', 'quang trở', 'trời tối', 'trời sáng', '=khi tối', 'ban đêm', 'chạng vạng', 'ldr'] }),
  'do-am-dat': sensor('do-am-dat', 'Cảm biến độ ẩm đất', { quantity: 'Độ ẩm đất', low: 'Đất khô', high: 'Đất ẩm', match: ['độ ẩm đất', 'độ ẩm của đất', 'đất khô', 'đất ẩm', 'đất ướt'], implied: ['tưới cây', 'tưới nước', 'tưới tự động', 'tưới rau', 'tưới vườn'] }),
  'nhiet-do': sensor('nhiet-do', 'Cảm biến nhiệt độ', { quantity: 'Nhiệt độ', low: 'Trời lạnh', high: 'Trời nóng', match: ['nhiệt độ', 'cảm biến nhiệt', 'nhiệt kế', 'trời nóng', 'trời lạnh', 'trời rét', 'nóng lên', 'quá nóng', 'nóng quá', 'quá lạnh', 'lạnh quá', '=khi nóng', '=khi lạnh'] }),
};

const actuator = (id, name, match) => ({ id, name, status: 'verified', pin: 'D13', signal: 'digital-out', evidence: EVIDENCE, note: OUTPUT_NOTE, match });
export const ACTUATORS = {
  den: actuator('den', 'Đèn', ['đèn', 'bóng đèn', 'đèn led', 'led', 'chiếu sáng']),
  bom: actuator('bom', 'Máy bơm', ['máy bơm', 'bơm nước', 'bơm', 'tưới', 'tưới cây', 'tưới nước', 'tưới tự động', 'tưới rau', 'tưới vườn']),
  quat: actuator('quat', 'Quạt', ['quạt', 'thông gió']),
  suoi: actuator('suoi', 'Máy sưởi', ['máy sưởi', 'đèn sưởi', 'bóng đèn sưởi', 'lò sưởi', 'quạt sưởi', 'sưởi ấm', 'sưởi']),
};

/** Chiều điều khiển hợp lí cho từng cặp. Cặp không có ở đây thì không dựng tự động. */
export const PAIRINGS = [
  { sensorId: 'anh-sang', actuatorId: 'den', sense: 0 },
  { sensorId: 'do-am-dat', actuatorId: 'bom', sense: 0 },
  { sensorId: 'nhiet-do', actuatorId: 'quat', sense: 1 },
  { sensorId: 'nhiet-do', actuatorId: 'suoi', sense: 0 },
];

const engineOnly = (name, model, match) => ({ name, status: 'engine-only', model, match, reason: `LabWired có mô hình (${model}), nhưng Mạch Lab chưa kiểm chứng nó trong bài học.` });
const unsupported = (name, match, reason) => ({ name, status: 'unsupported', match, reason });

export const NOT_AVAILABLE = [
  engineOnly('Cảm biến siêu âm HC-SR04', 'configs/devices/hc_sr04.yaml', ['siêu âm', 'cảm biến siêu âm', 'hc-sr04', 'đo khoảng cách', 'cảm biến khoảng cách']),
  engineOnly('Cảm biến DHT11 hoặc DHT22', 'configs/devices/dht11.yaml', ['dht11', 'dht22', 'độ ẩm không khí', 'cảm biến độ ẩm không khí']),
  engineOnly('Động cơ một chiều', 'configs/devices/dc_motor.yaml', ['động cơ', 'motor', 'xe robot']),
  engineOnly('Servo', 'configs/devices/servo.yaml', ['servo']),
  engineOnly('Màn hình LCD', 'configs/devices/hd44780_pcf8574.yaml', ['lcd', 'màn hình', 'màn hình lcd', 'màn hình led']),
  engineOnly('Mô đun Bluetooth HC-05', 'configs/devices/hc-05.yaml', ['bluetooth', 'hc-05', 'hc05']),
  engineOnly('Bo họ ESP32', 'configs/systems (ESP32)', ['esp32', 'esp8266']),
  engineOnly('Màn hình LED 7 đoạn', 'configs/devices/seven_segment.yaml', ['led 7 đoạn', 'led 7 thanh', 'led bảy đoạn', 'đèn led 7 đoạn']),
  engineOnly('Cảm biến khí hoặc khói', 'configs/devices/mq6.yaml', ['khí gas', 'cảm biến khí', 'cảm biến khói', '=khói', 'mq-2', 'mq-6']),
  unsupported('Cảm biến chuyển động', ['cảm biến chuyển động', 'phát hiện chuyển động', 'phát hiện người', 'cảm biến hồng ngoại', 'pir'], 'Chưa có bài được kiểm chứng.'),
  unsupported('Cảm biến âm thanh', ['cảm biến âm thanh', 'tiếng vỗ tay', 'vỗ tay'], 'Chưa có bài được kiểm chứng.'),
  unsupported('Cửa, rèm hoặc khóa tự động', ['mở cửa', 'đóng cửa', 'cửa tự động', 'rèm', 'khóa cửa'], 'Cần động cơ hoặc servo, chưa có bài được kiểm chứng.'),
  unsupported('Điều hòa, tủ lạnh hoặc ti vi', ['điều hòa', 'máy lạnh', 'tủ lạnh', 'ti vi'], 'Mạch Lab chỉ có đèn, máy bơm, quạt và máy sưởi.'),
  unsupported('Điều chỉnh độ sáng hoặc tốc độ', ['điều chỉnh độ sáng', 'độ sáng của đèn', 'độ sáng đèn', 'tốc độ', 'nhanh hơn', 'chậm hơn', 'pwm'], 'Thiết bị trong bài chỉ có bật hoặc tắt.'),
  unsupported('Còi báo', ['còi báo', '=còi', 'chuông', 'buzzer', '=loa'], 'Chưa có đầu ra âm thanh được kiểm chứng.'),
  unsupported('Điện lưới hoặc rơ-le công suất', ['220v', '220 v', 'điện lưới', 'rơ le', 'relay'], 'Mạch Lab không mô phỏng và không điều khiển điện lưới.'),
  unsupported('Wi-Fi, camera hoặc nhận dạng hình ảnh', ['wifi', 'wi-fi', 'camera', 'nhận dạng', 'nhận diện', 'iot'], 'Ngoài phạm vi bản này.'),
  unsupported('Phản ứng hóa học', ['phản ứng', 'hóa chất', 'axit', 'bazơ', 'dung dịch', 'chuẩn độ'], 'LabWired mô phỏng vi điều khiển và mạch, không mô phỏng hóa học.'),
  unsupported('Quang hình, cơ học hoặc dao động', ['thấu kính', 'khúc xạ', 'con lắc', 'rơi tự do', 'ma sát', 'lò xo'], 'Bản này chưa có mô hình vật lí cho hiện tượng này.'),
  unsupported('Sinh học', ['tế bào', 'quang hợp', 'kính hiển vi', 'adn'], 'Bản này chưa có mô hình sinh học.'),
];

export function pairing(sensorId, actuatorId) {
  return PAIRINGS.find((p) => p.sensorId === sensorId && p.actuatorId === actuatorId) ?? null;
}

/** Từ ngữ hiển thị của một thí nghiệm. */
export function wordsFor({ sensorId, actuatorId, sense }) {
  const s = SENSORS[sensorId];
  const a = ACTUATORS[actuatorId];
  const name = a.name.toLowerCase();
  return {
    quantity: s.quantity,
    quantityLower: s.quantity.toLowerCase(),
    device: a.name,
    deviceLower: name,
    low: s.low,
    high: s.high,
    wrongLow: `${s.low} mà ${name} vẫn ${sense ? 'bật' : 'tắt'}`,
    wrongHigh: `${s.high} mà ${name} vẫn ${sense ? 'tắt' : 'bật'}`,
    meets: `${s.low}: ${name} ${sense ? 'tắt' : 'bật'}. ${s.high}: ${name} ${sense ? 'bật' : 'tắt'}. Không đổi qua đổi lại ở giữa.`,
  };
}
