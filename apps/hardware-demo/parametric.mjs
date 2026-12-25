// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc hợp đồng "hsa.parametric-model/v1" của CAD3D (docs/round8-contract.json trong
// repo cad3d). CAD3D giữ schema, dựng hình, bắt lỗi và duyệt; ở đây chỉ đổi câu trả lời của nó
// thành thứ trang hiện được. Không tính hình học, không điền số thiếu: thiếu thì là null.

export const SCHEMA = 'hsa.parametric-model/v1';
export const VERSION = 1;
/** Các khả năng phải có thì màn mới mới lưu và xuất được. */
export const NEEDED = {
  staticAssembly: 'cụm tĩnh nhiều chi tiết',
  parameterOrigins: 'nguồn của từng tham số',
  approvalInWorkbench: 'duyệt trên trang CAD3D',
  exportsApprovedOnly: 'chỉ lưu và xuất mốc đã duyệt',
};
const ORIGINS = ['provided', 'defaulted', 'edited', 'derived'];

const text = (v, most = 200) => (typeof v === 'string' && v ? v.slice(0, most) : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** @returns {{ok: boolean, there: boolean, kind: string|null, version: number|null, missing: string[]}} `there` là có khối này. */
export function readAbility(can) {
  const c = can?.parametric?.schema === SCHEMA ? can.parametric : null;
  const version = Number.isInteger(c?.version) ? c.version : null;
  const missing = c ? Object.keys(NEEDED).filter((k) => c[k] !== true) : [];
  return { there: c !== null, ok: version >= VERSION && !missing.length, kind: text(c?.kind, 40), version, missing };
}

/** Ma trận 4×4 theo hàng, điểm là cột: hàng cuối 0 0 0 1. Sai dạng thì là null, không đoán. */
export function readPlacement(t) {
  const m = t?.matrix;
  if (!Array.isArray(m) || m.length !== 4 || !m.every((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite)) || m[3].join() !== '0,0,0,1') return null;
  return { at: [m[0][3], m[1][3], m[2][3]], turned: !(m[0][0] === 1 && m[1][1] === 1 && m[2][2] === 1) };
}

/** Phần riêng của một mô hình tham số trong câu trả lời của cad_open. */
export function readModel(o) {
  const definitions = list(o.definitions).map((d) => ({ id: text(d.id, 80), name: text(d.name) ?? text(d.id, 80), volume: num(d.volumeMm3) }));
  const names = new Map(definitions.map((d) => [d.id, d.name]));
  return {
    parameters: list(o.parameters).map((p) => ({ id: text(p.id, 80), name: text(p.name) ?? text(p.id, 80), value: num(p.value), unit: text(p.unit, 12) ?? '', formula: text(p.expression, 400), origin: ORIGINS.includes(p.origin) ? p.origin : 'unknown' })),
    definitions,
    occurrences: list(o.occurrences).map((x) => ({ id: text(x.id, 80), name: text(x.name) ?? text(x.id, 80), definition: text(x.definition, 80), of: names.get(x.definition) ?? null, placement: readPlacement(x.transform) })),
    bom: list(o.bom).map((b) => ({ definition: text(b.definition, 80), name: names.get(b.definition) ?? text(b.name) ?? text(b.definition, 80), count: Number.isInteger(b.count) ? b.count : null })),
    findings: list(o.evaluation?.findings).map((f) => ({ severity: ['error', 'warning', 'caution'].includes(f.severity) ? f.severity : 'unknown', title: text(f.title) ?? '', message: text(f.message, 600) ?? '' })),
    passes: typeof o.evaluation?.passes === 'boolean' ? o.evaluation.passes : null,
    volume: num(o.evaluation?.volumeMm3),
    notChecked: Array.isArray(o.notChecked) ? o.notChecked.filter((s) => typeof s === 'string').slice(0, 20).map((s) => s.slice(0, 200)) : [],
  };
}
