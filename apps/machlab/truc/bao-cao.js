// SPDX-License-Identifier: MIT
// Báo cáo của một lần chạy trục khi đã biết đầu công tác ở đâu tại từng góc. Tư thế do CAD giải, đường mục
// tiêu do đề cho; ở đây chỉ so sánh. Ba loại sai lệch tách riêng, không loại nào che loại nào:
//   hình học   đầu công tác ở GÓC ĐÃ LỆNH so với đường mục tiêu tại đúng góc đó
//   mất bước   đầu công tác ở góc thật của mô hình so với ở góc đã lệnh, cùng một lúc
//   thời gian  đầu công tác của mô hình so với đường mục tiêu tại lúc lịch lý tưởng muốn; có cả phần của bước
// Mỗi tầng là PASS, FAIL, INCONCLUSIVE hoặc BLOCKED. Thiếu bằng chứng không bao giờ là PASS.
import { mod360 } from './truc-bench.js';

/** Ngưỡng của bài vẽ, chốt trước trong apps/hardware-demo/ve-duong/tieu-chi.json; phép thử so hai nơi. */
export const LIMITS_MM = Object.freeze({ xyMax: 0.10, xyRms: 0.05, zDraw: 0.05, zTravel: 2.0, zSchedule: 0.10, xyLift: 0.05, lostStep: 0.10, gridUs: 1000 });
const key = (deg) => Math.round(mod360(deg) * 1e6) % 360e6;
const ease = (u) => u * u * u * (10 + u * (-15 + 6 * u));

/** Bảng tư thế theo góc trong vòng. Góc nào chưa hỏi hoặc CAD không giải được thì tra ra null, không nội suy. */
export function poseTable(poses) {
  const at = new Map(poses.map(([deg, ...p]) => [key(deg), p.length === 3 && p.every(Number.isFinite) ? p : null]));
  return (deg) => at.get(key(deg)) ?? null;
}

/** Mục tiêu ở một góc: các đoạn liền nhau phủ [0, 360), mỗi tọa độ đi theo 10u³ − 15u⁴ + 6u⁵. */
export function targetAt(segments, deg) {
  const g = mod360(deg);
  const s = segments.find((x) => g < x.toDeg) ?? segments.at(-1);
  const k = ease((g - s.fromDeg) / (s.toDeg - s.fromDeg));
  return { at: s.from.map((a, i) => a + (s.to[i] - a) * k), kind: kindOf(s) };
}
export function kindOf({ from: a, to: b }) {
  if (a[0] !== b[0] || a[1] !== b[1]) return a[2] === 0 && b[2] === 0 ? 'draw' : 'travel';
  return a[2] === b[2] ? 'hold' : a[2] < b[2] ? 'lift' : 'lower';
}

class Tally {
  constructor() { Object.assign(this, { n: 0, sum: 0, xy: null, z: null, draw: null, travel: null, lift: null }); }
  #most(name, value, where) { if (!this[name] || value > this[name].mm) this[name] = { mm: value, ...where }; }
  add(got, want, where, { grid = true } = {}) {
    const xy = Math.hypot(got[0] - want.at[0], got[1] - want.at[1]);
    if (grid) { this.n += 1; this.sum += xy * xy; }
    this.#most('xy', xy, where);
    this.#most('z', Math.abs(got[2] - want.at[2]), where);
    if (want.kind === 'draw') this.#most('draw', Math.abs(got[2]), where);
    if (want.kind === 'travel' && (!this.travel || got[2] < this.travel.mm)) this.travel = { mm: got[2], ...where };
    if (want.kind === 'lift' || want.kind === 'lower') this.#most('lift', xy, where);
  }
  get rms() { return this.n ? Math.sqrt(this.sum / this.n) : null; }
}
const layer = (state, why, more = {}) => ({ state, why, ...more });
const over = (what, x, limit) => (x && x.mm > limit ? [`${what} ${x.mm.toFixed(4)} mm, quá ${limit}`] : []);

/**
 * @param trace hsa.drive-trace/v1
 * @param {(deg: number) => number[]|null} poseOf
 * @param {{segments?: {fromDeg: number, toDeg: number, from: number[], to: number[]}[]|null}} options
 */
export function report(trace, poseOf, { segments = null, limits = LIMITS_MM } = {}) {
  const c = Object.fromEntries(trace.columns.map((name, i) => [name, i]));
  const known = trace.rows.filter((r) => r[c.commandDeg] !== null);
  const layers = {};
  const bad = trace.refused ? [trace.refused] : trace.results.filter((r) => ['failed', 'refused'].includes(r.outcome));
  layers.drive = !trace.refused && !trace.results.length ? layer('INCONCLUSIVE', ['Chưa chạy việc nào']) : bad.length ? layer('FAIL', bad.map((r) => `Bộ điều khiển ${r.outcome === 'failed' ? 'dừng vì' : 'từ chối'}: ${r.reason}`)) : layer('PASS', []);

  // Góc nào của lệnh hay của mô hình chưa có tư thế thì mọi con số phía sau đều thiếu, và phải nói ra.
  const missing = new Set();
  const poses = known.map((r) => { const pair = [poseOf(r[c.commandDegMod360]), poseOf(r[c.modelDegMod360])]; pair.forEach((p, i) => { if (!p) missing.add(r[i ? c.modelDegMod360 : c.commandDegMod360]); }); return pair; });
  const hole = !known.length ? ['Không có bước nào sau khi về gốc'] : missing.size ? [`${missing.size} góc chưa có tư thế, ví dụ ${[...missing].slice(0, 3).map((g) => `${g}°`).join(', ')}`] : [];
  layers.poses = layer(hole.length ? 'INCONCLUSIVE' : 'PASS', hole, { angles: new Set(known.flatMap((r) => [key(r[c.commandDegMod360]), key(r[c.modelDegMod360])])).size, missing: missing.size });
  /** Thiếu góc thì sai số thấy được vẫn đủ để nói hỏng, nhưng không bao giờ đủ để nói đạt. */
  const judge = (faults, more) => (faults.length ? layer('FAIL', [...faults, ...hole], more) : hole.length ? layer('INCONCLUSIVE', hole, more) : layer('PASS', [], more));

  let lost = null;
  known.forEach((r, i) => {
    const [a, b] = poses[i];
    if (!a || !b) return;
    const mm = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!lost || mm > lost.mm) lost = { mm, zMm: Math.abs(b[2] - a[2]), tUs: r[c.tUs], commandDeg: r[c.commandDeg], modelDeg: r[c.modelDeg] };
  });
  layers.lostSteps = judge(over('Đầu công tác lệch vì mất bước', lost, limits.lostStep), { worst: lost });

  if (!segments) {
    for (const name of ['geometry', 'timing']) layers[name] = layer('BLOCKED', ['Chưa có đường mục tiêu để so']);
  } else {
    const g = new Tally();
    known.forEach((r, i) => { if (poses[i][0]) g.add(poses[i][0], targetAt(segments, r[c.commandDeg]), { tUs: r[c.tUs], commandDeg: r[c.commandDeg] }); });
    layers.geometry = judge([
      ...over('XY lệch', g.xy, limits.xyMax), ...(g.rms > limits.xyRms ? [`RMS của XY ${g.rms.toFixed(4)} mm, quá ${limits.xyRms}`] : []), ...over('Z lệch lịch', g.z, limits.zSchedule), ...over('Z khi vẽ', g.draw, limits.zDraw), ...over('XY khi nhấc hạ', g.lift, limits.xyLift),
      ...(g.travel && g.travel.mm < limits.zTravel ? [`Khi chuyển, Z chỉ còn ${g.travel.mm.toFixed(3)} mm`] : [])],
    { scope: 'chỉ ở các góc có bước; giữa hai bước do phép chấm đường xét', worst: g.xy, rmsMm: g.rms, z: g.z, zDraw: g.draw, zTravelLowest: g.travel, xyLift: g.lift });
    layers.timing = timing(trace, c, poseOf, segments, limits, judge);
  }
  const states = Object.values(layers).map((x) => x.state);
  const overall = ['FAIL', 'BLOCKED', 'INCONCLUSIVE'].find((s) => states.includes(s)) ?? 'PASS';
  return { overall, layers, physicallyMeasured: false };
}

/** So theo thời gian. Giữa hai xung trục giữ nguyên chỗ, nên lệch nhất là ngay trước và ngay sau một sườn. */
function timing(trace, c, poseOf, segments, limits, judge) {
  const t = new Tally();
  const beatUs = 360e6 / trace.config.stepsPerTurn / trace.config.actualDegPerS;
  const step = 360 / trace.config.stepsPerTurn;
  let turns = 0;
  for (const op of trace.results) {
    if (!['turn', 'move'].includes(op.op.do) || op.outcome !== 'done') continue;
    const rows = trace.rows.filter((r) => r[c.tUs] >= op.fromUs && r[c.tUs] <= op.toUs && r[c.commandDeg] !== null);
    if (!rows.length) continue;
    turns += 1;
    const way = Math.sign(op.steps);
    const from = rows[0][c.commandDeg] - way * step;
    const t0 = rows[0][c.tUs] - beatUs;
    const before = trace.rows.findLast((r) => r[c.tUs] < rows[0][c.tUs]);
    const ideal = (us) => from + way * Math.min(rows.length, Math.max(0, (us - t0) / beatUs)) * step;
    const at = (model, us, more) => { const p = poseOf(model); if (p) t.add(p, targetAt(segments, ideal(us)), { tUs: us, commandDeg: ideal(us), modelDeg: model }, more); };
    let held = before ? before[c.modelDegMod360] : mod360(trace.config.startDeg);
    let next = Math.ceil(t0 / limits.gridUs) * limits.gridUs;
    for (const r of rows) {
      for (; next < r[c.tUs]; next += limits.gridUs) at(held, next);
      at(held, r[c.tUs], { grid: false });
      held = r[c.modelDegMod360];
      at(held, r[c.tUs], { grid: false });
    }
  }
  if (!turns) return layer('INCONCLUSIVE', ['Không có lượt quay nào chạy trọn']);
  return judge([...over('Theo thời gian, XY lệch', t.xy, limits.xyMax), ...(t.rms > limits.xyRms ? [`RMS theo thời gian ${t.rms.toFixed(4)} mm, quá ${limits.xyRms}`] : []), ...(t.travel && t.travel.mm < limits.zTravel ? [`Khi chuyển, Z chỉ còn ${t.travel.mm.toFixed(3)} mm`] : [])],
    { worst: t.xy, rmsMm: t.rms, gridUs: limits.gridUs, moves: turns, z: t.z, zTravelLowest: t.travel, held: 'giữ nguyên vị trí giữa hai xung' });
}
