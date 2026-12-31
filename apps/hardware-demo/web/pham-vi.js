// SPDX-License-Identifier: MIT
// Phần của máy mà không lời ĐẠT hay lần duyệt nào nói tới. Có trước khi chạy và trước khi duyệt, vì tính từ mô hình.
import { $, h, number } from './dom.js';

const named = (o) => (o.probes.length ? `${o.name} (đầu đo ${o.probes.join(', ')})` : o.name);

/** Một dòng đứng cạnh nút duyệt, kèm chỗ xem chi tiết. */
export function beforeApproval({ tool, scope }) {
  const far = scope?.outputs ?? [];
  const watched = scope?.watched ?? [];
  const text = !scope ? 'Chưa tính được phần nào của máy nằm ngoài đường mục tiêu, nên coi như chỉ riêng đường đó được xét.'
    : far.length ? `Có ${far.length} chi tiết chuyển động CHƯA CHẤM: ${far.map(named).join('; ')}. Duyệt không làm chúng đạt.` : watched.length ? `Có ${watched.length} đầu đo CHƯA CHẤM: ${watched.map((w) => w.name).join('; ')}. Duyệt không làm chúng đạt.` : `Chỉ đường của ${tool} được chấm. Cả máy thì chưa.`;
  return h('p', { id: 'pm-outside-line', className: 'notice', data: { parts: String(far.length) } }, `${text} `, h('button', { type: 'button', textContent: 'Xem chi tiết', onclick: () => $('pm-outside').scrollIntoView({ behavior: 'smooth', block: 'center' }) }));
}

/** Phần chi tiết: chỗ đường được chấm nằm, chi tiết chưa chấm, khớp chưa kiểm. */
export function outside({ tool, segments, scope }, id) {
  const points = segments.flatMap((s) => [s.from, s.to]);
  const [x, y, z] = [0, 1, 2].map((i) => { const v = points.map((p) => p[i]); return `${number(Math.min(...v))} tới ${number(Math.max(...v))}`; });
  return h('div', { id, className: 'stack', data: { parts: String(scope?.outputs.length ?? '') } }, h('h3', { textContent: 'Điều chưa ai chấm' }), h('ul', {},
    h('li', { textContent: `Đường được chấm của ${tool} nằm trong X ${x}, Y ${y}, Z ${z} mm. Ngoài vùng đó chưa có gì được kiểm, kể cả lúc về gốc.` }),
    ...(scope?.doubt ? [h('li', { className: 'bad', textContent: `CAD3D kể phạm vi không khớp mô hình, nên danh sách dưới đây do ứng dụng tự tính và có thể thiếu. ${scope.doubt}` })] : []),
    ...(!scope ? [h('li', { textContent: 'Không tính được từ mô hình phần nào nằm ngoài đường này. Coi như mọi phần khác đều chưa được chấm.' })] : [
      ...(scope.outputs.length ? scope.outputs.map((o) => h('li', { className: 'bad', data: { part: o.part }, textContent: `CHƯA CHẤM: ${named(o)}. Chi tiết này chuyển động theo trục nhưng không có đường mục tiêu nào. Muốn biết nó đi đâu thì tự quét và xem ở màn Chuyển động.` })) : [h('li', { textContent: 'Không có chi tiết chuyển động nào khác ngoài những chi tiết đưa đầu công tác đi.' })]),
      ...scope.watched.map((w) => h('li', { className: 'bad', data: { probe: w.probe }, textContent: `CHƯA CHẤM: đầu đo ${w.name} trên ${w.on}. Chi tiết này có phần đưa đầu công tác đi, nhưng điểm đó không có đường mục tiêu nào.` })),
      h('li', { textContent: `Khớp khai là lý tưởng, chưa kiểm có ổ trục hay thanh dẫn nào giữ: ${scope.sheet.unverifiedJoints.join(', ')}.` })]),
    h('li', { textContent: 'Chưa ai kiểm cả máy lắp được, đứng vững hay chạy được.' })));
}
