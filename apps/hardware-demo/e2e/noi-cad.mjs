// SPDX-License-Identifier: MIT
// Chỗ duy nhất của phép thử biết CAD3D gọi tên các trường chuyển động là gì, theo docs/round9-contract.json
// của cad3d (hsa.motion/v1, hsa.motion-result/v1). Đổi tên, không đổi số: mọi số đi qua đây nguyên vẹn, để
// dong-hoc/ chấm đúng thứ CAD3D trả về. Thiếu trường nào thì để thiếu cho bộ kiểm bắt, không điền thay.
import { readFileSync, statSync } from 'node:fs';
import { unzip } from './mo-hinh.mjs';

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

/** Hỏi tới khi phép quét xong. Quét không ghi gì, nên hỏi bao nhiêu lần cũng được. */
async function scanned(one, args) {
  let a = await one.call(TOOL.scan, { ...args, limit: 100, waitSeconds: 20 });
  while (['waiting', 'running'].includes(a.scan.state)) a = await one.call(TOOL.scan, { project: args.project, scan: a.scan.id, limit: 100, waitSeconds: 20 });
  if (a.scan.state !== 'done') throw new Error(`Phép quét ${a.scan.state}: ${a.scan.why}`);
  return a;
}
const KET = { clear: 'apart', contact: 'contact', touching: 'contact', inconclusive: 'inconclusive', overlap: 'overlap' };
/**
 * Lời khai va chạm trên một đoạn, theo dạng mà dong-hoc/kiem.py đọc. `coverage` của CAD3D nói về cả khoảng của
 * trục dẫn, nên một đoạn ngắn luôn là "partial"; ở đây hỏi về đúng đoạn đã quét: không còn khoảng, góc hay chi
 * tiết nào bỏ ngỏ thì mới là đã phủ. Câu trả lời gốc giữ nguyên ở `goc`.
 */
export async function scan(one, o, tu, den) {
  const { result: r, scan: { seconds } } = await scanned(one, { project: o.project, contentHash: o.contentHash, from: tu, to: den });
  const khoang = (p) => (p.overlaps.length ? p.overlaps.map((x) => [x.first[0], x.last[1]]) : p.intervals.filter((x) => x.status === 'inconclusive').map((x) => [x.from, x.to]));
  return {
    model: r.contentHash, tu: r.from, den: r.to, giay: seconds, chua_xac_minh: r.unproved.intervals,
    pathCoverage: r.unproved.intervals === 0 && !r.noPose.length && !r.withoutSolid.length ? 'continuous' : 'inconclusive',
    cap: r.pairs.map((p) => ({ giua: [p.a, p.b], ket_luan: KET[p.status], khoang: khoang(p), goc_chung_kien: p.overlaps[0]?.witness ?? p.touches?.at ?? null, chung_mm3: p.overlaps[0]?.sharedMm3 ?? null, khe_it_nhat_mm: p.gapAtLeastMm })),
    so_cap: r.counts.pairs, goc: r,
  };
}

/** Xuất hành trình: gói, manifest, và mỗi góc trong `steps` một STEP kèm lời khai của gói về nó. Gói phải chờ quét xong. */
export async function pack(one, o, { revision, steps, diagnostic }) {
  const args = { project: o.project, contentHash: o.contentHash, ...(diagnostic ? { diagnostic } : { revision, steps }) };
  let a;
  while (!a) {
    try { a = await one.call(TOOL.export, args); } catch (error) {
      if (!/"scan_running"/.test(error.body ?? '')) throw error;
      await scanned(one, { project: o.project, contentHash: o.contentHash, ...(revision && { revision }) });
    }
  }
  const file = one.exported(a.artifact.file);
  const zip = readFileSync(file);
  const files = new Map(unzip(zip));
  const read = (name) => JSON.parse(files.get(name).toString('utf8'));
  const m = read('manifest.json');
  // Gói không ghi giờ xuất, để xuất lại ra đúng từng byte. Giờ ở đây là giờ tệp xuất hiện trên đĩa.
  const luc = statSync(file).mtime.toISOString();
  return {
    zip, files, manifest: m, sha256: a.artifact.sha256, states: a.states, label: a.label, approval: a.approval,
    // Bảng tư thế trong gói ghi trạng thái chung ở manifest, không ghi lại ở từng góc.
    poses: () => read('poses.json').poses.map((p) => ({ ...pose({ contentHash: m.contentHash, of: m.revision, mechanism: { solver: m.solver }, states: m.states }, p), kinematicSolved: m.states.kinematicSolved })), scan: read('scan.json'),
    steps: m.poses.map((p) => ({ angle: p.angle, step: files.get(p.file), label: { goc: p.angle, model: m.contentHash, revision: m.revision, version: m.approval?.designVersion, luc, sha256: m.files.find((f) => f.path === p.file)?.sha256, tep: p.file, ma: p.poseHash } })),
  };
}

/** Ý định của lỗ trong bài (lo.mjs) thành khối `requirements` của mô hình. */
export const withIntent = (model, wanted) => (wanted.length ? {
  ...model,
  requirements: { schema: 'hsa.requirements/v1', holes: Object.fromEntries(wanted.map((w, i) => [`doi${i + 1}`, {
    part: 'tam', kind: w.loai === 'ranh' ? 'slot' : 'through_hole', count: w.so, diameter: { mm: w.duongKinh ?? w.rong },
    ...(w.dai && { length: { mm: w.dai } }), ...(w.tam && { at: w.tam.map(([x, y]) => [{ mm: x }, { mm: y }, 0]) }), ...(w.mepNhoNhat && { edge: { mm: w.mepNhoNhat } }),
  }])) },
} : model);
/** Những mã mà hợp đồng dành cho từng cách làm sai trong lo.mjs. */
export const HOLE_WRONG = { 'hai-mui-mot-cho': ['hole_count_wrong'], 'khoan-chua-thung': ['hole_not_through'], 'ho-ra-mep': ['hole_breaks_edge'], 'thanh-mong': ['wall_too_thin'], 'hai-lo-an-nhau': ['holes_merged'], 'sai-duong-kinh': ['hole_diameter_wrong'], 'lech-tam': ['hole_misplaced'] };
export const intentOf = (o) => ({ status: o.status, states: Object.values(o.evaluation.requirements?.holes ?? {}).map((r) => r.state), codes: (o.evaluation.problems ?? []).filter((p) => p.object?.kind === 'requirement').map((p) => p.code), through: o.evaluation.parts[0].measures.throughHoles, volume: o.evaluation.parts[0].measures.volumeMm3 });
