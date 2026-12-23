// SPDX-License-Identifier: MIT
// Nhận xét chỉ dựa trên hành vi quan sát được: mức cảm biến vào và PB5 ra.
// Không so với ngưỡng, không so mã nguồn, không chấm điểm.

/** Hai vùng rõ: ở đó thiết bị phải bật hoặc phải tắt, tùy chiều điều khiển. */
export const LOW_MAX = 20;
export const HIGH_MIN = 80;

/** sense 0: bật khi mức thấp (đèn khi tối). sense 1: bật khi mức cao (quạt khi nóng). */

export const zoneOf = (pct) => (pct <= LOW_MAX ? 'low' : pct >= HIGH_MIN ? 'high' : 'between');

export function changesOf(outputs) {
  const at = [];
  let prev = 0; // mỗi lần thử đều bắt đầu với thiết bị tắt
  outputs.forEach((v, i) => {
    if (v !== prev) at.push(i + 1);
    prev = v;
  });
  return at;
}

/** Chuỗi có cả vùng thấp rõ và vùng cao rõ thì mới đủ để kết luận. */
export function hasClearZones(samples) {
  const zones = samples.map(zoneOf);
  return { low: zones.includes('low'), high: zones.includes('high') };
}

/**
 * @returns {{changesAt: number[], wrongLow: number[], wrongHigh: number[],
 *   noisy: {from: number, to: number, changes: number}[], conclusive: boolean, meets: boolean}}
 * Số thứ tự mẫu đánh từ 1.
 */
export function observe(samples, outputs, sense = 0) {
  const onZone = sense ? 'high' : 'low';
  const changesAt = changesOf(outputs);
  const zones = samples.map(zoneOf);
  const wrongLow = [];
  const wrongHigh = [];
  zones.forEach((z, i) => {
    if (z === 'between' || outputs[i] === (z === onZone ? 1 : 0)) return;
    (z === 'low' ? wrongLow : wrongHigh).push(i + 1);
  });

  // Mỗi đoạn ở giữa hai vùng rõ: đi từ vùng này sang vùng kia chỉ cần đổi một
  // lần (hoặc không lần nào nếu hai đầu giống nhau). Đổi nhiều hơn là nhấp nháy.
  const noisy = [];
  let i = 0;
  while (i < zones.length) {
    if (zones[i] !== 'between') {
      i += 1;
      continue;
    }
    const from = i;
    while (i < zones.length && zones[i] === 'between') i += 1;
    const to = Math.min(i, zones.length - 1); // tính cả mẫu rõ ngay sau đoạn
    const changes = changesAt.filter((n) => n >= from + 1 && n <= to + 1).length;
    const openStart = from === 0;
    const openEnd = i >= zones.length;
    let allowed;
    if (openEnd) allowed = 1;
    else if (openStart) allowed = zones[i] === onZone ? 1 : 2;
    else allowed = zones[from - 1] === zones[i] ? 0 : 1;
    if (changes > allowed) noisy.push({ from: from + 1, to: to + 1, changes });
  }

  const clear = hasClearZones(samples);
  const conclusive = clear.low && clear.high;
  return {
    changesAt,
    wrongLow,
    wrongHigh,
    noisy,
    conclusive,
    meets: conclusive && !wrongLow.length && !wrongHigh.length && !noisy.length,
  };
}

/** Mẫu đầu tiên mà hai lần chạy cùng đầu vào cho kết quả khác nhau (từ 1), hoặc null. */
export function firstDifference(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) if (a[i] !== b[i]) return i + 1;
  return a.length === b.length ? null : n + 1;
}

/** Các cặp mẫu cùng mức vào nhưng đầu ra khác nhau trong MỘT lần chạy. */
export function sameInputDifferentOutput(samples, outputs) {
  const pairs = [];
  for (let i = 0; i < samples.length; i += 1) {
    for (let j = i + 1; j < samples.length; j += 1) {
      if (samples[i] === samples[j] && outputs[i] !== outputs[j]) pairs.push({ pct: samples[i], first: i + 1, second: j + 1 });
    }
  }
  return pairs;
}
