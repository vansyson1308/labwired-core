// SPDX-License-Identifier: MIT
// Màn Bản đang chạy. Mọi câu do ứng dụng ghép (diagnose.mjs), trang chỉ bày ra và cho chép.
import { $, copyable, h, paint, send, when } from './dom.js';

let asked = false;
export function show(state, view) {
  if (view !== 'running') { asked = false; return; }
  const { diagnosis: d, connect, parts } = state;
  // Mở màn thì kiểm một lần, khi các phần đã khởi động xong.
  if (!asked && !d.busy && !Object.values(parts).some((p) => ['waiting', 'starting'].includes(p.status))) { asked = true; send('/api/diagnose'); }
  paint($('diagnosis'), [d], () => [
    h('h2', { textContent: 'Bản đang chạy' }),
    h('p', { textContent: 'Hai mã commit lấy từ biên nhận mà bộ cài ghi cho đúng thư mục đang chạy. Bốn mục đánh số là bốn việc khác nhau: việc trước đạt không có nghĩa là việc sau đạt.' }),
    h('button', { type: 'button', id: 'diagnose', disabled: d.busy, textContent: d.busy ? 'Đang kiểm' : 'Kiểm lại', onclick: () => send('/api/diagnose') }),
    d.rows && h('table', { id: 'diagnosis-rows' }, h('tbody', {}, ...d.rows.map(([name, tone, text]) => h('tr', { data: { row: name.trim() } }, h('td', { textContent: name }), h('td', { className: tone, textContent: text }))))),
    d.rows && h('p', { className: 'hint', textContent: `Kiểm lúc ${when(d.at)}. Báo cáo dưới không có đường dẫn, tên người dùng, tên dự án, khóa hay nội dung trò chuyện, nên gửi được cho người hỗ trợ.` }),
    d.text && copyable('Báo cáo để gửi', d.text),
  ]);
  paint($('owner-check'), [connect.prompt], () => [
    h('h2', { textContent: 'Kiểm bằng client thật' }),
    h('p', { textContent: 'Ứng dụng tự gọi MCP được không có nghĩa là client của bạn đã nạp nó. Trong một cuộc trò chuyện mới của client, dán câu này. Nó chỉ gọi bốn công cụ đọc, không tạo gì.' }),
    copyable('Câu kiểm chỉ đọc', connect.prompt),
    h('p', { className: 'hint', textContent: 'Câu này có đường dẫn kho của bạn để client đối chiếu. Nó không nằm trong báo cáo ở trên.' }),
  ]);
}
