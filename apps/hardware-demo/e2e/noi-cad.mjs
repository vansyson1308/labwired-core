// SPDX-License-Identifier: MIT
// Chỗ duy nhất của phép thử biết CAD3D gọi tên các trường chuyển động là gì, theo docs/round9-contract.json
// của cad3d (hsa.motion/v1, hsa.motion-result/v1). Đổi tên, không đổi số: mọi số đi qua đây nguyên vẹn, để
// dong-hoc/ chấm đúng thứ CAD3D trả về. Thiếu trường nào thì để thiếu cho bộ kiểm bắt, không điền thay.
export const TOOL = { solve: 'cad_motion_solve', scan: 'cad_motion_scan', export: 'cad_motion_export' };
/** Nhiều nhất một câu hỏi: có phép đặt thì 24 tư thế một trang. */
export const PAGE = { poses: 100, transforms: 24 };

/** Hướng vuông góc với trục, để ghi chiều 0 của khớp. Trục của mọi bài đều nằm dọc một trục tọa độ. */
const beside = ([x]) => (Math.abs(x) === 1 ? [0, 1, 0] : [1, 0, 0]);
const side = (on, origin, axis, x = beside(axis)) => ({ on, ...(origin && { origin }), axis, x });
const LOAI = {
  quay: (k) => ({ type: 'revolute', base: side(k.nen, k.tamNen, k.huong), moving: side(k.dong, k.tamDong, k.huong) }),
  truot: (k) => ({ type: 'prismatic', base: side(k.nen, k.tamNen, k.huong), moving: side(k.dong, k.tamDong, k.huong) }),
  'chot-ranh': (k) => ({ type: 'pin_in_slot', pin: side(k.chot, k.tamChot, k.huong), slot: side(k.ranh, k.tamRanh, k.huong, k.doc), min: -k.nua, max: k.nua }),
  'co-dinh': (k) => ({ type: 'fixed', base: { on: k.nen }, moving: { on: k.dong } }),
};
/** Mô hình tham số của Lab cộng khớp, đầu đo và trục dẫn. */
export const withMotion = (model, { khop, dau, dat, dan }) => ({
  ...model,
  motion: {
    schema: 'hsa.motion/v1', ground: [dat],
    joints: Object.fromEntries(khop.map((k) => [k.ten, { ...LOAI[k.loai](k), ...(k.min !== undefined && { min: k.min, max: k.max }) }])),
    driver: { joint: dan.khop, from: dan.min, to: dan.max, speed: 60 },
    probes: Object.fromEntries(Object.entries(dau).map(([id, [on, point]]) => [id, { title: `Đầu đo ${id}`, on, point, in: dat }])),
  },
});

/** Một tư thế trong câu trả lời `a`, theo dạng mà dong-hoc/kiem.py đọc. `do` là hệ của cụm, `do_khung` là hệ của khung. */
export const pose = (a, p) => ({
  goc: p.angle, model: a.contentHash, revision: a.of, ma: p.poseHash, solver: a.mechanism?.solver, residual: p.residualMm,
  do: Object.fromEntries((p.probes ?? []).map((x) => [x.id, x.world])),
  do_khung: Object.fromEntries((p.probes ?? []).map((x) => [x.id, x.at])),
  vat: Object.fromEntries((p.parts ?? []).map((x) => [x.id, x.rotation?.map((row, i) => [...row, x.origin[i]])])),
  // Góc này có tư thế, và cả khoảng của trục dẫn cũng đã giải. Thiếu một điều thì chưa phải là đã giải.
  kinematicSolved: p.solved === true && a.states?.kinematicSolved === true, geometryVerified: a.states?.geometryVerified, physicallyMeasured: a.states?.physicallyMeasured, commandSource: a.states?.commandSource,
});
export const poses = (a) => a.poses.map((p) => pose(a, p));
export const travel = (tu_the, { model, revision }) => ({ model, revision, solver: tu_the[0]?.solver ?? null, tu_the });
/** Phần chuyển động trong cad_capabilities, để giữ làm bằng chứng. */
export const capability = (can) => ({ motion: can.projectKinds.find((k) => k.kind === 'parametric').motion, tools: can.tools.map((t) => t.name) });
/** Trạng thái lời giải của một mô hình vừa mở. */
export const motionOf = (o) => ({ solved: o.evaluation?.motion?.kinematicSolved, freedomWithoutDriver: o.evaluation?.motion?.freedom?.withoutDriver });
const MOVES = ['joint', 'driver', 'probe', 'contact', 'motion'];
/** Các mã lỗi chuyển động đang chặn một mô hình. */
export const problems = (o) => (o.evaluation?.problems ?? []).filter((p) => p.severity === 'error' && MOVES.includes(p.object?.kind)).map((p) => p.code);
/** Khối ở một góc, khi câu hỏi có geometry: cặp nào lấn vào nhau. null là chưa thử. */
export const overlaps = (p) => p.geometry?.near.filter((x) => x.contact === 'overlapping').map((x) => [x.a, x.b].toSorted()) ?? null;

const edit = (work) => (m) => { const c = structuredClone(m); work(c.motion.joints, c); return c; };
/** Làm hỏng mô hình hai con trượt đúng một điều; `codes` là những mã mà hợp đồng dành cho lỗi đó.
 *  `over`: góc mà một khớp vượt giới hạn. `stands`: khớp thì đúng, chỉ chỗ đứng ban đầu sai, nên góc nào cũng vẫn giải được. */
export const WRONG = {
  'bo-khop-ranh': { change: edit((j) => { delete j.ranhB; }), codes: ['underconstrained'] },
  'khop-trai-nhau': { change: edit((j) => { j.chan = { type: 'fixed', base: { on: 'khung' }, moving: { on: 'truotA' } }; }), codes: ['joints_contradict'] },
  'sai-truc-truot': { change: edit((j) => { for (const s of ['base', 'moving']) Object.assign(j.raiA[s], { axis: [0, 1, 0], x: [1, 0, 0] }); }), codes: ['placement_off'] },
  'qua-hanh-trinh': { change: edit((j) => { j.raiA.max = 10; }), codes: ['travel_exceeded'], over: 0 },
  'chot-ra-khoi-ranh': { change: edit((j) => { Object.assign(j.ranhA, { min: -6, max: 6 }); }), codes: ['travel_exceeded'], over: 90 },
  'dat-lech-cho': { change: edit((j, m) => { m.occurrences.truotB.place = [{ translate: [0, 5, 0] }]; }), codes: ['placement_off'], stands: true },
};

// Hai phần này CAD3D mới đặt tên, chưa có hình dạng cuối. Tới lúc có thì viết ở đây; trước đó thì HỎNG, không bỏ qua.
const later = (what) => () => { throw new Error(`Chưa ghép với docs/round9-contract.json của CAD3D: ${what}`); };
export const scan = later('quét cả đoạn');
export const exportPose = later('xuất STEP ở một góc');
