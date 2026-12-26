// SPDX-License-Identifier: MIT
// Chỗ duy nhất của phép thử bài vẽ biết CAD3D gọi tên các trường là gì, theo docs/round10-contract.json của
// cad3d. Đổi tên, không đổi số; thiếu trường thì để thiếu cho bộ chấm bắt.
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

/** Đầu công tác trong trục tọa độ của khung, ở từng tư thế; tư thế nào không giải được thì null. */
export const tips = (a) => a.poses.map((p) => [p.angle, ...(p.solved === true ? p.probes?.find((x) => x.id === 'dau')?.at ?? [null, null, null] : [null, null, null])]);

/** Các chỗ bị từ chối trong một câu trả lời lỗi: mã, đoạn, khoảng góc và lý do bằng lời. */
export function refused(error) {
  const body = JSON.parse(error.body);
  return { code: body.code ?? body.error?.code, problems: (body.problems ?? body.error?.problems ?? []).map((p) => ({ code: p.code, segment: p.details?.segment ?? p.details?.id ?? null, id: p.details?.id ?? null, from: p.details?.from ?? null, to: p.details?.to ?? null, reason: p.reason })) };
}

/** Xoay một cam 10° quanh trục của nó mà giữ nguyên đường mục tiêu: chỉ đổi mặt cam mà khớp đọc pha. */
export function wrongPhase(model) {
  const m = structuredClone(model);
  const [id, j] = Object.entries(m.motion.joints).find(([, k]) => k.type === 'cam_roller');
  const { axis: n, x } = j.cam;
  const [c, s] = [Math.cos(Math.PI / 18), Math.sin(Math.PI / 18)];
  const cross = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  j.cam.x = x.map((v, i) => v * c + cross[i] * s);
  return { model: m, joint: id };
}
