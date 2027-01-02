// SPDX-License-Identifier: MIT
// Báo cáo của một lần chạy trục trên một cơ cấu. Tên và nghĩa của từng sai số theo `layers.drive` trong
// docs/round10-contract.json của repo cad3d; tool(g) là đầu công tác ở góc g, do CAD giải:
//   mechanical    cơ cấu so với mục tiêu ở mọi góc: CAD chứng minh, ở đây chỉ chép kết luận
//   quantization  tool(bước gần nhất với góc lý tưởng) − tool(góc lý tưởng)
//   timing        tool(góc đã phát tới lúc t) − tool(bước đáng lẽ phải tới lúc t)
//   stepLoss      tool(góc thật của mô hình) − tool(góc đã phát)
// Thêm ba tầng của Mạch Lab: drive (firmware chạy trọn không), geometry (so mục tiêu ở đúng các góc có bước,
// tính lại độc lập với CAD) và total (tổng mọi sai số theo thời gian). Mỗi tầng là PASS, FAIL, INCONCLUSIVE hoặc
// BLOCKED; thiếu bằng chứng không bao giờ là PASS, và số chưa có là null chứ không phải 0.
import { BenchError } from '../src/core/bench.js';
import { scopeBroken } from './pham-vi.js';
import { CHECKS, CLOCK_US, KINDS, POLICY, POLICY_SHA256, TIMED, VERDICTS, deadlineUs, timed, unjudged } from './theo-gio.js';
import { mod360 } from './truc-bench.js';

export const TARGET_SCHEMA = 'hsa.path-target/v1';
export const INTEGRATION_SCHEMA = 'hsa.path-integration/v3';
/** Ngưỡng của bài vẽ, chốt trước trong apps/hardware-demo/ve-duong/tieu-chi.json; phép thử so hai nơi. */
export const LIMITS_MM = Object.freeze({ xyMax: TIMED.xyMax, xyRms: TIMED.xyRms, zDraw: TIMED.zDrawing, zTravel: TIMED.zClear, zSchedule: TIMED.zMax, xyLift: TIMED.xyLifting, closing: TIMED.closing, lostStep: 0.10 });
export const key = (deg) => Math.round(mod360(deg) * 1e6) % 360e6;
const ease = (u) => u * u * u * (10 + u * (-15 + 6 * u));
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const so = (v, n = 4) => String(Number(v.toFixed(n))).replace('.', ',');
const mm = (v) => `${so(v)} mm`;
/** Số đo đặt cạnh ngưỡng của nó: thêm chữ số cho tới khi đọc lên thấy khác, để không báo "2,5 mà phải từ 2,5". */
const beside = (v, limit) => { let n = 4; while (n < 12 && so(v, n) === so(limit, n)) n += 1; return `${so(v, n)} mm`; };

/** Bảng tư thế theo góc trong vòng. Góc nào chưa hỏi hoặc CAD không giải được thì tra ra null, không nội suy. */
export function poseTable(poses) {
  const at = new Map(poses.map(([deg, ...p]) => [key(deg), p.length === 3 && p.every(Number.isFinite) ? p : null]));
  return (deg) => at.get(key(deg)) ?? null;
}

/** Đọc hsa.path-target/v1. CAD3D mới là nơi phán đề đúng hay sai; ở đây chỉ từ chối thứ không đọc được cho chắc. */
export function readTarget(t) {
  const no = (what) => { throw new BenchError('bad-target', `Không đọc được đường mục tiêu: ${what}`); };
  if (t?.schema !== TARGET_SCHEMA) no(`cần ${TARGET_SCHEMA}, nhận ${t?.schema ?? 'không có'}`);
  if (t.law !== 'poly345' || t.turn !== 'ccw_seen_from_plus_z' || t.units?.length !== 'mm' || t.units?.angle !== 'deg') no('đơn vị, chiều quay hoặc luật chuyển động lạ');
  const place = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  if (!Number.isFinite(t.start?.angle) || !place(t.start?.at) || !Array.isArray(t.segments) || t.segments.length < 2) no('thiếu điểm đầu hoặc các đoạn');
  let from = t.start;
  const segments = t.segments.map((s, i) => {
    if (!place(s.at) || !(s.to > (from.to ?? from.angle))) no(`đoạn ${i + 1}`);
    const made = { id: s.id ?? `s${i + 1}`, kind: s.kind, fromDeg: from.to ?? from.angle, toDeg: s.to, from: from.at, to: s.at };
    from = s;
    return made;
  });
  if (Math.abs(from.to - t.start.angle - 360) > 1e-9 || from.at.some((v, i) => v !== t.start.at[i])) no('không khép đúng một vòng');
  const tol = t.tolerance ?? {};
  const asked = { xyMax: tol.xyMax, xyRms: tol.xyRms, zSchedule: tol.zMax, zDraw: tol.zDrawing, xyLift: tol.xyLifting, closing: tol.closing, zTravel: t.levels?.clear, lostStep: tol.xyMax };
  // Đề chỉ được chặt hơn mức thường. Đề khai rộng hơn thì vẫn chấm theo mức thường, và nêu tên chỗ đã khai rộng.
  // Mức cao khi chuyển đếm từ mặt vẽ.
  const [limits, wider] = [{ ...LIMITS_MM, zTravel: LIMITS_MM.zTravel + (t.levels?.drawing ?? 0) }, []];
  for (const [k, v] of Object.entries(asked)) { if (!Number.isFinite(v)) continue; const looser = k === 'zTravel' ? v < limits[k] : v > limits[k]; if (looser) wider.push(k); else limits[k] = v; }
  return { segments, drawing: t.levels?.drawing ?? 0, limits, wider, frame: t.frame, tool: t.tool };
}

/** Mục tiêu ở một góc: mỗi tọa độ đi theo 10u³ − 15u⁴ + 6u⁵. Đúng biên thì thuộc đoạn bắt đầu ở đó. */
export function targetAt({ segments }, deg) {
  const start = segments[0].fromDeg;
  const g = start + mod360(deg - start);
  const s = segments.find((x) => g < x.toDeg) ?? segments.at(-1);
  const k = ease((g - s.fromDeg) / (s.toDeg - s.fromDeg));
  return { at: s.from.map((a, i) => a + (s.to[i] - a) * k), kind: s.kind, id: s.id };
}

/** Mọi góc trong vòng mà báo cáo cần tư thế, kể cả chỗ trục đứng ngay trước mỗi lượt quay. */
export function anglesOf(run) {
  const c = Object.fromEntries(run.columns.map((name, i) => [name, i]));
  const all = run.rows.flatMap((r) => (r[c.commandDeg] === null ? [] : [r[c.commandDegMod360], r[c.modelDegMod360]]));
  for (const m of plan(run, c, 360 / run.config.stepsPerTurn)) all.push(mod360(m.from), m.held);
  return [...new Map(all.map((g) => [key(g), g])).values()].toSorted((a, b) => a - b);
}

class Tally {
  constructor(drawing) { Object.assign(this, { drawing, n: 0, sum: 0, xy: null, z: null, draw: null, travel: null, lift: null }); }
  #most(name, value, where) { if (!this[name] || value > this[name].mm) this[name] = { mm: value, ...where }; }
  add(got, want, where, { grid = true } = {}) {
    const xy = flat(got, want.at);
    if (grid) { this.n += 1; this.sum += xy * xy; }
    this.#most('xy', xy, where);
    this.#most('z', Math.abs(got[2] - want.at[2]), where);
    if (want.kind === 'draw') this.#most('draw', Math.abs(got[2] - this.drawing), where);
    if (want.kind === 'travel' && (!this.travel || got[2] < this.travel.mm)) this.travel = { mm: got[2], ...where };
    if (want.kind === 'lift' || want.kind === 'lower') this.#most('lift', xy, where);
  }
  get rms() { return this.n ? Math.sqrt(this.sum / this.n) : null; }
}
/** Lời PASS của CAD3D không nói gì về then, chốt hay vít, nên câu này đi cùng nó tới mọi nơi. */
export const RIGID = 'Với khớp lý tưởng. Hai chi tiết khai là gắn cứng được coi là không trượt trên nhau; chưa kiểm then, chốt hay lực kẹp nào';
const layer = (state, why, more = {}) => ({ state, why, worst: null, limitMm: null, ...more });
const over = (what, x, limit) => (x && x.mm > limit ? [`${what} ${beside(x.mm, limit)}, quá ${so(limit)}`] : []);
const ORDER = ['FAIL', 'BLOCKED', 'INCONCLUSIVE'];
const STATUS = [...ORDER, 'PASS'];
export const worstOf = (states) => ORDER.find((s) => states.includes(s)) ?? 'PASS';

/**
 * @param run bản ghi của drive()
 * @param {{poseOf?: (deg: number) => number[]|null, target?: object|null, proof?: {status: string, why?: string, worst?: {mm: number, limitMm: number, angle: number}|null, fastest?: {xyMmPerDeg: number}|null}|null}} known
 *   `poseOf` là tư thế ở từng góc, `proof` là phần của hsa.path-proof/v1. Thiếu cái nào thì tầng dựa vào nó nói là thiếu.
 */
export function report(run, { poseOf = null, target = null, proof = null } = {}) {
  const c = Object.fromEntries(run.columns.map((name, i) => [name, i]));
  const goal = target && readTarget(target);
  const limits = goal?.limits ?? LIMITS_MM;
  const step = 360 / run.config.stepsPerTurn;
  const rows = run.rows.filter((r) => r[c.commandDeg] !== null);
  const layers = {};
  const bad = run.refused ? [run.refused] : run.results.filter((r) => ['failed', 'refused'].includes(r.outcome));
  // Lịch của phép thử (xem runOf trong hsa-trace.js) không do firmware phát, nên không nói được firmware chạy đúng.
  layers.drive = run.testSchedule ? layer('BLOCKED', ['Giờ phát xung do phép thử đặt, không do firmware phát']) : bad.length ? layer('FAIL', bad.map((r) => `Bộ điều khiển ${r.outcome === 'failed' ? 'dừng vì' : 'từ chối'}: ${r.reason}`)) : run.results.length ? layer('PASS', []) : layer('INCONCLUSIVE', ['Chưa chạy việc nào']);

  const poseAt = (deg) => poseOf?.(deg) ?? null;
  const need = anglesOf(run);
  const missing = need.filter((g) => !poseAt(g));
  const poses = rows.map((r) => [poseAt(r[c.commandDegMod360]), poseAt(r[c.modelDegMod360])]);
  const none = !rows.length ? ['Không có bước nào sau khi về gốc'] : [];
  const hole = none.length ? none : !poseOf ? ['Chưa có tư thế nào của đầu công tác'] : missing.length ? [`${missing.length} trên ${need.length} góc chưa có tư thế, ví dụ ${missing.slice(0, 3).map((g) => `${so(g)}°`).join(', ')}`] : [];
  /** Thiếu góc thì sai số thấy được vẫn đủ để nói hỏng, nhưng không bao giờ đủ để nói đạt. */
  const judge = (faults, more) => layer(faults.length ? 'FAIL' : hole.length ? 'INCONCLUSIVE' : 'PASS', [...faults, ...hole], more);
  // Cận đã chứng minh cho mọi góc: lệch d độ thì đầu công tác không đi xa quá d nhân tốc độ lớn nhất của nó.
  const fastest = Number.isFinite(proof?.fastest?.xyMmPerDeg) ? proof.fastest.xyMmPerDeg : null;
  const reach = (deg) => (fastest === null ? null : Math.abs(deg) * fastest);

  layers.mechanical = !proof ? layer('BLOCKED', ['Chưa có hsa.path-proof/v1 của cơ cấu này']) : layer(ORDER.includes(proof.status) || proof.status === 'PASS' ? proof.status : 'INCONCLUSIVE', proof.why ? [proof.why] : proof.status === 'PASS' ? [RIGID] : ['Bằng chứng cơ khí của CAD3D chưa đạt'], proof.worst ? { worst: { mm: proof.worst.mm, commandDeg: proof.worst.angle, tUs: null }, limitMm: proof.worst.limitMm } : {});

  // Lượng tử: góc lý tưởng cách bước gần nhất nhiều nhất nửa bước.
  const half = reach(step / 2);
  let stride = null;
  rows.forEach((r, i) => { const [a, b] = [poses[i - 1]?.[0], poses[i][0]]; if (a && b && Math.abs(r[c.commandStep] - rows[i - 1][c.commandStep]) === 1) { const d = flat(a, b); if (!stride || d > stride.mm * 2) stride = { mm: d / 2, tUs: r[c.tUs], commandDeg: r[c.commandDeg] }; } });
  // Từ chính giữa hai bước, một trong hai bước cách ít nhất nửa quãng: đó là phản ví dụ, không cần thêm góc nào.
  layers.quantization = none.length ? layer('INCONCLUSIVE', none) : stride && stride.mm > limits.xyMax ? layer('FAIL', [`Nửa bước đã là ${mm(stride.mm)}, quá ${so(limits.xyMax)}`], { worst: stride, limitMm: limits.xyMax })
    : half === null ? layer('BLOCKED', ['Chưa có cận tốc độ đã chứng minh (fastest) của cơ cấu'], { worst: stride, limitMm: limits.xyMax })
      : half <= limits.xyMax ? layer('PASS', [], { worst: { mm: half, tUs: null, commandDeg: null, bound: true }, limitMm: limits.xyMax }) : layer('INCONCLUSIVE', [`Cận cho mọi góc là ${mm(half)}, quá ${so(limits.xyMax)}, nhưng chưa thấy góc nào vượt`], { worst: stride, limitMm: limits.xyMax });

  /** Một tầng so hai góc cùng lúc: có tư thế thì so tư thế, không thì dùng cận. */
  const between = (pairs, limit, what) => {
    let worst = null;
    let high = null; // Z lệch nhất: trễ lúc đang nâng hạ thì XY không đổi, chỉ Z thấy
    let bound = 0;
    let lacking = false;
    for (const { a, b, tUs, commandDeg, ...when } of pairs) {
      const [p, q] = [poseAt(a), poseAt(b)];
      if (key(a) === key(b)) { worst ??= { mm: 0, tUs, commandDeg }; continue; }
      const off = mod360(b - a);
      bound = Math.max(bound, Math.min(off, 360 - off));
      if (!p || !q) { lacking = true; continue; }
      const d = flat(p, q);
      const z = Math.abs(p[2] - q[2]);
      if (!worst || d > worst.mm) worst = { mm: d, zMm: z, tUs, commandDeg, modelDeg: b, ...when };
      if (!high || z > high.mm) high = { mm: z, tUs, commandDeg, modelDeg: b, ...when };
    }
    if (worst?.mm > limit) return layer('FAIL', [`${what} ${beside(worst.mm, limit)}, quá ${so(limit)}`], { worst, limitMm: limit, z: high });
    if (high?.mm > limits.zSchedule) return layer('FAIL', [`${what}, riêng Z ${beside(high.mm, limits.zSchedule)}, quá ${so(limits.zSchedule)}`], { worst: high, limitMm: limits.zSchedule, z: high });
    if (!lacking) return layer('PASS', [], { worst, limitMm: limit });
    const most = reach(bound);
    if (most !== null && most <= limit) return layer('PASS', [], { worst: { mm: most, tUs: null, commandDeg: null, bound: true }, limitMm: limit });
    return layer('INCONCLUSIVE', most === null ? hole.length ? hole : ['Có góc trong lịch chưa có tư thế'] : [`Cận là ${mm(most)}, quá ${so(limit)}, và còn thiếu tư thế để nói chắc`], { worst: worst?.mm ? worst : null, limitMm: limit });
  };
  layers.stepLoss = none.length ? layer('INCONCLUSIVE', none) : between(rows.map((r) => ({ a: r[c.commandDegMod360], b: r[c.modelDegMod360], tUs: r[c.tUs], commandDeg: r[c.commandDeg] })), limits.lostStep, 'Đầu công tác lệch vì mất bước');

  // Theo thời gian: lịch lý tưởng đi đều; bước đáng lẽ phải tới là bước gần góc lý tưởng nhất.
  const moves = plan(run, c, step);
  layers.timing = !moves.length ? layer('INCONCLUSIVE', ['Không có lượt quay nào'])
    : between(moves.flatMap(({ rows: list, from, way, beatUs, t0 }) => list.flatMap((r, i) => {
      const due = from + way * Math.min(list.length, Math.max(0, Math.round((r[c.tUs] - t0) / beatUs))) * step;
      return [i, i + 1].map((n) => ({ a: mod360(due), b: mod360(from + way * n * step), tUs: r[c.tUs], commandDeg: due, ...(n === i && { before: true }) }));
    })), limits.xyMax, 'Đầu công tác trễ so với bước đáng lẽ đã tới');

  if (!goal) {
    layers.geometry = layer('BLOCKED', ['Chưa có đường mục tiêu để so']);
    layers.total = layer('BLOCKED', layers.geometry.why, { checks: unjudged(checkLimits(limits), layers.geometry.why[0]) });
  }
  else {
    const g = new Tally(goal.drawing);
    rows.forEach((r, i) => { if (poses[i][0]) g.add(poses[i][0], targetAt(goal, r[c.commandDeg]), { tUs: r[c.tUs], commandDeg: r[c.commandDeg] }); });
    layers.geometry = judge([
      ...over('XY lệch', g.xy, limits.xyMax), ...(g.rms > limits.xyRms ? [`RMS của XY ${mm(g.rms)}, quá ${so(limits.xyRms)}`] : []), ...over('Z lệch lịch', g.z, limits.zSchedule), ...over('Z khi vẽ', g.draw, limits.zDraw), ...over('XY khi nhấc hạ', g.lift, limits.xyLift),
      ...(g.travel && g.travel.mm < limits.zTravel ? [`Khi chuyển, Z chỉ còn ${beside(g.travel.mm, limits.zTravel)}, phải từ ${so(limits.zTravel)} trở lên`] : [])],
    { worst: g.xy, limitMm: limits.xyMax, rmsMm: g.rms, z: g.z, zDraw: g.draw, zTravelLowest: g.travel, xyLift: g.lift });
    // Hợp đồng vòng 11: góc không có tư thế thì tầng hình học bị chặn và nêu góc đó, chứ không phải đã xem mà chưa rõ.
    if (layers.geometry.state === 'INCONCLUSIVE' && !none.length) layers.geometry.state = 'BLOCKED';
    layers.total = total(run, c, poseAt, goal, limits, moves);
  }
  // `before` ở chỗ lệch nhất nghĩa là ngay TRƯỚC sườn ở tUs, lúc trục còn đứng ở bước cũ.
  const ideal = moves.map((m) => ({ fromUs: m.t0, toUs: m.t0 + m.asked * m.beatUs, fromDeg: m.from, toDeg: m.from + m.way * m.asked * step, cycleUs: m.beatUs * run.config.stepsPerTurn, stepsPerTurn: run.config.stepsPerTurn }));
  return { overall: worstOf(Object.values(layers).map((x) => x.state)), layers, ideal, kinds: goal && [...new Set(goal.segments.map((x) => x.kind))], wider: goal?.wider ?? [], angles: { asked: need.length, missing: missing.length }, schedule: standard(moves), physicallyMeasured: false };
}

/** Các lượt quay, kể cả lượt bị ngắt, với lịch lý tưởng của từng lượt: rời chỗ cũ trước xung đầu đúng một nhịp. */
function plan(run, c, step) {
  const beatUs = run.config.ticks / 2;
  return run.results.filter((op) => ['turn', 'move'].includes(op.op.do) && ['done', 'stopped', 'failed'].includes(op.outcome)).flatMap((op) => {
    const rows = run.rows.filter((r) => r[c.tUs] >= op.fromUs && r[c.tUs] <= op.toUs && r[c.commandDeg] !== null);
    if (!rows.length) return [];
    const wanted = op.op.steps ?? Math.round((op.op.degrees * run.config.stepsPerTurn) / 360);
    const way = Math.sign(wanted);
    const before = run.rows.findLast((r) => r[c.tUs] < rows[0][c.tUs]);
    return [{ rows, way, beatUs, asked: Math.abs(wanted), whole: op.outcome === 'done', from: rows[0][c.commandDeg] - way * step, t0: rows[0][c.tUs] - beatUs, held: before ? before[c.modelDegMod360] : mod360(run.config.startDeg) }];
  });
}
/** Lịch chuẩn: đúng một lượt quay đều, chiều dương, rời 0°. Chương trình khác không có góc lý tưởng nào để so. */
const standard = (moves) => moves.length === 1 && moves[0].way === 1 && Math.abs(moves[0].from) < 1e-9;
const checkLimits = (l) => ({ xyMax: l.xyMax, xyRms: l.xyRms, zMax: l.zSchedule, zDrawing: l.zDraw, zClear: l.zTravel, xyLifting: l.xyLift, closing: l.closing, turns: TIMED.turns, phase: TIMED.phase });

const SAY = {
  xyMax: (c) => `Theo thời gian, XY lệch ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  xyRms: (c) => `RMS theo thời gian ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  zMax: (c) => `Theo thời gian, Z lệch lịch ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  zDrawing: (c) => `Theo thời gian, Z khi vẽ lệch ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  zClear: (c) => `Theo thời gian, khi chuyển Z chỉ còn ${beside(c.value, c.limit)}, phải từ ${so(c.limit)} trở lên`,
  xyLifting: (c) => `Theo thời gian, XY khi nhấc hạ lệch ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  closing: (c) => `Hết vòng ${Math.round(c.angleDeg / 360)}, đầu công tác cách chỗ xuất phát ${beside(c.value, c.limit)}, quá ${so(c.limit)}`,
  deadline: (c) => c.why || `Xung cuối của vòng ${Math.round(c.angleDeg / 360)} lệch hạn ${so(c.value, 1)} µs, quá ${so(c.limit)}`,
  phase: (c) => c.why || `Hết vòng ${Math.round(c.angleDeg / 360)}, trục của mô hình lệch ${so(c.value)} bước so với lệnh, dù đầu công tác có thể vẫn khép`,
  turns: (c) => c.why, order: (c) => c.why,
};
/** Tổng mọi sai số theo thời gian: cả bảng điều kiện phải đạt, không mục nào bù cho mục nào. */
function total(run, c, poseOf, goal, limits, moves) {
  const known = checkLimits(limits);
  const { checks, turnEnds } = !moves.length ? { turnEnds: [], checks: unjudged(known, 'Không có lượt quay nào', 'INCONCLUSIVE') } : !standard(moves) ? { turnEnds: [], checks: unjudged(known, 'Không phải một lượt quay đều theo chiều dương từ 0°, nên không có lịch lý tưởng để so') }
    : timed(moves[0], c, { stepsPerTurn: run.config.stepsPerTurn, first: moves[0].held, poseOf, goal, limits: { ...known, deadline: deadlineUs(moves[0].beatUs * run.config.stepsPerTurn, run.config.stepsPerTurn) } });
  const why = [];
  for (const [name, x] of Object.entries(checks)) {
    if (x.status === 'FAIL') x.why = SAY[name](x);
    if (x.status !== 'PASS' && !why.includes(x.why)) why.push(x.why);
  }
  const old = (x) => (Number.isFinite(x.value) && x.atUs !== null ? { mm: x.value, tUs: x.atUs, commandDeg: x.angleDeg, ...(x.side === 'before' && { before: true }) } : null);
  const bad = ['xyMax', 'zMax', 'zDrawing', 'zClear', 'xyLifting', 'closing'].find((n) => checks[n].status === 'FAIL') ?? 'xyMax';
  return layer(worstOf(Object.values(checks).map((x) => x.status)), why, { worst: old(checks[bad]), of: bad, limitMm: checks[bad].limit, rmsMm: checks.xyRms.value, moves: moves.length, z: old(checks.zMax), zTravelLowest: old(checks.zClear), checks, turnEnds, verdicts: Object.fromEntries(Object.entries(VERDICTS).map(([v, names]) => [v, worstOf(names.map((n) => checks[n].status))])) });
}

/**
 * hsa.path-integration/v3: một bằng chứng cơ khí, các trace đã đối với nó, từng điều kiện theo thời gian, và phần
 * của máy mà không điều nào ở đây nói tới. Lời PASS của bản 1 và 2 không phải PASS của bản này: chúng không hỏi mỗi
 * vòng xong lúc nào.
 * @param traces [{file, sha256, commands, firmwareSha256, configSha256}]
 * @param scope mục `sheet` của readScope
 */
export function integration(told, { proof, programs, traces, scope }) {
  const blocked = (why) => ({ status: 'BLOCKED', basis: null, why, worstMm: null, limitMm: null, atUs: null, angleDeg: null });
  const one = (name) => {
    const { state, why, worst, limitMm } = told.layers[name];
    const say = [...why, ...(worst?.bound ? [`Cận cho mọi góc, từ fastest của bằng chứng: ${mm(worst.mm)}`] : [])].join('. ');
    // Tầng BLOCKED là chưa tính gì, nên không có số nào kèm theo.
    if (state === 'BLOCKED') return blocked(say);
    return { status: state, basis: name === 'mechanical' ? 'inherited' : 'recomputed', why: say, worstMm: worst?.mm ?? null, limitMm, atUs: worst?.tUs === undefined || worst?.tUs === null ? null : Math.round(worst.tUs), angleDeg: worst?.commandDeg ?? null };
  };
  const layers = Object.fromEntries(MEASURED.map((name) => [name, one(name)]));
  let { checks } = told.layers.total;
  // Không có trace nào thì mọi thứ nói về lần chạy đều không có bằng chứng kèm theo.
  if (!traces.length) { for (const n of MEASURED) if (n !== 'mechanical') layers[n] = blocked('Chưa có drive trace'); checks = unjudged(Object.fromEntries(Object.entries(checks).map(([n, x]) => [n, x.limit])), 'Chưa có drive trace'); }
  // Lịch do phép thử đặt không nói gì về firmware, dù trục có đi đúng tới đâu.
  if (traces.some((t) => t.commands !== 'firmware_simulated')) layers.drive = blocked('Giờ phát xung không do firmware phát ra');
  const of = (names, worst = null) => {
    const status = worstOf(names.map((n) => checks[n].status));
    const why = [...new Set(names.filter((n) => checks[n].status !== 'PASS').map((n) => checks[n].why))].join('. ');
    if (status === 'BLOCKED') return blocked(why);
    return { status, basis: 'recomputed', why, worstMm: worst?.value ?? null, limitMm: worst?.value === undefined || worst.value === null ? null : worst.limit, atUs: Number.isFinite(worst?.atUs) ? Math.round(worst.atUs) : null, angleDeg: worst?.angleDeg ?? null };
  };
  layers.onPath = of(VERDICTS.onPath, checks[VERDICTS.onPath.find((n) => checks[n].status === 'FAIL') ?? 'xyMax']);
  layers.onTime = of(VERDICTS.onTime);
  layers.timed = of(CHECKS);
  const [i] = told.schedule ? told.ideal : [];
  const { turnEnds } = told.layers.total;
  const schedule = i && traces.length && turnEnds?.length ? { startUs: i.fromUs, cycleUs: i.cycleUs, turns: turnEnds.length, stepsPerTurn: i.stepsPerTurn, tickUs: CLOCK_US } : null;
  const doc = { schema: INTEGRATION_SCHEMA, physicallyMeasured: false, proof, programs, policy: { id: POLICY, sha256: POLICY_SHA256 }, schedule, traces, layers, checks, turnEnds: schedule ? turnEnds : [], scope, overall: worstOf([...Object.values(layers), ...Object.values(checks)].map((l) => l.status)) };
  const wrong = contradictsWhole(doc, told.kinds);
  if (wrong) throw new BenchError('integration-rule', `Báo cáo tích hợp tự mâu thuẫn ở ${wrong}`);
  return { doc, text: `${JSON.stringify(doc, null, 1)}\n` };
}
/** Những tầng tính từ hình học, trace và mô hình; hai lời onPath, onTime và timed ghép từ bảng điều kiện. */
const MEASURED = ['mechanical', 'drive', 'geometry', 'quantization', 'timing', 'stepLoss'];
const JUDGED = ['onPath', 'onTime', 'timed'];

/**
 * Chỗ đầu tiên một báo cáo tích hợp nói quá những gì nó có, hoặc null. Bản 1 và 2 luôn là 'schema': đọc được,
 * nhưng không kết luận được theo chính sách hiện nay.
 * @param kinds loại đoạn có trong đường mục tiêu mà báo cáo nêu mã. Riêng báo cáo thì không phân biệt được điều kiện
 *   không áp dụng với điều kiện bị bỏ sót; không có `kinds` thì chỗ đó chưa được kiểm.
 */
export function contradictsWhole(d, kinds = null) {
  if (d?.schema !== INTEGRATION_SCHEMA) return 'schema';
  if (d.physicallyMeasured !== false) return 'physicallyMeasured';
  if (d.policy?.id !== POLICY || d.policy.sha256 !== POLICY_SHA256) return 'policy';
  const states = [];
  for (const name of [...MEASURED, ...JUDGED]) {
    const l = d.layers?.[name];
    if (!STATUS.includes(l?.status) || (l.status !== 'PASS' && !l.why)) return `layers.${name}`;
    // Tầng nào cũng nói nó từ đâu ra. Chỉ phần cơ khí được chép lại từ bằng chứng của CAD3D.
    if ((l.basis === null) !== (l.status === 'BLOCKED') || !(l.basis === null || l.basis === 'recomputed' || (l.basis === 'inherited' && name === 'mechanical'))) return `layers.${name}.basis`;
    states.push(l.status);
  }
  for (const name of CHECKS) {
    const c = d.checks?.[name];
    if (!STATUS.includes(c?.status) || (c.status !== 'PASS' && !c.why)) return `checks.${name}`;
    states.push(c.status);
    if (name === 'order') { if (c.value !== null) return 'checks.order'; continue; }
    const least = c.bound === 'least';
    if (least !== ['zClear', 'turns'].includes(name)) return `checks.${name}`;
    if (name === 'deadline') {
      // Hạn theo nhịp của lịch nêu trong chính báo cáo, không rộng hơn cũng không chặt hơn. Không có lịch thì không có gì để đối.
      const due = d.schedule ? deadlineUs(d.schedule.cycleUs, d.schedule.stepsPerTurn) : null;
      if (due !== null && !(Math.abs(c.limit - due) <= 1e-9)) return 'checks.deadline';
    } else if (!Number.isFinite(c.limit) || (least ? c.limit < TIMED[name] : c.limit > TIMED[name])) return `checks.${name}`;
    const none = kinds && KINDS[name] && !KINDS[name].some((k) => kinds.includes(k));
    if (none ? c.value !== null : kinds && c.status === 'PASS' && c.value === null) return `checks.${name}`;
    const kept = c.value === null ? Boolean(c.why) && name in KINDS : Number.isFinite(c.value) && (least ? c.value >= c.limit : c.value <= c.limit);
    // Không có xung cuối vòng thì trượt mà không có số nào để ghi.
    const absent = ['deadline', 'phase'].includes(name) && c.value === null;
    if ((c.status === 'PASS' && !kept) || (c.status === 'FAIL' && !absent && (kept || c.value === null))) return `checks.${name}`;
  }
  const end = turnsWrong(d);
  if (end) return end;
  const all = (names) => worstOf(names.map((n) => d.checks[n].status));
  if (!d.schedule && CHECKS.some((n) => d.checks[n].status === 'PASS')) return 'schedule';
  if (d.traces?.some((t) => (t.commands === 'firmware_simulated') !== Boolean(t.firmwareSha256))) return 'traces';
  for (const [v, names] of [...Object.entries(VERDICTS), ['timed', CHECKS]]) if (d.layers[v].status !== all(names)) return `layers.${v}`;
  if (d.layers.drive.status === 'PASS' && !(d.traces?.length && d.traces.every((t) => t.commands === 'firmware_simulated' && t.firmwareSha256))) return 'layers.drive';
  const scope = scopeBroken(d.scope);
  if (scope) return scope;
  const due = worstOf(states);
  // Chưa chấm và chưa kết luận đều là chưa đạt; báo cáo nói chữ nào trong hai cũng không nói quá.
  return d.overall === due || (['BLOCKED', 'INCONCLUSIVE'].includes(due) && ['BLOCKED', 'INCONCLUSIVE'].includes(d.overall)) ? null : 'overall';
}

/** Hàng hết vòng đối với lịch và với bảng điều kiện: mỗi vòng một hàng, giờ hẹn đúng lịch, số xấu nhất đúng là số đã ghi. */
function turnsWrong(d) {
  const [s, rows] = [d.schedule, d.turnEnds];
  if (!Array.isArray(rows)) return 'turnEnds';
  if (!s) return rows.length ? 'turnEnds' : null;
  if (s.tickUs !== CLOCK_US) return 'schedule.tickUs';
  if (rows.length !== s.turns) return 'turnEnds';
  const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6;
  for (const [i, r] of rows.entries()) {
    if (r.turn !== i + 1 || !near(r.dueUs, s.startUs + r.turn * s.cycleUs)) return `turnEnds[${i}].dueUs`;
    if ((r.stepUs === null) !== (r.offUs === null) || (r.stepUs !== null && !near(r.offUs, r.stepUs - r.dueUs))) return `turnEnds[${i}].offUs`;
    if ((r.model === null) !== (r.behindDeg === null) || (r.model !== null && !near(r.behindDeg, 360 * (r.turn - r.model / s.stepsPerTurn)))) return `turnEnds[${i}].behindDeg`;
    if (r.model === null && d.layers.stepLoss.status === 'PASS') return `turnEnds[${i}].model`;
    if (r.behindSteps !== null && (r.stepUs === null || r.model === null)) return `turnEnds[${i}].behindSteps`;
  }
  const most = (key) => (rows.length && rows.every((r) => r[key] !== null) ? Math.max(...rows.map((r) => Math.abs(r[key]))) : null);
  for (const [name, key] of [['deadline', 'offUs'], ['phase', 'behindSteps']]) {
    const [due, got] = [most(key), d.checks[name].value];
    if (due === null ? got !== null : !near(got, due)) return `checks.${name}`;
  }
  return null;
}
