// SPDX-License-Identifier: MIT
// Khung của trang: thanh trạng thái, chuyển màn theo địa chỉ, và đường nghe từ ứng dụng.
import { $, h, seen, send } from './dom.js';
import * as demo from './demo.js';
import * as design from './design.js';
import * as parametric from './parametric.js';
import * as motion from './motion.js';
import * as drive from './drive.js';
import * as connect from './connect.js';
import * as evidence from './evidence.js';
import * as diagnose from './diagnose.js';

const PARTS = { files: 'Tệp của gói', lab: 'Mạch Lab', cad: 'CAD3D của bài mẫu', store: 'Kho thiết kế' };
const WORDS = { waiting: 'đang chờ', starting: 'đang khởi động', ready: 'sẵn sàng', source: 'chạy từ mã nguồn', missing: 'thiếu', lost: 'mất tiến trình', error: 'lỗi', blocked: 'chưa mở' };
const BROKEN = ['lost', 'error', 'missing'];

let state = null;
let online = false;

/** Địa chỉ màn: #/du-an/p-… . Tải lại trang hay mở lại ứng dụng vẫn về đúng dự án. */
function place() {
  const [, view = '', id = ''] = location.hash.split('/');
  return { '': ['home'], 'ban-ve': [id ? 'drawing' : 'design', id], 'du-an': [id ? 'project' : 'projects', id], 'tham-so': [id ? 'parametric' : 'parametrics', id], 'chuyen-dong': ['motion', id], truc: ['drive', id], 'ket-noi': ['connect'], 'kiem-ho-so': ['examine', id], 'ban-dang-chay': ['running'], 'chu-so': ['demo', 'digit'], den: ['demo', 'light'] }[view] ?? ['home'];
}

function parts() {
  $('parts').replaceChildren(...Object.entries(state.parts).map(([name, { status, say }]) => {
    const li = h('li', { title: say ?? '', data: { part: name, status } }, `${PARTS[name]}: ${WORDS[status]}`);
    if (name !== 'files' && BROKEN.includes(status)) li.append(h('button', { type: 'button', textContent: 'Mở lại', onclick: () => send('/api/restart', { part: name }) }));
    return li;
  }));
  const bad = Object.values(state.parts).filter((p) => BROKEN.includes(p.status)).map((p) => p.say);
  if (!bad.length && state.workshop.trouble) bad.push(`Chưa đọc lại được kho thiết kế: ${state.workshop.trouble}`);
  if (state.workshop.note) bad.push(state.workshop.note);
  $('alert').textContent = online ? bad.join(' ') : 'Mất kết nối với ứng dụng. Có thể nó đã tắt; mở lại bằng Start-Hardware-Studio.cmd.';
  $('alert').hidden = online && !bad.length;
}

function draw() {
  if (!state) return;
  parts();
  const [view, id] = place();
  for (const page of document.querySelectorAll('main')) page.hidden = page.id !== view;
  for (const a of document.querySelectorAll('.tabs a')) {
    const [, own] = a.getAttribute('href').split('/');
    if (own === (location.hash.split('/')[1] ?? '')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  // Kho đang đọc không được thì mọi số trên trang là số cũ, và nói vậy.
  document.body.dataset.stale = String(!online || state.parts.store.status !== 'ready' || Boolean(state.workshop.trouble));
  if (view === 'demo') demo.choose(id);
  demo.show(state, online);
  design.show(state, view, id);
  parametric.show(state, view, id);
  motion.show(state, view, id);
  drive.show(state, view, id);
  connect.show(state, view);
  evidence.show(state, view, id);
  diagnose.show(state, view);
}

// Trang CAD3D ở địa chỉ cũ có thể đã thuộc về một kho khác: đang cũ thì không mở.
document.addEventListener('click', (e) => {
  if (document.body.dataset.stale !== 'true' || !e.target.closest('a[target^="cad-"]')) return;
  e.preventDefault();
  $('wrong').textContent = 'Trang này đang hiện lần đọc trước, nên chưa mở CAD3D. Đợi đọc lại được kho rồi bấm lại.';
  $('wrong').hidden = false;
}, true);

addEventListener('hashchange', () => { $('wrong').hidden = true; scrollTo(0, 0); draw(); });
$('quit').onclick = async () => { if (await send('/api/quit')) { events.close(); online = false; draw(); $('alert').textContent = 'Ứng dụng đã tắt. Claude hay Codex đang mở vẫn chạy tiếp. Có thể đóng trang này.'; } };

const events = new EventSource('/api/events');
events.onmessage = ({ data }) => {
  state = JSON.parse(data);
  online = true;
  seen.line = state.workshop.line;
  $('version').textContent = `bản xem thử ${state.about.version}`;
  $('where').textContent = `Kho thiết kế: ${state.about.storeFolder}. Nhật ký và bài mẫu: ${state.about.dataFolder}.`;
  draw();
};
events.onerror = () => { online = false; draw(); };
