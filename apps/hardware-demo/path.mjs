// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc đường mục tiêu và bằng chứng đường của CAD3D (docs/round10-contract.json trong repo cad3d).
// CAD3D tổng hợp cơ cấu, giải đường thật và chứng minh; ở đây chỉ đối câu trả lời với câu hỏi. Lời PASS của
// bằng chứng chỉ được chép khi mọi phần bên trong cũng nói vậy; mâu thuẫn thì bỏ cả câu trả lời.
import { inflateRawSync } from 'node:zlib';
import { TARGET_SCHEMA, readTarget } from '../machlab/truc/bao-cao.js';
import { movingOf, probesOf, readScope, scopeOf } from '../machlab/truc/pham-vi.js';
import { Problem } from './problem.mjs';
import { targetOfAnswer } from './sources.mjs';

export const PROOF = 'hsa.path-proof/v1';
export const PATH_TOOL = { synthesize: 'cad_path_synthesize', check: 'cad_path_check' };
export const NEEDED = { target: `đường mục tiêu ${TARGET_SCHEMA}`, proof: `bằng chứng đường ${PROOF}`, check: `công cụ ${PATH_TOOL.check}` };
const STATUS = ['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED'];
const MECHANICAL = ['freedom', 'nominal', 'contact', 'clearance'];
const CHECKS = ['xyMax', 'xyRms', 'zMax', 'zDrawing', 'zClear', 'xyLifting', 'closing', 'turns'];
const LAYER = { freedom: 'một tư thế cho mọi góc', nominal: 'so với đường mục tiêu', contact: 'con lăn và chỗ tựa luôn chạm', clearance: 'va chạm cả vòng' };
const hash = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

/** `there` là CAD3D có khai; bản cũ không có, và đó không phải lỗi. */
export function readPathAbility(can) {
  const said = can?.projectKinds?.find?.((x) => x?.kind === 'parametric')?.path;
  const there = Boolean(said) && typeof said === 'object';
  const has = { target: said?.target === TARGET_SCHEMA, proof: said?.proof === PROOF, check: Boolean(can?.tools?.some?.((t) => t?.name === PATH_TOOL.check)) };
  const missing = there ? Object.keys(NEEDED).filter((k) => !has[k]) : [];
  return { there, ok: there && !missing.length, missing };
}

/** Đường mục tiêu trong mô hình; null là mô hình không có. Đọc không chắc thì nói vì sao, không đoán. */
export function readWanted(o) {
  const raw = o?.draft?.model?.target;
  if (!raw || typeof raw !== 'object') return null;
  try { const { segments, wider, frame, tool } = readTarget(raw); return { ok: true, raw, frame, tool, wider, segments, sources: targetOfAnswer(o, raw), scope: scopeOfDraft(o, raw) }; } catch (error) { return { ok: false, raw, why: error.message }; }
}

/** Phần nào của máy không được chấm, tính từ chính mô hình nên có trước mọi lần chạy. null là mô hình chưa có khớp đủ để tính. */
function scopeOfDraft(o, target) {
  const { model } = o.draft;
  let own;
  try { own = { sheet: scopeOf(model, target), moving: movingOf(model), probes: probesOf(model) }; } catch { return null; }
  let { sheet } = own;
  let doubt = null;
  // CAD3D biết chặt hơn chi tiết nào thật sự đưa đầu công tác đi, nên lấy danh sách của họ khi nó không giấu gì.
  if (o.scope) try { sheet = readScope(o.scope, { contentHash: o.contentHash, tool: target.tool, frame: target.frame, own: own.sheet, moving: own.moving, probes: own.probes }).sheet; } catch (error) { doubt = error.message; }
  const title = (x, id) => (typeof x?.title === 'string' ? x.title.slice(0, 120) : id);
  const on = (part) => Object.entries(model.motion.probes).filter(([, p]) => p.on === part).map(([id, p]) => title(p, id));
  const moves = [...own.moving, model.motion.joints[model.motion.driver.joint].moving.on];
  const watched = own.probes.filter((p) => p.probe !== target.tool && moves.includes(p.part) && !sheet.notJudged.includes(p.part)).map((p) => ({ ...p, name: title(model.motion.probes[p.probe], p.probe), on: title(model.occurrences?.[p.part], p.part) }));
  return { sheet, own, doubt, watched, outputs: sheet.notJudged.map((part) => ({ part, name: title(model.occurrences?.[part], part), probes: on(part) })) };
}

/** hsa.scope/v1 của CAD3D, đã đối với phạm vi tính lại từ mô hình. Bản cũ không trả thì null; trả mà sai thì bỏ câu trả lời. */
export function readScopeOf(answer, { contentHash, wanted }) {
  if (!answer?.scope) return null;
  try { return readScope(answer.scope, { contentHash, tool: wanted.tool, frame: wanted.frame, own: wanted.scope?.own.sheet, moving: wanted.scope?.own.moving, probes: wanted.scope?.own.probes }); } catch (error) { throw new Problem('contract', `${error.message}. Đã bỏ câu trả lời đó.`); }
}

/** Trường đầu tiên của bằng chứng sai dạng, thiếu, hoặc nói khác những phần nó dựa vào; null là không thấy. */
export function contradicts(p) {
  if (p?.schema !== PROOF) return 'schema';
  if (p.physicallyMeasured !== false) return 'physicallyMeasured';
  if (![p.contentHash, p.target?.sha256, p.mechanism?.sha256].every(hash)) return 'mã nội dung';
  if (!STATUS.includes(p.status)) return 'status';
  for (const n of MECHANICAL) { const l = p.layers?.[n]; if (!STATUS.includes(l?.status) || !Array.isArray(l.codes) || (l.status !== 'PASS' && !l.codes.length)) return `layers.${n}`; }
  for (const n of ['quantization', 'timing', 'stepLoss']) if (p.layers?.[n]?.status !== 'BLOCKED') return `layers.${n}`;
  for (const n of CHECKS) {
    const c = p.checks?.[n];
    if (!STATUS.includes(c?.status) || !Number.isFinite(c.limitMm)) return `checks.${n}`;
    if (c.status === 'PASS' && !(Number.isFinite(c.worstMm) && (n === 'zClear' ? c.worstMm >= c.limitMm : c.worstMm <= c.limitMm))) return `checks.${n}`;
  }
  const states = MECHANICAL.map((n) => p.layers[n].status);
  if ((p.status === 'PASS') !== states.every((s) => s === 'PASS') || (p.status === 'FAIL') !== states.includes('FAIL')) return 'status';
  if (!Array.isArray(p.unproved?.intervals) || !Number.isFinite(p.unproved?.degrees)) return 'unproved';
  if (p.fastest !== null && !(p.fastest?.xyMmPerDeg >= 0)) return 'fastest';
  if (p.layers.nominal.status === 'PASS' && CHECKS.some((n) => p.checks[n].status !== 'PASS')) return 'layers.nominal';
  return null;
}

export function readProof(p, { model, target }) {
  const wrong = contradicts(p);
  if (wrong) throw new Problem('contract', `Bằng chứng đường của CAD3D không đúng ${PROOF}, ở ${wrong}. Đã bỏ câu trả lời đó.`);
  if (p.contentHash !== model || (target && (p.target.frame !== target.frame || p.target.tool !== target.tool))) throw new Problem('mismatch', 'CAD3D trả bằng chứng của mô hình khác. Đã bỏ câu trả lời đó.');
  const bad = MECHANICAL.filter((n) => p.layers[n].status !== 'PASS');
  const w = p.worst;
  return {
    status: p.status, targetSha256: p.target.sha256, why: bad.map((n) => `${LAYER[n]}: ${String(p.layers[n].why).slice(0, 300)}`).join('; ') || null,
    layers: Object.fromEntries(MECHANICAL.map((n) => [n, p.layers[n].status])),
    checks: Object.fromEntries(CHECKS.map((n) => { const { status, worstMm, limitMm, atMostMm = null, at } = p.checks[n]; return [n, { status, worstMm: Number.isFinite(worstMm) ? worstMm : null, limitMm, atMostMm, angle: at?.angle ?? null }]; })),
    unproved: { degrees: p.unproved.degrees, intervals: p.unproved.intervals.slice(0, 20) },
    fastest: p.fastest && { xyMmPerDeg: p.fastest.xyMmPerDeg }, worst: w && { check: w.check, mm: w.mm, limitMm: w.limitMm, angle: w.at?.angle ?? null, segment: w.at?.segment?.id ?? null },
    assumptions: assumed(p.assumptions),
  };
}

/** Một tệp chữ trong ZIP theo mục lục cuối tệp; null là không có. Chỉ dùng cho gói verifier đã đọc lại xong. */
export function zipEntry(zip, name, most = 1 << 24) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) return null;
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n -= 1) {
    const [how, size, called, extra, note, from] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    if (zip.toString('utf8', at + 46, at + 46 + called) === name) {
      const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
      const bytes = zip.subarray(start, start + size);
      return (how === 0 ? bytes : inflateRawSync(bytes, { maxOutputLength: most })).toString('utf8');
    }
    at += 46 + called + extra + note;
  }
  return null;
}

/** Cùng một câu cho nhiều cặp thì gộp lại, kèm tên từng cặp. */
function assumed(all) {
  const by = new Map();
  for (const a of (Array.isArray(all) ? all : []).slice(0, 60)) {
    const says = String(a?.says ?? '').slice(0, 300);
    if (says) by.set(says, [...(by.get(says) ?? []), ...(Array.isArray(a.of) && a.of.length ? [a.of.slice(0, 4).map((x) => String(x).slice(0, 40)).join(' với ')] : [])]);
  }
  return [...by].slice(0, 30).map(([says, of]) => (of.length ? `${says} (${of.join('; ')})` : says));
}
