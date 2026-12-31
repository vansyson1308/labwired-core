// SPDX-License-Identifier: MIT
// Phần của máy mà một lời ĐẠT nói tới, và phần nó không nói tới. CAD3D tính ra từ mô hình (hsa.scope/v1); ở đây chỉ
// đọc, đối và nói lại bằng tiếng Việt. Không trường nào ở đây có thể là PASS.
import { BenchError } from '../src/core/bench.js';

export const SCOPE_SCHEMA = 'hsa.scope/v1';
const id = (v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(v);
/** Chi tiết đã đặt vào chỗ. Bản chép thứ N của một mẫu lặp là `ID.N`; chỉ chi tiết có dạng này, khớp và đầu đo thì không. */
const placed = (v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}(\.[0-9]{1,5})?$/.test(v);
const IS = { tool: id, frame: placed, notJudged: placed, unverifiedJoints: id };

/** Hai chi tiết của một khớp: mỗi loại khớp gọi hai bên bằng tên riêng, nhưng bên nào cũng nói mình ở trên chi tiết nào. */
const ends = (j) => Object.values(j).filter((v) => v && typeof v === 'object' && typeof v.on === 'string').map((v) => v.on);

/** Chi tiết đứng yên cùng nền, và trục dẫn. */
function standing({ motion: { joints, ground, driver } }) {
  const still = new Set(ground);
  for (let n = -1; n !== still.size;) { n = still.size; for (const j of Object.values(joints)) if (j.type === 'fixed' && ends(j).some((p) => still.has(p))) for (const p of ends(j)) still.add(p); }
  return { still, shaft: joints[driver.joint].moving.on };
}

/**
 * Phạm vi tính lại từ chính mô hình hsa.parametric-model/v1, không hỏi CAD3D. Mỗi khớp là một cạnh; mọi chi tiết đứng
 * yên cùng trục dẫn là một nút. Chi tiết nằm trên một đường không lặp nút từ nút đó tới đầu công tác thì có phần
 * trong đường được chấm; mọi chi tiết chuyển động khác thì không. Đây là mức ÍT NHẤT phải kể: một đầu ra phụ cưỡi trên
 * con trượt chính cũng có một đường như vậy mà không đưa đầu công tác đi, và CAD3D được kể thêm nó (xem scopeApart).
 * @returns mục scope của hsa.path-integration/v3
 */
export function scopeOf(model, { tool, frame }) {
  const { joints, probes } = model.motion;
  const ROOT = Symbol('đứng yên và trục dẫn');
  const { still, shaft } = standing(model);
  const name = (p) => (still.has(p) || p === shaft ? ROOT : p);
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

/**
 * Chỗ đầu tiên mục scope của CAD3D nói khác mục tính từ mô hình, không kể thứ tự; null là không có. Kể nhiều chi tiết
 * chưa chấm hơn thì được, miễn là chi tiết có thật và chuyển động; kể thiếu một cái là sai.
 */
export function scopeApart(told, own, moving = null) {
  const flat_ = (v) => (Array.isArray(v) ? v.toSorted().join(', ') : v);
  const same = ['tool', 'frame', 'unverifiedJoints', 'machine'].find((k) => flat_(told?.[k]) !== flat_(own?.[k]));
  if (same) return same;
  const has = new Set(told.notJudged);
  return own.notJudged.every((p) => has.has(p)) && (!moving || told.notJudged.every((p) => moving.includes(p))) ? null : 'notJudged';
}

/** Mọi đầu đo của mô hình và chi tiết nó nằm trên. */
export const probesOf = (model) => Object.entries(model.motion.probes ?? {}).map(([probe, p]) => ({ probe, part: p.on }));

/** Mọi chi tiết chuyển động của mô hình: không đứng yên cùng nền và không phải trục dẫn. */
export function movingOf(model) {
  const { still, shaft } = standing(model);
  return [...new Set(Object.values(model.motion.joints).flatMap(ends))].filter((p) => !still.has(p) && p !== shaft).sort();
}

/**
 * @param told hsa.scope/v1 nguyên văn từ CAD3D
 * @param of {contentHash, tool, frame, own, moving, probes} của chính cơ cấu và đường mục tiêu đang chấm. `own` là scopeOf, `moving` là movingOf và `probes` là [đầu đo, chi tiết] của mô hình đó, để đối
 * @returns {{sheet: object, outputs: object[], watched: object[], support: object[], assumptions: object[]}} `sheet` là mục scope của hsa.path-integration/v3
 */
export function readScope(told, of) {
  const no = (field, got, want) => { throw new BenchError('bad-scope', `Phạm vi của CAD3D: ${field} là ${JSON.stringify(got ?? null)}, phải là ${want}`); };
  if (told?.schema !== SCOPE_SCHEMA) no('schema', told?.schema, SCOPE_SCHEMA);
  if (told.machine !== 'NOT_JUDGED') no('machine', told.machine, 'NOT_JUDGED');
  if (told.contentHash !== of.contentHash) no('contentHash', told.contentHash, of.contentHash);
  for (const k of ['tool', 'frame']) if (!IS[k](told.judged?.[k]) || (of[k] !== undefined && told.judged[k] !== of[k])) no(`judged.${k}`, told.judged?.[k], of[k] ?? 'một tên');
  const list = (name, key) => { const all = told[name]; if (!Array.isArray(all) || !all.every((x) => (key === 'part' ? placed : id)(x?.[key]))) no(name, all, `danh sách có ${key}`); return all; };
  const notJudged = list('notJudged', 'part');
  const support = list('support', 'joint');
  for (const [i, s] of support.entries()) if (s.status !== 'UNVERIFIED') no(`support[${i}].status`, s.status, 'UNVERIFIED');
  const sheet = { tool: told.judged.tool, frame: told.judged.frame, notJudged: [...new Set(notJudged.map((x) => x.part))], unverifiedJoints: [...new Set(support.map((x) => x.joint))], machine: 'NOT_JUDGED' };
  const apart = of.own && scopeApart(sheet, of.own, of.moving);
  if (apart) no(apart, sheet[apart], `${apart === 'notJudged' ? 'ít nhất ' : ''}${JSON.stringify(of.own[apart])} theo chính mô hình`);
  // Mỗi chi tiết chuyển động ở đúng một bên: có phần đưa đầu công tác đi, hoặc chưa ai chấm.
  if (of.moving) {
    if (!Array.isArray(told.chain) || !told.chain.every(placed)) no('chain', told.chain, 'danh sách chi tiết');
    const both = [...told.chain, ...sheet.notJudged];
    const lost = of.moving.find((p) => !both.includes(p)) ?? sheet.notJudged.find((p) => told.chain.includes(p));
    if (lost) no('chain', told.chain, `đúng phần còn lại của notJudged; ${lost} không ở đúng một bên`);
  }
  // Đầu đo nằm trên chi tiết đưa đầu công tác đi mà không phải đầu công tác: cũng không có đường mục tiêu.
  const watched = list('otherProbes', 'probe').map(({ probe, part }) => ({ probe, part }));
  if (of.probes) {
    const flat_ = (all) => JSON.stringify(all.map(({ probe, part }) => `${probe} trên ${part}`).sort());
    const due = of.probes.filter(({ probe, part }) => probe !== of.tool && told.chain.includes(part));
    if (flat_(watched) !== flat_(due)) no('otherProbes', watched, flat_(due));
  }
  return {
    sheet,
    watched,
    outputs: notJudged.map(({ part, probes }) => ({ part, probes: Array.isArray(probes) ? probes.filter(id) : [] })),
    support: support.map(({ joint, type, apartMm }) => ({ joint, type, apartMm: Number.isFinite(apartMm) ? apartMm : null })),
    assumptions: list('assumptions', 'code').map(({ code, joints }) => ({ code, joints: Array.isArray(joints) ? joints.filter(id) : [] })),
  };
}

/** Chỗ sai đầu tiên của mục scope trong một báo cáo tích hợp, hoặc null. */
export function scopeBroken(s) {
  if (!s || typeof s !== 'object') return 'scope';
  for (const k of ['tool', 'frame']) if (!IS[k](s[k])) return `scope.${k}`;
  for (const k of ['notJudged', 'unverifiedJoints']) if (!Array.isArray(s[k]) || !s[k].every(IS[k]) || new Set(s[k]).size !== s[k].length) return `scope.${k}`;
  return s.machine === 'NOT_JUDGED' ? null : 'scope.machine';
}

/** Những điều được mặc nhận mà trang và công cụ đã nói bằng lời ở chỗ khác. Mã lạ là thêm một điều nữa, nên phải nêu ra chứ không được bỏ. */
const TOLD = ['nominal_solids', 'ideal_joints', 'held_fixed', 'ideal_return', 'declared_contact', 'homing_not_looked_at'];

/** Những câu phải đứng cạnh mọi lời ĐẠT. `scope` là null khi CAD3D không cho: vẫn nói, và nói là chưa biết. */
export function scopeSays(scope) {
  const whole = 'Đạt là nói về một trục dẫn và một đầu công tác. Cả máy chưa được chấm: chưa ai kiểm nó lắp được, đứng vững hay chạy được';
  if (!scope) return [whole, 'CAD3D không cho biết phần nào ngoài đường của đầu công tác này, nên coi như mọi phần khác đều chưa được chấm'];
  const { sheet, outputs, watched = [], support, assumptions = [] } = scope;
  const more = assumptions.filter((a) => !TOLD.includes(a.code));
  const far = support.filter((s) => s.apartMm > 1);
  return [
    `${whole}. Đầu công tác được chấm: ${sheet.tool}, trong trục tọa độ của ${sheet.frame}`,
    outputs.length ? `Chuyển động nhưng CHƯA CHẤM, không có đường mục tiêu nào cho chúng: ${outputs.map((o) => (o.probes.length ? `${o.part} (${o.probes.join(', ')})` : o.part)).join(', ')}` : 'Không có chi tiết chuyển động nào nằm ngoài đường của đầu công tác này',
    ...(watched.length ? [`Đầu đo CHƯA CHẤM, nằm trên chi tiết đưa đầu công tác đi nhưng không có đường mục tiêu: ${watched.map((w) => `${w.probe} (trên ${w.part})`).join(', ')}`] : []),
    ...(support.length ? [`Khớp khai là lý tưởng, chưa kiểm có ổ trục hay thanh dẫn nào giữ: ${support.map((s) => s.joint).join(', ')}${far.length ? `. Hai bên khớp còn cách nhau: ${far.map((s) => `${s.joint} ${String(Number(s.apartMm.toFixed(1))).replace('.', ',')} mm`).join(', ')}` : ''}`] : []),
    ...(more.length ? [`CAD3D còn mặc nhận thêm: ${more.map((a) => (a.joints.length ? `${a.code} (${a.joints.join(', ')})` : a.code)).join(', ')}`] : []),
  ];
}

/** Nói trước khi chạy: lượt tìm gốc quay trục từ chỗ không ai biết. */
export const HOMING = 'Lượt về gốc quay trục từ chỗ không ai biết, nên đầu công tác có thể đi qua cả những đoạn hạ xuống mặt làm việc. Chưa có chứng minh nào về khoảng hở lúc về gốc: với máy thật phải bỏ phôi hoặc nhấc đầu công tác ra trước';
