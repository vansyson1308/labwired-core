// SPDX-License-Identifier: MIT
// Chỗ duy nhất của phép thử bài vẽ biết CAD3D gọi tên các trường là gì, theo docs/round10-contract.json của
// cad3d. Đổi tên, không đổi số; thiếu trường thì để thiếu cho bộ chấm bắt.
import assert from 'node:assert/strict';

export const TOOL = { synthesize: 'cad_path_synthesize', check: 'cad_path_check', solve: 'cad_motion_solve', scan: 'cad_motion_scan' };
/** Góc mỗi câu hỏi. */
export const PAGE = 100;

/** CAD3D của gói còn thiếu gì cho bài này; [] là đủ. */
export function lacking(can) {
  const said = can.projectKinds.find((k) => k.kind === 'parametric')?.path;
  const tools = can.tools.map((t) => t.name);
  return [
    ...(said?.target === 'hsa.path-target/v1' ? [] : [`khả năng path.target (thấy ${said?.target ?? 'không có'})`]),
    ...(said?.proof === 'hsa.path-proof/v1' ? [] : [`khả năng path.proof (thấy ${said?.proof ?? 'không có'})`]),
    ...[TOOL.synthesize, TOOL.check].filter((t) => !tools.includes(t)).map((t) => `công cụ ${t}`),
  ];
}

/** Đề của ve-duong (de_bai.py) thành hsa.path-target/v1. Hai mốc liền nhau là một đoạn, loại suy từ chỗ nào đổi. */
export function target(de, title = de.ten) {
  const at = ([, d, z]) => [...de.diem[d], z];
  const [first, ...rest] = de.moc;
  let was = first;
  const segments = rest.map((m, i) => {
    const [a, b] = [at(was), at(m)];
    was = m;
    const moves = a[0] !== b[0] || a[1] !== b[1];
    const kind = moves ? (a[2] === 0 && b[2] === 0 ? 'draw' : 'travel') : a[2] === b[2] ? 'dwell' : b[2] > a[2] ? 'lift' : 'lower';
    return { id: `d${i + 1}`, kind, to: m[0], at: b };
  });
  return {
    schema: 'hsa.path-target/v1', title, frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
    start: { angle: first[0], at: at(first) }, segments, levels: { drawing: 0, clear: 2 },
    tolerance: { xyMax: 0.1, xyRms: 0.05, zMax: 0.1, zDrawing: 0.05, xyLifting: 0.05, closing: 0.01 },
  };
}

/**
 * Ai cho từng chỗ của đề, như một chương trình làm thật phải khai: người cho điểm và nét, chương trình chia
 * góc, tự thêm nhấc, hạ, chuyển và đoạn quay về. Góc của nét đầu là người cho, để có đủ mọi cách trộn.
 * @returns {sources: tham số của công cụ, khai: {chỗ: ai}} chỗ ghi không có "target." như trong gói
 */
export function givers(t, seed) {
  const user = (evidence) => ({ by: 'user', evidence });
  const agent = (evidence) => ({ by: 'agent', evidence });
  const of = (p) => p.startsWith('d') ? `segments.${p}` : p;
  const said = { 'start.xy': user(`đề ${seed}: điểm đầu`), 'start.angle': agent('chọn gốc góc ở điểm đầu'), 'start.z': agent('chọn mức nhấc') };
  const first = t.segments.find((s) => s.kind === 'draw');
  for (const s of t.segments) {
    const last = s === t.segments.at(-1);
    said[`${s.id}.kind`] = s.kind === 'draw' ? user(`đề ${seed}: một nét`) : agent('tự thêm giữa các nét và để quay về');
    if (!last) said[`${s.id}.to`] = s === first ? user(`đề ${seed}: nét đầu xong ở ${s.to} độ`) : agent('tự chia góc');
    if (s.kind === 'draw') said[`${s.id}.xy`] = user(`đề ${seed}: điểm cuối nét`);
    if (s.kind === 'travel' && !last) {
      const home = s.at[0] === t.start.at[0] && s.at[1] === t.start.at[1];
      said[`${s.id}.xy`] = home ? { by: 'derived', from: ['target.start.xy'], evidence: 'quay về điểm đầu' } : user(`đề ${seed}: đầu nét sau`);
    }
    if (s.kind === 'lift') said[`${s.id}.z`] = agent('chọn mức nhấc');
  }
  const sources = Object.fromEntries(Object.entries(said).map(([p, s]) => [`target.${of(p)}`, s]));
  return { sources, khai: Object.fromEntries(Object.entries(said).map(([p, s]) => [of(p), s.by])) };
}
/** Nguồn của từng chỗ như cad_open trả: {chỗ: ai}. */
export const toldGivers = (o) => Object.fromEntries((o.targetSources ?? []).flatMap((g) => g.places.map((p) => [p, g.by])));
/** Chỗ nào nói khác điều đã khai. */
export const gaveWrong = (khai, told) => Object.entries(khai).filter(([p, by]) => told[p] !== by).map(([p, by]) => `${p}: đã khai ${by}, thấy ${told[p]}`);

/** Đầu công tác trong trục tọa độ của khung, ở từng tư thế; tư thế nào không giải được thì null. */
export const tips = (a) => a.poses.map((p) => [p.angle, ...(p.solved === true ? p.probes?.find((x) => x.id === 'dau')?.at ?? [null, null, null] : [null, null, null])]);

/** Các chỗ bị từ chối trong một câu trả lời lỗi: mã, đoạn, khoảng góc và lý do bằng lời. */
export function refused(error) {
  const body = JSON.parse(error.body);
  const place = ({ path = '', details: d = {} }) => {
    // Lỗi của phép dựng ghi cả đoạn; lỗi của đề ghi id, hoặc chỉ ghi đường dẫn tới đoạn thứ mấy.
    const nth = /(?:^|\.)segments\.(\d+)(?:\.|$)/.exec(path)?.[1];
    return { segment: d.segment?.id ?? d.id ?? (nth === undefined ? null : `d${Number(nth) + 1}`), from: d.from ?? null, to: d.to ?? null };
  };
  return { code: body.code ?? body.error?.code, problems: (body.problems ?? body.error?.problems ?? []).map((p) => ({ code: p.code, ...place(p), reason: p.reason })) };
}

/**
 * Xoay khối của một cam 10° trên trục mà giữ nguyên đường mục tiêu. CAD3D cho biết tham số nào xoay cam nào
 * (cams[].phase); xoay `x` của khớp thì không đổi mặt cam nên không phải là lệch pha.
 */
export function wrongPhase(model, cams) {
  const m = structuredClone(model);
  const { part, phase } = cams[0];
  const [, id] = /^parameters\.([a-z0-9_]+)\.value$/.exec(phase);
  assert.equal(typeof m.parameters[id].value, 'number');
  m.parameters[id].value += 10;
  return { model: m, cam: part };
}

/** Những cam mà path-proof nêu tên là gây lệch, chỗ lệch nhiều nhất trước. */
export const blamed = (proof) => (proof.problems ?? []).filter((p) => p.code === 'path_off_target').flatMap((p) => (p.details?.cams ?? []).map((c) => c.cam));

/** Con số tóm tắt của các góc đã hỏi phải đúng bằng chỗ lệch nhất trong chính các góc đó. @returns những chỗ sai */
export function askedWrong({ asked, atAngles }) {
  const off = atAngles.map(({ reached, wanted }) => reached.map((v, i) => v - wanted[i]));
  const far = { farthestXyMm: Math.max(...off.map(([x, y]) => Math.hypot(x, y))), farthestZMm: Math.max(...off.map(([, , z]) => Math.abs(z))) };
  return Object.entries(far).filter(([k, mm]) => !(Math.abs(asked[k] - mm) < 1e-9)).map(([k, mm]) => `${k}: nói ${asked[k]}, tính lại ${mm}`);
}

/**
 * TEST ONLY: bản sao của một hsa.drive-trace/v1, chỉ dời giờ cụm xung quanh bước `at` của vòng đầu, nhiều nhất
 * `us` micro giây. Số bước, thứ tự và góc còn nguyên. Nguồn ghi "schedule", không có mã firmware.
 */
export function lateBunch(trace, { at = 133, wide = 30, us = 3000 } = {}) {
  const t = structuredClone(trace);
  let last = 0;
  for (const e of t.events) { e.tUs = Math.max(last, e.tUs + Math.round(us * Math.max(0, 1 - Math.abs(e.steps - at) / wide))); last = e.tUs; }
  t.id = `${t.id}_test`;
  Object.assign(t.source, { commands: 'schedule', firmwareSha256: null, simulator: 'TEST ONLY: giờ phát xung do phép thử dời' });
  return t;
}
