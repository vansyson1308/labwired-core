// SPDX-License-Identifier: MIT
// Cổng kiểm chứng: không bài nào được trình bày trước khi ELF của nó chạy qua
// đây trong engine LabWired thật.
//
// Kỳ vọng dưới đây suy ra từ NGHĨA của bài (vùng rõ thì thiết bị phải thế nào)
// và từ quy ước ngưỡng công bố. Chúng chỉ dùng để kiểm, không bao giờ là nguồn
// của hình ảnh học sinh nhìn thấy.
import { observe } from '../core/observe.js';
import { ADC_MAX } from '../core/bench.js';
import { BOARDS, SENSORS, ACTUATORS } from './registry.js';
import { buildCircuit, checkCircuit } from './circuit.js';
import { FIRST_OFF, FIRST_ON, compileLesson, thresholdChoices } from './lesson.js';

export const presetIdFor = (sense, on, off) => `${sense ? 'cao-' : ''}bat${on}-tat${off}`;

/**
 * @param lesson đặc tả bài học
 * @param release {presets, boardIo, engine, boardSha256}
 * @param run (presetId, samples) => Promise<{adc: number[], outputs: number[]}>
 * @param {(check: object) => void=} onCheck báo tiến độ
 */
export async function verifyLesson(lesson, release, run, onCheck = () => {}) {
  const checks = [];
  const add = (id, label, ok, detail) => {
    const check = { id, label, ok, detail };
    checks.push(check);
    onCheck(check);
    return ok;
  };
  const finish = (solutions = []) => ({
    ok: checks.every((c) => c.ok),
    checks,
    solutions,
    engine: { commit: release.engine.commit, wasmSha256: release.engine.wasmSha256, boardSha256: release.boardSha256 },
  });

  let c;
  try {
    c = compileLesson(lesson);
  } catch (error) {
    add('dac-ta', 'Đặc tả hợp lệ, chỉ dùng linh kiện đã kiểm chứng', false, error.message);
    return finish();
  }
  const { sense, sensorId, actuatorId, boardId } = c.experiment;
  add('dac-ta', 'Đặc tả hợp lệ, chỉ dùng linh kiện đã kiểm chứng', true, `${SENSORS[sensorId].name}, ${BOARDS[boardId].name}, ${ACTUATORS[actuatorId].name.toLowerCase()}`);

  const wiring = checkCircuit(buildCircuit(c.experiment), release.boardIo);
  if (!add('noi-day', 'Sơ đồ nối dây khớp manifest của bo', !wiring.length, wiring.join('; ') || 'Cảm biến vào A0, D13 ra thiết bị')) return finish();

  const choices = thresholdChoices(sense);
  const ids = choices.on.flatMap((on) => choices.off.map((off) => presetIdFor(sense, on, off)));
  const missing = ids.filter((id) => !release.presets.some((p) => p.id === id && p.sense === sense));
  if (!add('firmware', 'Có đủ firmware đã biên dịch', !missing.length, missing.length ? `Thiếu ${missing.join(', ')}` : `${ids.length} cấu hình từ cùng một nguồn C`)) return finish();

  const first = presetIdFor(sense, FIRST_ON, FIRST_OFF);
  const { onCode } = release.presets.find((p) => p.id === first);

  try {
    // 1. Hai vùng rõ, kể cả bắt đầu ở vùng ngược lại.
    const clear = await run(first, [80, 20, 80, 20, 80]);
    const want = sense ? [1, 0, 1, 0, 1] : [0, 1, 0, 1, 0];
    if (!add('hai-vung', 'Hai vùng rõ cho kết quả đúng nghĩa của bài', clear.outputs.join() === want.join(), `${c.words.device}: ${clear.outputs.join(', ')} khi đầu vào là 80, 20, 80, 20, 80`)) return finish();

    // 2. Ngay sát ngưỡng: 49 và 50 nằm hai phía của mốc 50.
    const edge = await run(first, [49, 50, 49, 50]);
    const edgeOk = edge.adc[0] < onCode && edge.adc[1] >= onCode && edge.adc.every((v) => v <= ADC_MAX) && edge.outputs.join() === (sense ? [0, 1, 0, 1] : [1, 0, 1, 0]).join();
    if (!add('sat-nguong', 'Đúng ngay sát ngưỡng', edgeOk, `A0 đọc ${edge.adc[0]} ở mức 49 và ${edge.adc[1]} ở mức 50; mốc trong firmware là ${onCode}`)) return finish();

    // 3. Có vấn đề để khám phá: cấu hình đầu phải đổi qua đổi lại ở chuỗi chính.
    const before = await run(first, c.scenario.samples);
    const seen = observe(c.scenario.samples, before.outputs, sense);
    if (!add('co-van-de', 'Cấu hình ban đầu lộ ra vấn đề cần cải tiến', seen.conclusive && seen.noisy.length > 0, `${c.words.device} đổi trạng thái ${seen.changesAt.length} lần`)) return finish();

    // 4. Có lời giải, và không chỉ một: chạy mọi cấu hình qua mọi ca.
    const solutions = [];
    for (const id of ids) {
      let good = true;
      for (const s of [c.scenario, ...c.cases]) {
        const r = await run(id, s.samples);
        if (!observe(s.samples, r.outputs, sense).meets) { good = false; break; }
      }
      if (good) solutions.push(id);
    }
    if (!add('co-loi-giai', 'Học sinh có thể cải tiến trong bộ thẻ có sẵn', solutions.length > 0, `${solutions.length} trong ${ids.length} cấu hình đạt mọi ca`)) return finish();

    // 5. Lặp lại được sau khi khởi động lại máy.
    const again = await Promise.all([1, 2, 3].map(() => run(first, c.scenario.samples)));
    add('lap-lai', 'Chạy lại từ đầu cho cùng kết quả', again.every((r) => r.outputs.join() === before.outputs.join() && r.adc.join() === before.adc.join()), '3 lần khởi động lại');
    return finish(solutions);
  } catch (error) {
    add('engine', 'Engine chạy hết các ca', false, error.message);
    return finish();
  }
}
