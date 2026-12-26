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
const FAULTY = { overlap: 'có cặp lấn vào nhau', touching: 'có cặp chạm nhau ngoài chỗ đã khai' };

/**
 * `r` là phép quét đã đọc (motion.mjs readSweep, readSeen, hay phần quét trong gói). Trường nào vắng thì
 * coi là chưa biết.
 * @returns {{state: 'PASS'|'FAIL'|'INCONCLUSIVE'|'BLOCKED', why: string[]}}
 */
export function wayVerdict(r, canSweep = true) {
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
