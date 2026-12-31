// SPDX-License-Identifier: MIT
// Phần ngắn của màn Kết nối: năm mức của một trợ lý, nút Nối, và bản nháp thử. Mức nào có bằng chứng của riêng nó;
// không mức nào được suy ra từ mức khác, và hết giờ hay im lặng không bao giờ thành "đã nối".
import { copyable, h, send, when } from './dom.js';
import { openLink } from './loi-nhac.js';

export const CLIENTS = { claude: 'Claude Code', desktop: 'Claude Desktop', codex: 'Codex' };
export const PART = { cad: 'CAD3D', lab: 'Mạch Lab' };
export const LEVELS = ['Đã cài', 'Đã cấu hình', 'Hai máy chủ phản hồi', 'Đúng kho đã được xác minh', 'Đã chạy thử'];
const FILE = { claude: 'cấu hình người dùng của Claude Code, bằng lệnh claude mcp của chính nó', desktop: 'claude_desktop_config.json của Claude Desktop', codex: 'cấu hình của Codex (config.toml), nơi ứng dụng và dòng lệnh Codex dùng chung' };
const OPENS = { claude: [], desktop: [['claude-chat', 'Mở trong tab Chat'], ['claude-code', 'Mở trong tab Code']], codex: [['codex', 'Mở trong Codex']] };

const KEEP = {
  now: (t) => `Xác minh lúc ${when(t.done.at)}, trong lần mở này.`,
  earlier: (t) => `Đã xác minh lúc ${when(t.done.at)}. Ứng dụng đã mở lại từ đó; bản nháp thử vẫn đúng nội dung. Muốn chắc cho lúc này thì thử lại.`,
  'other-build': (t) => `Đã xác minh lúc ${when(t.done.at)} với bản ứng dụng khác. Cần thử lại với bản này.`,
  changed: () => 'Bản nháp thử đã bị sửa sau lần xác minh. Cần thử lại.',
  missing: () => 'Bản nháp thử không còn trong kho này. Cần thử lại.',
  unknown: (t) => `Đã xác minh lúc ${when(t.done.at)}, nhưng lần mở này chưa đọc lại được bản nháp thử.`,
};
const holds = (t) => t?.phase === 'done' && ['now', 'earlier'].includes(t.standing);

const OLD = 'do bản cũ thêm, câu trả lời gửi cho trợ lý còn mang đường dẫn của máy này; bấm Nối để đổi, không bấm thì giữ nguyên';
/** Năm mức của một trợ lý: [tên, tông, câu]. Hàm thuần, chỉ đọc trạng thái ứng dụng đưa. */
export function levels(name, { clients, test, trials }) {
  const seen = clients[name];
  const t = trials[name];
  const installed = !seen ? ['', 'Chưa đọc.'] : seen.installed ? ['good', `${seen.version ? `Bản ${seen.version}${seen.version === seen.tried ? '' : `, đã thử với ${seen.tried}`}` : 'Có trên máy này'}, đọc lúc ${when(seen.at)}.`] : ['bad', seen.say];
  const words = { same: 'đúng lệnh của bản này', none: 'chưa có', ours: 'của ứng dụng nhưng trỏ bản khác, bấm Nối để sửa', other: 'cùng tên nhưng trỏ sang chương trình khác', unknown: 'không đọc được' };
  let configured = ['', 'Chưa đọc.'];
  if (seen && !seen.installed) configured = ['', 'Chưa cài thì chưa có cấu hình.'];
  else if (seen) {
    const all = Object.values(seen.servers).map((s) => s.status);
    const every = (s) => all.every((x) => x === s);
    configured = [every('same') ? 'good' : every('none') ? '' : 'bad', `${Object.entries(seen.servers).map(([k, s]) => `${PART[k]}: ${s.bare ? OLD : words[s.status]}`).join('; ')}.${seen.say ? ` ${seen.say}` : ''}${seen.folder ? ` Chỉ dùng được khi mở client trong ${seen.folder}.` : ''}${name === 'desktop' && every('none') ? ' Nối bằng tiện ích .mcpb thì không hiện ở đây; xem hai mức cuối.' : ''}`];
  }
  const answers = !test || test.ok === null ? ['', 'Chưa kiểm.'] : test.ok ? ['good', `Ứng dụng tự gọi được cả hai lúc ${when(test.at)}. Chưa nói gì về trợ lý.`] : ['bad', test.steps.find((s) => !s.ok)?.say ?? 'Chưa đạt.'];
  let store = ['', 'Chưa xác minh. Chỉ bản nháp thử mới xác minh được.'];
  let tried = ['', 'Chưa thử.'];
  if (t?.phase === 'done') {
    const tone = holds(t) ? 'good' : t.standing === 'unknown' ? '' : 'bad';
    store = [tone, KEEP[t.standing](t)];
    tried = [tone, holds(t) ? `${t.samples.length} mẫu khớp giữa firmware và CAD3D, mất ${t.done.seconds.toLocaleString('vi-VN')} giây kể từ lúc tạo bản nháp. Tên client tự khai: ${t.done.by}.` : t.standing === 'unknown' ? 'Chờ đọc lại kho.' : 'Kết quả cũ không còn dùng được.'];
  } else if (t?.phase === 'elsewhere') store = ['bad', 'Trợ lý không thấy bản nháp: nó đang mở kho khác. Nối lại theo hướng dẫn dưới.'];
  else if (t?.changed) store = ['good', `Trợ lý đã sửa đúng bản nháp trong kho này lúc ${when(t.changed.at)}.`];
  if (t && ['waiting', 'elsewhere'].includes(t.phase)) tried = ['', 'Đang chờ trợ lý. Chưa có kết quả.'];
  if (t?.phase === 'stopped') tried = ['', 'Lần thử trước đã dừng, chưa có kết quả.'];
  return LEVELS.map((l, i) => [l, ...[installed, configured, answers, store, tried][i]]);
}

/** Lời xin phép đang mở: `${client} ${việc}`. */
let asking = null;
export const asks = () => asking;
const ask = (what, redraw) => { asking = what; redraw(); };

/** Thêm hoặc gỡ ngay tại đây: xem đúng hai mục và nơi ghi, rồi mới có nút đồng ý. */
export function join(name, { servers, clients, busy, canJoin }, redraw) {
  if (!canJoin) return null;
  const seen = clients[name];
  const all = Object.values(seen?.servers ?? {}).map((s) => s.status);
  const waits = busy.includes(name);
  const on = asking === `${name} connect` ? 'connect' : asking === `${name} disconnect` ? 'disconnect' : null;
  const go = async (action) => { ask(null, redraw); await send('/api/noi', { client: name, action, agree: true }); };
  if (on) {
    return h('div', { className: 'consent', data: { consent: on }, role: 'group', ariaLabel: `Xem trước khi ${on === 'connect' ? 'nối' : 'ngắt'}` },
      h('p', { textContent: on === 'connect' ? `Sẽ thêm đúng hai mục dưới vào ${FILE[name]}. Cấu hình đó được sao lưu trước, mọi mục khác giữ nguyên. Có mục cùng tên của chương trình khác thì dừng, không ghi đè.` : `Sẽ gỡ đúng hai mục hardware-studio-cad và hardware-studio-lab khỏi ${FILE[name]}. Ứng dụng và bản vẽ giữ nguyên.` }),
      on === 'connect' && Object.keys(PART).map((k) => h('pre', { textContent: `hardware-studio-${k}\n${[servers[k].command, ...servers[k].args].join('\n  ')}` })),
      h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', data: { agree: on }, textContent: on === 'connect' ? 'Đồng ý thêm hai mục' : 'Đồng ý gỡ hai mục', onclick: () => go(on) }), h('button', { type: 'button', textContent: 'Không', onclick: () => ask(null, redraw) })));
  }
  return h('div', { className: 'row' },
    !all.every((s) => s === 'same') || !all.length ? h('button', { type: 'button', className: 'primary', data: { join: name }, disabled: waits || seen?.installed === false, textContent: waits ? 'Đang làm' : `Nối ${CLIENTS[name]}`, onclick: () => ask(`${name} connect`, redraw) }) : null,
    all.some((s) => ['same', 'ours'].includes(s)) && h('button', { type: 'button', data: { leave: name }, disabled: waits, textContent: `Ngắt ${CLIENTS[name]}`, onclick: () => ask(`${name} disconnect`, redraw) }));
}

const AFTER = {
  claude: 'Mở một phiên Claude Code mới: phiên đang mở chưa nạp hai máy chủ.',
  desktop: 'Thoát hẳn Claude Desktop: chuột phải vào biểu tượng cạnh đồng hồ, chọn Quit, rồi mở lại. Đóng cửa sổ thì nó vẫn chạy ngầm và chưa nạp hai máy chủ.',
  codex: 'Thoát ứng dụng ChatGPT, nơi có Codex, rồi mở lại và tạo một cuộc trò chuyện mới. Gõ /mcp để xem hai máy chủ. Chưa thấy ở câu đầu thì tạo thêm một cuộc trò chuyện mới.',
};
const WRONG = {
  claude: 'Đóng mọi phiên Claude Code, bấm Đọc lại cấu hình rồi Nối ở trên, sau đó mở phiên mới và gửi lại đúng câu dưới.',
  desktop: 'Thoát hẳn Claude Desktop (Quit ở biểu tượng cạnh đồng hồ). Bấm Đọc lại cấu hình rồi Nối ở trên. Nếu đang dùng cả tiện ích .mcpb thì chỉ giữ một cách. Mở lại và gửi lại đúng câu dưới.',
  codex: 'Thoát ứng dụng ChatGPT, nơi có Codex. Bấm Đọc lại cấu hình rồi Nối ở trên. Codex chạy trong WSL hay trên máy khác dùng kho khác và chưa được hỗ trợ. Mở lại và gửi lại đúng câu dưới.',
};

/** Bản nháp thử: xin phép, đưa câu nhờ, chờ, rồi cho xem hai lần đọc 51. */
export function trial(name, { trials, joined, trialNote }, { ready, workbench }, redraw) {
  const t = trials[name];
  const start = (text) => h('button', { type: 'button', data: { trial: name }, disabled: !ready || t?.busy, textContent: t?.busy ? 'Đang chuẩn bị' : text, onclick: () => ask(`${name} trial`, redraw) });
  const act = (action, extra = {}) => send('/api/thu', { client: name, action, ...extra });
  const after = joined[name] && h('p', { className: 'notice', textContent: AFTER[name] });
  if (asking === `${name} trial`) {
    return [h('h3', { textContent: 'Chạy thử với bản nháp riêng' }),
      h('div', { className: 'consent', data: { consent: 'trial' } },
        h('p', { textContent: `${t ? 'Ứng dụng dùng lại bản nháp thử của lần trước nếu nó còn' : 'Ứng dụng sẽ tạo một bản nháp LightDock mới, tên ngẫu nhiên'}. Trợ lý chỉ được nhờ sửa bản nháp đó; dự án khác không bị đụng.` }),
        h('p', { textContent: `Câu nhờ và kết quả của các công cụ đi tới ${name === 'codex' ? 'OpenAI' : 'Anthropic'} theo tài khoản và hạn mức của bạn. Ứng dụng không gửi gì.` }),
        h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', data: { agree: 'trial' }, textContent: 'Đồng ý, tạo bản nháp thử', onclick: () => { ask(null, redraw); act('start', { agree: true }); } }), h('button', { type: 'button', textContent: 'Không', onclick: () => ask(null, redraw) })))];
  }
  const head = h('h3', { textContent: 'Thử trong 60 giây' });
  if (!t || t.phase === 'stopped') return [head, after, trialNote && h('p', { className: 'hint', textContent: trialNote }), h('p', { textContent: 'Trợ lý sửa một số đo và chạy đèn trên một bản nháp riêng; ứng dụng tự đối chiếu kết quả. Thời gian thật được đo, có thể lâu hơn.' }), start('Bắt đầu thử')];
  if (['waiting', 'elsewhere'].includes(t.phase)) {
    return [head, after,
      t.phase === 'elsewhere' && h('p', { className: 'notice', data: { reconnect: '' }, textContent: WRONG[name] }),
      h('p', { textContent: 'Mở một cuộc trò chuyện mới, dán câu này, đọc lại rồi tự bấm gửi. Không cần tạo bản nháp nào khác.' }),
      copyable('Câu nhờ trợ lý', t.prompt),
      OPENS[name].length > 0 && h('p', { className: 'row' }, ...OPENS[name].map(([kind, text]) => h('a', { className: 'button', href: openLink(kind, t.prompt), textContent: text })), h('span', { className: 'hint', textContent: 'Bấm mà không có gì mở ra thì dùng nút Chép.' })),
      h('ul', { className: 'three', data: { watch: name } },
        ...[[`Đổi bề rộng hộp (${t.path}) từ ${t.from} thành ${t.to} mm`, t.changed], ['Đưa tín hiệu của firmware vào CAD3D', t.traced]].map(([what, seen]) => h('li', { data: { seen: String(Boolean(seen)) } }, h('b', { textContent: what }), h('span', { className: seen ? 'good' : '', textContent: seen ? `Đã thấy trong kho lúc ${when(seen.at)}` : 'Chưa thấy' })))),
      t.wrong && h('p', { className: 'bad', textContent: t.wrong }),
      h('p', { className: 'hint', textContent: 'Trợ lý không trả lời, báo hết hạn mức hay mất mạng là việc của dịch vụ AI; hai máy chủ trên máy này vẫn chạy và bản nháp vẫn còn.' }),
      h('div', { className: 'row' }, h('button', { type: 'button', data: { elsewhere: name }, disabled: t.phase === 'elsewhere', textContent: 'Trợ lý không thấy bản nháp', onclick: () => act('elsewhere') }), h('button', { type: 'button', textContent: 'Dừng lần thử', onclick: () => act('stop') }))];
  }
  const good = holds(t);
  return [head,
    good && h('div', { className: 'pair' }, ...[2, 4].map((n) => h('figure', {}, h('img', { src: `/thu-ket-noi/${name}-${n}.png?${t.done.contentHash.slice(0, 12)}-${t.trace.slice(0, 12)}`, alt: `LightDock ở mẫu ${n}, số đọc ${t.samples[n - 1]}, đèn ${t.outputs[n - 1] ? 'sáng' : 'tắt'}`, width: 480, height: 360, loading: 'lazy' }), h('figcaption', { textContent: `Mẫu ${n}: số đọc ${t.samples[n - 1]}, đèn ${t.outputs[n - 1] ? 'sáng' : 'tắt'}` })))),
    good && h('p', { textContent: `Cùng số đọc 51 nhưng đèn khác nhau, vì trong khoảng ${t.onBelow} đến dưới ${t.offAtOrAbove} firmware giữ trạng thái trước đó: lần đầu đang tắt, lần sau đang sáng.` }),
    h('p', { className: 'hint', textContent: `Mô phỏng firmware, không phải đo trên mạch thật. Bản nháp ${t.project} được giữ lại để dùng cho lần thử sau.` }),
    h('div', { className: 'row' }, good && workbench && h('a', { className: 'button', href: `${workbench}dock.html#project=${t.project}`, target: '_blank', rel: 'noreferrer', textContent: 'Mở mô hình 3D' }), start('Thử lại'))];
}
