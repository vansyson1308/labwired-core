// SPDX-License-Identifier: MIT
// Vài worker dùng chung, có hàng chờ giới hạn và hạn giờ cho mỗi lần gọi.

const fail = (code, message) => Object.assign(new Error(message), { code });

export class EnginePool {
  constructor(createEngine, { size, maxWaiting, timeoutMs }) {
    this.free = Array.from({ length: size }, createEngine);
    this.engines = [...this.free];
    this.waiting = [];
    this.maxWaiting = maxWaiting;
    this.timeoutMs = timeoutMs;
  }

  /** @param {(engine, signal: AbortSignal) => Promise} job */
  async run(job, clientSignal) {
    const late = new AbortController();
    const timer = setTimeout(() => late.abort(fail('timeout', `Quá ${this.timeoutMs / 1000} giây, đã dừng`)), this.timeoutMs);
    const signal = clientSignal ? AbortSignal.any([clientSignal, late.signal]) : late.signal;
    let engine;
    try {
      engine = await this.#take(signal);
      return await job(engine, signal);
    } catch (error) {
      throw late.signal.aborted ? late.signal.reason : error;
    } finally {
      clearTimeout(timer);
      if (engine) this.#give(engine);
    }
  }

  #take(signal) {
    signal.throwIfAborted();
    if (this.free.length) return this.free.pop();
    if (this.waiting.length >= this.maxWaiting) throw fail('busy', `Đang chạy ${this.engines.length} phiên và ${this.maxWaiting} phiên chờ. Thử lại sau.`);
    return new Promise((resolve, reject) => {
      const waiter = { resolve: (engine) => { signal.removeEventListener('abort', drop); resolve(engine); } };
      const drop = () => { this.waiting.splice(this.waiting.indexOf(waiter), 1); reject(signal.reason); };
      signal.addEventListener('abort', drop, { once: true });
      this.waiting.push(waiter);
    });
  }

  #give(engine) {
    const next = this.waiting.shift();
    if (next) next.resolve(engine);
    else this.free.push(engine);
  }

  dispose() {
    for (const engine of this.engines) engine.dispose();
  }
}
