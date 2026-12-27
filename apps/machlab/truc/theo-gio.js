// SPDX-License-Identifier: MIT
// Bảng điều kiện theo thời gian của một lần chạy trục trên một đường mục tiêu.
//
// Lịch: rời 0° trước xung tiến đầu tiên đúng một nhịp, rồi quay đều. Khoảng xét là [đầu, đầu + số vòng × chu kỳ),
// nửa mở. Lúc t trục đứng ở trạng thái SAU mọi xung có giờ ≤ t. Giữa hai xung nó đứng yên, còn mục tiêu đi trên
// một đoạn thẳng, nên khoảng cách là hàm lồi và lớn nhất ở một trong hai đầu của khoảng đứng yên. Cắt thêm ở ranh
// giới đoạn thì xét hai đầu của mỗi mảnh là đủ: đó là giá trị lớn nhất thật, không phải một mẫu.
import { mod360 } from './truc-bench.js';

export const POLICY = 'hsa.timed-policy/v2';
/** Mã của docs/timed-policy.v2.json ở commit CAD3D đã ghim; lúc đóng gói và lúc thử đều đối lại với tệp đó. */
export const POLICY_SHA256 = 'c2c8bad4a2b5a7c638b89c4902b83fe7f12c529dd64033a5ee03034b2a07052e';
/** Mức của chính sách. Đề chỉ được chặt hơn; phép thử so bảng này với tieu-chi.json của bài vẽ. */
export const TIMED = Object.freeze({ xyMax: 0.10, xyRms: 0.05, zMax: 0.10, zDrawing: 0.05, zClear: 2.0, xyLifting: 0.05, closing: 0.01, turns: 3, phase: 0 });
/** Độ phân giải của đồng hồ trong trace. */
export const CLOCK_US = 1;
/** Xung cuối của mỗi vòng được sớm hay muộn nhiều nhất một nhịp danh nghĩa cộng độ phân giải đồng hồ. Không phải hằng số: nó theo tốc độ và số bước. */
export const deadlineUs = (cycleUs, stepsPerTurn) => (cycleUs + stepsPerTurn * CLOCK_US) / stepsPerTurn;
export const CHECKS = ['order', ...Object.keys(TIMED), 'deadline'];
/** Hai câu hỏi khác nhau: đầu công tác có ở đúng chỗ không, và chương trình có được chạy đủ, đúng hạn, không mất bước không. */
export const VERDICTS = Object.freeze({ onPath: ['xyMax', 'xyRms', 'zMax', 'zDrawing', 'zClear', 'xyLifting', 'closing'], onTime: ['turns', 'order', 'deadline', 'phase'] });
/** Điều kiện chỉ nói về một loại đoạn. Đề không có loại đó thì nó không áp dụng: PASS, không có số, và nói vì sao. */
export const KINDS = Object.freeze({ zDrawing: ['draw'], zClear: ['travel'], xyLifting: ['lift', 'lower'] });
const LEAST = ['zClear', 'turns'];
const ease = (u) => u * u * u * (10 + u * (-15 + 6 * u));
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const UNIT = { order: null, turns: 'turn', deadline: 'us', phase: 'step' };
const check = (name, limit = null) => ({ status: 'BLOCKED', unit: name in UNIT ? UNIT[name] : 'mm', value: null, limit: name === 'order' ? null : limit, bound: name === 'order' ? null : LEAST.includes(name) ? 'least' : 'most', atUs: null, angleDeg: null, side: null, why: '' });
/** Nút Gauss ba điểm trên [0, 1]. Mỗi mảnh dài nhất 1 ms nên bậc 5 là quá đủ. */
const GAUSS = [[(1 - Math.sqrt(0.6)) / 2, 5 / 18], [0.5, 8 / 18], [(1 + Math.sqrt(0.6)) / 2, 5 / 18]];

/** Bảng khi không chấm được gì: mọi mục cùng một lý do, không mục nào có số. */
export const unjudged = (limits, why, status = 'BLOCKED') => Object.fromEntries(CHECKS.map((n) => [n, { ...check(n, limits[n]), status, why }]));

/**
 * @param move {rows, from, beatUs, t0, asked}: lượt quay duy nhất, hàng theo cột `c`; `asked` là số bước được bảo đi
 * @param first góc thật của mô hình trước xung đầu, trong một vòng
 * @param {(deg: number) => number[]|null} poseOf
 * @param goal kết quả readTarget
 * @returns {{checks: object, turnEnds: object[]}} `turnEnds` là một hàng cho mỗi vòng được bảo quay, kể cả vòng chưa chạy tới
 */
export function timed(move, c, { stepsPerTurn, first, poseOf, goal, limits }) {
  const { rows, beatUs, t0, asked } = move;
  const checks = Object.fromEntries(CHECKS.map((n) => [n, check(n, limits[n])]));
  // Giờ phải tăng thật sự và bước phải nối tiếp: hai xung cùng lúc hoặc thiếu một xung thì không có vị trí nào để tin.
  const broken = rows.findIndex((r, i) => r[c.commandStep] !== i + 1 || (i > 0 && !(r[c.tUs] > rows[i - 1][c.tUs])));
  if (broken >= 0) {
    const why = rows[broken][c.commandStep] !== broken + 1 ? `Thiếu xung: sau bước ${broken} là bước ${rows[broken][c.commandStep]}` : `Giờ của xung ${broken + 1} không sau xung trước nó`;
    return { checks: unjudged(limits, why), turnEnds: [] };
  }
  const cycle = beatUs * stepsPerTurn;
  const turns = Math.floor(asked / stepsPerTurn);
  // Khoảng xét là trọn lịch đã bảo, kể cả khi firmware dừng sớm: trục đứng lại mà mục tiêu đi tiếp là lệch thật.
  const end = t0 + asked * beatUs;
  const angleAt = (us) => ((us - t0) / cycle) * 360;

  const worst = {};
  // Số là giá trị xấu nhất đúng từng bit. Chỗ thì là chỗ đầu tiên: các vòng lặp lại nhau, chỉ khác ở chữ số cuối.
  const put = (name, value, at) => {
    const w = worst[name];
    const way = LEAST.includes(name) ? -1 : 1;
    if (!w || (value - w.first) * way > 1e-9) worst[name] = { first: value, value: w ? Math[way > 0 ? 'max' : 'min'](value, w.value) : value, at };
    else if ((value - w.value) * way > 0) w.value = value;
  };
  let square = 0;
  let known = 0; // micro giây có tư thế
  const piece = (a, b, pose, s, turn) => {
    const u = (us) => Math.min(1, Math.max(0, (angleAt(us) - turn - s.fromDeg) / (s.toDeg - s.fromDeg)));
    const want = (us) => { const k = ease(u(us)); return s.from.map((v, i) => v + (s.to[i] - v) * k); };
    for (const [us, side] of [[a, 'after'], [b, 'before']]) {
      const w = want(us);
      const at = { atUs: us, angleDeg: angleAt(us), side };
      put('xyMax', flat(pose, w), at);
      put('zMax', Math.abs(pose[2] - w[2]), at);
      if (s.kind === 'lift' || s.kind === 'lower') put('xyLifting', flat(pose, w), at);
    }
    const at = { atUs: a, angleDeg: angleAt(a), side: 'after' };
    if (s.kind === 'draw') put('zDrawing', Math.abs(pose[2] - goal.drawing), at);
    if (s.kind === 'travel') put('zClear', pose[2], at);
    const parts = Math.ceil((b - a) / 1000);
    for (let i = 0; i < parts; i += 1) for (const [x, w] of GAUSS) square += flat(pose, want(a + ((i + x) * (b - a)) / parts)) ** 2 * w * ((b - a) / parts);
    known += b - a;
  };

  // Các ranh giới đoạn, theo giờ, qua mọi vòng.
  const segments = goal.segments;
  const shift = Math.floor(segments[0].fromDeg / 360) * 360;
  let [n, turn] = [segments.findLastIndex((s) => s.fromDeg <= shift + 360 && s.toDeg > shift + 360), -shift - 360];
  if (n < 0) [n, turn] = [0, -shift];
  const closesAt = () => t0 + ((segments[n].toDeg + turn) / 360) * cycle;
  let [at, held, k] = [t0, first, 0];
  while (at < end) {
    const pulse = k < rows.length ? Math.max(at, rows[k][c.tUs]) : Infinity;
    const phase = closesAt();
    const to = Math.min(end, pulse, phase);
    if (to > at) { const pose = poseOf(held); if (pose) piece(at, to, pose, segments[n], turn); }
    if (to === phase) { n += 1; if (n === segments.length) { n = 0; turn += 360; } }
    if (to === pulse) { held = rows[k][c.modelDegMod360]; k += 1; }
    at = to;
  }

  // Hết mỗi vòng có bốn câu hỏi mà đầu công tác đứng yên thì trả lời như nhau, nên mỗi câu một chỗ:
  //   deadline  xung thứ v × số bước tới lúc nào so với hạn, sớm cũng như muộn
  //   phase     ngay sau xung đó mô hình đã đi đúng chừng ấy bước kể từ lúc rời gốc chưa
  //   closing   đúng lúc hết vòng theo lịch, đầu công tác cách chỗ xuất phát bao xa
  //   order     đúng lúc đó đã phát đủ bước chưa, và mô hình có còn ở đúng vòng không
  const done = (us) => { let [a, b] = [0, rows.length]; while (a < b) { const m = (a + b) >> 1; if (rows[m][c.tUs] <= us) a = m + 1; else b = m; } return a; };
  const start = poseOf(first);
  const base = first + 360 * Math.round((rows[0][c.modelDeg] - first) / 360);
  const stepOf = (r) => Math.round(((r[c.modelDeg] - base) * stepsPerTurn * 1e6) / 360) / 1e6;
  const sent = [];
  const turnEnds = [];
  let lame = false; // có mốc hết vòng mà không đủ tư thế để đo
  for (let v = 1; v <= turns; v += 1) {
    const us = t0 + v * cycle;
    const [i, r] = [done(us), rows[v * stepsPerTurn - 1]];
    const model = i ? stepOf(rows[i - 1]) : 0;
    const pose = i ? poseOf(rows[i - 1][c.modelDegMod360]) : start;
    const far = start && pose ? Math.hypot(...pose.map((p, j) => p - start[j])) : null;
    // Trừ trong số nguyên rồi mới chia, để đúng hạn hay không chẳng do cách làm tròn của máy.
    const offUs = r ? (stepsPerTurn * (r[c.tUs] - rows[0][c.tUs]) - (v * stepsPerTurn - 1) * cycle) / stepsPerTurn : null;
    const behindSteps = r ? v * stepsPerTurn - stepOf(r) : null;
    turnEnds.push({ turn: v, dueUs: us, stepUs: r ? r[c.tUs] : null, offUs, sent: i, model, behindDeg: v * 360 - (model * 360) / stepsPerTurn, behindSteps, closingMm: far });
    if (Math.abs(i - v * stepsPerTurn) > 1) sent.push({ why: `Hết vòng ${v} đã phát ${i} bước, phải là ${v * stepsPerTurn}` });
    else if (Math.abs(model - v * stepsPerTurn) > stepsPerTurn / 2) sent.push({ why: `Hết vòng ${v} mô hình mới ở ${Math.round((model * 360) / stepsPerTurn)}°, không phải quanh ${v * 360}°` });
    if (far === null) lame = true; else put('closing', far, { atUs: us, angleDeg: v * 360, side: 'after' });
    if (r) {
      put('deadline', Math.abs(offUs), { atUs: r[c.tUs], angleDeg: v * 360 });
      put('phase', Math.abs(behindSteps), { atUs: r[c.tUs], angleDeg: v * 360 });
    }
  }
  const never = turnEnds.find((x) => x.stepUs === null);

  const hole = known < end - t0 - 1e-6;
  worst.xyRms = known ? { value: Math.sqrt(square / known), at: {} } : null;
  for (const name of ['xyMax', 'xyRms', 'zMax', 'zDrawing', 'zClear', 'xyLifting', 'closing']) {
    const w = worst[name];
    const o = checks[name];
    const kinds = KINDS[name];
    if (kinds && !segments.some((s) => kinds.includes(s.kind))) { Object.assign(o, { status: 'PASS', why: 'Đề không có đoạn nào thuộc loại này' }); continue; }
    if (w) Object.assign(o, { value: w.value, ...w.at });
    const bad = w && (LEAST.includes(name) ? w.value < o.limit : w.value > o.limit);
    const lacking = name === 'closing' ? !turns || lame : hole;
    // RMS của phần thấy được không phải phản ví dụ khi còn lỗ: phần thiếu có thể kéo nó xuống.
    const counts = bad && !(name === 'xyRms' && hole && Math.sqrt(square / (end - t0)) <= o.limit);
    o.status = counts ? 'FAIL' : !w || lacking ? 'INCONCLUSIVE' : 'PASS';
    if (o.status === 'INCONCLUSIVE') o.why = name === 'closing' && !turns ? 'Chưa hết vòng nào' : 'Có góc trong lịch chưa có tư thế';
  }
  for (const name of ['deadline', 'phase']) {
    const [o, w] = [checks[name], worst[name]];
    // Bước được bảo mà không bao giờ tới là phản ví dụ, không phải thiếu dữ liệu: vòng chưa xong thì không xong đúng hạn.
    if (never) Object.assign(o, { status: 'FAIL', atUs: never.dueUs, angleDeg: never.turn * 360, why: `Không có xung thứ ${never.turn * stepsPerTurn}, là xung cuối của vòng ${never.turn}` });
    else Object.assign(o, w ? { value: w.value, ...w.at, status: w.value > o.limit ? 'FAIL' : 'PASS' } : { status: 'INCONCLUSIVE', why: 'Chưa hết vòng nào' });
  }
  // Thiếu xung, hoặc hết một vòng mà số bước hay góc của mô hình không phải của vòng đó: lịch đã không được chạy như
  // đã bảo. Góc trong vòng có khớp cũng không cứu được, vì 0° và 360° là hai chỗ khác nhau của lịch.
  const short = rows.length < asked ? `Mới phát ${rows.length} trên ${asked} bước` : '';
  Object.assign(checks.order, short || sent.length ? { status: 'FAIL', why: [short, sent[0]?.why].filter(Boolean).join('. ') } : { status: 'PASS' });
  const whole = Math.floor(rows.length / stepsPerTurn);
  const few = whole < checks.turns.limit;
  // Bị ngắt giữa chừng là trượt. Chỉ được bảo quay ít vòng thì chưa đủ để kết luận, không phải phản ví dụ.
  Object.assign(checks.turns, { value: whole, status: !few ? 'PASS' : short ? 'FAIL' : 'INCONCLUSIVE', why: few ? `Mới hết ${whole} vòng, phải đủ ${checks.turns.limit} vòng liền` : '' });
  return { checks, turnEnds };
}
