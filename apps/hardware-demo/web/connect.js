// SPDX-License-Identifier: MIT
// Ba trạng thái đứng riêng: ứng dụng tự kiểm, client nói nó đã cấu hình, client đã ghi vào kho.
import { $, copyable, h, paint, send, when } from './dom.js';
import { CONNECT_PAGE, prompt } from './loi-nhac.js';

const CLIENTS = { claude: 'Claude Code', desktop: 'Claude Desktop', codex: 'Codex CLI' };
const HOUSE = { claude: 'Anthropic', desktop: 'Anthropic', codex: 'OpenAI' };
const PART = { cad: 'CAD3D', lab: 'Mạch Lab' };
const status = (name, tone, text) => h('li', { data: { status: name, tone } }, h('b', { textContent: name }), h('span', { className: tone, textContent: text }));

function configured(seen) {
  if (!seen) return ['', 'Chưa hỏi. Bấm nút dưới để biết.'];
  if (!seen.installed) return ['bad', seen.say];
  const words = { same: 'đúng lệnh của gói này', none: 'chưa có', other: 'trỏ sang chỗ khác', unknown: 'không đọc được câu trả lời' };
  const all = Object.entries(seen.servers).map(([k, v]) => `${PART[k]}: ${words[v.status]}`).join('; ');
  const good = Object.values(seen.servers).every((v) => v.status === 'same');
  const none = Object.values(seen.servers).every((v) => v.status === 'none');
  return [good ? 'good' : none ? '' : 'bad', `${seen.version ? `Bản ${seen.version}${seen.version === seen.tried ? '' : ` (đã thử với ${seen.tried})`}, hỏi` : 'Đọc tệp cấu hình'} lúc ${when(seen.at)}. ${all}.${seen.folder ? ` Chỉ dùng được khi mở client trong ${seen.folder}.` : ''}`];
}

/** Ô điền tay cho client có màn thêm máy chủ STDIO: mỗi ô một nút chép, đúng thứ tự tham số. */
const byHand = (servers) => h('details', { data: { hand: '' } }, h('summary', { textContent: 'Điền tay trong Settings, MCP servers, STDIO' }),
  h('p', { className: 'hint', textContent: 'Thêm hai máy chủ, mỗi tham số một dòng. Bỏ qua nếu đã có mục cùng tên.' }),
  ...Object.keys(PART).flatMap((k) => [h('h3', { textContent: PART[k] }), copyable('Tên', `hardware-studio-${k}`), copyable('Lệnh', servers[k].command), ...servers[k].args.map((a, i) => copyable(`Tham số ${i + 1}`, a))]));

/** Hai câu dùng chung với trang /connect. Chạy trong phiên mới của client mới là bằng chứng đã nối. */
const sayings = () => h('details', { data: { sayings: '' } }, h('summary', { textContent: 'Câu thử trong một phiên mới của client' }), copyable('Kiểm tra, không sửa gì', prompt('check')), copyable('Chạy thử với LightDock, tạo một bản nháp riêng', prompt('tryout')));

function client(name, { commands, clients, writes, busy, servers }) {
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
    h('button', { type: 'button', data: { ask: name }, disabled: busy.includes(name), textContent: busy.includes(name) ? 'Đang hỏi' : `Hỏi ${CLIENTS[name]}`, onclick: () => send('/api/client', { client: name }) }),
    ...other.map((s) => h('div', { className: 'notice' }, 'Cấu hình cùng tên đang trỏ tới ', h('code', { textContent: `${s.command} ${s.args}` }), s.enabled ? '' : ' và đang tắt', '. Thường là do đã chuyển thư mục cài. Gỡ rồi thêm lại bằng hai khối dưới.')),
    ...(name === 'desktop' ? desktop(c) : [
    h('p', { className: 'hint', textContent: `Ứng dụng không tự sửa cấu hình của ${CLIENTS[name]}. Đọc lệnh dưới, đồng ý thì tự chép và chạy. Nó chỉ thêm hoặc gỡ hai tên hardware-studio-cad và hardware-studio-lab.` }),
    copyable('Thêm hoặc khôi phục, dùng cho mọi thư mục', c.add),
    name === 'codex' && h('p', { className: 'hint', textContent: 'Codex ghi đè không hỏi nếu đã có cấu hình cùng tên. Hai tên này là của riêng ứng dụng, nên cấu hình khác của bạn không bị chạm.' }),
    name === 'claude' && h('p', { className: 'hint', textContent: 'Nếu báo “already exists”, chạy khối Gỡ trước.' }),
    copyable('Kiểm trong client', c.check),
    h('details', {}, h('summary', { textContent: 'Ngắt, thu hẹp phạm vi, dùng thử một phiên, hoặc tự sửa tệp cấu hình' }),
      copyable('Ngắt: gỡ đúng hai mục, ứng dụng và dự án còn nguyên', c.remove),
      c.addHere && h('p', { textContent: 'Muốn chỉ một thư mục dùng được hai MCP này: chạy khối Ngắt, rồi mở dòng lệnh tại thư mục đó và chạy khối dưới. Bản cài cá nhân thì dùng personal.ps1 -Action Connect -Client claude -Scope THƯ_MỤC, để lần nâng cấp sau vẫn giữ đúng phạm vi đó.' }),
      c.addHere && copyable('Thêm chỉ cho thư mục đang đứng', c.addHere),
      c.removeHere && copyable('Gỡ khỏi thư mục đang đứng', c.removeHere),
      c.once && copyable('Dùng thử một phiên, không đổi cấu hình', c.once),
      c.toml && copyable('Khối cho %USERPROFILE%\\.codex\\config.toml', c.toml)),
    name === 'codex' && byHand(servers),
    ]),
    sayings(),
  ];
}

/** Claude Desktop không có lệnh thêm MCP: bộ cài thêm giúp, hoặc tự dán vào tệp cấu hình. */
const desktop = (c) => [
  h('p', { className: 'hint', textContent: 'Bản cài cá nhân: trong thư mục labwired-core chạy .\\apps\\hardware-demo\\personal.ps1 -Action Connect -Client desktop. Nó sao lưu tệp cấu hình rồi chỉ thêm hai mục hardware-studio-cad và hardware-studio-lab.' }),
  h('p', { textContent: 'Tự làm: trong Claude Desktop mở Settings, Developer, Edit Config. Nếu tệp chưa có “mcpServers” thì thêm cả nhóm dưới vào trong cặp ngoặc ngoài cùng; có rồi thì chỉ thêm hai mục vào nhóm đó.' }),
  copyable('Khối cho claude_desktop_config.json', c.json),
  h('p', { className: 'notice', textContent: 'Sau đó thoát hẳn Claude Desktop: chuột phải vào biểu tượng cạnh đồng hồ, chọn Quit, rồi mở lại. Đóng cửa sổ thì nó vẫn chạy ngầm và không nạp cấu hình mới.' }),
  h('p', { className: 'hint', textContent: 'Gỡ: xóa đúng hai mục đó, hoặc chạy .\\apps\\hardware-demo\\personal.ps1 -Action Disconnect -Client desktop.' }),
];

const WAYS = {
  claude: ['Claude Code', 'AI đọc ảnh và dựng bản nháp. Cần Claude Code đã cài và đăng nhập.'],
  desktop: ['Claude Desktop', 'AI đọc ảnh và dựng bản nháp, ngay trong cửa sổ trò chuyện. Cần Claude Desktop đã cài và đăng nhập.'],
  codex: ['Codex CLI', 'AI đọc ảnh và dựng bản nháp. Cần Codex CLI đã cài và đăng nhập.'],
  tay: ['Tự nhập số', 'Bạn đọc bản vẽ và gõ số. Không cần AI, tài khoản hay mạng.'],
};
/** Màn bắt đầu: chọn một cách, kiểm đúng cách đó. Client khác thiếu cũng không sao. */
function start({ connect, parts }) {
  const { way, test, busy } = connect;
  $('next').hidden = !way;
  paint($('ways-pick'), [way, test, connect.clients[way], busy, parts.store.status], () => {
    const running = busy.includes('test') || busy.includes(way);
    const seen = connect.clients[way];
    const [tone, said] = way && way !== 'tay' ? configured(seen) : [];
    const set = seen?.installed && Object.values(seen.servers).every((v) => v.status === 'same');
    return [
      h('h2', { textContent: 'Bạn làm bằng cách nào?' }),
      h('p', { className: 'hint', textContent: 'Chọn một. Mỗi cách tự làm trọn từ bản vẽ tới hồ sơ; đổi lúc nào cũng được, dự án vẫn ở cùng một kho.' }),
      h('div', { className: 'picks', role: 'group', ariaLabel: 'Cách làm' }, ...Object.entries(WAYS).map(([k, [name, say]]) => h('button', { type: 'button', data: { way: k }, ariaPressed: String(way === k), onclick: () => send('/api/way', { way: k }) }, h('b', { textContent: name }), h('span', { textContent: say })))),
      way && h('div', { className: 'row' },
        h('button', { type: 'button', id: 'ready', disabled: running || parts.store.status !== 'ready', textContent: running ? 'Đang kiểm' : way === 'tay' ? 'Kiểm ứng dụng' : `Kiểm ${CLIENTS[way]} và hai máy chủ MCP`, onclick: () => send('/api/ready') }),
        way !== 'tay' && h('a', { className: 'button', href: '#/ket-noi', textContent: set ? 'Xem cấu hình' : `Kết nối ${CLIENTS[way]}` })),
      way && test && test.ok !== null && h('p', { id: 'ready-mcp', className: test.ok ? 'good' : 'bad', textContent: test.ok ? 'Hai máy chủ MCP của ứng dụng: chạy tốt.' : `Máy chủ MCP chưa đạt: ${test.steps.find((s) => !s.ok)?.say ?? ''}` }),
      way && way !== 'tay' && seen && h('p', { id: 'ready-client', className: tone, textContent: `${CLIENTS[way]}: ${said}` }),
      way && way !== 'tay' && seen && !seen.installed && h('p', { textContent: `Cài ${CLIENTS[way]} theo hướng dẫn của ${HOUSE[way]}, hoặc chọn cách khác ở trên. Kho và dự án không bị ảnh hưởng.` }),
    ];
  });
}

let both = false;
export function show(state, view) {
  if (view === 'home') start(state);
  if (view !== 'connect') return;
  const { connect, workshop } = state;
  for (const name of Object.keys(CLIENTS)) $(name).hidden = !both && Boolean(connect.way) && name !== connect.way;
  $('other-client').hidden = !connect.way || both;
  $('other-client').textContent = CLIENTS[connect.way] ? 'Xem cả các client khác, không bắt buộc' : 'Xem cách nối từng client';
  $('other-client').onclick = () => { both = true; show(state, view); };
  const { test, busy } = connect;
  paint($('self-test'), [test, busy.includes('test'), state.parts.store.status], () => [
    h('h2', { textContent: 'MCP tự kiểm' }),
    h('p', { textContent: 'Mở hai máy chủ bằng đúng lệnh đưa cho client, so kho và ID với ứng dụng, rồi thử tín hiệu từ Mạch Lab sang CAD3D trong một kho thử riêng. Phép này không chạm tới client nào của bạn.' }),
    h('button', { type: 'button', id: 'run-test', className: 'primary', disabled: busy.includes('test') || state.parts.store.status !== 'ready', textContent: busy.includes('test') ? 'Đang kiểm' : 'Kiểm kết nối', onclick: () => send('/api/self-test') }),
    test && h('ol', { id: 'steps' }, ...test.steps.map((s) => h('li', { data: { ok: String(s.ok) } }, h('b', { className: s.ok ? 'good' : 'bad', textContent: s.ok ? 'Đạt ' : 'Hỏng ' }), `${s.name}. `, h('span', { className: 'hint', textContent: `${s.say} (${(s.ms / 1000).toFixed(1)} giây)` })))),
    test && test.ok !== null && h('p', { id: 'test-result', className: test.ok ? 'good' : 'bad', textContent: test.ok ? `MCP tự kiểm OK lúc ${when(test.at)}. Việc còn lại là thêm vào client.` : 'Tự kiểm chưa đạt. Sửa bước hỏng ở trên trước khi thêm vào client.' }),
  ]);
  for (const name of Object.keys(CLIENTS)) paint($(name), [connect.commands[name], connect.clients[name], connect.writes[name], busy.includes(name)], () => client(name, connect));
  paint($('folders'), [workshop.folder, workshop.storeId, workshop.url, connect.servers], () => [
    h('h2', { textContent: 'Để so khi nghi nhầm kho' }),
    h('p', { textContent: 'Hỏi client gọi cad_capabilities. dataFolder và workbench.url phải trùng cả hai dòng dưới. Chỉ trùng thư mục hay mã kho thì chưa đủ: hai kho khác nhau ở cùng đường dẫn có cùng mã. Chuyển thư mục cài thì kho không mất, nhưng phải gỡ và thêm lại cấu hình vì đường dẫn tới chương trình đã đổi.' }),
    copyable('Kho thiết kế', workshop.folder),
    workshop.storeId && copyable('Mã kho, workspace.id trong câu trả lời, tính từ đường dẫn', workshop.storeId),
    CONNECT_PAGE && h('p', {}, h('a', { href: CONNECT_PAGE, target: '_blank', rel: 'noreferrer', textContent: 'Trang hướng dẫn kết nối' })),
    h('p', { className: 'hint', textContent: `Bàn làm việc CAD3D: ${workshop.url ?? 'chưa mở'}` }),
  ]);
}
