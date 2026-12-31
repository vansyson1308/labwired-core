// SPDX-License-Identifier: MIT
// Kỳ vọng của bài đèn, viết riêng cho phép thử. Ứng dụng, firmware và gói không biết tệp này.
import assert from 'node:assert/strict';

/** Tắt lúc đầu, sáng khi dưới `low`, tắt từ `high` trở lên, ở giữa thì giữ. */
export const rule = (samples, low, high) => { let on = 0; return samples.map((v) => (on = v < low ? 1 : v >= high ? 0 : on)); };
/** Ba dãy với ngưỡng 40/60 và đáp án viết tay, để chính `rule` cũng bị kiểm. */
export const SERIES = [
  [[80, 51, 20, 51, 80], [0, 0, 1, 1, 0]],
  [[80, 40, 39, 40, 59, 60, 59], [0, 0, 1, 1, 1, 0, 0]],
  [[60, 39, 59, 60, 40, 39, 60], [0, 1, 1, 0, 0, 1, 0]],
];
/** Số mẫu trước, từng mẫu sau: dãy ngắn hơn không được lọt vì chỉ so phần có. */
export function lights(samples, outputs, leds) {
  assert.ok(samples.length > 0, 'Không có mẫu nào');
  assert.equal(outputs.length, samples.length, `Có ${samples.length} mẫu nhưng ${outputs.length} đầu ra`);
  assert.equal(leds.length, samples.length, `Có ${samples.length} mẫu nhưng ${leds.length} khung đèn`);
  for (let i = 0; i < samples.length; i += 1) assert.equal(Number(leds[i]), outputs[i], `Mẫu ${i + 1}`);
}
