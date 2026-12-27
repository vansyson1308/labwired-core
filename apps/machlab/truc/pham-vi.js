// SPDX-License-Identifier: MIT
// Phần của máy mà một lời ĐẠT nói tới, và phần nó không nói tới. CAD3D tính ra từ mô hình (hsa.scope/v1); ở đây chỉ
// đọc, đối và nói lại bằng tiếng Việt. Không trường nào ở đây có thể là PASS.
import { BenchError } from '../src/core/bench.js';

export const SCOPE_SCHEMA = 'hsa.scope/v1';
const id = (v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(v);

/** Hai chi tiết của một khớp: mỗi loại khớp gọi hai bên bằng tên riêng, nhưng bên nào cũng nói mình ở trên chi tiết nào. */
const ends = (j) => Object.values(j).filter((v) => v && typeof v === 'object' && typeof v.on === 'string').map((v) => v.on);

/**
 * Phạm vi tính lại từ chính mô hình hsa.parametric-model/v1, không hỏi CAD3D. Mỗi khớp là một cạnh; mọi chi tiết đứng
 * yên cùng trục dẫn là một nút. Chi tiết nằm trên một đường không lặp nút từ nút đó tới đầu công tác thì có phần
 * trong đường được chấm; mọi chi tiết chuyển động khác thì không.
 * @returns mục scope của hsa.path-integration/v3
 */
export function scopeOf(model, { tool, frame }) {
  const { joints, ground, driver, probes } = model.motion;
  const ROOT = Symbol('đứng yên và trục dẫn');
  const still = new Set(ground);
  for (let n = -1; n !== still.size;) { n = still.size; for (const j of Object.values(joints)) if (j.type === 'fixed' && ends(j).some((p) => still.has(p))) for (const p of ends(j)) still.add(p); }
  const name = (p) => (still.has(p) || p === joints[driver.joint].moving.on ? ROOT : p);
  const near = new Map();
  for (const j of Object.values(joints)) { const [a, b] = ends(j).map(name); for (const [x, y] of [[a, b], [b, a]]) near.set(x, (near.get(x) ?? new Set()).add(y)); }
  const goal = name(probes[tool].on);
  /** Bỏ nút `cut` thì `from` còn tới được gốc hoặc đầu công tác không. */
  const reaches = (from, cut) => {
    const seen = new Set([from]);
    for (const p of seen) { if (p !== cut && (p === ROOT || p === goal)) return true; for (const q of near.get(p) ?? []) if (q !== cut) seen.add(q); }
    return false;
  };
  const all = [...near.keys()];
  const partOf = (p) => p === ROOT || p === goal || [null, ...all.filter((c) => c !== p)].every((c) => reaches(p, c));
  return {
    tool, frame, notJudged: all.filter((p) => !partOf(p)).sort(),
    unverifiedJoints: Object.keys(joints).filter((id_) => joints[id_].type !== 'fixed').sort(), machine: 'NOT_JUDGED',
  };
}

/** Chỗ đầu tiên hai mục scope nói khác nhau, không kể thứ tự; null là như nhau. */
export function scopeApart(a, b) {
  const flat_ = (v) => (Array.isArray(v) ? v.toSorted().join(', ') : v);
  return ['tool', 'frame', 'notJudged', 'unverifiedJoints', 'machine'].find((k) => flat_(a?.[k]) !== flat_(b?.[k])) ?? null;
}

/**
 * @param told hsa.scope/v1 nguyên văn từ CAD3D
 * @param of {contentHash, tool, frame, own} của chính cơ cấu và đường mục tiêu đang chấm. `own` là scopeOf của mô hình đó, để đối
 * @returns {{sheet: object, support: object[], assumptions: object[]}} `sheet` là mục scope của hsa.path-integration/v3
 */
export function readScope(told, of) {
  const no = (field, got, want) => { throw new BenchError('bad-scope', `Phạm vi của CAD3D: ${field} là ${JSON.stringify(got ?? null)}, phải là ${want}`); };
  if (told?.schema !== SCOPE_SCHEMA) no('schema', told?.schema, SCOPE_SCHEMA);
  if (told.machine !== 'NOT_JUDGED') no('machine', told.machine, 'NOT_JUDGED');
  if (told.contentHash !== of.contentHash) no('contentHash', told.contentHash, of.contentHash);
  for (const k of ['tool', 'frame']) if (!id(told.judged?.[k]) || (of[k] !== undefined && told.judged[k] !== of[k])) no(`judged.${k}`, told.judged?.[k], of[k] ?? 'một tên');
  const list = (name, key) => { const all = told[name]; if (!Array.isArray(all) || !all.every((x) => id(x?.[key]))) no(name, all, `danh sách có ${key}`); return all; };
  const notJudged = list('notJudged', 'part');
  const support = list('support', 'joint');
  for (const [i, s] of support.entries()) if (s.status !== 'UNVERIFIED') no(`support[${i}].status`, s.status, 'UNVERIFIED');
  const sheet = { tool: told.judged.tool, frame: told.judged.frame, notJudged: [...new Set(notJudged.map((x) => x.part))], unverifiedJoints: [...new Set(support.map((x) => x.joint))], machine: 'NOT_JUDGED' };
  const apart = of.own && scopeApart(sheet, of.own);
  if (apart) no(apart, sheet[apart], `${JSON.stringify(of.own[apart])} theo chính mô hình`);
  return {
    sheet,
    outputs: notJudged.map(({ part, probes }) => ({ part, probes: Array.isArray(probes) ? probes.filter(id) : [] })),
    support: support.map(({ joint, type, apartMm }) => ({ joint, type, apartMm: Number.isFinite(apartMm) ? apartMm : null })),
    assumptions: list('assumptions', 'code').map(({ code, joints }) => ({ code, joints: Array.isArray(joints) ? joints.filter(id) : [] })),
  };
}

/** Chỗ sai đầu tiên của mục scope trong một báo cáo tích hợp, hoặc null. */
export function scopeBroken(s) {
  if (!s || typeof s !== 'object') return 'scope';
  for (const k of ['tool', 'frame']) if (!id(s[k])) return `scope.${k}`;
  for (const k of ['notJudged', 'unverifiedJoints']) if (!Array.isArray(s[k]) || !s[k].every(id) || new Set(s[k]).size !== s[k].length) return `scope.${k}`;
  return s.machine === 'NOT_JUDGED' ? null : 'scope.machine';
}

/** Những câu phải đứng cạnh mọi lời ĐẠT. `scope` là null khi CAD3D không cho: vẫn nói, và nói là chưa biết. */
export function scopeSays(scope) {
  const whole = 'Đạt là nói về một trục dẫn và một đầu công tác. Cả máy chưa được chấm: chưa ai kiểm nó lắp được, đứng vững hay chạy được';
  if (!scope) return [whole, 'CAD3D không cho biết phần nào ngoài đường của đầu công tác này, nên coi như mọi phần khác đều chưa được chấm'];
  const { sheet, outputs, support } = scope;
  const far = support.filter((s) => s.apartMm > 1);
  return [
    `${whole}. Đầu công tác được chấm: ${sheet.tool}, trong trục tọa độ của ${sheet.frame}`,
    outputs.length ? `Chuyển động nhưng CHƯA CHẤM, không có đường mục tiêu nào cho chúng: ${outputs.map((o) => (o.probes.length ? `${o.part} (${o.probes.join(', ')})` : o.part)).join(', ')}` : 'Không có chi tiết chuyển động nào nằm ngoài đường của đầu công tác này',
    ...(support.length ? [`Khớp khai là lý tưởng, chưa kiểm có ổ trục hay thanh dẫn nào giữ: ${support.map((s) => s.joint).join(', ')}${far.length ? `. Hai bên khớp còn cách nhau: ${far.map((s) => `${s.joint} ${String(Number(s.apartMm.toFixed(1))).replace('.', ',')} mm`).join(', ')}` : ''}`] : []),
  ];
}

/** Nói trước khi chạy: lượt tìm gốc quay trục từ chỗ không ai biết. */
export const HOMING = 'Lượt về gốc quay trục từ chỗ không ai biết, nên đầu công tác có thể đi qua cả những đoạn hạ xuống mặt làm việc. Chưa có chứng minh nào về khoảng hở lúc về gốc: với máy thật phải bỏ phôi hoặc nhấc đầu công tác ra trước';
