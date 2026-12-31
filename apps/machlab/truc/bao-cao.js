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
import { mod360 } from './truc-bench.js';

export const TARGET_SCHEMA = 'hsa.path-target/v1';
export const INTEGRATION_SCHEMA = 'hsa.path-integration/v1';
/** Ngưỡng của bài vẽ, chốt trước trong apps/hardware-demo/ve-duong/tieu-chi.json; phép thử so hai nơi. */
export const LIMITS_MM = Object.freeze({ xyMax: 0.10, xyRms: 0.05, zDraw: 0.05, zTravel: 2.0, zSchedule: 0.10, xyLift: 0.05, lostStep: 0.10, gridUs: 1000 });
const key = (deg) => Math.round(mod360(deg) * 1e6) % 360e6;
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
  const limits = { ...LIMITS_MM, xyMax: tol.xyMax ?? LIMITS_MM.xyMax, xyRms: tol.xyRms ?? LIMITS_MM.xyRms, zSchedule: tol.zMax ?? LIMITS_MM.zSchedule, zDraw: tol.zDrawing ?? LIMITS_MM.zDraw, xyLift: tol.xyLifting ?? LIMITS_MM.xyLift, zTravel: t.levels?.clear ?? LIMITS_MM.zTravel, lostStep: tol.xyMax ?? LIMITS_MM.lostStep };
  const wider = Object.keys(LIMITS_MM).filter((k) => (k === 'zTravel' ? limits[k] < LIMITS_MM[k] : limits[k] > LIMITS_MM[k]));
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
  layers.drive = bad.length ? layer('FAIL', bad.map((r) => `Bộ điều khiển ${r.outcome === 'failed' ? 'dừng vì' : 'từ chối'}: ${r.reason}`)) : run.results.length ? layer('PASS', []) : layer('INCONCLUSIVE', ['Chưa chạy việc nào']);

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
    let bound = 0;
    let lacking = false;
    for (const { a, b, tUs, commandDeg, ...when } of pairs) {
      const [p, q] = [poseAt(a), poseAt(b)];
      if (key(a) === key(b)) { worst ??= { mm: 0, tUs, commandDeg }; continue; }
      const off = mod360(b - a);
      bound = Math.max(bound, Math.min(off, 360 - off));
      if (!p || !q) { lacking = true; continue; }
      const d = flat(p, q);
      if (!worst || d > worst.mm) worst = { mm: d, zMm: Math.abs(p[2] - q[2]), tUs, commandDeg, modelDeg: b, ...when };
    }
    if (worst?.mm > limit) return layer('FAIL', [`${what} ${mm(worst.mm)}, quá ${so(limit)}`], { worst, limitMm: limit });
    if (!lacking) return layer('PASS', [], { worst, limitMm: limit });
    const most = reach(bound);
    if (most !== null && most <= limit) return layer('PASS', [], { worst: { mm: most, tUs: null, commandDeg: null, bound: true }, limitMm: limit });
    return layer('INCONCLUSIVE', most === null ? hole.length ? hole : ['Có góc trong lịch chưa có tư thế'] : [`Cận là ${mm(most)}, quá ${so(limit)}, và còn thiếu tư thế để nói chắc`], { worst: worst?.mm ? worst : null, limitMm: limit });
  };
  layers.stepLoss = none.length ? layer('INCONCLUSIVE', none) : between(rows.map((r) => ({ a: r[c.commandDegMod360], b: r[c.modelDegMod360], tUs: r[c.tUs], commandDeg: r[c.commandDeg] })), limits.lostStep, 'Đầu công tác lệch vì mất bước');

  // Theo thời gian: lịch lý tưởng đi đều; bước đáng lẽ phải tới là bước gần góc lý tưởng nhất.
  const moves = plan(run, c, step);
  layers.timing = !moves.length ? layer('INCONCLUSIVE', ['Không có lượt quay nào chạy trọn'])
    : between(moves.flatMap(({ rows: list, from, way, beatUs, t0 }) => list.flatMap((r, i) => {
      const due = from + way * Math.min(list.length, Math.max(0, Math.round((r[c.tUs] - t0) / beatUs))) * step;
      return [i, i + 1].map((n) => ({ a: mod360(due), b: mod360(from + way * n * step), tUs: r[c.tUs], commandDeg: due, ...(n === i && { before: true }) }));
    })), limits.xyMax, 'Đầu công tác trễ so với bước đáng lẽ đã tới');

  if (!goal) for (const name of ['geometry', 'total']) layers[name] = layer('BLOCKED', ['Chưa có đường mục tiêu để so']);
  else {
    const g = new Tally(goal.drawing);
    rows.forEach((r, i) => { if (poses[i][0]) g.add(poses[i][0], targetAt(goal, r[c.commandDeg]), { tUs: r[c.tUs], commandDeg: r[c.commandDeg] }); });
    layers.geometry = judge([
      ...over('XY lệch', g.xy, limits.xyMax), ...(g.rms > limits.xyRms ? [`RMS của XY ${mm(g.rms)}, quá ${so(limits.xyRms)}`] : []), ...over('Z lệch lịch', g.z, limits.zSchedule), ...over('Z khi vẽ', g.draw, limits.zDraw), ...over('XY khi nhấc hạ', g.lift, limits.xyLift),
      ...(g.travel && g.travel.mm < limits.zTravel ? [`Khi chuyển, Z chỉ còn ${beside(g.travel.mm, limits.zTravel)}, phải từ ${so(limits.zTravel)} trở lên`] : [])],
    { worst: g.xy, limitMm: limits.xyMax, rmsMm: g.rms, z: g.z, zDraw: g.draw, zTravelLowest: g.travel, xyLift: g.lift });
    layers.total = total(run, c, poseAt, goal, limits, moves, judge);
  }
  // `before` ở chỗ lệch nhất nghĩa là ngay TRƯỚC sườn ở tUs, lúc trục còn đứng ở bước cũ.
  const ideal = moves.map((m) => ({ fromUs: m.t0, toUs: m.t0 + m.rows.length * m.beatUs, fromDeg: m.from, toDeg: m.from + m.way * m.rows.length * step }));
  return { overall: worstOf(Object.values(layers).map((x) => x.state)), layers, ideal, wider: goal?.wider ?? [], angles: { asked: need.length, missing: missing.length }, schedule: moves.length === 1 && moves[0].way === 1 && Math.abs(moves[0].from) < 1e-9, physicallyMeasured: false };
}

/** Các lượt quay đã chạy trọn, với lịch lý tưởng của từng lượt: rời chỗ cũ trước xung đầu đúng một nhịp. */
function plan(run, c, step) {
  const beatUs = run.config.ticks / 2;
  return run.results.filter((op) => ['turn', 'move'].includes(op.op.do) && op.outcome === 'done').flatMap((op) => {
    const rows = run.rows.filter((r) => r[c.tUs] >= op.fromUs && r[c.tUs] <= op.toUs && r[c.commandDeg] !== null);
    if (!rows.length) return [];
    const way = Math.sign(op.steps);
    const before = run.rows.findLast((r) => r[c.tUs] < rows[0][c.tUs]);
    return [{ rows, way, beatUs, from: rows[0][c.commandDeg] - way * step, t0: rows[0][c.tUs] - beatUs, held: before ? before[c.modelDegMod360] : mod360(run.config.startDeg) }];
  });
}

/** Tổng mọi sai số theo thời gian. Giữa hai xung trục giữ nguyên chỗ, nên lệch nhất là ngay trước và ngay sau một sườn. */
function total(run, c, poseOf, goal, limits, moves, judge) {
  const t = new Tally(goal.drawing);
  const step = 360 / run.config.stepsPerTurn;
  for (const { rows, way, beatUs, from, t0, held: first } of moves) {
    const ideal = (us) => from + way * Math.min(rows.length, Math.max(0, (us - t0) / beatUs)) * step;
    const at = (model, us, more, when) => { const p = poseOf(model); if (p) t.add(p, targetAt(goal, ideal(us)), { tUs: us, commandDeg: ideal(us), modelDeg: model, ...when }, more); };
    let held = first;
    let next = Math.ceil(t0 / limits.gridUs) * limits.gridUs;
    for (const r of rows) {
      for (; next < r[c.tUs]; next += limits.gridUs) at(held, next);
      at(held, r[c.tUs], { grid: false }, { before: true });
      held = r[c.modelDegMod360];
      at(held, r[c.tUs], { grid: false });
    }
  }
  if (!moves.length) return layer('INCONCLUSIVE', ['Không có lượt quay nào chạy trọn']);
  return judge([...over('Theo thời gian, XY lệch', t.xy, limits.xyMax), ...(t.rms > limits.xyRms ? [`RMS theo thời gian ${beside(t.rms, limits.xyRms)}, quá ${so(limits.xyRms)}`] : []), ...(t.travel && t.travel.mm < limits.zTravel ? [`Khi chuyển, Z chỉ còn ${beside(t.travel.mm, limits.zTravel)}, phải từ ${so(limits.zTravel)} trở lên`] : [])],
    { worst: t.xy, limitMm: limits.xyMax, rmsMm: t.rms, gridUs: limits.gridUs, moves: moves.length, z: t.z, zTravelLowest: t.travel });
}

/**
 * hsa.path-integration/v1: một bằng chứng cơ khí và các trace đã đối với nó. Hợp đồng chỉ có bốn tầng; ba tầng
 * thêm của Mạch Lab không đạt thì cả báo cáo cũng không được đạt, và `why` của tầng thời gian nói vì sao.
 */
export function integration(told, { proof, programs, traces }) {
  const extra = ['drive', 'geometry', 'total'].filter((n) => told.layers[n].state !== 'PASS').map((n) => `${{ drive: 'Firmware', geometry: 'So lại mục tiêu ở các góc có bước', total: 'Tổng sai số theo thời gian' }[n]}: ${told.layers[n].state}${told.layers[n].why.length ? `, ${told.layers[n].why.join('; ')}` : ''}`);
  const one = (name) => {
    const { state, why, worst, limitMm } = told.layers[name];
    const say = [...why, ...(worst?.bound ? [`Cận cho mọi góc, từ fastest của bằng chứng: ${mm(worst.mm)}`] : []), ...(name === 'timing' ? extra : [])];
    return { status: state, why: say.join('. '), worstMm: worst?.mm ?? null, limitMm, atUs: worst?.tUs === undefined || worst?.tUs === null ? null : Math.round(worst.tUs), angleDeg: worst?.commandDeg ?? null };
  };
  const layers = Object.fromEntries(['mechanical', 'quantization', 'timing', 'stepLoss'].map((n) => [n, one(n)]));
  // Lịch của hợp đồng là một lượt quay đều, chiều dương, bắt đầu ở 0°. Chương trình khác không có góc lý tưởng nào để so.
  if (!told.schedule) layers.timing = { status: 'BLOCKED', why: 'Lần chạy này không phải một lượt quay đều theo chiều dương từ 0°, nên không có lịch lý tưởng để so', worstMm: null, limitMm: layers.timing.limitMm, atUs: null, angleDeg: null };
  // Báo cáo của hợp đồng chỉ đạt khi có một trace thật kèm theo.
  if (!traces.length) for (const n of ['quantization', 'timing', 'stepLoss']) layers[n] = { status: 'BLOCKED', why: 'Chưa có drive trace', worstMm: null, limitMm: null, atUs: null, angleDeg: null };
  const doc = { schema: INTEGRATION_SCHEMA, physicallyMeasured: false, proof, programs, traces, layers, overall: worstOf([told.overall, ...Object.values(layers).map((l) => l.status)]) };
  return { doc, text: `${JSON.stringify(doc, null, 1)}\n` };
}
