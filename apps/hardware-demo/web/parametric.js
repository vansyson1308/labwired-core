// SPDX-License-Identifier: MIT
// Thiết kế tham số. Trang chỉ hiện những gì CAD3D trả: số, công thức, chi tiết, lần đặt, cảnh báo và
// hình đều của nó. Duyệt chỉ có trên trang CAD3D; ở đây chỉ dẫn tới đó rồi đọc lại.
import { $, copyable, h, number, paint, send, short, when } from './dom.js';
import { APPROVAL, CLIENTS, cadLink, consent, homeOf, link } from './design.js';
import { beforeApproval, outside } from './pham-vi.js';
import { WAY, wayVerdict } from './way.js';

let state;
const shop = () => state.workshop;
/** Số viết thẳng hay do công thức: đọc từ mô hình. Ai cho số đó là chuyện khác, chỉ nói khi có chứng cứ. */
const ORIGIN = { stated: ['', 'số ghi thẳng trong mô hình'], derived: ['', 'tính theo công thức'], unknown: ['bad', 'chưa rõ nguồn'] };
const STATUS = {
  ready: ['say', 'CAD3D không thấy lỗi nào chặn duyệt và xuất.'], interference: ['bad', 'Có chi tiết lấn vào nhau. Chưa duyệt, lưu mốc hay xuất được.'],
  failed: ['bad', 'Có phần không dựng được. Chưa duyệt, lưu mốc hay xuất được.'], invalid: ['bad', 'Mô hình sai. Chưa duyệt, lưu mốc hay xuất được.'],
  unmet: ['bad', 'Khối dựng được, nhưng khớp chưa giải được, hoặc có yêu cầu về lỗ hay thành chưa đạt hay chưa chứng minh được. Lý do ở dưới. Vẫn xem được bản nháp; chưa duyệt, lưu mốc hay xuất được.'],
  unknown: ['bad', 'CAD3D không cho biết mô hình có đạt không.'],
};
let compared = null;
/** Như của tấm, trừ những câu nói về ảnh gốc: mô hình tham số không cần ảnh. */
const SIGNED = { ...APPROVAL,
  pending: () => ['notice', 'Chưa duyệt. Xem từng tham số, hình và cảnh báo, rồi duyệt trên trang CAD3D.'],
  stale: (a) => ['notice', `${{ sourcesChanged: 'Mô hình không đổi, nhưng nguồn của số hoặc giả định đã đổi sau lần duyệt trước', sourcesUnseen: 'Lần duyệt trước chưa kèm nguồn số và giả định', altered: 'Hồ sơ của lần duyệt trước không còn nguyên', movedStore: 'Lần duyệt trước làm ở một thư mục khác' }[a.why] ?? 'Thiết kế đã đổi sau lần duyệt trước'}. Phải duyệt lại trên trang CAD3D.`] };
const WORD = { approved: ['good', 'đã duyệt'], pending: ['', 'chưa duyệt'], stale: ['bad', 'phải duyệt lại'], legacy: ['bad', 'không có bằng chứng duyệt'], unknown: ['bad', 'chưa rõ'] };
const SEVERITY = { error: ['bad', 'Lỗi'], warning: ['bad', 'Cảnh báo'], caution: ['', 'Lưu ý'], unknown: ['', 'Lời báo'] };
const mm = (v) => { const said = number(v); return said === '-0' ? '0' : said; };

/** Lời nhờ cho AI, chép được. Nó tự tìm công cụ: ứng dụng không chép tên hay tham số công cụ vào đây. */
const ask = (what) => `Dùng MCP hardware-studio-cad của Hardware Studio AI. Gọi cad_capabilities trước và xem phần mô hình tham số; workspace.id phải là ${shop().storeId}${shop().run ? ` và workbench.run phải là ${shop().run}` : ''}, nếu khác thì dừng lại và báo tôi.

${what}

Số nào tôi chưa cho thì hỏi, không tự đoán. Đặt tham số có tên và công thức cho những gì phụ thuộc nhau. Dựng nháp, xem trước, đọc hết cảnh báo rồi đưa tôi địa chỉ để duyệt. Chỉ lưu mốc và xuất sau khi tôi đã duyệt trên trang CAD3D. Bị từ chối thì báo đúng lý do, không sửa số cho qua.`;

function start() {
  const { parametric: can } = shop();
  const { way } = state.connect;
  const [name] = CLIENTS[way] ?? [];
  paint($('parametric-start'), [can, shop().folder, way, shop().readAt === null], () => {
    if (!can) return [h('h2', { textContent: 'Thiết kế tham số' }), h('p', { textContent: 'Đang đọc kho.' })];
    if (!can.there) return [h('h2', { textContent: 'Thiết kế tham số' }),
      h('p', { id: 'pm-missing', className: 'notice', textContent: 'Bản CAD3D đi kèm chưa có thiết kế tham số. Tấm, vỏ đèn, chữ số và kiểm hồ sơ vẫn dùng như cũ.' })];
    const words = h('textarea', { id: 'pm-words', rows: 5, maxLength: 4000, placeholder: 'Ví dụ: một tấm đỡ dày 6 mm có 4 lỗ Ø5 cách đều trên vòng tròn bán kính 20 mm, và 4 ống đệm lắp vào các lỗ đó.', ariaLabel: 'Mô tả chi tiết hoặc cụm lắp' });
    const out = h('div', { className: 'stack' });
    const make = () => out.replaceChildren(copyable('Lời nhờ', ask(words.value.trim() || '(viết yêu cầu của bạn vào đây)')));
    words.oninput = make;
    make();
    return [
      h('h2', { textContent: 'Thiết kế tham số' }),
      h('p', { textContent: 'Mô tả chi tiết hoặc cụm lắp bằng lời, có kích thước. Không cần ảnh bản vẽ. AI dựng bản nháp có tham số và công thức; bản nháp hiện ở dưới và tự cập nhật khi AI sửa.' }),
      !can.ok && h('p', { id: 'pm-outdated', className: 'bad', textContent: `Bản CAD3D đi kèm chưa đủ: ${can.say.join('; ') || 'phiên bản hợp đồng quá cũ'}. Xem được, nhưng lưu mốc và xuất bị khóa.` }),
      words,
      ...(name ? consent(way, 'mô tả và số của thiết kế', () => [h('p', { className: 'hint', textContent: `Mở phiên ${name} mới rồi dán. Ứng dụng không tự gửi.` }), out])
        : [h('p', {}, h('a', { href: '#/', textContent: 'Chọn Claude Code, Claude Desktop hoặc Codex' }), ' ở màn Bắt đầu để lấy lời nhờ.')]),
    ];
  });
  const mine = shop().projects.filter((p) => p.kind === 'parametric');
  paint($('parametric-list'), [mine, can?.there], () => (can?.there ? [
    h('div', { className: 'row' }, h('h2', { textContent: 'Mô hình trong kho' }), h('button', { type: 'button', id: 'pm-reload', textContent: 'Đọc lại kho', onclick: () => send('/api/refresh') })),
    mine.length ? grid('pm-list', ['Tên', 'ID', 'Phiên bản', 'Duyệt', 'Mốc mới nhất', 'Mã nội dung', 'Lưu lúc'], mine.map((p) => (p.problem ? h('tr', {}, h('td', { textContent: p.name || p.id }), h('td', { colSpan: 6, className: 'bad', textContent: `Không mở được: ${p.problem}` })) : h('tr', { data: { project: p.id } },
      h('td', {}, h('a', { href: homeOf(p), textContent: p.name })), h('td', {}, h('code', { textContent: p.id })), h('td', { textContent: String(p.version) }), h('td', { className: WORD[p.approval.status][0], textContent: WORD[p.approval.status][1] }),
      h('td', { textContent: p.revisions.length ? `${p.revisions.at(-1).id} “${p.revisions.at(-1).name}”` : 'chưa có mốc' }), h('td', {}, h('code', { textContent: short(p.contentHash), title: p.contentHash })), h('td', { textContent: when(p.savedAt) }))))) : h('p', { textContent: 'Chưa có mô hình tham số nào.' }),
  ] : []));
}

/** Cột toàn số: tiêu đề cũng canh phải như số bên dưới. */
const NUMBERS = new Set(['Trị', 'Số lượng', 'Lỗ xuyên', 'Thể tích một cái, mm³', 'X', 'Y', 'Z']);
const grid = (id, heads, rows) => h('div', { className: 'wide' }, h('table', { id }, h('thead', {}, h('tr', {}, ...heads.map((t) => h('th', { className: NUMBERS.has(t) ? 'num' : '', textContent: t })))), h('tbody', {}, ...rows)));
const unknown = 'CAD3D không cho biết';

const range = (x) => (x.min === null && x.max === null ? '' : `${x.min === null ? '' : `từ ${number(x.min)}`}${x.max === null ? '' : ` đến ${number(x.max)}`}`.trim());
const withUnit = (v, unit) => (v === null ? unknown : `${mm(v)}${unit === '°' ? '°' : unit && ` ${unit}`}`);

const GIVER = { page: { user: 'bạn gõ và áp dụng trên trang CAD3D' }, told: { user: 'AI khai là do người dùng đưa', agent: 'AI khai là tự chọn' }, usual: { default: 'không ai cho, CAD3D lấy trị thường dùng' } };
/** CAD3D chỉ tự chứng kiến số gõ trên trang của nó. Lời một chương trình khai thì nói rõ là lời khai. */
const giver = (by) => (by ? h('small', { className: 'hint', data: { giver: by.by, evidence: by.kind } }, ` ${GIVER[by.kind]?.[by.by] ?? 'chưa rõ ai cho'}${by.words ? `: “${by.words}”` : ''}`) : null);

function parameters({ parameters: list, locks, knowsGivers }) {
  return [
    h('h2', { textContent: 'Tham số' }),
    list.length ? grid('pm-parameter-list', ['Tham số', 'Trị', 'Công thức', 'Giới hạn', 'Nguồn'], list.map((x) => h('tr', { data: { parameter: x.id, origin: x.origin } },
      h('td', {}, x.name, x.name !== x.id && h('small', {}, ' ', h('code', { textContent: x.id }))), h('td', { className: 'num', textContent: withUnit(x.value, x.unit) }),
      h('td', {}, x.formula ? h('code', { textContent: x.formula }) : ''), h('td', { textContent: range(x) }), h('td', { className: ORIGIN[x.origin][0] }, ORIGIN[x.origin][1], knowsGivers && (giver(x.by) ?? h('small', { className: 'hint', data: { giver: 'unknown' }, textContent: ' chưa rõ ai cho' })))))) : h('p', { textContent: 'Mô hình không khai tham số nào.' }),
    locks.length > 0 && h('p', { id: 'pm-locks', textContent: `Bạn đang khóa: ${locks.join(', ')}. AI không tự đổi được các chỗ này.` }),
    h('p', { className: 'hint', textContent: knowsGivers ? 'Chỉ có chứng cứ mới ghi được ai cho một số; lời AI khai được chép lại nguyên văn, CAD3D chưa kiểm. Đọc từng số trước khi duyệt. Muốn sửa thì bảo AI, hoặc sửa trên trang CAD3D.' : 'CAD3D không ghi ai đã cho từng số. Xem mục “Ai đã làm gì” ở cuối trang, và đọc từng số trước khi duyệt. Muốn sửa thì bảo AI, hoặc sửa trên trang CAD3D.' }),
  ];
}

const WHO = { user: ['', 'người dùng'], agent: ['', 'AI tự chọn'], derived: ['', 'suy ra'], default: ['', 'thường dùng'], unknown: ['bad', 'chưa rõ'] };
const DRAWN = { draw: 'vẽ', travel: 'chuyển', lift: 'nhấc', lower: 'hạ', dwell: 'dừng' };
const LEVEL = { 'levels.drawing': 'Cao khi vẽ', 'levels.clear': 'Cao ít nhất khi chuyển', law: 'Luật chuyển động', turn: 'Chiều quay', 'tolerance.xyMax': 'XY lệch nhiều nhất', 'tolerance.xyRms': 'XY RMS', 'tolerance.zMax': 'Z lệch lịch', 'tolerance.zDrawing': 'Z khi vẽ', 'tolerance.xyLifting': 'XY khi nhấc hạ', 'tolerance.closing': 'Khép vòng' };
const spot = (p) => p.slice('target.'.length);
const FIELD = { kind: 'loại', to: 'góc', angle: 'góc', xy: 'XY', z: 'độ cao' };
/** Tên cho người đọc: "đoạn net_1, XY". Bảng vẫn giữ mã trong data-place. */
const called = (p) => { const [a, ...rest] = spot(p).split('.'); const f = FIELD[rest.at(-1)]; return LEVEL[spot(p)] ?? (a === 'start' ? `điểm đầu, ${f}` : a === 'segments' ? `đoạn ${rest.slice(0, -1).join('.')}, ${f}` : spot(p)); };
/** Một trị và ai cho nó. Ai cho là lời khai có kèm chứng cứ, không phải điều đã xác minh. */
const placed = (c, say) => h('td', { data: { place: spot(c.place), by: c.by, evidence: c.kind ?? '' } }, say, ' ', h('small', { className: WHO[c.by][0] || 'hint', textContent: c.by === 'user' ? (c.kind === 'page' ? 'gõ trên trang' : 'AI khai: người dùng') : WHO[c.by][1] }));
const at2 = (c) => placed(c, `(${c.value.map(mm).join('; ')})`);

/** Đường mục tiêu trước khi duyệt: điểm, độ cao, góc và loại của từng đoạn, mỗi thứ kèm ai cho. */
function goal(wanted) {
  const { sources: s, tool, frame } = wanted;
  const head = [h('h2', { textContent: 'Đường mục tiêu và ai cho từng đoạn' }), h('p', { textContent: `Đường của ${tool} trong trục tọa độ của ${frame}. Đọc từng dòng trước khi duyệt: AI được phép tự thêm đoạn nhấc, hạ và quay về, nhưng phải khai.` }), outside(wanted, 'pm-outside')];
  if (s.detail !== 'places') return [...head, h('p', { id: 'pm-target-whole', className: s.detail === 'broken' ? 'bad' : 'notice', data: { detail: s.detail }, textContent: s.detail === 'broken' ? 'CAD3D trả nguồn của các đoạn không khớp đường mục tiêu, nên trang không hiện nguồn nào.'
    : `Mô hình này lưu từ bản cũ: ${s.whole ? `chỉ có một lời cho cả đường (${s.whole.by === 'user' ? 'AI khai là do người dùng đưa' : 'AI khai là tự chọn'})` : 'không ghi nguồn của đường'}, không có chi tiết từng đoạn. Không biết điểm, góc hay đoạn nào do ai cho.` })];
  const cells = s.rows.flatMap((r) => [r.angle, r.kind, r.to, r.xy, r.z].filter(Boolean)).concat(s.rest);
  const said = new Map();
  for (const c of cells) if (c.words) { const k = JSON.stringify([c.by, c.words, c.from]); said.set(k, [...(said.get(k) ?? []), called(c.place)]); }
  return [...head,
    s.unknown.length > 0 && h('p', { id: 'pm-target-unknown', className: 'notice', textContent: `Chưa rõ ai cho ${s.unknown.length} chỗ: ${s.unknown.slice(0, 12).map(called).join('; ')}${s.unknown.length > 12 ? '; …' : ''}.` }),
    grid('pm-target-segments', ['Đoạn', 'Loại', 'Tới góc', 'Tới điểm X; Y, mm', 'Tới độ cao, mm'], s.rows.map((r) => (r.id === null
      ? h('tr', { data: { segment: '' } }, h('td', { textContent: 'Điểm đầu' }), h('td', {}), placed(r.angle, `${mm(r.angle.value)}°`), at2(r.xy), placed(r.z, mm(r.z.value)))
      : h('tr', { data: { segment: r.id } }, h('td', {}, h('code', { textContent: r.id })), placed(r.kind, DRAWN[r.kind.value] ?? r.kind.value), placed(r.to, `${mm(r.to.value)}°`), at2(r.xy), placed(r.z, mm(r.z.value)))))),
    h('details', {}, h('summary', { textContent: 'Mức cao, giới hạn và luật chuyển động' }), grid('pm-target-rest', ['Tên', 'Trị'], s.rest.map((c) => h('tr', {}, h('td', { textContent: LEVEL[spot(c.place)] ?? spot(c.place) }), placed(c, typeof c.value === 'number' ? mm(c.value) : c.value))))),
    said.size > 0 && h('details', { open: true }, h('summary', { textContent: 'Lời kèm theo, chép nguyên văn' }), h('ul', { id: 'pm-target-words', className: 'log' }, ...[...said].map(([k, places]) => { const [by, words, from] = JSON.parse(k); return h('li', {}, h('b', { textContent: `${by === 'user' ? 'AI khai là người dùng cho' : WHO[by][1]}: ` }), `“${words}”${from ? `, theo ${from.map((x) => (x.startsWith('target.') ? called(x) : x)).join('; ')}` : ''}. `, h('small', { className: 'hint', textContent: places.join('; ') })); }))),
    h('p', { className: 'hint', textContent: 'Đây là lời khai, chưa ai xác minh danh tính. Chỉ “gõ trên trang” là CAD3D tự thấy.' }),
  ];
}

function partsOf({ definitions, occurrences, notChecked, contacts }) {
  return [
    h('h2', { textContent: 'Chi tiết và lần đặt' }),
    h('p', { id: 'pm-count', textContent: `${definitions.length} chi tiết gốc, ${occurrences.length} lần đặt trong cụm.${contacts.touching ? ` ${contacts.touching} cặp chạm mặt nhau.` : ''}${contacts.overlapping ? ` ${contacts.overlapping} cặp LẤN vào nhau.` : ''}` }),
    grid('pm-bom', ['Chi tiết', 'Số lượng', 'Lỗ xuyên', 'Thể tích một cái, mm³'], definitions.map((d) => h('tr', { data: { definition: d.id } }, h('td', {}, d.name, !d.built && h('b', { className: 'bad', textContent: ' chưa dựng được' })), ...[d.count, d.holes, d.volume].map((v) => h('td', { className: 'num', textContent: v === null ? unknown : number(v) }))))),
    h('details', {}, h('summary', { textContent: 'Vị trí từng lần đặt' }),
      grid('pm-occurrences', ['Lần đặt', 'Chi tiết', 'X', 'Y', 'Z', 'Xoay'], occurrences.map((x) => h('tr', { data: { occurrence: x.id } }, h('td', { textContent: x.id }), h('td', { textContent: x.of ?? unknown }),
        ...(x.placement ? [...x.placement.at.map((v) => h('td', { className: 'num', textContent: mm(v) })), h('td', { textContent: x.placement.turned ? 'có' : 'không' })] : [h('td', { colSpan: 4, textContent: unknown })])))),
      h('p', { className: 'hint', textContent: 'Gốc tọa độ của chi tiết trong cụm, mm, Z hướng lên.' })),
    notChecked.length > 0 && h('details', {}, h('summary', { textContent: 'CAD3D nói rõ là chưa kiểm' }), h('ul', { id: 'pm-not-checked' }, ...notChecked.map((t) => h('li', { textContent: t })))),
  ];
}

const HOLE = { through_hole: 'lỗ thông', blind_hole: 'lỗ có đáy', slot: 'rãnh' };
const MET = { met: ['good', 'đạt'], failed: ['bad', 'CHƯA đạt'], unproven: ['bad', 'chưa chứng minh được'], unknown: ['bad', 'CAD3D không cho biết'] };
/** Yêu cầu do mô hình tự khai. Không khai gì thì không có gì để đạt hay hỏng. */
function required({ requirements: all }) {
  const want = ({ want: w, kind, group }) => (group === 'walls' ? `thành dày ít nhất ${mm(w.least)} mm`
    : [w.count === null ? HOLE[kind] ?? 'lỗ' : `${w.count} ${HOLE[kind] ?? 'lỗ'}`, w.diameter !== null && (kind === 'slot' ? `rộng ${mm(w.diameter)} mm` : `Ø${mm(w.diameter)}`), w.length !== null && `dài ${mm(w.length)} mm`, w.edge !== null && `cách mặt khác ít nhất ${mm(w.edge)} mm`].filter(Boolean).join(', '));
  return [
    h('h2', { textContent: 'Yêu cầu của mô hình' }),
    grid('pm-requirement-list', ['Yêu cầu', 'Chi tiết', 'Cần', 'Thấy trên khối', 'Kết quả'], all.map((r) => h('tr', { data: { requirement: r.id, state: r.state, required: String(r.required) } }, h('td', { textContent: r.name }), h('td', {}, h('code', { textContent: r.part ?? '?' })), h('td', { textContent: want(r) }),
      h('td', { textContent: r.group === 'walls' ? '' : r.found === null ? unknown : `${r.found} đạt yêu cầu` }), h('td', { className: MET[r.state][0] }, MET[r.state][1], !r.required && ' (không bắt buộc)', r.why && h('div', { className: 'hint', textContent: r.why }))))),
    h('p', { className: 'hint', textContent: 'So kích thước danh nghĩa của khối đã dựng, đếm lỗ thật chứ không đếm dao cắt. Không phải dung sai gia công hay độ bền.' }),
  ];
}

const same = (a, b) => (a === b ? null : `${a ?? '?'} thành ${b ?? '?'}`);
const PLACE = { added: 'thêm mới', removed: 'bỏ đi', moved: 'dời chỗ', turned: 'xoay tại chỗ', otherPart: 'đổi sang chi tiết khác', unknown: 'đổi, chưa rõ thế nào' };
function differs({ values, parts, same: kept, places, solids, places3d, moreMoved }) {
  const about = (p) => {
    if (!p.before) return 'thêm mới';
    if (!p.after) return 'bỏ đi';
    return [['số lượng', 'count'], ['lỗ xuyên', 'holes'], ['thể tích', 'volume']].map(([say, k]) => [say, same(p.before[k] === null ? null : number(p.before[k]), p.after[k] === null ? null : number(p.after[k]))]).filter(([, t]) => t).map(([say, t]) => `${say} ${t}`).join(', ') || 'đổi hình, số đo như cũ';
  };
  return h('ul', { id: 'pm-compared', className: 'log' },
    h('li', { textContent: places === null ? 'CAD3D không cho biết đổi bao nhiêu chỗ.' : `${places} chỗ trong mô hình đổi.` }),
    ...values.map((v) => h('li', { data: { value: v.id } }, h('code', { textContent: v.id }), ` ${withUnit(v.before, v.unit)} thành ${withUnit(v.after, v.unit)}`)),
    ...parts.map((p) => h('li', { data: { part: p.id } }, 'Chi tiết ', h('code', { textContent: p.id }), `: ${about(p)}`)),
    ...places3d.map((x) => h('li', { data: { place: x.id, change: x.change } }, 'Chỗ đặt ', h('code', { textContent: x.id }), ` ${PLACE[x.change]}${x.moved ? ` ${mm(x.moved)} mm` : ''}${x.turned ? `, xoay ${number(x.turned)}°` : ''}`)),
    moreMoved > 0 && h('li', { textContent: `Còn ${moreMoved} chỗ đặt nữa.` }),
    kept.length > 0 && h('li', { textContent: `Không đổi: ${kept.join(', ')}.` }),
    same(...solids) && h('li', { textContent: `Số lần đặt trong cụm ${same(...solids)}.` }));
}

/** Mốc của mô hình có chuyển động: đã duyệt và đã chứng minh cả hành trình là hai chuyện, nên hai ô. */
function way(r) {
  const { state: found, why } = wayVerdict(r.seen, Boolean(shop().motion?.canSweep));
  return h('td', { className: WAY[found][0], data: { way: found }, textContent: `hành trình: ${WAY[found][1]}${why.length ? ` (${why.join('; ')})` : ''}` });
}

function revisions(p) {
  const open = shop().parametric?.ok;
  const approved = open && p.approval.status === 'approved';
  const saved = p.revisions.find((r) => r.contentHash === p.contentHash);
  const name = h('input', { id: 'pm-revision-name', maxLength: 80, value: p.revisions.length ? '' : 'Bản đầu', placeholder: 'Tên mốc', ariaLabel: 'Tên mốc' });
  return [
    h('h2', { textContent: 'Mốc và hồ sơ' }),
    h('p', { className: 'hint', textContent: 'Mốc đã lưu không đổi được nữa. Đổi tham số, công thức, số lần đặt hay vị trí thì bản nháp phải duyệt lại. “Đạt” chỉ nói hình học danh nghĩa, không phải duyệt gia công.' }),
    p.revisions.length > 0 && h('div', { className: 'wide' }, h('table', { id: 'pm-revision-list' }, h('tbody', {}, ...p.revisions.map((r) => {
      const made = p.exports.findLast((e) => e.revision === r.id);
      const signed = open && r.approval.status === 'approved';
      return h('tr', { data: { revision: r.id, approval: r.approval.status } }, h('td', {}, h('b', { textContent: r.id }), ` ${r.name}`), h('td', { textContent: when(r.createdAt) }), h('td', {}, h('code', { textContent: short(r.contentHash), title: r.contentHash })),
        h('td', { className: signed ? 'good' : 'bad', textContent: signed ? 'đã duyệt' : 'không có bằng chứng duyệt' }),
        p.motion && way(r),
        h('td', {}, h('div', { className: 'row' },
          signed && !made && h('button', { type: 'button', textContent: 'Xuất hồ sơ', data: { export: r.id }, onclick: () => send('/api/export', { project: p.id, revision: r.id }) }),
          made && signed && link(`/ho-so/${p.id}/${r.id}`, `Tải ${made.fileName}`),
          made && h('code', { textContent: `SHA-256 ${short(made.packageSha256)}`, title: made.packageSha256 }),
          made && h('span', { className: made.check?.verdict[0] ?? '', textContent: made.check?.verdict[1] ?? 'chưa kiểm' }))));
    })))),
    p.revisions.length > 1 && h('div', { className: 'stack' }, h('div', { className: 'row' }, h('button', { type: 'button', id: 'pm-compare', textContent: `So ${p.revisions.at(-2).id} với ${p.revisions.at(-1).id}`, onclick: async () => { const [from, to] = p.revisions.slice(-2).map((r) => r.id); const said = await send('/api/compare', { project: p.id, from, to }); if (said) { compared = { of: p.id, from, to, ...said.model }; one(p.id); } } })),
      compared?.of === p.id && compared.to === p.revisions.at(-1).id && differs(compared)),
    saved ? h('p', { textContent: `Bản đang mở trùng mốc ${saved.id}.` })
      : h('div', { className: 'row' }, name, h('button', { type: 'button', id: 'pm-save', className: 'primary', textContent: `Lưu mốc R${p.revisions.length + 1}`, disabled: !approved || p.parametric.status !== 'ready', onclick: () => send('/api/revision', { project: p.id, contentHash: p.contentHash, name: name.value }) }), !approved && h('span', { className: 'hint', textContent: !open ? 'Cần cập nhật CAD3D.' : p.parametric.status === 'ready' ? 'Duyệt trên trang CAD3D trước.' : 'Mô hình còn lỗi.' })),
  ];
}

function one(id) {
  const p = shop().projects.find((x) => x.id === id && x.parametric);
  for (const part of ['pm-model', 'pm-parameters', 'pm-parts', 'pm-revisions', 'pm-changes']) $(part).hidden = !p;
  $('pm-requirements').hidden = !p?.parametric.requirements.length;
  if (!p) $('pm-target').hidden = true;
  paint($('pm-head'), p ? [p, shop().folder] : shop().readAt, () => {
    if (!p) return [h('p', {}, shop().readAt ? 'Không có mô hình này trong kho. ' : 'Đang đọc kho. ', h('a', { href: '#/tham-so', textContent: 'Xem danh sách' }), '.')];
    const [tone, say] = p.parametric.status === 'ready' || p.approval.status === 'approved' ? SIGNED[p.approval.status](p.approval) : ['notice', 'Chưa duyệt được: mô hình còn lỗi, xem dưới hình. Sửa xong mới duyệt trên trang CAD3D.'];
    return h('section', { className: 'card' }, h('div', { className: 'row' }, h('h2', { textContent: p.name }), cadLink(p), p.motion && link(`#/chuyen-dong/${p.id}`, 'Chuyển động', { id: 'pm-motion' }), h('button', { type: 'button', textContent: 'Đọc lại', onclick: () => send('/api/refresh') })),
      h('p', { className: tone, id: 'pm-approval', data: { approval: p.approval.status, why: p.approval.why ?? '' }, textContent: say }),
      shop().parametric.ok && p.parametric.status === 'ready' && p.approval.status !== 'approved' && h('div', { className: 'row' }, link(p.approval.page ?? p.page, 'Mở trang duyệt trong CAD3D', { id: 'pm-review', target: `cad-${p.id}`, rel: 'opener', className: 'button primary' }), h('span', { className: 'hint', textContent: 'Duyệt xong, trang này tự cập nhật.' })),
      p.wanted?.ok && beforeApproval(p.wanted),
      h('dl', { className: 'facts' }, ...[['ID', p.id], ['Phiên bản', String(p.version)], ['Mã nội dung', p.contentHash], ['Kho', shop().folder]].flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', { data: { fact: k } }, h('code', { textContent: v }))])));
  });
  if (!p) return;
  const m = p.parametric;
  paint($('pm-model'), [p.contentHash, m.problems, m.status, m.volume, m.size], () => [
    h('h2', { textContent: 'Mô hình' }),
    h('img', { className: 'sheet', id: 'pm-picture', src: `/hinh/${p.id}/${p.contentHash}`, alt: `Hình ${p.name} do CAD3D dựng` }),
    h('p', { id: 'pm-status', data: { status: m.status }, className: STATUS[m.status][0], textContent: STATUS[m.status][1] }),
    m.problems.length > 0 && h('ul', { id: 'pm-problems', className: 'log' }, ...m.problems.map((x) => h('li', { className: SEVERITY[x.severity][0], data: { code: x.code, severity: x.severity } }, h('b', { textContent: `${SEVERITY[x.severity][1]}: ` }), x.reason, x.remedy && ` ${x.remedy}`, x.path && h('div', {}, h('code', { textContent: x.path }))))),
    m.size && h('p', { className: 'hint', id: 'pm-size', textContent: `Hộp bao ${m.size.map(mm).join(' × ')} mm. Thể tích danh nghĩa ${m.volume === null ? unknown : `${number(m.volume)} mm³`}.` }),
  ]);
  paint($('pm-parameters'), [m.parameters, m.locks, m.knowsGivers], () => parameters(m));
  $('pm-target').hidden = !p.wanted?.ok;
  if (p.wanted?.ok) paint($('pm-target'), p.wanted, () => goal(p.wanted));
  if (m.requirements.length) paint($('pm-requirements'), m.requirements, () => required(m));
  paint($('pm-parts'), [m.definitions, m.occurrences, m.contacts, m.notChecked], () => partsOf(m));
  paint($('pm-revisions'), [p, shop().parametric, compared], () => revisions(p));
  paint($('pm-changes'), p.changes, () => [h('h2', { textContent: 'Ai đã làm gì' }), h('ul', { className: 'log' }, ...p.changes.map((c) => h('li', {}, h('time', { textContent: when(c.at) }), ` ${c.what} `, h('code', { textContent: c.by }))))]);
}

export function show(now, view, id) {
  state = now;
  if (view === 'parametrics') start();
  if (view === 'parametric') one(id);
}
