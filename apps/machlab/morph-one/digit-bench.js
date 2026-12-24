// SPDX-License-Identifier: MIT
// Cầu nối giữa engine LabWired và firmware chữ số. Không có bảng hình chữ số ở
// đây: mặt nạ luôn là mức của bảy chân, do máy phân tích logic trong engine ghi.
//
// Bảy đoạn nằm trên hai cổng, ghi bằng hai lệnh, nên có một chu kỳ chữ số bị xé.
// Vì vậy chỉ chụp sau khi firmware báo đã ghi xong, và đòi mọi cạnh của một mẫu
// nằm sát nhau.
import { BenchError, plain, runUntilLine } from '../src/core/bench.js';

/** Thứ tự bit của mặt nạ: a là bit 0, g là bit 6. */
export const SEGMENTS = 'abcdefg';
export const PINS = Object.freeze(['PD2', 'PD3', 'PD4', 'PD5', 'PD6', 'PD7', 'PB0']);
export const DIGIT_PROTOCOL = 1;
/** Hai lệnh ghi cổng nằm sát nhau. Cạnh xa hơn thế là đoạn tới muộn. */
export const MAX_SPREAD_CYCLES = 4;
const BOOT_BUDGET_CYCLES = 1600000; // 100 ms mô phỏng
const DIGIT_BUDGET_CYCLES = 400000; // 25 ms mô phỏng

const PADS = PINS.map((pin) => ({ kind: 'gpio', peripheral: `port${pin[1].toLowerCase()}`, pin: Number(pin[2]) }));
const show = (mask) => `${SEGMENTS.replace(/./g, (s, i) => ((mask >> i) & 1 ? s : '-'))} (${mask})`;

export class DigitBench {
  /** @param WasmSimulator lớp do wasm-bindgen sinh ra */
  constructor(WasmSimulator, { systemYaml, chipYaml, elf }) {
    this.sim = WasmSimulator.new_from_config(systemYaml, chipYaml, elf, {});
    this.lineBuffer = '';
    this.count = 0;
    this.levels = PINS.map(() => 0);
    this.drive = PINS.map(() => null);
    this.cursor = 0;
    this.stateCursor = 0;
  }

  /** Bật nguồn; mọi đoạn phải tắt và cả bảy chân phải là đầu ra. */
  boot() {
    const watch = plain(this.sim.watch_logic_signals(PADS));
    PINS.forEach((pin, i) => {
      if (typeof watch?.[i]?.value !== 'boolean') throw new BenchError('no-pad', `Engine không đọc được chân ${pin}: ${watch?.[i]?.error ?? 'không có dữ liệu'}`);
      this.levels[i] = watch[i].value ? 1 : 0;
    });
    const line = runUntilLine(this, BOOT_BUDGET_CYCLES);
    if (line !== `M,${DIGIT_PROTOCOL}`) throw new BenchError('bad-banner', `Lời chào lạ từ firmware: ${JSON.stringify(line)}`);
    const { edges } = this.#edges();
    if (edges.length || this.#mask()) throw new BenchError('not-dark', 'Chữ số không tắt hết khi khởi động');
    this.#checkDriven('Khởi động');
  }

  /** Một chữ số: gửi đúng một byte, chờ đúng một dòng xác nhận, rồi mới chụp. */
  digit(value) {
    if (!Number.isInteger(value) || value < 0 || value > 9) throw new BenchError('bad-digit', `Chữ số phải từ 0 đến 9, nhận ${value}`);
    const n = this.count + 1;
    const where = `Mẫu ${n}`;
    if (this.#edges().edges.length) throw new BenchError('late-edge', `${where}: chân còn đổi sau khi firmware đã xác nhận mẫu trước`);
    this.sim.feed_uart_input(new Uint8Array([0x30 + value]));
    const line = runUntilLine(this, DIGIT_BUDGET_CYCLES);
    const match = /^S,(\d+),(\d),(\d+),(\d+)$/.exec(line);
    if (!match) throw new BenchError('bad-record', `${where}: dòng nhật ký lạ ${JSON.stringify(line)}`);
    const [gotN, gotDigit, wrote, readBack] = match.slice(1).map(Number);
    if (gotN !== n || gotDigit !== value) throw new BenchError('sequence', `${where}: firmware xác nhận mẫu ${gotN}, chữ số ${gotDigit}, trong khi đã gửi chữ số ${value}`);

    const before = this.#mask();
    const { edges, nowCycle } = this.#edges();
    const moved = new Set(edges.map((e) => e.ch));
    if (moved.size !== edges.length) throw new BenchError('glitch', `${where}: có chân đổi mức hơn một lần`);
    const spread = edges.length ? edges.at(-1).cycle - edges[0].cycle : 0;
    if (spread > MAX_SPREAD_CYCLES) throw new BenchError('torn', `${where}: các đoạn đổi lệch nhau ${spread} chu kỳ, tối đa ${MAX_SPREAD_CYCLES}`);
    const mask = this.#mask();
    if (mask !== wrote || mask !== readBack) throw new BenchError('pin-mismatch', `${where}: chân là ${show(mask)}, firmware định ghi ${show(wrote)}, tự đọc lại ${show(readBack)}`);
    this.#checkDriven(where);
    this.count = n;
    return { n, digit: value, mask, wrote, readBack, changed: before ^ mask, spreadCycles: spread, settledCycle: edges.at(-1)?.cycle ?? null, cycle: nowCycle };
  }

  /** Sau mẫu cuối: chạy thêm một đoạn, chân phải đứng yên. */
  settle() {
    this.sim.step_batch(4000);
    if (this.#edges().edges.length) throw new BenchError('late-edge', `Chân còn đổi sau mẫu cuối ${this.count}`);
  }

  dispose() {
    this.sim?.free();
    this.sim = null;
  }

  #mask() {
    return this.levels.reduce((mask, level, i) => mask | (level << i), 0);
  }

  #edges() {
    const batch = plain(this.sim.read_logic_edges(this.cursor));
    if (batch.dropped) throw new BenchError('edges-dropped', `Engine làm rơi ${batch.dropped} cạnh`);
    this.cursor = batch.cursor;
    for (const e of batch.edges) this.levels[e.ch] = e.value ? 1 : 0;
    return batch;
  }

  /** Chân thả nổi cũng đọc ra 0, nên phải hỏi engine chân có được lái không. */
  #checkDriven(where) {
    const batch = plain(this.sim.read_logic_states(this.stateCursor));
    if (batch.dropped) throw new BenchError('edges-dropped', `Engine làm rơi ${batch.dropped} trạng thái`);
    if (this.stateCursor === 0) this.drive = [...batch.initial];
    this.stateCursor = batch.cursor;
    for (const e of batch.edges) this.drive[e.ch] = e.state;
    this.drive.forEach((state, i) => {
      if (state !== String(this.levels[i])) throw new BenchError('not-driven', `${where}: chân ${PINS[i]} ở trạng thái ${state ?? 'không rõ'}, cần ${this.levels[i]}`);
    });
  }
}
