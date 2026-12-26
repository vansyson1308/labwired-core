// SPDX-License-Identifier: MIT
// Ai cho từng chỗ của đường mục tiêu: điểm, góc, độ cao và loại của mỗi đoạn. Chép lời CAD3D kèm chứng cứ
// (docs/round10-contract.json, khối sources), đối với chính đường mục tiêu rồi mới hiện. Chỗ nào không ai nói
// thì là "chưa rõ"; không đoán từ trị, từ tên client hay từ đoạn bên cạnh.
import { TIMED } from '../machlab/truc/theo-gio.js';

export const SOURCES = { whole: 'hsa.sources/v1', places: 'hsa.sources/v2' };
const FIELDS = ['kind', 'to', 'xy', 'z'];
const TOLERANCES = ['xyMax', 'xyRms', 'zMax', 'zDrawing', 'xyLifting', 'closing'];
/** Trị mà CAD3D tự lấy cho đường mục tiêu khi không ai cho. Ở đó "default" chỉ đúng khi trị là đúng trị này. */
const USUAL = { 'target.law': 'poly345', 'target.turn': 'ccw_seen_from_plus_z', 'target.levels.drawing': 0, 'target.levels.clear': TIMED.zClear, ...Object.fromEntries(TOLERANCES.map((n) => [`target.tolerance.${n}`, TIMED[n]])) };
const same = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : a === b);
const words = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null);

/** Mọi chỗ của một đường mục tiêu: trị ở đó và chỗ mà hợp đồng bắt nó phải theo, null là không có luật. */
export function placesOf(t) {
  const all = new Map([['target.start.angle', { value: t.start.angle }], ['target.start.xy', { value: t.start.at.slice(0, 2) }], ['target.start.z', { value: t.start.at[2] }]]);
  let before = 'target.start';
  t.segments.forEach((s, i) => {
    const here = `target.segments.${s.id ?? `s${i + 1}`}`;
    const last = i === t.segments.length - 1;
    const rule = {
      to: last ? 'target.start.angle' : null,
      xy: last ? 'target.start.xy' : ['lift', 'lower', 'dwell'].includes(s.kind) ? `${before}.xy` : null,
      z: last ? 'target.start.z' : ['draw', 'lower'].includes(s.kind) ? 'target.levels.drawing' : ['travel', 'dwell'].includes(s.kind) ? `${before}.z` : null,
    };
    const value = { kind: s.kind, to: s.to, xy: s.at.slice(0, 2), z: s.at[2] };
    for (const f of FIELDS) all.set(`${here}.${f}`, { value: value[f], rule: rule[f] ?? null });
    before = here;
  });
  for (const [place, usual] of Object.entries(USUAL)) all.set(place, { value: place.split('.').slice(1).reduce((o, k) => o?.[k], t) ?? usual });
  return all;
}

/** Một nguồn đọc được: đúng dạng của hợp đồng và có chứng cứ đi kèm. Sai dạng thì null. */
export function readGiver(s) {
  const kind = s?.evidence?.kind;
  const said = words(s?.evidence?.words);
  const ok = { user: kind === 'page' || (kind === 'told' && said), agent: kind === 'told' && said, default: kind === 'usual', derived: (kind === 'rule' || (kind === 'told' && said)) && Array.isArray(s.from) && s.from.length > 0 && s.from.every((p) => typeof p === 'string'), unknown: s?.evidence === undefined }[s?.by];
  return ok ? { by: s.by, kind: kind ?? null, words: said, from: s.by === 'derived' ? s.from.slice(0, 8) : null } : null;
}

/** Đi ngược từng chỗ suy ra mà quay về chính nó thì cả vòng đó không có gốc nào. */
function circular(from) {
  const done = new Set();
  const walk = (p, on) => {
    if (on.has(p)) return true;
    if (done.has(p)) return false;
    const found = (from.get(p) ?? []).some((q) => walk(q, new Set([...on, p])));
    done.add(p);
    return found;
  };
  return [...from.keys()].some((p) => walk(p, new Set()));
}

/**
 * Luật đầu tiên mà `sources.json` dạng v2 phạm khi đặt cạnh `target.json`; null là không thấy gì sai.
 * @param sha mã của target.json trong gói
 */
export function sourcesFault(s, target, sha) {
  const all = s?.figures;
  if (s?.schema !== SOURCES.places || s.identityVerified !== false || !all || typeof all !== 'object' || !Array.isArray(s.assumptions)) return 'shape';
  const givers = new Map(Object.entries(all).map(([p, f]) => [p, readGiver(f?.source)]));
  if ([...givers.values()].includes(null) || Object.values(all).some((f) => !['direct', 'expression'].includes(f.how) || typeof f.kind !== 'string')) return 'shape';
  const due = target ? placesOf(target) : new Map();
  const of = Object.keys(all).filter((p) => p === 'target' || p.startsWith('target.'));
  if (of.length !== due.size + (target ? 1 : 0) || (target && !all.target) || [...due.keys()].some((p) => !all[p])) return 'sources_places';
  if (target && (all.target.value !== sha || [...due].some(([p, d]) => !same(all[p].value, d.value)))) return 'sources_value';
  if ([...givers].some(([p, g]) => g.by === 'default' && due.has(p) && !(p in USUAL && same(all[p].value, USUAL[p])))) return 'sources_usual';
  const from = new Map([...givers].filter(([, g]) => g.from).map(([p, g]) => [p, g.from]));
  if ([...from.values()].flat().some((p) => !all[p]) || circular(from)) return 'sources_from';
  if ([...givers].some(([p, g]) => g.kind === 'rule' && !(due.get(p)?.rule && same(g.from, [due.get(p).rule])))) return 'sources_rule';
  return null;
}

/** Bảng cho trang: mỗi hàng một đoạn, mỗi ô một trị kèm ai cho. `giverOf` trả nguồn đã đọc của một chỗ. */
function table(target, giverOf) {
  const cell = (place, value) => ({ place, value, ...(giverOf(place) ?? { by: 'unknown', kind: null, words: null, from: null }) });
  const all = placesOf(target);
  const row = (at, fields) => Object.fromEntries(fields.map((f) => [f, cell(`${at}.${f}`, all.get(`${at}.${f}`).value)]));
  const rows = [{ id: null, angle: cell('target.start.angle', target.start.angle), ...row('target.start', ['xy', 'z']) }, ...target.segments.map((s, i) => { const id = s.id ?? `s${i + 1}`; return { id, ...row(`target.segments.${id}`, FIELDS) }; })];
  const rest = Object.keys(USUAL).map((p) => cell(p, all.get(p).value));
  const count = {};
  for (const p of all.keys()) { const by = giverOf(p)?.by ?? 'unknown'; count[by] = (count[by] ?? 0) + 1; }
  return { detail: 'places', rows, rest, count, unknown: [...all.keys()].filter((p) => (giverOf(p)?.by ?? 'unknown') === 'unknown') };
}

/** Từ sources.json của gói đã qua `sourcesFault`. Gói dạng cũ chỉ nói về cả đường, và phải hiện đúng như vậy. */
export function targetOfPackage(s, target) {
  if (!target) return null;
  const whole = readGiver(s?.figures?.target?.source);
  return s?.schema === SOURCES.places ? { ...table(target, (p) => readGiver(s.figures[p]?.source)), whole } : { detail: whole ? 'whole' : 'none', whole };
}

/**
 * Từ câu trả lời của cad_open: `targetSources` gom nhiều chỗ có cùng nguồn. Chỗ nào không được nhắc tới thì
 * chưa rõ; chỗ lạ hoặc nói hai lần thì cả câu trả lời không đáng tin, và trang nói vậy.
 */
export function targetOfAnswer(o, target) {
  const whole = readGiver(o?.valueOrigins?.target?.source);
  if (o?.targetSources === undefined) return { detail: whole ? 'whole' : 'none', whole };
  const due = placesOf(target);
  const said = new Map();
  for (const g of Array.isArray(o.targetSources) ? o.targetSources : [{}]) {
    // Các chỗ theo luật đi chung một hàng không kèm `from`: chỗ nào theo chỗ nào thì chính luật nói.
    const byRule = g?.by === 'derived' && g.evidence?.kind === 'rule' && g.from === undefined;
    for (const p of Array.isArray(g?.places) ? g.places.map((x) => `target.${x}`) : [null]) {
      const read = readGiver(byRule ? { ...g, from: [due.get(p)?.rule].filter(Boolean) } : g);
      if (!read || !due.has(p) || said.has(p)) return { detail: 'broken', whole };
      said.set(p, read);
    }
  }
  return { ...table(target, (p) => said.get(p)), whole };
}
