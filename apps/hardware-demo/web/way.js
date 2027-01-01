// SPDX-License-Identifier: MIT
// Kết luận kỹ thuật về cả hành trình của trục dẫn. Chỉ một chỗ quyết định, để trang, báo cáo, bộ kiểm gói
// và công cụ của client không thể nói khác nhau. Việc ai đó đã duyệt KHÔNG đi vào đây: duyệt là lời của
// người, còn đây là điều phép quét chứng minh được. Thiếu dữ liệu thì chưa kết luận, không bao giờ là 0 lỗi.
//
// PASS          mọi cặp, ở mọi góc của cả hành trình, đều đã chứng minh
// FAIL          có ít nhất một chỗ lấn, chạm chưa khai hoặc vượt giới hạn
// INCONCLUSIVE  đã thử mà chưa đủ: hết ngân sách, thiếu cặp, bị dừng, mới một phần, chưa quét
// BLOCKED       không thể có bằng chứng: CAD3D này không quét được
export const WAY = { PASS: ['good', 'ĐẠT cả hành trình'], FAIL: ['bad', 'KHÔNG ĐẠT'], INCONCLUSIVE: ['notice', 'CHƯA KẾT LUẬN'], BLOCKED: ['notice', 'BỊ CHẶN'] };
const CLEAN = ['apart', 'declared'];
/** Lý do mà CAD3D nêu kèm kết luận của chính nó (docs/round10-contract.json, codes.conclusion và mã lỗi). */
const CODE = {
  path_unchecked: 'chưa quét cả hành trình cho đúng nội dung này', path_part_only: 'mới quét một phần hành trình', path_unproven: 'còn khoảng chưa chứng minh', bounds_unproven: 'có khớp chưa chứng minh nằm trong giới hạn',
  pose_unproven: 'có góc chưa chứng minh được một tư thế duy nhất', solid_missing: 'có chi tiết không có khối', out_of_time: 'phép quét hết giờ trước khi xong', path_overlap: 'có cặp lấn vào nhau', travel_exceeded: 'có khớp vượt giới hạn',
  target_unchecked: 'chưa so đường đi với đường mục tiêu cho đúng nội dung này', target_unproven: 'đường đi đạt ở mọi góc đã thử nhưng chưa chứng minh giữa các góc', path_off_target: 'đầu công tác lệch đường mục tiêu quá mức cho phép',
  samples_missing: 'bảng tọa độ thiếu góc phải có', contact_unproven: 'có con lăn hoặc chỗ tựa phẳng chưa chứng minh luôn chạm', no_drive_trace: 'chưa có vết lệnh của trục', turn_not_closed: 'hết một vòng mà có chi tiết không về chỗ cũ',
  pressure_angle_exceeded: 'có cam đẩy con lăn quá xiên', cam_undercut: 'có cam lõm quá, con lăn không lọt', cam_edge: 'mặt cam có gờ sắc', cam_out_of_reach: 'có con lăn bị mặt cam chặn trước khi tới chỗ', cam_roller_unfit: 'có con lăn không đúng bán kính đã khai',
  rest_apart: 'có chỗ tựa phẳng bị hở', joint_apart: 'có hai chi tiết khai là gắn cứng mà không áp vào nhau', cam_wall_unread: 'không đọc được mặt cam từ khối', cam_wall_unsupported: 'mặt cam có dạng chưa hỗ trợ',
};
const WORST = ['FAIL', 'BLOCKED', 'INCONCLUSIVE', 'PASS'];
/**
 * `conclusion` của CAD3D vòng 10: undefined là bản cũ không có trường này, null là có mà sai dạng. Tự nói
 * ngược (PASS mà một tầng không PASS, thiếu tầng) cũng là sai dạng, để không ai nhặt được chữ PASS ra.
 */
export function readConclusion(c) {
  if (c === undefined) return undefined;
  const all = typeof c?.layers === 'object' && c.layers ? Object.values(c.layers) : [];
  const ok = WORST.includes(c?.status) && c.of === 'wholeRange' && ['freedom', 'clearance'].every((n) => c.layers?.[n]) && all.every((l) => WORST.includes(l?.status) && Array.isArray(l.codes) && l.codes.every((x) => typeof x === 'string') && (l.status === 'PASS' || l.codes.length > 0));
  if (!ok || WORST.find((s) => all.some((l) => l.status === s)) !== c.status) return null;
  return { state: c.status, codes: [...new Set(all.filter((l) => l.status !== 'PASS').flatMap((l) => l.codes))].slice(0, 12) };
}
const FAULTY = { overlap: 'có cặp lấn vào nhau', touching: 'có cặp chạm nhau ngoài chỗ đã khai' };

/**
 * `r` là phép quét đã đọc (motion.mjs readSweep, readSeen, hay phần quét trong gói). Trường nào vắng thì
 * coi là chưa biết. `r.said` là kết luận của CAD3D nếu bản đó có nói. Lấy bên xấu hơn: hai bên tính độc lập,
 * và không bên nào được kéo bên kia lên thành đạt.
 * @returns {{state: 'PASS'|'FAIL'|'INCONCLUSIVE'|'BLOCKED', why: string[]}}
 */
export function wayVerdict(r, canSweep = true) {
  const own = ownVerdict(r, canSweep);
  if (!r || r.said === undefined) return own;
  if (r.said === null) return own.state === 'FAIL' ? own : { state: 'INCONCLUSIVE', why: [...new Set([...own.why, 'kết luận của CAD3D sai dạng'])] };
  if (WORST.indexOf(own.state) <= WORST.indexOf(r.said.state)) return own;
  return { state: r.said.state, why: [...new Set([...own.why, ...(r.said.codes.length ? r.said.codes.map((c) => CODE[c] ?? `CAD3D báo ${c}`) : ['CAD3D không kết luận là đạt'])])] };
}
function ownVerdict(r, canSweep) {
  if (!r) return canSweep ? { state: 'INCONCLUSIVE', why: ['chưa quét cả hành trình cho đúng nội dung này'] } : { state: 'BLOCKED', why: ['bản CAD3D này không quét được giữa hai góc'] };
  if (r.state !== undefined && r.state !== 'done') return { state: 'INCONCLUSIVE', why: [{ canceled: 'phép quét bị dừng', failed: 'phép quét hỏng', waiting: 'phép quét chưa chạy', running: 'phép quét chưa xong' }[r.state] ?? 'phép quét chưa xong'] };
  const counts = r.counts ?? {};
  const bad = [
    ...Object.entries(FAULTY).filter(([k]) => counts[k] > 0 || r.verdict === k || r.pairs?.some((p) => p.state === k)).map(([, say]) => say),
    ...(r.over?.length ? ['có khớp vượt giới hạn'] : []),
  ];
  if (bad.length) return { state: 'FAIL', why: bad };
  const open = [
    [r.wholeRange === true, 'mới quét một phần hành trình'],
    [r.coverage === 'continuous', 'còn góc chưa chứng minh'],
    [r.unverified === 0, r.unverified > 0 ? `còn ${r.unverified} khoảng chưa xác minh` : 'không rõ còn bao nhiêu khoảng chưa xác minh'],
    [CLEAN.includes(r.verdict), 'kết luận chung của phép quét không phải là sạch'],
    [!r.outOfBudget, 'phép quét hết ngân sách trước khi xong'],
    [!r.openBounds?.length, 'có khớp chưa chứng minh nằm trong giới hạn'],
    [!r.missing, 'phép quét thiếu cặp hoặc thiếu khối'],
  ].filter(([ok]) => !ok).map(([, say]) => say);
  return open.length ? { state: 'INCONCLUSIVE', why: open } : { state: 'PASS', why: [] };
}
