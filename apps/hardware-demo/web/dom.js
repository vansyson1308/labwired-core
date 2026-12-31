// SPDX-License-Identifier: MIT
export const $ = (id) => document.getElementById(id);
export const h = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
};
const fixed = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3, signDisplay: 'negative' });
export const number = (v) => fixed.format(v);
export const short = (hash) => hash.slice(0, 12);
export const when = (iso) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/** Thay nội dung chỉ khi nó khác lần trước, để ô đang chọn và chữ đang bôi không bị mất. */
const keys = new WeakMap();
export function paint(node, key, make) {
  const text = JSON.stringify(key);
  if (keys.get(node) === text) return;
  keys.set(node, text);
  node.replaceChildren(...[make()].flat(3).filter(Boolean));
}

/** Lần đọc kho mà trang đang hiện, gửi kèm mọi lệnh để ứng dụng biết trang có đang cũ không. */
export const seen = { line: null };

/** Gửi một lệnh tới ứng dụng; hỏng thì ném câu lỗi. */
export async function request(path, body = {}, headers = {}) {
  const raw = body instanceof Blob;
  let answer;
  let value;
  try {
    answer = await fetch(path, { method: 'POST', body: raw ? body : JSON.stringify(body), headers: { ...(seen.line && { 'x-kho': seen.line }), ...(raw && { 'x-ten-tep': encodeURIComponent(body.name ?? '') }), ...headers } });
    value = await answer.json();
  } catch { throw new Error('Không nhận được câu trả lời của ứng dụng. Nếu vừa bấm tạo, lưu hoặc xuất thì chưa rõ việc đó đã ghi hay chưa: mở lại dự án để xem trước khi bấm lại.'); }
  if (!answer.ok) throw new Error(value.error);
  return value;
}
/** Như trên, nhưng hiện câu lỗi ở `wrong` và trả null. */
export async function send(path, body, headers) {
  const wrong = $('wrong');
  wrong.hidden = true;
  try { return await request(path, body, headers); } catch (error) { wrong.textContent = error.message; }
  wrong.hidden = false;
  return null;
}

/** Một khối chữ kèm nút chép. */
export function copyable(label, text) {
  const button = h('button', { type: 'button', textContent: 'Chép', onclick: async () => {
    try { await navigator.clipboard.writeText(text); button.textContent = 'Đã chép'; } catch { getSelection().selectAllChildren(box); button.textContent = 'Nhấn Ctrl+C'; }
    setTimeout(() => { button.textContent = 'Chép'; }, 2000);
  } });
  const box = h('pre', { tabIndex: 0, textContent: text });
  return h('div', { className: 'copy' }, h('div', { className: 'copy-head' }, h('b', { textContent: label }), button), box);
}
