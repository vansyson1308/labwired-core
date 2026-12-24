// SPDX-License-Identifier: MIT
// Cầu nối giữa một WasmSimulator của LabWired và bài học.
//
// Lớp này KHÔNG chứa luật bật/tắt đèn. Nó chỉ đặt điện áp lên A0, gửi lệnh lấy
// mẫu, rồi đọc lại bốn nguồn độc lập về chân PB5: quyết định firmware ghi ra
// UART, chân firmware tự đọc lại (PINB), LED status_led theo manifest của bo,
// và các cạnh do máy phân tích logic trong engine ghi. Bốn nguồn phải khớp.
//
// Tệp dùng chung cho Web Worker và cho kiểm thử Node, nên không động tới DOM.

/** 100% của thang sáng quy ước = 5000 mV = AVcc. Không phải lux. */
export const FULL_SCALE_MV = 5000;
export const ADC_MAX = 1023;

/** Trần cho mỗi lô bước và cho mỗi mẫu, tính theo chu kỳ 16 MHz. */
export const BATCH_CYCLES = 4000;
export const SAMPLE_BUDGET_CYCLES = 400000; // 25 ms mô phỏng
export const BOOT_BUDGET_CYCLES = 1600000; // 100 ms mô phỏng

const SAMPLE_COMMAND = new Uint8Array([0x73]); // 's'
const PAD = [{ kind: 'gpio', peripheral: 'portb', pin: 5 }];

/** serde-wasm-bindgen trả Map cho mọi đối tượng JSON; đổi về object thường. */
export function plain(value) {
  if (value instanceof Map) return Object.fromEntries(Array.from(value, ([k, v]) => [k, plain(v)]));
  return Array.isArray(value) ? value.map(plain) : value;
}

export class BenchError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BenchError';
    this.code = code;
  }
}

export function pctToMillivolts(pct) {
  return Math.round((pct * FULL_SCALE_MV) / 100);
}

/** Mã ADC 10 bit mà datasheet cho với điện áp này (Vin*1024/Vref, bão hòa 1023). */
export function expectedAdcCode(mv) {
  return Math.min(ADC_MAX, Math.floor((mv * 1024) / FULL_SCALE_MV));
}

/** Chạy máy cho tới khi firmware gửi trọn một dòng. host giữ sim và lineBuffer. */
export function runUntilLine(host, budget) {
  let used = 0;
  for (;;) {
    const bytes = host.sim.drain_uart_output();
    for (const b of bytes) host.lineBuffer += String.fromCharCode(b);
    const end = host.lineBuffer.indexOf('\n');
    if (end >= 0) {
      const line = host.lineBuffer.slice(0, end);
      host.lineBuffer = host.lineBuffer.slice(end + 1);
      if (host.lineBuffer) throw new BenchError('extra-output', `Firmware ghi thừa: ${JSON.stringify(host.lineBuffer)}`);
      return line;
    }
    if (used >= budget) throw new BenchError('timeout', `Firmware không trả lời sau ${used} chu kỳ`);
    const done = host.sim.step_batch(BATCH_CYCLES);
    if (!done) throw new BenchError('stalled', 'Engine không chạy thêm được chu kỳ nào');
    used += done;
  }
}

export class Bench {
  /**
   * @param WasmSimulator lớp do wasm-bindgen sinh ra
   * @param {{systemYaml: string, chipYaml: string, elf: Uint8Array, preset: {id: string, sense: number, onCode: number, offCode: number}, protocol: number}} spec
   */
  constructor(WasmSimulator, spec) {
    this.spec = spec;
    this.sim = WasmSimulator.new_from_config(spec.systemYaml, spec.chipYaml, spec.elf, {});
    this.lineBuffer = '';
    this.count = 0;
    this.lamp = 0;
    this.pad = 0; // mức PB5 theo máy phân tích logic, không theo lời firmware
    this.cycle = 0;
    this.cursor = 0;
  }

  /** Bật nguồn từ trạng thái đầu và đọc lời chào của firmware. */
  boot() {
    const watch = plain(this.sim.watch_logic_signals(PAD));
    // value là mức hiện tại của chân; null nghĩa là engine không gắn được đầu đo.
    if (typeof watch?.[0]?.value !== 'boolean') {
      throw new BenchError('no-pad', `Không theo dõi được chân PB5: ${watch?.[0]?.error ?? 'không có dữ liệu'}`);
    }
    this.pad = watch[0].value ? 1 : 0;
    // Đặt A0 rõ ràng trước lệnh đầu tiên: chân thả nổi trong engine đọc 512.
    this.sim.set_adc_channel_millivolts('adc', 0, 0);
    const line = runUntilLine(this, BOOT_BUDGET_CYCLES);
    const match = /^B,(\d+),([01]),(\d+),(\d+)$/.exec(line);
    if (!match) throw new BenchError('bad-banner', `Lời chào lạ từ firmware: ${JSON.stringify(line)}`);
    const [protocol, sense, onCode, offCode] = match.slice(1).map(Number);
    const { preset } = this.spec;
    if (protocol !== this.spec.protocol) throw new BenchError('bad-protocol', `Giao thức firmware ${protocol}, cần ${this.spec.protocol}`);
    if (sense !== preset.sense || onCode !== preset.onCode || offCode !== preset.offCode) {
      throw new BenchError('wrong-firmware', `ELF ${preset.id} báo ${sense}/${onCode}/${offCode}, manifest ghi ${preset.sense}/${preset.onCode}/${preset.offCode}`);
    }
    const { edges } = this.#edges();
    if (edges.length || this.#led()) throw new BenchError('lamp-not-off', 'Đèn không ở trạng thái tắt khi khởi động');
    return { protocol, sense, onCode, offCode, cycle: this.cycle };
  }

  /** Một mẫu theo phần trăm của thang sáng quy ước. */
  samplePct(pct) {
    return { pct, ...this.sampleMillivolts(pctToMillivolts(pct)) };
  }

  /** Một mẫu: đặt điện áp, gửi đúng một lệnh, chờ đúng một dòng nhật ký. */
  sampleMillivolts(mv) {
    this.sim.set_adc_channel_millivolts('adc', 0, mv);
    this.sim.feed_uart_input(SAMPLE_COMMAND);
    const line = runUntilLine(this, SAMPLE_BUDGET_CYCLES);
    const match = /^D,(\d+),(\d+),([01]),([01]),([01])$/.exec(line);
    if (!match) throw new BenchError('bad-record', `Dòng nhật ký lạ: ${JSON.stringify(line)}`);
    const [n, adc, before, after, pin] = match.slice(1).map(Number);

    if (n !== this.count + 1) throw new BenchError('sequence', `Firmware báo mẫu ${n}, đang chờ mẫu ${this.count + 1}`);
    if (adc !== expectedAdcCode(mv)) throw new BenchError('adc-mismatch', `Mẫu ${n}: ${mv} mV đọc ra ${adc}, cần ${expectedAdcCode(mv)}`);
    if (before !== this.lamp) throw new BenchError('state-mismatch', `Mẫu ${n}: trạng thái trước không nối tiếp mẫu ${n - 1}`);

    const { edges } = this.#edges();
    const led = this.#led() ? 1 : 0;
    const wantEdges = before === after ? 0 : 1;
    if (edges.length) this.pad = edges.at(-1).value ? 1 : 0;
    if (edges.length !== wantEdges || this.pad !== after || (wantEdges && Number(edges[0].value) !== after) || pin !== after || led !== after) {
      throw new BenchError('pin-mismatch', `Mẫu ${n}: nhật ký ghi ${after}, PINB ${pin}, status_led ${led}, số cạnh ${edges.length}`);
    }
    this.count = n;
    this.lamp = after;
    // pin, led, pad là ba cách đọc PB5; after là quyết định firmware ghi ra UART.
    return { n, mv, adc, before, after, pin, led, pad: this.pad, cycle: this.cycle, edgeCycle: wantEdges ? edges[0].cycle : null };
  }

  dispose() {
    this.sim?.free();
    this.sim = null;
  }

  #led() {
    const states = plain(this.sim.get_board_io_states());
    const led = states?.find((s) => s.id === 'status_led');
    if (!led) throw new BenchError('no-led', 'Manifest của bo không có status_led');
    return led.active;
  }

  #edges() {
    const batch = plain(this.sim.read_logic_edges(this.cursor));
    if (batch.dropped) throw new BenchError('edges-dropped', `Engine làm rơi ${batch.dropped} cạnh`);
    this.cursor = batch.cursor;
    this.cycle = batch.nowCycle;
    return batch;
  }
}
