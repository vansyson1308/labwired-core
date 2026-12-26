// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc hợp đồng "hsa.motion/v1" của CAD3D (docs/round9-contract.json trong repo cad3d).
// CAD3D giữ khớp, giải tư thế và kiểm va chạm; ở đây chỉ chuyển câu hỏi, đối lại câu trả lời với câu hỏi,
// và đổi nó thành thứ trang hiện được. Không giải khớp nào, không suy ra tọa độ, không điền số thiếu.
import { createHash } from 'node:crypto';
import { Problem } from './problem.mjs';
import { readConclusion } from './web/way.js';

export const SCHEMA = 'hsa.motion/v1';
export const RESULT = 'hsa.motion-result/v1';
export const SCAN = 'hsa.motion-scan/v1';
export const TOOL = { solve: 'cad_motion_solve', scan: 'cad_motion_scan', export: 'cad_motion_export' };
export const NEEDED = { schema: `chuyển động theo ${SCHEMA}`, solve: `công cụ ${TOOL.solve}` };
/** Số góc nhiều nhất cho một hành trình trên trang: từng phần tư độ của một vòng, cộng góc cuối. */
export const MAX_ANGLES = 1441;
/** Số tư thế nhiều nhất CAD3D trả trong một trang. */
export const BATCH = 100;
const JOINTS = ['fixed', 'revolute', 'prismatic', 'pin_in_slot', 'cam_roller', 'point_on_plane'];
/** Khớp không có số nào để vượt: CAD3D không ghi pastBound cho chúng. */
const BOUNDLESS = ['fixed', 'point_on_plane'];
/** Hai bên của những khớp không gọi là base và moving. */
const SIDES = { pin_in_slot: ['pin', 'slot'], cam_roller: ['cam', 'roller'], point_on_plane: ['point', 'plane'] };
/** Cách CAD3D nói về một cặp trên cả đoạn. Chỉ "clear" là đã chứng minh tách rời. */
const PAIR = { overlap: 'overlap', inconclusive: 'inconclusive', touching: 'touching', contact: 'declared', clear: 'apart' };
const SCANNING = ['waiting', 'running', 'done', 'canceled', 'failed'];
const CONTACT = { overlapping: 'overlap', touching: 'contact', apart: 'apart' };
const COVERAGE = ['continuous', 'partial', 'sampled', 'none'];
const SOURCE = ['request', 'test', 'firmware', 'measured'];
const MOVES = ['joint', 'driver', 'probe', 'contact', 'motion'];

const text = (v, most = 200) => (typeof v === 'string' && v ? v.slice(0, most) : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const isPoint = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const words = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 300)) : []);
const one = (v, all) => (all.includes(v) ? v : 'unknown');

/** @returns {{there: boolean, ok: boolean, missing: string[], canSweep: boolean, canPack: boolean}} `there` là CAD3D có khai chuyển động; không có thì không phải lỗi. */
export function readMotionAbility(can) {
  const said = list(can?.projectKinds).find((x) => x.kind === 'parametric')?.motion;
  const there = Boolean(said) && typeof said === 'object';
  const tools = new Set(list(can?.tools).map((t) => t.name));
  const has = { schema: said?.schema === SCHEMA && said?.result === RESULT, solve: tools.has(TOOL.solve) };
  const missing = there ? Object.keys(NEEDED).filter((k) => !has[k]) : [];
  return { there, ok: there && !missing.length, missing, canSweep: tools.has(TOOL.scan), canPack: tools.has(TOOL.export) };
}

const problem = (p) => ({ code: text(p.code, 60) ?? 'unknown', severity: p.severity === 'error' ? 'error' : 'caution', path: text(p.path, 300), reason: text(p.reason, 600) ?? '', remedy: text(p.remedy, 600), angle: num(p.details?.angle) });

/**
 * Phần chuyển động trong câu trả lời của cad_open; null là mô hình đứng yên, chưa khai khớp nào.
 * Có trục dẫn là hỏi được từng góc, kể cả khi chưa giải được: lúc đó CAD3D nói vì sao, ở góc nào.
 */
export function readMotion(o) {
  const said = o?.draft?.model?.motion;
  if (!said || typeof said !== 'object') return null;
  const found = o.evaluation?.motion ?? {};
  const joints = Object.entries(said.joints ?? {}).slice(0, 64).map(([id, j]) => {
    const kind = one(j?.type, JOINTS);
    return { id, name: text(j?.title) ?? id, kind, between: words((SIDES[kind] ?? ['base', 'moving']).map((side) => j?.[side]?.on)), bounded: j?.min !== undefined || j?.max !== undefined };
  });
  const d = found.driver;
  const [min, max] = [num(d?.from), num(d?.to)];
  const driver = min === null || max === null || min >= max ? null : { joint: d.joint, name: joints.find((j) => j.id === d.joint)?.name ?? text(d.joint, 80), min, max, home: Math.min(max, Math.max(min, num(found.placedAngle) ?? min)) };
  return {
    solved: found.kinematicSolved === true, ready: driver !== null, freedom: whole(found.freedom?.withoutDriver), left: whole(found.freedom?.withDriver), joints, driver,
    probes: Object.entries(said.probes ?? {}).slice(0, 64).map(([id, p]) => ({ id, name: text(p?.title) ?? id, within: text(p?.in, 80) })),
    seen: readSeen(o),
    problems: list(o.evaluation?.problems).filter((p) => MOVES.includes(p.object?.kind)).slice(0, 40).map(problem),
  };
}

/** Chỗ đầu tiên trong câu trả lời không đúng hsa.motion-result/v1, hoặc null. Chỉ xét những trường mà ứng dụng dùng. */
export function deviates(a) {
  const states = a?.states;
  const mechanism = a?.mechanism;
  const checks = [
    ['schema', a?.schema === RESULT], ['contentHash', typeof a?.contentHash === 'string'], ['of', typeof a?.of === 'string'],
    ['asked.count', whole(a?.asked?.count) !== null], ['asked.next', a?.asked?.next === null || whole(a?.asked?.next) !== null], ['poses', Array.isArray(a?.poses)],
    ['mechanism.solver', typeof mechanism?.solver === 'string'], ['mechanism.joints', Array.isArray(mechanism?.joints)],
    ...['kinematicSolved', 'geometryVerified', 'physicallyMeasured'].map((k) => [`states.${k}`, typeof states?.[k] === 'boolean']),
    ['states.pathCoverage', COVERAGE.includes(states?.pathCoverage)], ['states.commandSource', SOURCE.includes(states?.commandSource)], ['notChecked', Array.isArray(a?.notChecked)],
  ];
  const bounds = (v) => (v ?? null) === null || Number.isFinite(v);
  for (const [i, j] of list(mechanism?.joints).entries()) checks.push([`mechanism.joints.${i}`, typeof j.id === 'string' && ['deg', 'mm', null].includes(j.unit ?? null) && bounds(j.min) && bounds(j.max)]);
  const kinds = new Map(list(mechanism?.joints).map((j) => [j.id, j.type]));
  for (const [i, p] of (Array.isArray(a?.poses) ? a.poses : []).entries()) {
    const at = (k) => `poses.${i}.${k}`;
    checks.push([at('angle'), Number.isFinite(p?.angle)], [at('solved'), typeof p?.solved === 'boolean'], [at('geometry'), p?.geometry === null || (typeof p?.geometry?.clear === 'boolean' && Array.isArray(p.geometry.near) && p.geometry.near.every((x) => typeof x.a === 'string' && typeof x.b === 'string' && x.contact in CONTACT))]);
    if (p?.solved !== true) { checks.push([at('problem'), typeof p?.problem?.code === 'string']); continue; }
    checks.push([at('poseHash'), p.poseHash === undefined || /^[0-9a-f]{64}$/.test(p.poseHash)], [at('residualMm'), Number.isFinite(p.residualMm)], [at('limits'), ['within', 'exceeded'].includes(p.limits)], [at('joints'), Array.isArray(p.joints) && p.joints.every((j) => typeof j.id === 'string' && (Number.isFinite(j.pastBound) || (BOUNDLESS.includes(kinds.get(j.id)) && (j.pastBound ?? null) === null)))],
      [at('probes'), Array.isArray(p.probes) && p.probes.every((x) => typeof x.id === 'string' && isPoint(x.world) && (x.at === undefined || isPoint(x.at)))]);
  }
  return checks.find(([, ok]) => !ok)?.[0] ?? null;
}

const FAULT = { underconstrained: 'còn chi tiết tự do', joints_contradict: 'các khớp trái nhau', no_solution: 'cơ cấu không tới được góc này', singular: 'chỗ kỳ dị, có hơn một hướng đi tiếp' };

/**
 * Các tư thế trong một câu trả lời. Góc và mã mô hình phải đúng là những gì đã hỏi, đúng thứ tự, tới từng
 * bit: sai thì ném lỗi, vì khi đó mọi số còn lại là của thứ khác. Sai dạng hợp đồng cũng ném lỗi, nêu tên trường.
 */
export function readPoses(a, { angles, model }) {
  const wrong = deviates(a);
  if (wrong) throw new Problem('contract', `Câu trả lời của CAD3D không đúng ${RESULT}, ở ${wrong}. Đã bỏ câu trả lời đó.`);
  if (a.contentHash !== model || a.asked.next !== null || a.poses.length !== angles.length || a.poses.some((p, i) => p.angle !== angles[i])) throw new Problem('mismatch', 'CAD3D trả lời cho góc khác hoặc mô hình khác. Đã bỏ câu trả lời đó.');
  // CAD3D cũ hơn không ghi mã tư thế. Đã ghi thì một mã không được đứng dưới hai góc.
  const codes = new Map();
  for (const p of a.poses) if (p.poseHash && (codes.get(p.poseHash) ?? p.angle) !== p.angle) throw new Problem('mismatch', 'CAD3D gắn một mã tư thế cho hai góc khác nhau. Đã bỏ câu trả lời đó.'); else codes.set(p.poseHash, p.angle);
  const known = new Map(a.mechanism.joints.map((j) => [j.id, j]));
  return a.poses.map((p) => ({
    angle: p.angle, model, poseHash: text(p.poseHash, 64), revision: a.of, solver: a.mechanism.solver, residual: num(p.residualMm),
    probes: list(p.probes).map((x) => ({ id: x.id, at: x.world, within: x.at ?? null })),
    limits: list(p.joints).map((j) => ({ ...known.get(j.id), ...j })).filter((j) => num(j.min) !== null || num(j.max) !== null || j.pastBound > 0)
      .map((j) => ({ joint: j.id, value: num(j.value), min: num(j.min), max: num(j.max), unit: j.unit === 'deg' ? '°' : 'mm', ok: j.pastBound === 0 })),
    // null là chưa thử khối ở góc này; mảng rỗng là đã thử và không cặp nào chạm nhau.
    contacts: p.geometry && p.geometry.near.filter((x) => x.contact !== 'apart').map((x) => ({ between: [x.a, x.b], state: CONTACT[x.contact] })),
    // Một góc có tư thế chưa đủ để nói cơ cấu đã giải: cả khoảng của trục dẫn cũng phải giải được.
    states: { ...Object.fromEntries(['geometryVerified', 'pathCoverage', 'commandSource', 'physicallyMeasured'].map((k) => [k, a.states[k]])), kinematicSolved: p.solved && a.states.kinematicSolved },
    solved: p.solved, trouble: p.solved ? null : FAULT[p.problem.code] ?? 'chưa giải được',
    warnings: [...(p.solved ? [] : [p.problem.reason]), ...list(p.geometry?.problems).map((x) => x.reason)].map((x) => text(x, 600)).filter(Boolean).slice(0, 20), notChecked: words(a.notChecked),
  }));
}

/** Các góc cần hỏi, có cả hai đầu. Tính theo số thứ tự nên không cộng dồn sai số. */
export function anglesOf({ from, to, step }, driver) {
  const need = (ok, say) => { if (!ok) throw new Problem('input', say); };
  need([from, to, step].every(Number.isFinite), 'Ba ô góc phải là số.');
  need(from !== to && step > 0, 'Hai đầu phải khác nhau và bước phải lớn hơn 0.');
  need(Math.min(from, to) >= driver.min && Math.max(from, to) <= driver.max, `Góc phải nằm trong ${driver.min}° tới ${driver.max}°.`);
  const count = Math.floor(Math.abs(to - from) / step + 1e-9) + 1;
  need(count < MAX_ANGLES, `Nhiều nhất ${MAX_ANGLES} góc một lần. Tăng bước hoặc thu ngắn đoạn.`);
  const all = Array.from({ length: count }, (_, k) => Number((from + Math.sign(to - from) * k * step).toFixed(9)));
  if (Math.abs(all.at(-1) - to) > 1e-9) all.push(to); else all[all.length - 1] = to;
  return all;
}

/** Chỗ đáng xem trong một tư thế, bằng lời, hoặc null. `names` là tên của khớp. */
function fault(p, names) {
  if (!p.solved) return p.trouble;
  const over = p.limits.filter((l) => !l.ok).map((l) => `${names.get(l.joint) ?? l.joint} vượt giới hạn`);
  const hit = (p.contacts ?? []).filter((c) => c.state === 'overlap').map((c) => `${c.between.join(' và ')} lấn vào nhau`);
  return [...over, ...hit].join('; ') || null;
}

/** Ghép các tư thế đã nhận thành một hành trình. Góc nào chưa giải được thì để trống, không nối số vào. */
export function pathOf(poses, { probes, joints, model, source, schedule = null }) {
  const names = new Map(joints.map((j) => [j.id, j.name]));
  const solved = poses.filter((p) => p.solved);
  const residuals = solved.map((p) => p.residual);
  const path = {
    model, angles: poses.map((p) => p.angle), source, solver: poses[0]?.solver ?? null, revision: poses[0]?.revision ?? null,
    residual: residuals.length && !residuals.includes(null) ? Math.max(...residuals) : null, residuals: poses.map((p) => p.residual), poseHashes: poses.map((p) => p.poseHash),
    probes: probes.map((x) => ({ ...x, points: poses.map((p) => (p.solved ? p.probes.find((q) => q.id === x.id)?.at ?? null : null)) })),
    schedule: schedule && { sha256: schedule.sha256, axis: schedule.axis, homeDeg: schedule.homeDeg, direction: schedule.direction, stepsPerTurn: schedule.stepsPerTurn, samples: schedule.samples },
    faults: poses.map((p) => ({ angle: p.angle, what: fault(p, names) })).filter((f) => f.what),
  };
  return { id: createHash('sha256').update(JSON.stringify(path)).digest('hex').slice(0, 24), ...path };
}

const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : /^[=+@]/.test(s) ? `'${s}` : s; };
/** Mỗi hàng một góc, số đủ chữ số, dấu chấm thập phân. Hàng nào cũng mang mã mô hình nên không lẫn được. */
export function csvOf(path) {
  const heads = ['angle_deg', ...path.probes.flatMap((p) => ['x', 'y', 'z'].map((a) => `${p.id}_${a}_mm`)), 'residual_mm', 'model_sha256', 'pose_sha256', 'revision', 'solver', 'angle_source', 'command_time_us', 'command_step', 'command_sha256', 'fault'];
  const faults = new Map(path.faults.map((f) => [f.angle, f.what]));
  const rows = path.angles.map((g, k) => [g, ...path.probes.flatMap((p) => p.points[k] ?? ['', '', '']), path.residuals[k], path.model, path.poseHashes[k], path.revision, path.solver, path.source, path.schedule?.samples[k].tUs, path.schedule?.samples[k].step, path.schedule?.sha256, faults.get(g)]);
  return `${[heads, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/**
 * Một phép quét cả đoạn: đang chạy tới đâu, và khi xong thì từng cặp ra sao. Kết quả của mô hình khác,
 * đoạn khác hay phép quét khác thì ném lỗi. `coverage` nói về đúng đoạn đã hỏi: chỉ "continuous" mới nói
 * được về khoảng giữa hai góc đã thử, và chỉ khi không còn khoảng, chi tiết hay góc nào bị bỏ ngỏ.
 */
/** @param bodies số khối của cụm, để biết phải có bao nhiêu cặp; không biết thì chỉ so CAD3D với chính nó. */
export function readSweep(a, { from, to, model, scan = null, bodies = null }) {
  const [at, r] = [a?.scan, a?.result ?? null];
  const need = (field, ok) => { if (!ok) throw new Problem('contract', `Câu trả lời của CAD3D không đúng ${SCAN}, ở ${field}. Đã bỏ câu trả lời đó.`); };
  need('schema', a?.schema === RESULT);
  need('scan', typeof at?.id === 'string' && SCANNING.includes(at.state) && Number.isFinite(at.progress));
  const same = (x) => x.contentHash === model && x.from === from && x.to === to;
  const other = () => { throw new Problem('mismatch', 'CAD3D trả lời cho đoạn khác hoặc mô hình khác. Đã bỏ câu trả lời đó.'); };
  if (a.contentHash !== model || !same(at) || (scan && at.id !== scan)) other();
  const now = { id: at.id, state: at.state, progress: Math.min(1, Math.max(0, at.progress)), why: text(at.why, 600), from, to, model };
  if (at.state !== 'done') return now;
  need('result.schema', r?.schema === SCAN);
  if (!same(r)) other();
  need('result.pairs', Array.isArray(r.pairs) && r.pairs.every((p) => typeof p?.a === 'string' && typeof p.b === 'string' && p.status in PAIR && Array.isArray(p.overlaps) && p.overlaps.every((o) => [o?.first, o?.last].every((x) => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite)) && Number.isFinite(o.witness)) && Array.isArray(p.intervals)));
  need('result.unproved', whole(r.unproved?.intervals) !== null && Number.isFinite(r.unproved.degrees));
  need('result.counts', whole(r.counts?.pairs) !== null && whole(r.counts.inconclusive) !== null);
  for (const k of ['noPose', 'withoutSolid', 'joints', 'notChecked']) need(`result.${k}`, Array.isArray(r[k]));
  const counts = Object.fromEntries(Object.entries(PAIR).map(([said, own]) => [own, whole(r.counts[said])]));
  // Cặp nào cũng phải được kể. Tổng không khớp, hay ít hơn số cặp của cụm, là có cặp chưa ai xét: không phải 0 lỗi.
  const told = Object.values(counts).reduce((n, v) => n + (v ?? NaN), 0);
  const missing = r.withoutSolid.length > 0 || r.counts.pairs === 0 || told !== r.counts.pairs || r.pairs.length > r.counts.pairs || (bodies !== null && r.counts.pairs !== (bodies * (bodies - 1)) / 2);
  const open = missing || r.unproved.intervals || r.noPose.length || r.counts.inconclusive || r.pairs.some((p) => p.status === 'inconclusive' || p.unproved?.intervals > 0);
  return {
    ...now, coverage: open ? 'inconclusive' : 'continuous', wholeRange: r.wholeRange === true, unverified: r.unproved.intervals, unverifiedDegrees: r.unproved.degrees, pairsInAll: r.counts.pairs, counts, verdict: PAIR[r.verdict] ?? 'unknown', said: readConclusion(a.conclusion), missing, outOfBudget: r.work?.ranOutOfTime === true, scanner: text(r.scanner, 40),
    withoutSolid: words(r.withoutSolid), gaps: r.noPose.length, notChecked: words(r.notChecked),
    pairs: r.pairs.map((p) => ({
      between: [p.a, p.b], state: PAIR[p.status], gap: num(p.gapAtLeastMm), shared: num(p.overlaps[0]?.sharedMm3), witness: num(p.overlaps[0]?.witness ?? p.touches?.at),
      // CAD3D cho chỗ bắt đầu và chỗ hết lấn dưới dạng hai góc kẹp hai bên. Lấy mép ngoài để không nói hẹp hơn thật.
      // Còn bỏ ngỏ thì nói bỏ ngỏ ở đâu.
      intervals: p.overlaps.length ? p.overlaps.map((o) => [o.first[0], o.last[1]]) : p.intervals.filter((i) => i.status === 'inconclusive' && Number.isFinite(i.from) && Number.isFinite(i.to)).map((i) => [i.from, i.to]),
    })),
    over: r.joints.filter((j) => j?.bounds === 'past').map((j) => ({ joint: text(j.joint, 80), at: num(j.detail?.at) })),
    openBounds: r.joints.filter((j) => !['none', 'within', 'past'].includes(j?.bounds)).map((j) => text(j?.joint, 80)),
  };
}

/** Phép quét mà người duyệt đã thấy, ghi cùng lời duyệt; null là chưa duyệt đúng nội dung này, hoặc không có. */
export function readSeen(o) {
  const { state, contentHash, path } = o?.approval ?? {};
  if (state !== 'approved' || contentHash !== o.contentHash || !path || ![path.from, path.to].every(Number.isFinite) || whole(path.unprovedIntervals) === null) return null;
  return seenPath(path, o.evaluation?.motion?.driver);
}
/** Phép quét ghi cùng một lời duyệt. "continuous" của CAD3D là mọi cặp trên cả khoảng của trục dẫn; ở đây còn đối lại hai đầu. */
function seenPath(path, driver) {
  const continuous = path.coverage === 'continuous' && path.unprovedIntervals === 0;
  return { from: path.from, to: path.to, coverage: continuous ? 'continuous' : 'inconclusive', wholeRange: Number.isFinite(driver?.from) && Number.isFinite(driver.to) && path.from <= driver.from && path.to >= driver.to, unverified: path.unprovedIntervals, verdict: PAIR[path.verdict] ?? 'unknown', ...(path.conclusion !== undefined && { said: ['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED'].includes(path.conclusion) ? { state: path.conclusion, codes: [] } : null }) };
}
/** Như trên, của một mốc đã lưu. Trục dẫn của mốc có thể khác bản nháp, nên đoạn đã quét được nói ra kèm theo. */
export function readSeenOf(revision) {
  const { state, contentHash, path } = revision?.approval ?? {};
  if (state !== 'approved' || contentHash !== revision.contentHash || !path || ![path.from, path.to].every(Number.isFinite) || whole(path.unprovedIntervals) === null) return null;
  return seenPath(path, path);
}
