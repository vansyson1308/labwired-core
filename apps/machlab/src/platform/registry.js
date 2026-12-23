// SPDX-License-Identifier: MIT
// Danh mục năng lực. Đây là nơi DUY NHẤT quyết định bài học được dùng gì.
//
//   verified     có mô hình trong LabWired VÀ có kiểm thử đầu cuối của Mạch Lab
//                (ELF thật, engine thật). Được phép dựng bài.
//   engine-only  LabWired có mô hình, Mạch Lab chưa kiểm chứng. Không dựng.
//   unsupported  ngoài khả năng hoặc ngoài phạm vi an toàn. Không dựng.
//
// Thêm linh kiện: viết kiểm thử trước, rồi mới chuyển sang verified và ghi
// tệp kiểm thử vào evidence. test/platform.test.mjs kiểm tra evidence có thật.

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
  'anh-sang': sensor('anh-sang', 'Cảm biến ánh sáng', { quantity: 'Ánh sáng', low: 'Trời tối', high: 'Trời sáng', match: ['anh sang', 'quang tro', 'troi toi', 'chang vang', 'ldr'] }),
  'do-am-dat': sensor('do-am-dat', 'Cảm biến độ ẩm đất', { quantity: 'Độ ẩm đất', low: 'Đất khô', high: 'Đất ẩm', match: ['do am dat', 'dat kho', 'tuoi cay', 'tuoi nuoc', 'tuoi tu dong'] }),
  'nhiet-do': sensor('nhiet-do', 'Cảm biến nhiệt độ', { quantity: 'Nhiệt độ', low: 'Trời lạnh', high: 'Trời nóng', match: ['nhiet do', 'troi nong', 'troi lanh', 'nong len', 'qua nong'] }),
};

const actuator = (id, name, match) => ({ id, name, status: 'verified', pin: 'D13', signal: 'digital-out', evidence: EVIDENCE, note: OUTPUT_NOTE, match });
export const ACTUATORS = {
  den: actuator('den', 'Đèn', ['den']),
  bom: actuator('bom', 'Máy bơm', ['may bom', 'bom nuoc', 'tuoi']),
  quat: actuator('quat', 'Quạt', ['quat']),
  suoi: actuator('suoi', 'Máy sưởi', ['may suoi', 'den suoi', 'suoi am']),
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
  engineOnly('Cảm biến siêu âm HC-SR04', 'configs/devices/hc_sr04.yaml', ['sieu am', 'hc-sr04', 'do khoang cach']),
  engineOnly('Cảm biến DHT11 hoặc DHT22', 'configs/devices/dht11.yaml', ['dht11', 'dht22', 'do am khong khi']),
  engineOnly('Động cơ một chiều', 'configs/devices/dc_motor.yaml', ['dong co', 'motor', 'xe robot']),
  engineOnly('Servo', 'configs/devices/servo.yaml', ['servo']),
  engineOnly('Màn hình LCD', 'configs/devices/hd44780_pcf8574.yaml', ['lcd', 'man hinh']),
  engineOnly('Mô đun Bluetooth HC-05', 'configs/devices/hc-05.yaml', ['bluetooth', 'hc-05']),
  engineOnly('Bo họ ESP32', 'configs/systems (ESP32)', ['esp32', 'esp8266']),
  unsupported('Còi báo', ['coi bao', 'coi', 'buzzer', 'loa'], 'Chưa có đầu ra âm thanh được kiểm chứng.'),
  unsupported('Điện lưới hoặc rơ-le công suất', ['220v', '220 v', 'dien luoi', 'ro le', 'ro-le', 'relay'], 'Mạch Lab không mô phỏng và không điều khiển điện lưới.'),
  unsupported('Wi-Fi, camera hoặc nhận dạng hình ảnh', ['wifi', 'wi-fi', 'camera', 'nhan dang', 'iot'], 'Ngoài phạm vi bản này.'),
  unsupported('Phản ứng hóa học', ['phan ung', 'hoa chat', 'axit', 'bazo', 'dung dich', 'chuan do'], 'LabWired mô phỏng vi điều khiển và mạch, không mô phỏng hóa học.'),
  unsupported('Quang hình, cơ học hoặc dao động', ['thau kinh', 'khuc xa', 'con lac', 'roi tu do', 'ma sat', 'lo xo'], 'Bản này chưa có mô hình vật lí cho hiện tượng này.'),
  unsupported('Sinh học', ['te bao', 'quang hop', 'kinh hien vi', 'adn'], 'Bản này chưa có mô hình sinh học.'),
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
