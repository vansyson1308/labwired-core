// SPDX-License-Identifier: MIT
// Phía giao diện của Web Worker. Tự khởi động lại worker nếu nó treo.
const WATCHDOG_MS = 30000;

export class EngineClient {
  /** @param {{createWorker: () => Worker, loadAssets: () => Promise<object>}} source */
  constructor(source, { watchdogMs = WATCHDOG_MS } = {}) {
    this.source = source;
    this.watchdogMs = watchdogMs;
    this.pending = new Map();
    this.next = 1;
    this.ready = null;
  }

  /** Nạp engine một lần. Lỗi thì lần gọi sau nạp lại. */
  init() {
    this.ready ??= this.#start().catch((error) => {
      this.#teardown(error);
      throw error;
    });
    return this.ready;
  }

  async #start() {
    const t0 = performance.now();
    const assets = await this.source.loadAssets();
    const loadMs = performance.now() - t0;
    this.release = assets.release;
    this.worker = this.source.createWorker();
    this.worker.onmessage = ({ data }) => {
      const waiter = this.pending.get(data.id);
      if (!waiter) return;
      this.pending.delete(data.id);
      clearTimeout(waiter.timer);
      if (data.ok) waiter.resolve(data.result);
      else waiter.reject(Object.assign(new Error(data.message), { code: data.code }));
    };
    this.worker.onerror = (event) => this.#teardown(new Error(event.message || 'Worker dừng bất ngờ'));
    const { initMs } = await this.#send('init', assets).promise;
    this.timing = { loadMs, initMs, readyMs: performance.now() - t0 };
    return this.timing;
  }

  #teardown(error) {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    for (const waiter of this.pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.pending.clear();
  }

  #send(op, payload = {}) {
    const id = this.next++;
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#teardown(Object.assign(new Error('Engine không trả lời, đã khởi động lại'), { code: 'hung' }));
      }, this.watchdogMs);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ id, op, ...payload });
    });
    return { id, promise };
  }

  async open(presetId) {
    await this.init();
    const { sessionId, boot } = await this.#send('open', { presetId }).promise;
    return {
      boot,
      sample: (pct) => this.#send('sample', { sessionId, pct }).promise,
      close: () => (this.worker ? this.#send('close', { sessionId }).promise.catch(() => {}) : Promise.resolve()),
    };
  }

  /** Tắt worker. Lần gọi sau tự mở worker mới. */
  dispose() {
    this.#teardown(Object.assign(new Error('Engine đã tắt'), { code: 'closed' }));
  }

  /**
   * @param {AbortSignal=} signal
   * @param {{identify?: boolean}=} options identify: kèm mã băm của engine, ELF và bo đang chạy
   */
  async run(presetId, samples, signal, { identify = false } = {}) {
    await this.init();
    signal?.throwIfAborted();
    const { id, promise } = this.#send('run', { presetId, samples, identify });
    const abort = () => this.worker?.postMessage({ op: 'cancel', target: id });
    signal?.addEventListener('abort', abort, { once: true });
    try {
      return await promise;
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  }
}
