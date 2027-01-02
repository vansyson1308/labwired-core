// SPDX-License-Identifier: MIT
// Điều khiển một lần thử: khởi động máy mới, đưa từng mẫu, ghi kết quả.
// Nhịp PACE_MS chỉ là nhịp xem trên màn hình, không phải thời gian của MCU.
import { newId } from '../data/schema.js';

export const PACE_MS = 600; // dưới 2 lần đổi mỗi giây, tránh chớp nhanh

export class Runner {
  /**
   * @param engine EngineClient
   * @param {(state: object) => void} onChange
   * @param {(run: object) => void} onComplete
   */
  constructor(engine, onChange, onComplete) {
    this.engine = engine;
    this.onChange = onChange;
    this.onComplete = onComplete;
    this.epoch = 0;
    this.session = null;
    this.busy = null;
    this.state = { presetId: null, scenario: null, records: [], status: 'idle', playing: false, error: null };
  }

  #set(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  /** Đặt cấu hình và chuỗi. Xóa lần thử đang dở; máy cũ bị hủy, không tái dùng. */
  load(presetId, scenario) {
    this.epoch += 1;
    this.session?.close();
    this.session = null;
    this.busy = null;
    clearTimeout(this.timer);
    this.#set({ presetId, scenario, records: [], status: 'idle', playing: false, error: null });
  }

  reset() {
    this.load(this.state.presetId, this.state.scenario);
  }

  /** Một mẫu. Gọi chồng nhau thì trả về cùng một lời hứa, không gửi hai lệnh. */
  step() {
    this.busy ??= this.#step().finally(() => { this.busy = null; });
    return this.busy;
  }

  async #step() {
    if (this.state.status === 'done') return;
    const epoch = this.epoch;
    const { presetId, scenario } = this.state;
    try {
      if (!this.session) {
        this.#set({ status: 'starting', error: null });
        const session = await this.engine.open(presetId);
        if (epoch !== this.epoch) {
          session.close();
          return;
        }
        this.session = session;
      }
      const record = await this.session.sample(scenario.samples[this.state.records.length]);
      if (epoch !== this.epoch) return;
      const records = [...this.state.records, record];
      const done = records.length === scenario.samples.length;
      this.#set({ records, status: done ? 'done' : 'running', playing: this.state.playing && !done });
      if (done) {
        this.session.close();
        this.session = null;
        this.onComplete(this.#runRecord(records));
      }
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.session?.close();
      this.session = null;
      this.#set({ status: 'error', playing: false, records: [], error: error.message });
    }
  }

  async play() {
    if (this.state.playing || this.state.status === 'done') return;
    const epoch = this.epoch;
    this.#set({ playing: true });
    while (this.state.playing && epoch === this.epoch) {
      await this.step();
      if (!this.state.playing || epoch !== this.epoch) return;
      await new Promise((resolve) => { this.timer = setTimeout(resolve, PACE_MS); });
    }
  }

  pause() {
    this.#set({ playing: false });
  }

  #runRecord(records) {
    const { release } = this.engine;
    const { presetId, scenario } = this.state;
    return {
      id: newId('chay'),
      presetId,
      scenarioId: scenario.id,
      scenarioVersion: scenario.version,
      samples: records.map((r) => r.pct),
      adc: records.map((r) => r.adc),
      outputs: records.map((r) => r.after),
      provenance: provenanceOf(release, presetId),
    };
  }
}

export function provenanceOf(release, presetId) {
  return {
    engineCommit: release.engine.commit,
    engineSha256: release.engine.wasmSha256,
    elfSha256: release.presets.find((p) => p.id === presetId).sha256,
    boardSha256: release.boardSha256,
  };
}
