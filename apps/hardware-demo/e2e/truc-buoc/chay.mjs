// SPDX-License-Identifier: MIT
// Nguồn góc do firmware mô phỏng phát, trên chính engine LabWired nằm trong gói cài đặt.
//
// Ở đây không tính con trượt đứng đâu, và không tin lời firmware: bước được đếm từ các sườn mà máy phân
// tích logic trong engine ghi trên chân STEP, chiều đọc từ mức chân DIR ngay lúc đó, thời điểm là chu kỳ
// của engine. Kết quả là LỆNH cho một trục. Không có động cơ, tải hay cảm biến nào, nên không phải phép đo.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setFlagsFromString } from 'node:v8';

setFlagsFromString('--no-turbo-inline-js-wasm-calls'); // lỗi V8 làm Node sập, xem apps/machlab/tools/node-engine.mjs

const HZ = 16e6;
const PADS = [2, 3].map((pin) => ({ kind: 'gpio', peripheral: 'portd', pin }));
const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex');
const plain = (v) => (v instanceof Map ? Object.fromEntries(Array.from(v, ([k, x]) => [k, plain(x)])) : Array.isArray(v) ? v.map(plain) : v);
const need = (ok, say) => { if (!ok) throw new Error(`Firmware một trục: ${say}`); };

/** Bật một bo mới, gửi các lệnh, trả về mọi sườn trên hai chân. `lab` là thư mục Mạch Lab của gói đã giải nén. */
export async function capture(lab, commands) {
  const read = (path) => readFileSync(join(lab, path));
  const { default: init, WasmSimulator } = await import(pathToFileURL(join(lab, 'apps/machlab/engine/labwired_wasm.js')));
  const wasm = read('apps/machlab/engine/labwired_wasm_bg.wasm');
  const [system, chip] = ['configs/systems/arduino-nano.yaml', 'configs/chips/atmega328p.yaml'].map((p) => read(p).toString('utf8'));
  const elf = readFileSync(join(import.meta.dirname, 'prebuilt/mot-truc.elf'));
  need(sha256(elf) === JSON.parse(readFileSync(join(import.meta.dirname, 'prebuilt/manifest.json'), 'utf8')).sha256, 'ELF không phải bản ghi trong manifest');
  await init({ module_or_path: wasm });
  const sim = WasmSimulator.new_from_config(system, chip, new Uint8Array(elf), {});
  try {
    const watch = plain(sim.watch_logic_signals(PADS));
    need(watch.length === 2 && watch.every((w) => w.value === false), 'hai chân không ở mức 0 lúc bật nguồn');
    const edges = [];
    const said = [];
    let cursor = 0;
    let text = '';
    const line = (budget) => {
      for (let used = 0; ; ) {
        const batch = plain(sim.read_logic_edges(cursor));
        need(!batch.dropped, `engine làm rơi ${batch.dropped} sườn`);
        cursor = batch.cursor;
        for (const e of batch.edges) edges.push([Number(e.cycle), e.ch === 0 ? 'STEP' : 'DIR', e.value ? 1 : 0]);
        text += String.fromCharCode(...sim.drain_uart_output());
        const end = text.indexOf('\n');
        if (end >= 0) { const got = text.slice(0, end); text = text.slice(end + 1); need(!text, 'trả lời thừa'); return got; }
        need(used < budget, `không trả lời sau ${used} chu kỳ`);
        const done = sim.step_batch(4000);
        need(done > 0, 'engine đứng yên');
        used += done;
      }
    };
    need(line(1.6e6) === 'A,1', 'lời chào lạ');
    for (const c of commands) { sim.feed_uart_input(new TextEncoder().encode(`${c}\n`)); said.push(line(1e8)); }
    return { schema: 'hardware-studio.axis-trace/v1', source: 'labwired-wasm', board: 'arduino-nano', cpuHz: HZ, pins: { STEP: 'PD2', DIR: 'PD3' }, commands, said, engineSha256: sha256(wasm), boardSha256: sha256(system, '\0', chip), elfSha256: sha256(elf), edges };
  } finally { sim.free(); }
}

/** Đọc lại vết chân thành từng bước. Vết thiếu, thừa hay đổi chiều giữa xung đều bị từ chối. */
export function steps(trace) {
  let [step, dir, last, at] = [0, 0, -1, 0];
  let turned = -Infinity;
  const all = [];
  for (const [cycle, pin, value] of trace.edges) {
    need(Number.isInteger(cycle) && cycle >= last, 'thời điểm đi lùi');
    last = cycle;
    if (pin === 'DIR') { need(step === 0 && value !== dir, 'đổi chiều giữa xung'); dir = value; turned = cycle; continue; }
    need(value !== step, 'mất một sườn của chân STEP');
    step = value;
    if (value) { need(cycle - turned >= 80, 'chiều chưa kịp ổn định 5 µs trước xung'); at += dir ? 1 : -1; all.push({ cycle, step: at }); }
  }
  need(step === 0, 'xung cuối chưa hạ');
  // Đối chiếu ba lời độc lập: lệnh gửi đi, số firmware trả về, và số sườn thật trên chân.
  const wanted = trace.commands.map(Number);
  need(all.length === wanted.reduce((n, w) => n + Math.abs(w), 0), `đếm được ${all.length} xung, khác số đã lệnh`);
  let sum = 0;
  wanted.forEach((w, i) => { sum += w; need(trace.said[i] === `T,${Math.abs(w)},${sum}`, `trả lời ${trace.said[i]} không khớp lệnh ${trace.commands[i]}`); });
  need(at === sum, 'vị trí theo chân khác vị trí theo lệnh');
  return all;
}

/** Lịch góc từ các bước, lấy mỗi `every` bước một mẫu và luôn giữ mẫu đầu, mẫu cuối và chỗ quay đầu. */
export function schedule(trace, { axis, homeDeg, direction, stepsPerTurn, every }) {
  const all = [{ cycle: 0, step: 0 }, ...steps(trace)];
  const kept = all.filter((x, i) => x.step % every === 0 || i === all.length - 1 || (i > 0 && Math.sign(x.step - all[i - 1].step) !== Math.sign(all[i + 1].step - x.step)));
  return { schema: 'hardware-studio.angle-schedule/v1', source: 'firmware', axis, homeDeg, direction, stepsPerTurn, samples: kept.map((x) => ({ tUs: Math.round((x.cycle * 1e6) / trace.cpuHz), step: x.step })) };
}
