// SPDX-License-Identifier: MIT
// Hỏi từng góc, mỗi lúc một câu, luôn hỏi góc mới nhất. Không tính gì về chuyển động: chỉ giữ cho một câu
// trả lời không bao giờ đứng dưới nhãn của góc khác, mô hình khác hay lần mở kho khác.
//
// `shown` là tư thế cuối cùng nhận được, luôn mang góc của chính nó. `fresh` chỉ đúng khi đó là góc
// đang được yêu cầu, của đúng mô hình đang mở, và đường tới CAD3D còn sống.

export class Poses {
  #key = null;
  #round = 0;
  #busy = false;
  wanted = null;
  shown = null;
  trouble = '';
  live = true;

  /** @param {(key: object, angle: number) => Promise<object>} fetch  @param {() => void} changed */
  constructor(fetch, changed) { Object.assign(this, { fetch, changed }); }

  get asking() { return this.wanted !== null && this.live && this.#busy; }
  get fresh() { return this.live && !this.trouble && this.shown !== null && this.shown.angle === this.wanted; }

  /** Mô hình, mốc hay lần mở kho khác đi thì mọi thứ đang có và đang tới đều là của cái cũ. */
  open(key) {
    const same = JSON.stringify(key) === JSON.stringify(this.#key);
    if (same) return false;
    this.#key = key;
    this.#round += 1;
    Object.assign(this, { wanted: null, shown: null, trouble: '' });
    this.changed();
    return true;
  }

  /** Mất kết nối: câu trả lời đang tới bị bỏ, số đang hiện thành số cũ cho tới khi hỏi lại được. */
  online(live) {
    if (live === this.live) return;
    this.live = live;
    this.#round += 1;
    this.changed();
    if (live && this.wanted !== null) this.#next();
  }

  ask(angle) {
    if (!Number.isFinite(angle) || this.#key === null) return;
    this.wanted = angle;
    this.trouble = '';
    this.changed();
    this.#next();
  }

  async #next() {
    if (this.#busy || !this.live || this.wanted === null) return;
    this.#busy = true;
    const [round, key, angle] = [this.#round, this.#key, this.wanted];
    let pose = null;
    let trouble = '';
    try {
      pose = await this.fetch(key, angle);
      if (pose?.angle !== angle || pose.model !== key.contentHash) { pose = null; trouble = 'CAD3D trả lời cho góc khác hoặc mô hình khác. Đã bỏ câu trả lời đó.'; }
    } catch (error) { trouble = error.message; }
    this.#busy = false;
    if (round === this.#round) {
      if (pose) { this.shown = pose; this.trouble = ''; } else if (angle === this.wanted) this.trouble = trouble;
      this.changed();
    }
    // Trong lúc chờ đã có góc mới hơn, hoặc đã sang mô hình khác: hỏi tiếp.
    if (round !== this.#round || this.wanted !== angle) this.#next();
  }
}

/** Chạy theo thời gian: chỉ chọn góc nào để hỏi tiếp. Tốc độ đổi lúc tới, không đổi tư thế ở một góc. */
export class Walk {
  #from = null;
  constructor(poses, { min, max }) { Object.assign(this, { poses, min, max, speed: 30 }); }
  get going() { return this.#from !== null; }
  start(now) { this.#from = { angle: this.poses.wanted ?? this.min, at: now }; }
  stop() { this.#from = null; }
  setSpeed(speed, now) {
    if (this.going) this.#from = { angle: this.at(now), at: now };
    this.speed = speed;
  }
  /** Góc ứng với lúc này; hết giới hạn thì quay lại đầu. */
  at(now) {
    const span = this.max - this.min;
    const gone = this.#from.angle - this.min + (this.speed * (now - this.#from.at)) / 1000;
    return this.min + (((gone % span) + span) % span);
  }
  /** Chỉ hỏi góc kế khi góc trước đã có câu trả lời, nên không bao giờ chạy trước kết quả. */
  tick(now) {
    if (!this.going || this.poses.asking) return;
    if (!this.poses.live || this.poses.trouble) { this.stop(); return; }
    this.poses.ask(Math.round(this.at(now) * 100) / 100);
  }
}
