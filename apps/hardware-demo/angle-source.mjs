// SPDX-License-Identifier: MIT
// Nguồn góc: lịch lệnh cho MỘT trục, ghi bằng số bước và thời điểm. Ở đây chỉ có lệnh cho trục dẫn; con
// trượt ở đâu là việc CAD3D giải. Lịch nào cũng khai mình từ đâu ra: "test" do ứng dụng tự đặt,
// "firmware" do firmware mô phỏng phát. Cả hai đều là lệnh, không phải phép đo, nên không có "measured".
import { createHash } from 'node:crypto';
import { Problem } from './problem.mjs';

export const SCHEDULE = 'hardware-studio.angle-schedule/v1';
const MOST = 1441;
const need = (ok, say) => { if (!ok) throw new Problem('input', say); };
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Góc của một bước. Tính thẳng từ số bước nên bước nào cũng ra lại đúng một góc, không cộng dồn. */
export const angleAt = (s, step) => s.homeDeg + (s.direction * step * 360) / s.stepsPerTurn;

/** Lịch thử chạy từ gốc tới hết giới hạn theo chiều đã chọn. Cùng đầu vào thì cùng từng byte. */
export function testSchedule({ stepsPerTurn, direction, every, speed }, driver) {
  need(whole(stepsPerTurn, 4, 1e6), 'Số bước mỗi vòng phải là số nguyên từ 4.');
  need([1, -1].includes(direction), 'Chiều phải là 1 hoặc −1.');
  need(whole(every, 1, 1e6), 'Số bước giữa hai mẫu phải là số nguyên từ 1.');
  need(Number.isFinite(speed) && speed > 0 && speed <= 3600, 'Tốc độ phải lớn hơn 0 và không quá 3600° mỗi giây.');
  const homeDeg = direction === 1 ? driver.min : driver.max;
  const last = Math.floor(((driver.max - driver.min) * stepsPerTurn) / 360 + 1e-9);
  const count = Math.floor(last / every) + 1;
  need(count >= 2 && count <= MOST, `Lịch phải có từ 2 tới ${MOST} mẫu; đang là ${count}. Đổi số bước giữa hai mẫu.`);
  const samples = Array.from({ length: count }, (_, k) => ({ tUs: Math.round((k * every * 360 * 1e6) / stepsPerTurn / speed), step: k * every }));
  return readSchedule({ schema: SCHEDULE, source: 'test', axis: driver.joint, homeDeg, direction, stepsPerTurn, samples }, driver);
}

/** Đọc một lịch, từ đâu tới cũng qua đây. Trả về cả các góc và mã SHA-256 của đúng những byte tải về được. */
export function readSchedule(s, driver) {
  need(s?.schema === SCHEDULE, `Không phải lịch ${SCHEDULE}.`);
  need(['test', 'firmware'].includes(s.source), 'Lịch phải khai nguồn là test hoặc firmware. Lệnh không phải phép đo.');
  need(s.axis === driver.joint, 'Lịch này dành cho trục khác.');
  need(whole(s.stepsPerTurn, 4, 1e6) && [1, -1].includes(s.direction) && Number.isFinite(s.homeDeg), 'Lịch thiếu số bước mỗi vòng, chiều hoặc góc gốc.');
  need(Array.isArray(s.samples) && s.samples.length >= 2 && s.samples.length <= MOST, `Lịch phải có từ 2 tới ${MOST} mẫu.`);
  s.samples.forEach((x, k) => need(whole(x?.tUs, 0, Number.MAX_SAFE_INTEGER) && Number.isInteger(x.step) && (k === 0 || x.tUs > s.samples[k - 1].tUs), `Mẫu ${k + 1} của lịch sai: thời điểm phải tăng dần, bước phải là số nguyên.`));
  const { schema, source, axis, homeDeg, direction, stepsPerTurn } = s;
  const clean = { schema, source, axis, homeDeg, direction, stepsPerTurn, samples: s.samples.map(({ tUs, step }) => ({ tUs, step })) };
  const angles = clean.samples.map((x) => angleAt(clean, x.step));
  need(angles.every((g) => g >= driver.min - 1e-9 && g <= driver.max + 1e-9), `Lịch đưa trục ra ngoài ${driver.min}° tới ${driver.max}°.`);
  const text = `${JSON.stringify(clean, null, 1)}\n`;
  return { ...clean, angles: angles.map((g) => Math.min(driver.max, Math.max(driver.min, g))), text, sha256: createHash('sha256').update(text).digest('hex') };
}
