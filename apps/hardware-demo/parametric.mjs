// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc hợp đồng "hsa.parametric-model/v1" của CAD3D (docs/round8-contract.json trong
// repo cad3d). CAD3D giữ schema, dựng hình, bắt lỗi và duyệt; ở đây chỉ đổi câu trả lời của nó
// thành thứ trang hiện được. Không tính hình học, không điền số thiếu: thiếu thì là null.

export const SCHEMA = 'hsa.parametric-model/v1';
export const KIND = 'parametric';
/** Phải có đủ thì màn mới mới lưu và xuất được. */
export const NEEDED = {
  schema: `mô hình theo ${SCHEMA}`,
  create: 'công cụ tạo mô hình',
  page: 'trang mô hình để xem và duyệt',
};
/** Trạng thái của CAD3D. Chỉ "ready" là không có gì chặn; lạ thì là "unknown", không phải đạt. */
export const STATUSES = ['ready', 'interference', 'failed', 'invalid', 'unmet'];
const CONTACT = ['apart', 'touching', 'overlapping'];

const text = (v, most = 200) => (typeof v === 'string' && v ? v.slice(0, most) : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const whole = (v) => (Number.isInteger(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const point = (v) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v : null);
const words = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string').slice(0, 20).map((s) => s.slice(0, 200)) : []);
/** Ký hiệu của CAD3D thành chữ người đọc; số thuần không có đơn vị. */
const unitOf = (v) => ({ 1: '', deg: '°' })[v] ?? text(v, 12) ?? '';

/** @returns {{ok: boolean, there: boolean, missing: string[], units: Record<string, string>, notChecked: string[]}} `there` là CAD3D có loại dự án này. */
export function readAbility(can) {
  const k = list(can?.projectKinds).find((x) => x.kind === KIND);
  const at = can?.workbench;
  const has = { schema: k?.schema === SCHEMA, create: list(can?.tools).some((t) => t.name === 'cad_create_model'), page: typeof at?.modelUrl === 'string' && Boolean(at.url) && at.modelUrl.startsWith(at.url) };
  const missing = k ? Object.keys(NEEDED).filter((x) => !has[x]) : [];
  return { there: Boolean(k), ok: Boolean(k) && !missing.length, missing, units: Object.fromEntries(list(k?.parameterKinds).map((x) => [x.kind, unitOf(x.unit)])), notChecked: words(k?.notChecked) };
}

const INFIX = { add: ' + ', sub: ' − ', mul: ' × ', div: ' / ' };
/** Cây công thức viết lại cho người đọc. Không tính gì; chỗ lạ thì để nguyên JSON. */
export function formula(e, inner = false) {
  if (typeof e === 'number') return String(e);
  const [op, ...more] = e && typeof e === 'object' && !Array.isArray(e) ? Object.keys(e) : [];
  if (!op || more.length) return JSON.stringify(e) ?? '?';
  const v = e[op];
  if (op === 'param' && typeof v === 'string') return v;
  if (typeof v === 'number' && op === 'mm') return `${v} mm`;
  if (typeof v === 'number' && op === 'deg') return `${v}°`;
  const args = Array.isArray(v) ? v : [v];
  if (op === 'neg' && args.length === 1) return `−${formula(args[0], true)}`;
  if (INFIX[op] && args.length > 1) { const s = args.map((x) => formula(x, true)).join(INFIX[op]); return inner ? `(${s})` : s; }
  return `${op}(${args.map((x) => formula(x)).join('; ')})`;
}
/** Số viết thẳng, có hay không có đơn vị, thì không phải công thức. */
const plain = (e) => typeof e === 'number' || (e && typeof e === 'object' && ['mm', 'deg'].some((u) => typeof e[u] === 'number'));

/** `origin` và ba hàng `rotation` của CAD3D; không có `rotation` là không xoay. Sai dạng thì là null, không đoán. */
export function readPlacement(o) {
  const at = point(o?.origin);
  const turned = o?.rotation !== undefined;
  if (!at || (turned && !(Array.isArray(o.rotation) && o.rotation.length === 3 && o.rotation.every(point)))) return null;
  return { at, turned };
}

export const readProblems = (all) => list(all).map((p) => ({ code: text(p.code, 60) ?? 'unknown', severity: ['error', 'warning', 'caution'].includes(p.severity) ? p.severity : 'unknown', path: text(p.path, 300), reason: text(p.reason, 600) ?? '', remedy: text(p.remedy, 600) }));

const HOWS = { direct: 'stated', expression: 'derived' };
/** Ai cho một số: chỉ theo lời CAD3D giữ kèm chứng cứ. Không có chứng cứ thì chưa rõ, không đoán từ trị hay tên client. */
function giver(said) {
  const { by, evidence: e } = said?.source ?? {};
  if (by === 'default' && e?.kind === 'usual') return { by, kind: e.kind, words: null };
  if (!['user', 'agent'].includes(by) || !['page', 'told'].includes(e?.kind)) return null;
  return e.kind === 'told' && !text(e.words) ? null : { by, kind: e.kind, words: text(e.words) };
}

const STATES = ['met', 'failed', 'unproven'];
/** Yêu cầu mà mô hình tự khai về lỗ, rãnh và thành, cùng điều CAD3D thấy trên khối thật. Lạ thì là "unknown", không phải đạt. */
function readRequirements(e) {
  const said = e.requirements;
  if (!said || typeof said !== 'object') return [];
  return ['holes', 'walls'].flatMap((group) => Object.entries(said[group] ?? {}).slice(0, 64).map(([id, r]) => ({
    id, group, name: text(r?.title) ?? id, part: text(r?.part, 80), kind: ['through_hole', 'blind_hole', 'slot'].includes(r?.kind) ? r.kind : null, required: r?.required !== false, state: STATES.includes(r?.state) ? r.state : 'unknown',
    want: { count: whole(r?.expected?.count), diameter: num(r?.expected?.diameterMm), length: num(r?.expected?.lengthMm), edge: num(r?.expected?.edgeMm), least: num(r?.expected?.leastMm) }, found: whole(r?.found?.count),
    limits: words(r?.limits), why: text(r?.why, 400),
  })));
}

/** Phần riêng của một mô hình tham số trong câu trả lời của cad_open. */
export function readModel(o, units = {}) {
  const e = o.evaluation ?? {};
  const definitions = list(e.parts).map((d) => ({ id: text(d.id, 80), name: text(d.title) ?? text(d.id, 80), count: whole(d.quantity), built: d.status === 'built', volume: num(d.measures?.volumeMm3), holes: whole(d.measures?.throughHoles) }));
  const names = new Map(definitions.map((d) => [d.id, d.name]));
  const pairs = list(e.pairs?.near);
  const said = o.draft?.model?.parameters;
  return {
    status: STATUSES.includes(o.status) ? o.status : 'unknown',
    parameters: Object.entries(said && typeof said === 'object' ? said : {}).map(([id, p]) => ({ id, name: text(p?.title) ?? id, value: num(o.figures?.[id]), unit: units[p?.kind] ?? '', min: num(p?.min), max: num(p?.max), origin: HOWS[o.valueOrigins?.[`parameters.${id}`]?.how] ?? (p?.value === undefined ? 'unknown' : plain(p.value) ? 'stated' : 'derived'), by: giver(o.valueOrigins?.[`parameters.${id}`]), formula: p?.value === undefined || plain(p.value) ? null : formula(p.value).slice(0, 400) })),
    definitions,
    occurrences: list(e.occurrences).map((x) => ({ id: text(x.id, 80), of: names.get(x.part) ?? null, placement: readPlacement(x) })),
    problems: readProblems(e.problems),
    requirements: readRequirements(e),
    // CAD3D cũ không ghi ai cho từng số; khi đó trang nói đúng như vậy.
    knowsGivers: Boolean(o.valueOrigins) && typeof o.valueOrigins === 'object',
    size: point(e.assembly?.size), solids: whole(e.assembly?.solids), volume: num(e.assembly?.volumeMm3),
    contacts: Object.fromEntries(CONTACT.map((c) => [c, pairs.filter((p) => p.contact === c).length])),
    locks: words(o.draft?.locks),
  };
}

/** Khác nhau giữa hai mốc theo cad_compare: số đã tính ra, chi tiết đổi, và số chỗ đổi trong mô hình. */
export function readDifference(c, units = {}) {
  const d = c?.changes ?? {};
  const one = (x) => (x ? { count: whole(x.quantity), holes: whole(x.throughHoles), volume: num(x.volumeMm3) } : null);
  return {
    values: list(d.values).map((v) => ({ id: text(v.id, 80), before: num(v.before), after: num(v.after), unit: unitOf(v.unit) })),
    parts: list(d.parts).map((p) => ({ id: text(p.id, 80), before: one(p.before), after: one(p.after) })),
    same: words(d.unchangedParts), places: whole(d.changesInAll),
    // Chỗ đặt có thể đổi khi thể tích, hộp bao và số lượng đều như cũ.
    places3d: list(d.occurrences).slice(0, 40).map((x) => ({ id: text(x.id, 80), change: ['added', 'removed', 'moved', 'turned', 'otherPart'].includes(x.change) ? x.change : 'unknown', moved: num(x.movedMm), turned: num(x.turnedDeg) })),
    moreMoved: Math.max(0, (whole(d.occurrencesInAll) ?? 0) - 40),
    solids: [whole(c?.from?.occurrences), whole(c?.to?.occurrences)],
  };
}
