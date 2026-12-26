// SPDX-License-Identifier: MIT
// Chỗ duy nhất của phép thử biết CAD3D gọi tên các trường chuyển động là gì. Đổi tên, không đổi số: mọi số
// đi qua đây nguyên vẹn, để dong-hoc/ chấm đúng thứ CAD3D trả về. TÊN TẠM, viết trước khi có
// docs/round9-contract.json; có hợp đồng thì chỉ sửa ở đây và ở motion.mjs của ứng dụng.
export const TOOL = { pose: 'cad_motion_pose', path: 'cad_motion_path', sweep: 'cad_motion_sweep' };


/** Tư thế một góc, theo dạng mà dong-hoc/kiem.py đọc. Thiếu gì thì để thiếu cho bộ kiểm bắt. */
export const pose = (p) => ({
  goc: p.angle, model: p.contentHash, revision: p.revision, ma: p.poseHash, solver: p.solver, residual: p.residualMm,
  do: Object.fromEntries((p.probes ?? []).map((x) => [x.id, x.at])),
  vat: Object.fromEntries((p.occurrences ?? []).map((x) => [x.id, (x.rotation ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]).map((row, i) => [...row, x.origin[i]])])),
  kinematicSolved: p.states?.kinematicSolved, geometryVerified: p.states?.geometryVerified, physicallyMeasured: p.states?.physicallyMeasured, commandSource: p.states?.commandSource,
});
export const travel = (poses, { model, revision }) => { const tu_the = poses.map(pose); return { model, revision, solver: tu_the[0]?.solver ?? null, tu_the }; };
export const collision = (s) => ({ model: s.contentHash, tu: s.from, den: s.to, pathCoverage: s.pathCoverage, chua_xac_minh: s.unverifiedIntervals, cap: (s.pairs ?? []).map((c) => ({ giua: c.between, ket_luan: c.state, khoang: c.intervals, goc_chung_kien: c.witness, lien_tuc: c.continuous })) });

// Những chỗ phải viết theo tên trường thật. Trước khi có hợp đồng thì chúng ném lỗi: CAD3D mà khai có chuyển
// động trong khi chỗ này chưa ghép thì phép thử phải HỎNG, không được lặng lẽ bỏ qua.
const later = (what) => () => { throw new Error(`Chưa ghép với docs/round9-contract.json của CAD3D: ${what}`); };
/** Mô hình tham số của Lab cộng khớp, đầu đo và trục dẫn, theo tên trường của hợp đồng. */
export const withMotion = later('viết khớp vào mô hình');
/** Phần chuyển động trong cad_capabilities, để giữ làm bằng chứng. */
export const capability = later('khai báo khả năng');
/** { solved, freedomWithoutDriver } của một mô hình vừa mở. */
export const motionOf = later('trạng thái lời giải');
/** Các mã lỗi chuyển động của một mô hình. */
export const problems = later('mã lỗi');
/** { step: Buffer, label: { goc, model, revision, version, luc, sha256 } } của cả cụm ở một góc. */
export const exportPose = later('xuất STEP ở một góc');
/** Tên → hàm làm hỏng một mô hình đúng: bỏ khớp rãnh, trái nhau, sai trục, rãnh ngắn, quá hành trình. */
export const WRONG = new Proxy({}, { ownKeys: later('các mô hình cố ý sai') });
