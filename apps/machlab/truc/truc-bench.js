// SPDX-License-Identifier: MIT
// Trục mô phỏng: firmware thật trong engine LabWired, và một mô hình cơ cấu riêng đứng ngoài nó.
//
// Bốn thứ tách nhau và không thứ nào suy ra thứ nào:
//   lệnh        dòng chữ gửi cho firmware và câu nó trả lời
//   chân        các sườn STEP, DIR, EN, GOC mà máy phân tích logic trong engine ghi được
//   mô hình     góc thật của trục, chỉ đi theo sườn STEP; mất bước thì chỉ nó đổi, firmware không hay
//   công tắc    đọc góc của MÔ HÌNH rồi đặt mức chân GOC; không bao giờ lấy vị trí firmware đã lệnh
// Không có động cơ, tải, quán tính hay phép đo thật nào.
import { BenchError, plain } from '../src/core/bench.js';

export const HZ = 16e6;
export const AXIS_PROTOCOL = 1;
export const PINS = Object.freeze({ STEP: 'PD2', DIR: 'PD3', EN: 'PD4', HOME: 'PB0' });
export const CHANNELS = Object.keys(PINS);
const PADS = CHANNELS.map((c) => ({ kind: 'gpio', peripheral: `port${PINS[c][1].toLowerCase()}`, pin: Number(PINS[c][2]) }));
/** Xung ngắn nhất và thời gian DIR, EN phải yên trước xung, chu kỳ 16 MHz: 5 µs, đúng luật ghi trong firmware. */
export const SETUP_CYCLES = 80;
export const PULSE_CYCLES = 78; // _delay_us(5) là 80 chu kỳ, trừ hai chu kỳ của chính lệnh ghi cổng
/** Lô bước đủ nhỏ để công tắc kịp đổi trước nhịp kế, kể cả ở tốc độ nhanh nhất (3200 chu kỳ). */
const BATCH = 800;
/** Chờ một câu trả lời lâu hơn cả chương trình dài nhất được nhận (LIMITS.simulatedSeconds). Ngắn hơn thì một lượt quay chậm bị báo là firmware câm. */
export const REPLY_BUDGET = 10 * HZ;

export const mod360 = (deg) => ((deg % 360) + 360) % 360;

export class AxisBench {
  /**
   * @param WasmSimulator lớp do wasm-bindgen sinh ra
   * @param {{systemYaml: string, chipYaml: string, elf: Uint8Array}} spec
   * @param {{stepsPerTurn: number, startDeg: number, homeWindowDeg: number, drop?: {afterHome: number, count: number}|null, sensor?: {stuck: 0|1, afterHome: number}|null}} axis
   *   `drop` và `sensor` là lỗi tiêm vào mô hình, tính từ sau xung thứ `afterHome` kể từ lần về gốc gần nhất; -1 là ngay từ lúc bật nguồn.
   */
  constructor(WasmSimulator, spec, axis, breathe = async () => {}) {
    Object.assign(this, { WasmSimulator, spec, axis, breathe });
    this.base = 0; // chu kỳ của các lần bật nguồn trước
    this.hidden = 0; // bước thật của trục, tính từ góc lúc đầu
    this.sinceHome = -1;
    this.dropped = 0;
    this.edges = []; // [chu kỳ, kênh, mức]
    this.pulses = []; // mỗi xung: lúc nào, chiều, bước đã lệnh kể từ gốc, góc thật của mô hình ngay sau xung, có mất không
    this.log = [];
    this.commanded = null; // bước đã lệnh kể từ gốc, đếm trên chân; null là firmware chưa về gốc hoặc đã mất gốc
    this.turnsAtHome = 0;
    this.lag = 0; // công tắc đổi trễ nhất bao nhiêu chu kỳ sau xung
  }

  get angle() { return this.axis.startDeg + (this.hidden * 360) / this.axis.stepsPerTurn; }

  /** Mức công tắc theo góc thật; vùng gốc là [0, homeWindowDeg). Sai số dấu phẩy động không được làm nó nhảy. */
  get level() {
    const { sensor, homeWindowDeg } = this.axis;
    if (sensor && this.sinceHome >= sensor.afterHome) return sensor.stuck;
    const at = mod360(this.angle + 1e-7);
    return at < homeWindowDeg ? 1 : 0;
  }

  /** Bật nguồn. Lần sau là khởi động lại: firmware quên hết, trục vẫn đứng ở chỗ nó đang đứng. */
  boot() {
    if (this.sim) { this.base = this.now; this.sim.free(); }
    const { systemYaml, chipYaml, elf } = this.spec;
    this.sim = this.WasmSimulator.new_from_config(systemYaml, chipYaml, elf, {});
    Object.assign(this, { cursor: 0, text: '', sinceHome: -1, turned: -Infinity, enabledAt: -Infinity, commanded: null, levels: { STEP: 0, DIR: 0, EN: 0, HOME: 0 }, now: this.base });
    const watch = plain(this.sim.watch_logic_signals(PADS));
    CHANNELS.forEach((c, i) => { if (watch?.[i]?.value !== false) throw new BenchError('no-pad', `Chân ${PINS[c]} không ở mức 0 lúc bật nguồn: ${watch?.[i]?.error ?? watch?.[i]?.value}`); });
    this.#sense();
    this.log.push({ at: this.now, send: null, reply: null, repliedAt: null });
  }

  /** Gửi một dòng, chờ đúng một dòng trả lời. `stopAfter` là gửi lệnh dừng khi đã đếm được chừng ấy xung. */
  async command(line, { stopAfter = null } = {}) {
    const entry = { at: this.now, send: line, reply: null, repliedAt: null };
    this.log.push(entry);
    const from = this.pulses.length;
    if (/^(H|N|P0)/.test(line ?? '')) this.commanded = null;
    if (line !== null) this.sim.feed_uart_input(new TextEncoder().encode(`${line}\n`));
    let stopping = stopAfter === null;
    for (const began = this.now; ;) {
      for (let k = 0; k < 64; k += 1) {
        if (!this.sim.step_batch(BATCH)) throw new BenchError('stalled', 'Engine không chạy thêm được chu kỳ nào');
        this.#read();
        if (!stopping && this.pulses.length - from >= stopAfter) { stopping = true; entry.stopAt = this.now; this.sim.feed_uart_input(new Uint8Array([0x53])); }
        this.text += String.fromCharCode(...this.sim.drain_uart_output());
        const end = this.text.indexOf('\n');
        if (end < 0) continue;
        entry.reply = this.text.slice(0, end);
        entry.repliedAt = this.now;
        this.text = this.text.slice(end + 1);
        if (this.text) throw new BenchError('extra-output', `Firmware ghi thừa: ${JSON.stringify(this.text)}`);
        this.#heard(entry.reply);
        return entry.reply;
      }
      if (this.now - began > REPLY_BUDGET) throw new BenchError('timeout', `Firmware không trả lời lệnh ${line} sau ${REPLY_BUDGET / HZ} giây mô phỏng`);
      await this.breathe();
    }
  }

  dispose() { this.sim?.free(); this.sim = null; }

  /** Về gốc xong thì gốc của phép đếm là đây; hỏng thì không còn gốc nào. Số firmware tự khai phải khớp số sườn đếm trên chân. */
  #heard(reply) {
    const [kind, ...n] = reply.split(',');
    if (kind === 'H') Object.assign(this, { sinceHome: 0, commanded: 0, turnsAtHome: Math.round(this.angle / 360) });
    if ((kind === 'T' || kind === 'S') && Number(n[1]) !== this.commanded) throw new BenchError('count-mismatch', `Firmware khai vị trí ${n[1]}, đếm trên chân được ${this.commanded}`);
    if (kind === 'F') this.commanded = null;
  }

  #sense() { this.sim.set_board_io_input('home_switch', this.level === 1); }

  #read() {
    const batch = plain(this.sim.read_logic_edges(this.cursor));
    if (batch.dropped) throw new BenchError('edges-dropped', `Engine làm rơi ${batch.dropped} sườn`);
    this.cursor = batch.cursor;
    this.now = this.base + Number(batch.nowCycle);
    const was = this.pulses.length;
    for (const e of batch.edges) this.#edge(this.base + Number(e.cycle), CHANNELS[e.ch], e.value ? 1 : 0);
    if (this.pulses.length > was) this.lag = Math.max(this.lag, this.now - this.pulses.at(was).at);
    this.#sense();
  }

  /** Mô hình chỉ nghe sườn. DIR đọc ngay ở sườn lên của STEP; EN mức 1 thì động cơ không có điện, xung không quay được trục. */
  #edge(at, channel, value) {
    const last = this.edges.at(-1);
    if (last && at < last[0]) throw new BenchError('clock', 'Thời điểm của sườn đi lùi');
    if (this.levels[channel] === value) throw new BenchError('edge', `Mất một sườn của chân ${channel}`);
    this.levels[channel] = value;
    this.edges.push([at, channel, value]);
    if (channel === 'DIR') { if (this.levels.STEP) throw new BenchError('dir-hold', 'DIR đổi khi STEP đang ở mức 1'); this.turned = at; }
    if (channel === 'EN') this.enabledAt = at;
    if (channel !== 'STEP') return;
    if (!value) { if (at - this.raised < PULSE_CYCLES) throw new BenchError('short-pulse', `Xung chỉ dài ${at - this.raised} chu kỳ`); return; }
    this.raised = at;
    if (at - this.turned < SETUP_CYCLES || at - this.enabledAt < SETUP_CYCLES) throw new BenchError('dir-setup', 'DIR hoặc EN chưa yên đủ 5 µs trước xung');
    const way = this.levels.DIR ? 1 : -1;
    if (this.sinceHome >= 0) this.sinceHome += 1;
    const { drop } = this.axis;
    // Lỗi tiêm vào chỉ xảy ra một lần, liền nhau; về gốc lại không làm nó lặp lại.
    const faulty = Boolean(drop) && this.dropped < drop.count && this.sinceHome > drop.afterHome;
    if (faulty) this.dropped += 1;
    const lost = faulty || this.levels.EN === 1;
    if (!lost) this.hidden += way;
    if (this.commanded !== null) this.commanded += way;
    this.pulses.push({ at, way, command: this.commanded, model: this.angle - 360 * this.turnsAtHome, lost });
  }
}
