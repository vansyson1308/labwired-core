// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc hợp đồng "hsa.motion/v1" của CAD3D (docs/round9-contract.json trong repo cad3d).
// CAD3D giữ khớp, giải tư thế và kiểm va chạm; ở đây chỉ chuyển câu hỏi, đối lại câu trả lời với câu hỏi,
// và đổi nó thành thứ trang hiện được. Không giải khớp nào, không suy ra tọa độ, không điền số thiếu.
import { createHash } from 'node:crypto';
import { Problem } from './problem.mjs';

export const SCHEMA = 'hsa.motion/v1';
export const NEEDED = { schema: `chuyển động theo ${SCHEMA}`, pose: 'công cụ hỏi tư thế ở một góc' };
export const TOOL = { pose: 'cad_motion_pose', path: 'cad_motion_path', sweep: 'cad_motion_sweep' };
/** Số góc nhiều nhất cho một hành trình trên trang: từng phần tư độ của một vòng, cộng góc cuối. */
export const MAX_ANGLES = 1441;
const JOINTS = ['fixed', 'revolute', 'prismatic', 'pin_in_slot'];
const CONTACT = ['overlap', 'contact', 'apart', 'inconclusive'];
const COVERAGE = ['continuous', 'sampled', 'inconclusive', 'none'];
const SOURCE = ['test', 'firmware', 'measured'];

const text = (v, most = 200) => (typeof v === 'string' && v ? v.slice(0, most) : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const point = (v) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v : null);
const words = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 300)) : []);
const one = (v, all) => (all.includes(v) ? v : 'unknown');
/** Đúng hay sai chỉ khi CAD3D nói đúng như vậy; chữ "true" hay số 1 thì không tính. */
const flag = (v) => (typeof v === 'boolean' ? v : null);

/** @returns {{there: boolean, ok: boolean, missing: string[], canSweep: boolean, batch: number}} `there` là CAD3D có khai chuyển động; không có thì không phải lỗi. */
export function readMotionAbility(can) {
  const said = list(can?.projectKinds).find((x) => x.kind === 'parametric')?.motion;
  const there = Boolean(said) && typeof said === 'object';
  const tools = new Set(list(can?.tools).map((t) => t.name));
  const has = { schema: said?.schema === SCHEMA, pose: tools.has(TOOL.pose) };
  const missing = there ? Object.keys(NEEDED).filter((k) => !has[k]) : [];
  return { there, ok: there && !missing.length, missing, canPath: tools.has(TOOL.path), canSweep: tools.has(TOOL.sweep), batch: whole(said?.maxAngles) || 100 };
}

const unitOf = (kind) => (kind === 'revolute' ? '°' : 'mm');

/** Phần chuyển động trong câu trả lời của cad_open; null là mô hình đứng yên, chưa khai khớp nào. */
export function readMotion(o) {
  const m = o?.motion;
  if (!m || typeof m !== 'object') return null;
  const joints = list(m.joints).map((j) => {
    const kind = one(j.kind, JOINTS);
    return { id: text(j.id, 80), name: text(j.title) ?? text(j.id, 80), kind, between: words(j.between), min: num(j.min), max: num(j.max), unit: unitOf(kind) };
  });
  const problems = list(m.problems).map((p) => ({ code: text(p.code, 60) ?? 'unknown', severity: p.severity === 'caution' ? 'caution' : 'error', path: text(p.path, 300), reason: text(p.reason, 600) ?? '', remedy: text(p.remedy, 600) }));
  const d = m.driver;
  const [min, max] = [num(d?.min), num(d?.max)];
  const driver = min === null || max === null || min >= max ? null : { joint: text(d.joint, 80), name: text(d.title) ?? text(d.joint, 80), min, max, home: Math.min(max, Math.max(min, num(d.home) ?? min)) };
  return { status: text(m.status, 40) ?? 'unknown', ready: m.status === 'solved' && driver !== null, freedom: whole(m.freedomWithoutDriver), joints, driver, probes: list(m.probes).map((p) => ({ id: text(p.id, 80), name: text(p.title) ?? text(p.id, 80) })), problems };
}

/**
 * Một tư thế. Góc và mã mô hình trong câu trả lời phải đúng là góc và mô hình đã hỏi, tới từng bit: sai thì
 * ném lỗi, vì khi đó mọi số còn lại là của thứ khác.
 */
export function readPose(p, { angle, model }) {
  if (p?.angle !== angle || p.contentHash !== model) throw new Problem('mismatch', 'CAD3D trả lời cho góc khác hoặc mô hình khác. Đã bỏ câu trả lời đó.');
  const s = p.states ?? {};
  return {
    angle, model, poseHash: text(p.poseHash, 64), revision: text(p.revision, 40), solver: text(p.solver, 80), residual: num(p.residualMm),
    probes: list(p.probes).map((x) => ({ id: text(x.id, 80), name: text(x.title) ?? text(x.id, 80), at: point(x.at) })),
    limits: list(p.limits).map((l) => ({ joint: text(l.joint, 80), name: text(l.title) ?? text(l.joint, 80), value: num(l.value), min: num(l.min), max: num(l.max), unit: l.unit === 'deg' ? '°' : 'mm', ok: flag(l.ok) })),
    contacts: list(p.contacts).map((c) => ({ between: words(c.between), state: one(c.state, CONTACT) })),
    states: { kinematicSolved: flag(s.kinematicSolved), geometryVerified: flag(s.geometryVerified), pathCoverage: one(s.pathCoverage, COVERAGE), commandSource: one(s.commandSource, SOURCE), physicallyMeasured: flag(s.physicallyMeasured) },
    warnings: words(p.warnings), notChecked: words(p.notChecked),
  };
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

/** Chỗ đáng xem trong một tư thế, bằng lời, hoặc null. */
function fault(p) {
  if (p.states.kinematicSolved !== true) return p.states.kinematicSolved === false ? 'chưa giải được' : 'CAD3D không cho biết đã giải hay chưa';
  const over = p.limits.filter((l) => l.ok === false).map((l) => `${l.name} vượt giới hạn`);
  const hit = p.contacts.filter((c) => c.state === 'overlap').map((c) => `${c.between.join(' và ')} lấn vào nhau`);
  return [...over, ...hit].join('; ') || null;
}

/** Ghép các tư thế đã nhận thành một hành trình. Góc nào chưa giải được thì để trống, không nối số vào. */
export function pathOf(poses, { probes, model, source, schedule = null }) {
  const solved = poses.filter((p) => p.states.kinematicSolved === true);
  const residuals = solved.map((p) => p.residual);
  const path = {
    model, angles: poses.map((p) => p.angle), source, solver: poses[0]?.solver ?? null, revision: poses[0]?.revision ?? null,
    residual: residuals.length && !residuals.includes(null) ? Math.max(...residuals) : null, residuals: poses.map((p) => p.residual),
    probes: probes.map((x) => ({ ...x, points: poses.map((p) => (p.states.kinematicSolved === true ? p.probes.find((q) => q.id === x.id)?.at ?? null : null)) })),
    schedule: schedule && { sha256: schedule.sha256, axis: schedule.axis, homeDeg: schedule.homeDeg, direction: schedule.direction, stepsPerTurn: schedule.stepsPerTurn, samples: schedule.samples },
    faults: poses.map((p) => ({ angle: p.angle, what: fault(p) })).filter((f) => f.what),
  };
  return { id: createHash('sha256').update(JSON.stringify(path)).digest('hex').slice(0, 24), ...path };
}

const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : /^[=+@]/.test(s) ? `'${s}` : s; };
/** Mỗi hàng một góc, số đủ chữ số, dấu chấm thập phân. Hàng nào cũng mang mã mô hình nên không lẫn được. */
export function csvOf(path) {
  const heads = ['angle_deg', ...path.probes.flatMap((p) => ['x', 'y', 'z'].map((a) => `${p.id}_${a}_mm`)), 'residual_mm', 'model_sha256', 'revision', 'solver', 'angle_source', 'command_time_us', 'command_step', 'command_sha256', 'fault'];
  const faults = new Map(path.faults.map((f) => [f.angle, f.what]));
  const rows = path.angles.map((g, k) => [g, ...path.probes.flatMap((p) => p.points[k] ?? ['', '', '']), path.residuals[k], path.model, path.revision, path.solver, path.source, path.schedule?.samples[k].tUs, path.schedule?.samples[k].step, path.schedule?.sha256, faults.get(g)]);
  return `${[heads, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Va chạm trên cả đoạn. Chỉ "continuous" mới nói được về khoảng giữa hai góc đã thử. */
export function readSweep(s, { from, to, model }) {
  if (s?.contentHash !== model || s.from !== from || s.to !== to) throw new Problem('mismatch', 'CAD3D trả lời cho đoạn khác hoặc mô hình khác. Đã bỏ câu trả lời đó.');
  const said = one(s.pathCoverage, COVERAGE);
  const pairs = list(s.pairs).map((c) => ({ between: words(c.between), state: one(c.state, CONTACT), intervals: (Array.isArray(c.intervals) ? c.intervals : []).filter((i) => Array.isArray(i) && i.length === 2 && i.every(Number.isFinite)), witness: num(c.witness) }));
  const unverified = whole(s.unverifiedIntervals);
  // Còn khoảng chưa xác minh, hoặc không nói còn bao nhiêu, thì không phải là đã chứng minh cho cả đoạn.
  return { from, to, model, coverage: said === 'continuous' && (unverified !== 0 || pairs.some((c) => ['inconclusive', 'unknown'].includes(c.state))) ? 'inconclusive' : said, unverified, pairs };
}
