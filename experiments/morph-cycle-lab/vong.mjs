// SPDX-License-Identifier: MIT
// Thứ tự mười chữ số quanh một vòng, và trục đi trên vòng đó. Chỉ là phép tính trên mặt nạ:
// số bit đổi giữa hai mặt nạ. Không nói gì về điện năng, tốc độ, lực, kẹt hay vị trí thật.

/** Số bit khác nhau của hai mặt nạ bảy đoạn. */
export const changed = (a, b) => { let n = 0; for (let x = a ^ b; x; x &= x - 1) n += 1; return n; };
export const COUNTING = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Đỉnh và tổng số bit đổi quanh vòng, kể cả cạnh từ vị trí cuối về vị trí đầu. */
export function score(order, masks) {
  const edges = order.map((d, i) => changed(masks[d], masks[order[(i + 1) % order.length]]));
  return { peak: Math.max(...edges), total: edges.reduce((s, e) => s + e, 0), edges };
}

/** Cách một: xét hết mọi thứ tự có số 0 ở vị trí 0. */
export function bruteForce(masks) {
  const n = masks.length;
  let best = [Infinity, Infinity];
  let found = [];
  let seen = 0;
  const order = [0];
  const used = new Array(n).fill(false);
  const walk = (peak, total) => {
    if (order.length === n) {
      seen += 1;
      const e = changed(masks[order[n - 1]], masks[0]);
      const [p, t] = [Math.max(peak, e), total + e];
      if (p < best[0] || (p === best[0] && t < best[1])) { best = [p, t]; found = []; }
      if (p === best[0] && t === best[1]) found.push([...order]);
      return;
    }
    for (let d = 1; d < n; d += 1) {
      if (used[d]) continue;
      const e = changed(masks[order.at(-1)], masks[d]);
      used[d] = true;
      order.push(d);
      walk(Math.max(peak, e), total + e);
      order.pop();
      used[d] = false;
    }
  };
  walk(0, 0);
  return { peak: best[0], total: best[1], orders: found, seen };
}

/**
 * Cách hai: quy hoạch động theo tập đã đi (Held và Karp), hai lượt. Lượt đầu tìm đỉnh nhỏ nhất.
 * Lượt sau chỉ dùng cạnh không vượt đỉnh đó, tìm tổng nhỏ nhất và đếm số vòng. Phải tách hai
 * lượt: đường đi dở có đỉnh thấp hơn mà tổng cao hơn vẫn có thể thua khi cả vòng xong.
 */
export function dynamic(masks) {
  const n = masks.length;
  const cost = masks.map((a) => masks.map((b) => changed(a, b)));
  const full = (1 << n) - 1;
  const run = (start, join, better) => {
    const at = Array.from({ length: 1 << n }, () => new Array(n).fill(null));
    at[1][0] = start;
    for (let set = 1; set <= full; set += 2) {
      for (let d = 0; d < n; d += 1) {
        if (!at[set][d]) continue;
        for (let next = 1; next < n; next += 1) {
          if (set & (1 << next)) continue;
          const value = join(at[set][d], cost[d][next]);
          if (value) at[set | (1 << next)][next] = better(at[set | (1 << next)][next], value);
        }
      }
    }
    let end = null;
    for (let d = 1; d < n; d += 1) { const value = at[full][d] && join(at[full][d], cost[d][0]); if (value) end = better(end, value); }
    return end;
  };
  const [peak] = run([0], ([p], e) => [Math.max(p, e)], (a, b) => (!a || b[0] < a[0] ? b : a));
  const [total, count] = run([0, 1], ([t, c], e) => (e > peak ? null : [t + e, c]), (a, b) => (!a || b[0] < a[0] ? b : b[0] === a[0] ? [a[0], a[1] + b[1]] : a));
  return { peak, total, count };
}

/** Cùng một vòng đi ngược lại, số 0 vẫn ở vị trí 0. */
export const reversed = (order) => [order[0], ...order.slice(1).reverse()];

/**
 * Một lệnh: từ vị trí đang đứng tới chữ số được yêu cầu, theo chiều ngắn hơn. Hai chiều bằng
 * nhau (5 bước) thì mọi vòng cùng đi chiều tăng vị trí.
 */
export function move(order, from, digit) {
  const n = order.length;
  const to = order.indexOf(digit);
  const up = (to - from + n) % n;
  const direction = up === 0 ? 0 : up <= n - up ? 1 : -1;
  const steps = Math.min(up, n - up);
  const positions = Array.from({ length: steps }, (_, i) => (from + direction * (i + 1) + n) % n);
  return { from, to, direction, steps, tie: steps * 2 === n, positions };
}

/** Một chuỗi lệnh liền nhau. Trục đã đứng sẵn ở chữ số đầu; mỗi chữ số sau là một lệnh. */
export function ride(order, masks, digits) {
  let at = order.indexOf(digits[0]);
  let last = 0;
  const moves = [];
  for (const digit of digits.slice(1)) {
    const m = move(order, at, digit);
    const path = [at, ...m.positions];
    const bits = path.slice(1).reduce((s, p, i) => s + changed(masks[order[path[i]]], masks[order[p]]), 0);
    const turned = m.direction !== 0 && last !== 0 && m.direction !== last;
    if (m.direction) last = m.direction;
    moves.push({ digit, ...m, passed: m.positions.slice(0, -1), bits, turned });
    at = m.to;
  }
  const sum = (pick) => moves.reduce((s, m) => s + pick(m), 0);
  return { digits, start: order.indexOf(digits[0]), stop: at, steps: sum((m) => m.steps), turns: sum((m) => Number(m.turned)), passed: sum((m) => m.passed.length), bits: sum((m) => m.bits), moves };
}

/** Các tải để so. 100 cặp là 100 chuỗi một lệnh độc lập, nên không có đổi chiều giữa các cặp. */
export const LOADS = [
  ['100 cặp lệnh', COUNTING.flatMap((a) => COUNTING.map((b) => [a, b]))],
  ['808619', [[8, 0, 8, 6, 1, 9]]],
  ['0…9 rồi về 0', [[...COUNTING, 0]]],
];
export function load(order, masks, sequences) {
  const rides = sequences.map((digits) => ride(order, masks, digits));
  const sum = (k) => rides.reduce((s, r) => s + r[k], 0);
  return { commands: rides.reduce((s, r) => s + r.moves.length, 0), steps: sum('steps'), turns: sum('turns'), passed: sum('passed'), bits: sum('bits'), stop: rides.length === 1 ? rides[0].stop : null, rides };
}
