// SPDX-License-Identifier: MIT
// TEST ONLY. Các ca mà bộ kiểm độc lập dùng để vượt qua vòng 10.1: mỗi ca sửa ĐÚNG MỘT chỗ của một lần chạy thật rồi
// băm lại trace trong báo cáo, nên mọi mã vẫn khớp nhau. Trace đã sửa là lỗi tiêm vào, không phải do firmware phát.
const KHONG = '0'.repeat(64);
const angle = (n, perTurn) => { const a = (n * 360) / perTurn; return { steps: n, angleDeg: a, angleMod360Deg: a % 360 }; };

/** [tên, chỗ sửa, trường hoặc điều kiện phải bị nêu, là chỗ sửa trong trace] */
export const QC = [
  ['policy.sha256 toàn số 0', ({ doc }) => { doc.policy.sha256 = KHONG; }, 'policy.sha256'],
  ['programs.contractSha256 toàn số 0', ({ doc }) => { doc.programs.contractSha256 = KHONG; }, 'programs.contractSha256'],
  ['schedule.cycleUs giảm một nửa', ({ doc }) => { doc.schedule.cycleUs /= 2; }, 'schedule.cycleUs'],
  ['trace.for.proofSha256 toàn số 0', ({ trace }) => { trace.for.proofSha256 = KHONG; }, 'traces[0] for.proofSha256', true],
  ['events[1].angleMod360Deg là 123', ({ trace }) => { trace.events[1].angleMod360Deg = 123; }, 'traces[0] events[1].angleMod360Deg', true],
  ['drive.zeroDeg là 90 mà góc giữ nguyên', ({ trace }) => { trace.drive.zeroDeg = 90; }, 'traces[0] drive.zeroDeg', true],
  ['cụm cuối trễ một giây', ({ trace, last }) => { for (const e of trace.events) if (e.steps === last) e.tUs += 1000000; }, 'checks.deadline.status', true],
  ['mô hình hụt một bước ở khoảng dừng cuối', ({ trace, last, perTurn }) => { for (const e of trace.events) if (e.steps >= last - 100) e.model = angle(e.steps - 1, perTurn); }, 'checks.phase.status', true],
  ['mất xung cuối', ({ trace, last }) => { trace.events = trace.events.filter((e) => e.steps < last); }, null, true],
];

/**
 * Chấm từng ca bằng chính mã trong gói. Đối chứng đi qua đúng cách ghi đó mà không sửa gì, và phải không có chỗ sai nào.
 * @param judge(trace, configText) báo cáo và báo cáo tích hợp dựng lại từ một trace; ném lỗi có `code` là từ chối đọc
 */
export function againstPackage({ trace, config, sheet, known, judge, sheetWrong, sha256 }) {
  const { stepsPerTurn: perTurn } = JSON.parse(config).config;
  const last = Math.max(...JSON.parse(trace).events.map((e) => e.steps));
  const one = ([name, edit, want, inTrace]) => {
    const it = { trace: JSON.parse(trace), doc: JSON.parse(sheet), last, perTurn };
    edit(it);
    const text = inTrace ? `${JSON.stringify(it.trace)}\n` : trace;
    it.doc.traces[0].sha256 = sha256(text);
    let again = null;
    let refused = null;
    try { again = judge(JSON.parse(text), config).doc; } catch (e) { if (!e.code) throw e; refused = `${e.code}: ${e.message}`; }
    const wrong = sheetWrong(it.doc, { traces: [{ text, configText: config }], ...known, schedule: JSON.parse(sheet).schedule, again }, sha256);
    return { name, source: name === 'đối chứng' ? 'firmware_simulated' : 'TEST ONLY', want: want ?? null, blocked: Boolean(refused) || wrong.length > 0, refused, says: again?.overall ?? 'BLOCKED', failing: Object.entries(again?.checks ?? {}).filter(([, c]) => c.status !== 'PASS').map(([n]) => n), fields: wrong.slice(0, 12) };
  };
  return [['đối chứng', () => {}, null], ...QC].map(one);
}
