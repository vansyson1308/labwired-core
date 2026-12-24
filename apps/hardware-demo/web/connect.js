// SPDX-License-Identifier: MIT
// Ba trạng thái đứng riêng: ứng dụng tự kiểm, client nói nó đã cấu hình, client đã ghi vào kho.
import { $, copyable, h, paint, send, when } from './dom.js';

const CLIENTS = { claude: 'Claude Code', codex: 'Codex CLI' };
const PART = { cad: 'CAD3D', lab: 'Mạch Lab' };
const status = (name, tone, text) => h('li', { data: { status: name, tone } }, h('b', { textContent: name }), h('span', { className: tone, textContent: text }));

function configured(seen) {
  if (!seen) return ['', 'Chưa hỏi. Bấm “Hỏi client” để biết.'];
  if (!seen.installed) return ['bad', seen.say];
  const words = { same: 'đúng lệnh của gói này', none: 'chưa có', other: 'trỏ sang chỗ khác', unknown: 'không đọc được câu trả lời' };
  const all = Object.entries(seen.servers).map(([k, v]) => `${PART[k]}: ${words[v.status]}`).join('; ');
  const good = Object.values(seen.servers).every((v) => v.status === 'same');
  const none = Object.values(seen.servers).every((v) => v.status === 'none');
  return [good ? 'good' : none ? '' : 'bad', `Bản ${seen.version}${seen.version === seen.tried ? '' : ` (đã thử với ${seen.tried})`}, hỏi lúc ${when(seen.at)}. ${all}.`];
}

function client(name, { commands, clients, writes, busy }) {
  const seen = clients[name];
  const write = writes[name];
  const [tone, said] = configured(seen);
  const c = commands[name];
  const other = Object.values(seen?.servers ?? {}).filter((s) => s.status === 'other');
  return [
    h('h2', { textContent: CLIENTS[name] }),
    h('ul', { className: 'three' },
      status('Client đã cấu hình', tone, said),
      status('Đã có cuộc gọi từ client', write ? 'good' : '', write ? `Lần ghi gần nhất ${when(write.at)}: ${write.what}, dự án ${write.project}, tên client tự khai “${write.by}”.` : 'Chưa thấy lần ghi nào. Việc chỉ đọc không để lại dấu trong kho.')),
    h('button', { type: 'button', data: { ask: name }, disabled: busy.includes(name), textContent: busy.includes(name) ? 'Đang hỏi' : 'Hỏi client', onclick: () => send('/api/client', { client: name }) }),
    ...other.map((s) => h('div', { className: 'notice' }, 'Cấu hình cùng tên đang trỏ tới ', h('code', { textContent: `${s.command} ${s.args}` }), s.enabled ? '' : ' và đang tắt', '. Thường là do đã chuyển thư mục cài. Gỡ rồi thêm lại bằng hai khối dưới.')),
    copyable('Thêm, dùng cho mọi thư mục', c.add),
    name === 'codex' && h('p', { className: 'hint', textContent: 'Codex ghi đè không hỏi nếu đã có cấu hình cùng tên. Hai tên này là của riêng ứng dụng, nên cấu hình khác của bạn không bị chạm.' }),
    name === 'claude' && h('p', { className: 'hint', textContent: 'Nếu báo “already exists”, chạy khối Gỡ trước.' }),
    copyable('Kiểm trong client', c.check),
    h('details', {}, h('summary', { textContent: 'Gỡ, dùng thử một phiên, hoặc tự sửa tệp cấu hình' }),
      copyable('Gỡ', c.remove),
      c.once && copyable('Dùng thử một phiên, không đổi cấu hình', c.once),
      c.toml && copyable('Khối cho %USERPROFILE%\\.codex\\config.toml', c.toml)),
  ];
}

export function show(state, view) {
  if (view !== 'connect') return;
  const { connect, workshop } = state;
  const { test, busy } = connect;
  paint($('self-test'), [test, busy.includes('test'), state.parts.store.status], () => [
    h('h2', { textContent: 'MCP tự kiểm' }),
    h('p', { textContent: 'Mở hai máy chủ bằng đúng lệnh đưa cho client, so kho và ID với ứng dụng, rồi thử tín hiệu từ Mạch Lab sang CAD3D trong một kho thử riêng. Phép này không chạm tới Claude Code hay Codex.' }),
    h('button', { type: 'button', id: 'run-test', className: 'primary', disabled: busy.includes('test') || state.parts.store.status !== 'ready', textContent: busy.includes('test') ? 'Đang kiểm' : 'Kiểm kết nối', onclick: () => send('/api/self-test') }),
    test && h('ol', { id: 'steps' }, ...test.steps.map((s) => h('li', { data: { ok: String(s.ok) } }, h('b', { className: s.ok ? 'good' : 'bad', textContent: s.ok ? 'Đạt ' : 'Hỏng ' }), `${s.name}. `, h('span', { className: 'hint', textContent: `${s.say} (${(s.ms / 1000).toFixed(1)} giây)` })))),
    test && test.ok !== null && h('p', { id: 'test-result', className: test.ok ? 'good' : 'bad', textContent: test.ok ? `MCP tự kiểm OK lúc ${when(test.at)}. Việc còn lại là thêm vào client.` : 'Tự kiểm chưa đạt. Sửa bước hỏng ở trên trước khi thêm vào client.' }),
  ]);
  for (const name of Object.keys(CLIENTS)) paint($(name), [connect.commands[name], connect.clients[name], connect.writes[name], busy.includes(name)], () => client(name, connect));
  paint($('folders'), [workshop.folder, workshop.url, connect.servers], () => [
    h('h2', { textContent: 'Để so khi nghi nhầm kho' }),
    h('p', { textContent: 'Hỏi client gọi cad_capabilities. dataFolder phải trùng dòng dưới. Chuyển thư mục cài thì kho không mất, nhưng phải gỡ và thêm lại cấu hình vì đường dẫn tới chương trình đã đổi.' }),
    copyable('Kho thiết kế', workshop.folder),
    h('p', { className: 'hint', textContent: `Bàn làm việc CAD3D: ${workshop.url ?? 'chưa mở'}` }),
  ]);
}
