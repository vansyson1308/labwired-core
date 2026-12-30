// SPDX-License-Identifier: MIT
// Bản vẽ, dự án, duyệt số, mốc và hồ sơ. Mọi số ở đây đọc từ kho; hình là ảnh kernel dựng.
import { $, copyable, h, number, paint, send, short, when } from './dom.js';
import { packages } from './evidence.js';

const NAMES = { plate: 'Tấm', lightdock: 'Vỏ đèn', digit: 'Chữ số' };
const kindOf = (p) => (p.parametric ? 'Tham số' : NAMES[p.kind] ?? p.kind);
export const homeOf = (p) => `#/${p.parametric ? 'tham-so' : 'du-an'}/${p.id}`;
export const link = (href, text, extra = {}) => h('a', { href, className: 'button', textContent: text, ...extra });
const go = (hash) => { location.hash = hash; };
const figure = (spec, path) => path.split('.').reduce((v, k) => v?.[k], spec);
let state;
const shop = () => state.workshop;
let compared = null;

/** Trang CAD3D của một dự án mở lại đúng thẻ của dự án đó, không đẻ thêm thẻ. */
export const cadLink = (p, text = 'Mở trong CAD3D') => link(p.page, text, { target: `cad-${p.id}`, rel: 'opener', className: 'button cad' });

function row(p) {
  if (p.problem) return h('tr', {}, h('td', { textContent: p.name || p.id }), h('td', { colSpan: 5, className: 'bad', textContent: `Không mở được: ${p.problem}` }));
  const last = p.revisions.at(-1);
  return h('tr', { data: { project: p.id } },
    h('td', {}, h('a', { href: homeOf(p), textContent: p.name }), p.sample && h('small', { textContent: ' dự án mẫu của Plate Studio' })),
    h('td', { textContent: kindOf(p) }),
    h('td', {}, h('code', { textContent: p.id })),
    h('td', { textContent: last ? `${last.id} “${last.name}”${last.contentHash === p.contentHash ? '' : ', đang sửa tiếp'}` : 'chưa có mốc' }),
    h('td', {}, h('code', { textContent: short(p.contentHash), title: p.contentHash })),
    h('td', { textContent: when(p.savedAt) }));
}
const table = (projects) => h('div', { className: 'wide' }, h('table', {}, h('thead', {}, h('tr', {}, ...['Tên', 'Loại', 'ID', 'Mốc mới nhất', 'Mã nội dung', 'Lưu lúc'].map((t) => h('th', { textContent: t })))), h('tbody', {}, ...projects.map(row))));

function lists() {
  const mine = shop().projects.filter((p) => !p.sample);
  const samples = shop().projects.filter((p) => p.sample);
  $('home-projects').textContent = `${mine.length} dự án trên máy này`;
  paint($('recent'), mine.slice(0, 5), () => (mine.length ? [h('h2', { textContent: 'Gần đây' }), table(mine.slice(0, 5))] : []));
  paint($('project-list'), shop().projects, () => [
    h('div', { className: 'row' }, h('h2', { textContent: 'Dự án của bạn' }), h('button', { type: 'button', textContent: 'Đọc lại kho', onclick: () => send('/api/refresh') })),
    mine.length ? table(mine) : h('p', {}, 'Chưa có dự án nào. ', h('a', { href: '#/ban-ve', textContent: 'Bắt đầu từ một bản vẽ' }), '.'),
    ...(samples.length ? [h('details', {}, h('summary', { textContent: 'Dự án mẫu' }), h('p', { className: 'hint', textContent: 'Plate Studio tự tạo khi kho còn trống. Không phải thiết kế của bạn.' }), table(samples))] : []),
  ]);
  paint($('drawings'), shop().drawings, () => (shop().drawings.length ? [h('h2', { textContent: 'Bản vẽ đã đưa vào' }), h('div', { className: 'thumbs' }, ...shop().drawings.map((d) => h('a', { href: d.project ? `#/du-an/${d.project}` : `#/ban-ve/${d.id}`, data: { drawing: d.id } },
    h('img', { src: `/ban-ve/${d.id}`, alt: d.file, loading: 'lazy' }), h('b', { textContent: d.file }), h('span', { textContent: d.project ? `Dự án ${d.project}` : 'Chưa có dự án' }))))] : []));
  const { old, busy } = state.connect;
  paint($('old'), [old, busy, shop().contract?.imports], () => [
    h('h2', { textContent: 'Dữ liệu cũ' }),
    h('p', { textContent: 'Tìm dự án ở Plate Studio cài riêng và ở các phiên của bản trước. Kho cũ không bị sửa hay xóa: nhập là chép một bản sao sang kho này, giữ mốc, có ID mới.' }),
    h('button', { type: 'button', id: 'find-old', textContent: 'Tìm kho cũ', onclick: () => send('/api/old') }),
    old && !old.length && h('p', { textContent: 'Không thấy dự án nào ngoài dự án mẫu.' }),
    ...(old ?? []).map((s) => h('div', { className: 'old', data: { store: s.id } },
      h('h3', { textContent: s.label }), h('code', { textContent: s.folder }),
      h('ul', {}, ...s.items.map((p) => h('li', { data: { kind: p.kind } }, `${NAMES[p.kind]} “${p.name}”, ${p.revisions} mốc, ${p.id} `,
        p.imported ? h('a', { href: `#/du-an/${p.imported}`, textContent: `đã nhập thành ${p.imported}` })
          : p.kind !== 'plate' && !shop().contract?.imports.includes(p.kind) ? h('small', { textContent: 'CAD3D đi kèm chưa nhập được loại này' })
          : h('button', { type: 'button', textContent: 'Nhập bản sao', disabled: busy.includes('import'), onclick: async () => {
            if (!confirm(`Chép “${p.name}” sang kho thiết kế?\n\nKho cũ ở ${s.folder} giữ nguyên. Từ lúc đó hai bản tách rời nhau.`)) return;
            const made = await send('/api/import', { store: s.id, project: p.id });
            if (made) go(`#/du-an/${made.project}`);
          } })))),
      h('button', { type: 'button', textContent: 'Mở kho cũ tại chỗ', onclick: async () => {
        if (!confirm(`Mở ${s.folder} bằng Plate Studio của gói này?\n\nThay đổi bạn làm ở đó được ghi vào kho cũ, không sang kho mới.`)) return;
        const opened = await send('/api/open-old', { store: s.id });
        if (opened) open(opened.url, `cad-kho-${s.id}`);
      } }))),
  ]);
}

// ------------------------------------------------- một bản vẽ chưa có dự án

/**
 * Lời nhờ cho AI, chép được và sửa được; ứng dụng không tự gửi. Đoạn đầu mỗi lời nhờ là
 * nguyên văn dùng chung cho mọi client; đoạn sau chỉ nói tên ảnh, tên dự án và kho.
 */
const SHARED = {
  design: 'Hãy dùng hai MCP của Hardware Studio AI, chỉ đọc ảnh tôi cung cấp và làm việc trong kho thử đang chọn. Đọc kích thước, ghi rõ số nào chưa chắc hay chưa được cho. Không tự đoán. Tạo dự án tấm mới khi đủ dữ liệu, hiển thị bản nháp và kết quả kiểm hình học. Đợi tôi duyệt trên app. Sau khi app xác nhận đã duyệt, lưu R1, xuất hồ sơ, kiểm lại rồi trả ID dự án, mã băm và đường dẫn hồ sơ. Nếu bị chặn, báo đúng lý do.',
  go: (id, last, next) => `Dùng MCP mở dự án ${id} và kiểm tra ${last}. Chỉ tăng chiều dày 2 mm. So sánh, hiển thị bản nháp và chờ tôi duyệt lại trên app. Khi đã được duyệt, lưu và xuất ${next}. Xác minh hồ sơ, đối chiếu các lỗ và chứng minh ${last} còn nguyên.`,
};
const place = () => `Hai MCP là hardware-studio-cad và hardware-studio-lab. Gọi cad_capabilities trước: workspace.id phải là ${shop().storeId}${shop().run ? ` và workbench.run phải là ${shop().run}` : ''}. Nếu khác, dừng lại và báo tôi.`;
const asks = {
  design: (d, name) => `${SHARED.design}

Ảnh: ${d.file}, ${state.connect.way === 'desktop' ? 'đính kèm trong tin nhắn này' : 'trong thư mục này'}. Tên dự án: ${name}
${place()}`,
  go: (p) => { const n = p.revisions.length; return `${SHARED.go(p.id, n ? `R${n}` : 'bản nháp', `R${n + 1}`)}

${place()}`; },
};
const quoted = (text) => (state.connect.windows ? `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'` : `'${text.replaceAll("'", "'\\''")}'`);

export const CLIENTS = { claude: ['Claude Code', 'Anthropic'], desktop: ['Claude Desktop', 'Anthropic'], codex: ['Codex', 'OpenAI'] };
const agreed = new Set(); // client mà người dùng đã đồng ý gửi, trong lần mở trang này
/** Nói rõ cái gì đi đâu, và chỉ đưa lệnh ra khi người dùng đồng ý. */
export function consent(client, what, make) {
  const [name, house] = CLIENTS[client];
  const inside = h('div', { className: 'stack', hidden: !agreed.has(client) }, ...make());
  return [
    h('p', { className: 'notice', textContent: `${name} là dịch vụ ngoài. Khi bạn chạy các lệnh này, ${what} được gửi tới ${house} theo tài khoản của bạn, có thể tính vào hạn mức. Ứng dụng không tự gửi gì.` }),
    h('label', { className: 'row' }, h('input', { type: 'checkbox', data: { agree: client }, checked: agreed.has(client), onchange: (e) => { agreed[e.target.checked ? 'add' : 'delete'](client); inside.hidden = !e.target.checked; } }), `Tôi đồng ý gửi cho ${house}`),
    inside,
  ];
}

function drawing(id) {
  const d = shop().drawings.find((x) => x.id === id);
  if (d?.project) { location.replace(`#/du-an/${d.project}`); return; }
  $('ways').hidden = !d;
  paint($('drawing-head'), [d, shop().projects.map((p) => [p.id, p.name])], () => {
    if (!d) return [h('p', {}, 'Không có bản vẽ này. ', h('a', { href: '#/ban-ve', textContent: 'Chọn ảnh khác' }), '.')];
    const mine = shop().projects.filter((p) => p.kind === 'plate' && !p.sample && !p.problem && !shop().drawings.some((x) => x.project === p.id));
    const pick = h('select', { id: 'pick', ariaLabel: 'Dự án có sẵn' }, ...mine.map((p) => h('option', { value: p.id, textContent: `${p.name} (${p.id})` })));
    return h('section', { className: 'card pair' },
      h('a', { href: `/ban-ve/${d.id}`, target: '_blank', rel: 'noopener' }, h('img', { className: 'sheet', src: `/ban-ve/${d.id}`, alt: `Ảnh gốc ${d.file}` })),
      h('div', { className: 'stack' },
        h('h2', { textContent: d.file }),
        h('p', { textContent: `Ảnh gốc, ${d.width} × ${d.height} điểm ảnh. Ứng dụng chưa đọc số nào trong ảnh.` }),
        h('p', { id: 'waiting', className: 'say', textContent: 'Chưa có dự án. Khi dự án xuất hiện, trang tự chuyển sang bảng số.' }),
        copyable('Đường dẫn ảnh', d.path),
        h('p', { className: 'hint' }, 'SHA-256 ', h('code', { textContent: d.sha256 })),
        mine.length > 0 && h('div', { className: 'row' }, h('label', { htmlFor: 'pick', textContent: 'Dự án đã có sẵn trong kho?' }), pick, h('button', { type: 'button', id: 'link', textContent: 'Gắn với bản vẽ này', onclick: () => send('/api/link', { drawing: d.id, project: pick.value }) }))));
  });
  if (!d) return;
  const { way, windows, clients } = state.connect;
  $('way-ai').hidden = way === 'tay';
  if ($('way-hand').dataset.way !== `${d.id} ${way}`) { $('way-hand').dataset.way = `${d.id} ${way}`; $('way-hand').open = way === 'tay' || !way; }
  paint($('way-ai'), [d, shop().folder, way, clients[way]?.installed], () => {
    if (!CLIENTS[way]) return [h('h2', { textContent: 'Nhờ AI đọc bản vẽ' }), h('p', {}, h('a', { href: '#/', textContent: 'Chọn Claude Code, Claude Desktop hoặc Codex' }), ' ở màn Bắt đầu, hoặc tự nhập số ở cột bên.')];
    const [name] = CLIENTS[way];
    return [
      h('h2', { textContent: `Nhờ ${name} đọc bản vẽ` }),
      clients[way]?.installed === false && h('p', { className: 'bad', textContent: `Lần kiểm gần nhất không chạy được ${name} trên máy này. Bạn vẫn tự nhập số được.` }),
      h('p', {}, 'Lần đầu dùng: ', h('a', { href: '#/ket-noi', textContent: `kết nối ${name}` }), ' trước.'),
      ...consent(way, 'ảnh bản vẽ và câu hỏi', () => [
        way === 'desktop' ? copyable('1. Trong Claude Desktop, tạo cuộc trò chuyện mới rồi đính kèm ảnh này', d.path) : copyable('1. Vào thư mục chỉ có ảnh này', `${windows ? 'Set-Location' : 'cd'} ${quoted(d.folder)}`),
        way !== 'desktop' && (way === 'claude' ? copyable('2. Mở Claude Code', 'claude') : copyable('2. Mở Codex, kèm ảnh', `codex -i ${quoted(d.file)}`)),
        copyable(way === 'desktop' ? '2. Dán lời nhờ vào cùng tin nhắn' : '3. Dán lời nhờ', asks.design(d, `${d.file.replace(/\.png$/i, '')} ${d.id}`)),
        h('p', { className: 'hint', textContent: `Mã ${d.id} trong tên dự án giúp trang này nhận ra dự án. Sau đó đổi tên thoải mái, liên kết giữ theo ID.` }),
      ]),
    ];
  });
  const name = `${d.file.replace(/\.png$/i, '')} ${d.id}`;
  if ($('manual').dataset.of !== d.id) {
    $('manual').dataset.of = d.id;
    $('manual').reset();
    $('manual').elements.name.value = name;
  }
}

function manualForm() {
  $('manual-figures').replaceChildren(...Object.entries(shop().figures).map(([path, label]) => h('label', {}, label, h('input', { name: path, inputMode: 'decimal' }))));
  $('manual').onsubmit = async (e) => {
    e.preventDefault();
    const read = (text) => (/^[+-]?\d+([.,]\d+)?$/.test(text.trim().replace('−', '-')) ? Number(text.trim().replace('−', '-').replace(',', '.')) : null);
    const set = Object.fromEntries(Object.keys(shop().figures).map((path) => [path, read(e.target.elements[path].value)]));
    const made = await send('/api/create', { name: e.target.elements.name.value, drawing: e.target.dataset.of, set });
    if (made) go(`#/du-an/${made.project}`);
  };
}

// ------------------------------------------------------------- một dự án

const ORIGIN = {
  provided: ['', 'được đưa vào khi tạo'], defaulted: ['bad', 'CAD3D tự điền, không ai cho số này'], edited: ['', 'đã sửa sau khi tạo'], unknown: ['bad', 'chưa rõ nguồn'],
};
export const APPROVAL = {
  approved: (a) => ['good', `Đã duyệt trên trang CAD3D${a.at ? ` lúc ${when(a.at)}` : ''}, đúng nội dung đang hiện.`],
  pending: () => ['notice', 'Chưa duyệt. Đối chiếu từng số với ảnh gốc, rồi duyệt trên trang CAD3D.'],
  stale: () => ['notice', 'Số hoặc ảnh gốc đã đổi sau lần duyệt trước. Phải duyệt lại trên trang CAD3D.'],
  legacy: () => ['notice', 'Mốc này có từ trước khi CAD3D ghi việc duyệt.'],
  unknown: () => ['notice', 'Chưa rõ đã duyệt hay chưa: CAD3D không có dữ liệu duyệt cho nội dung này.'],
};
/** Bản CAD3D thiếu khả năng thì nói thẳng cái gì thiếu, và phần nào vẫn dùng được. */
const outdated = () => shop().contract && !shop().contract.ok && h('p', { className: 'bad', id: 'outdated', textContent: `Cần cập nhật CAD3D. Bản đi kèm chưa có: ${shop().contract.say.join('; ')}. Bạn vẫn xem, đo và so được; lưu mốc, xuất và tải hồ sơ bị khóa.` });

function numbers(p, d) {
  const paths = Object.keys(shop().figures);
  const [tone, say] = APPROVAL[p.approval.status](p.approval);
  const doubtful = paths.filter((k) => ['defaulted', 'unknown'].includes(p.origins[k])).length;
  return [
    h('h2', { textContent: 'Số của bản nháp' }),
    outdated(),
    h('p', { className: tone, id: 'approval', data: { approval: p.approval.status }, textContent: say }),
    d && p.source?.kind === 'drawing' && p.source.sha256 !== d.sha256 && h('p', { className: 'bad', textContent: 'CAD3D đang giữ một bản vẽ khác ảnh gốc ở trên. Gắn lại đúng ảnh rồi duyệt.' }),
    p.sourceTrouble && h('p', { className: 'bad', textContent: `Chưa đưa được ảnh gốc sang CAD3D: ${p.sourceTrouble}` }),
    doubtful > 0 && shop().contract?.ok && h('p', { className: 'bad', textContent: `${doubtful} số do CAD3D tự điền hoặc chưa rõ nguồn. Xem cột Nguồn.` }),
    h('div', { className: 'pair' },
      h('table', { id: 'figures' }, h('thead', {}, h('tr', {}, ...['Số', 'Trị', 'Nguồn'].map((t) => h('th', { textContent: t })))), h('tbody', {}, ...paths.map((path) => h('tr', { data: { figure: path, origin: p.origins[path] } },
        h('td', { textContent: shop().figures[path] }), h('td', { className: 'num', textContent: `${number(figure(p.spec, path))} mm` }), h('td', { className: ORIGIN[p.origins[path]][0], textContent: ORIGIN[p.origins[path]][1] }))),
      ...(p.spec.b.rotation ? [h('tr', {}, h('td', { textContent: 'Cụm B xoay' }), h('td', { className: 'num', textContent: `${p.spec.b.rotation}°` }), h('td'))] : []))),
      h('div', { className: 'stack' },
        h('table', { id: 'holes' }, h('thead', {}, h('tr', {}, ...['Lỗ', 'X', 'Y', 'Ø'].map((t) => h('th', { textContent: t })))), h('tbody', {}, ...p.holes.map((o) => h('tr', { data: { hole: o.id } }, h('td', { textContent: o.id }), ...[o.x, o.y, o.d].map((v) => h('td', { className: 'num', textContent: number(v) })))))),
        h('p', { className: 'hint', textContent: `Gốc ở tâm tấm, X sang phải, Y lên trên, đơn vị mm. ${p.volume === null ? 'Chưa dựng được khối.' : `Thể tích danh nghĩa ${number(p.volume)} mm³.`}` }),
        h('p', { className: 'hint', textContent: `Ngưỡng kiểm không có trong bản vẽ: giữa hai lỗ ${number(p.spec.rules.minHoleGap)} mm, tới mép ${number(p.spec.rules.minEdgeGap)} mm. Nguồn: ${p.spec.rules.source}.` }))),
    h('p', { className: 'hint', textContent: '“Được đưa vào” chỉ nói có người hoặc AI đã gửi số đó, không nói số đó đọc đúng bản vẽ.' }),
    shop().contract?.ok && p.approval.status !== 'approved' && h('div', { className: 'row' }, link(p.approval.page ?? p.page, 'Mở trang duyệt trong CAD3D', { id: 'review', target: `cad-${p.id}`, rel: 'opener', className: 'button primary' }), h('span', { className: 'hint', textContent: 'Duyệt xong, trang này tự cập nhật.' })),
  ];
}

function revisions(p, d) {
  const open = shop().contract?.ok;
  const approved = open && p.approval.status === 'approved';
  const saved = p.revisions.find((r) => r.contentHash === p.contentHash);
  const name = h('input', { id: 'revision-name', maxLength: 80, value: p.revisions.length ? '' : 'Bản đầu', placeholder: 'Tên mốc', ariaLabel: 'Tên mốc' });
  const both = p.revisions.slice(-2);
  return [
    h('h2', { textContent: 'Mốc và hồ sơ' }),
    h('p', { className: 'hint', textContent: 'Mốc đã lưu không đổi được nữa. Hồ sơ gồm STEP, DXF, bảng lỗ, bản vẽ soát và mã kiểm; “đạt” chỉ nói hình học danh nghĩa, chưa phải duyệt gia công.' }),
    p.revisions.length > 0 && h('div', { className: 'wide' }, h('table', { id: 'revision-list' }, h('tbody', {}, ...p.revisions.map((r) => {
      const made = p.exports.findLast((e) => e.revision === r.id);
      const signed = open && r.approval.status === 'approved';
      return h('tr', { data: { revision: r.id, approval: r.approval.status } }, h('td', {}, h('b', { textContent: r.id }), ` ${r.name}`), h('td', { textContent: when(r.createdAt) }), h('td', {}, h('code', { textContent: short(r.contentHash), title: r.contentHash })),
        h('td', { className: r.passes ? 'good' : 'bad', textContent: r.passes ? 'đạt ngưỡng' : 'chưa đạt, không xuất được' }),
        h('td', { className: signed ? 'good' : 'bad', textContent: signed ? 'đã duyệt' : r.approval.status === 'stale' ? 'duyệt không còn hiệu lực' : 'không có bằng chứng duyệt' }),
        h('td', {}, h('div', { className: 'row' },
          open && !signed && r.approval.page && link(r.approval.page, `Duyệt ${r.id}`, { target: `cad-${p.id}`, rel: 'opener' }),
          r.passes && signed && !made && h('button', { type: 'button', textContent: 'Xuất hồ sơ', data: { export: r.id }, onclick: () => send('/api/export', { project: p.id, revision: r.id }) }),
          made && h('button', { type: 'button', textContent: 'Kiểm lại gói', data: { recheck: r.id }, onclick: () => send('/api/check', { project: p.id, revision: r.id }) }),
          made && signed && link(`/ho-so/${p.id}/${r.id}`, `Tải ${made.fileName}`),
          made && h('code', { textContent: `SHA-256 ${short(made.packageSha256)}`, title: made.packageSha256 }),
          made?.check && h('span', { className: made.check.geometryVerified ? 'good' : 'bad', data: { check: String(made.check.geometryVerified) }, title: made.check.say, textContent: made.check.geometryVerified ? 'plate-studio verify: đạt' : 'plate-studio verify: HỎNG' }))));
    })))),
    both.length === 2 && h('div', {}, h('button', { type: 'button', id: 'compare', textContent: `So ${both[0].id} với ${both[1].id}`, onclick: async () => { compared = { of: p.id, version: p.version, from: both[0].id, to: both[1].id, ...await send('/api/compare', { project: p.id, from: both[0].id, to: both[1].id }) }; project(p.id); } }),
      compared?.of === p.id && compared.version === p.version && compared.figures && h('p', { id: 'compared', textContent: `${compared.from} sang ${compared.to}: ${compared.figures.length ? compared.figures.map((f) => `${f.label} ${f.from} thành ${f.to}`).join('; ') : 'không số nào đổi'}. ${compared.moved.length ? `Lỗ dịch chỗ: ${compared.moved.join(', ')}.` : 'Không lỗ nào dịch chỗ.'}` })),
    saved ? h('p', { textContent: `Bản đang mở trùng mốc ${saved.id}.` })
      : h('div', { className: 'row' }, name, h('button', { type: 'button', id: 'save-revision', className: 'primary', textContent: `Lưu mốc R${p.revisions.length + 1}`, disabled: !approved, onclick: () => send('/api/revision', { project: p.id, contentHash: p.contentHash, name: name.value }) }), !approved && h('span', { className: 'hint', textContent: open ? 'Duyệt trên trang CAD3D trước.' : 'Cần cập nhật CAD3D.' })),
    h('p', { className: 'hint' }, 'Thư mục hồ sơ: ', h('code', { textContent: shop().exportsFolder ?? '' })),
  ];
}

function project(id) {
  const p = shop().projects.find((x) => x.id === id);
  if (p?.parametric) { location.replace(homeOf(p)); return; }
  const d = p && shop().drawings.find((x) => x.project === id);
  const plate = p?.kind === 'plate' && !p.problem;
  for (const part of ['origin', 'model', 'numbers', 'revisions']) $(part).hidden = !plate;
  $('packages').hidden = !p || plate || Boolean(p.problem);
  for (const part of ['handover', 'changes']) $(part).hidden = !p || Boolean(p.problem);
  paint($('project-head'), p ?? shop().readAt, () => {
    if (!p) return [h('p', {}, shop().readAt ? 'Không có dự án này trong kho. ' : 'Đang đọc kho. ', h('a', { href: '#/du-an', textContent: 'Xem danh sách' }), '.')];
    if (p.problem) return [h('p', { className: 'bad', textContent: p.problem })];
    return h('section', { className: 'card' }, h('div', { className: 'row' }, h('h2', { textContent: p.name }), cadLink(p)),
      p.sample && h('p', { className: 'notice', textContent: 'Đây là dự án mẫu của Plate Studio, không phải thiết kế của bạn.' }),
      h('dl', { className: 'facts' }, ...[['ID', p.id], ['Phiên bản', String(p.version)], ['Mã nội dung', p.contentHash], ['Kho', shop().folder]].flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', { data: { fact: k } }, h('code', { textContent: v }))])));
  });
  if (!p || p.problem) return;
  if (plate) {
    paint($('origin'), d ?? null, () => (d ? [h('h2', { textContent: 'Ảnh gốc' }), h('a', { href: `/ban-ve/${d.id}`, target: '_blank', rel: 'noopener' }, h('img', { className: 'sheet', src: `/ban-ve/${d.id}`, alt: `Ảnh gốc ${d.file}` })), h('p', { className: 'hint' }, `${d.file}, gắn theo ${d.linkedBy}. SHA-256 `, h('code', { textContent: short(d.sha256), title: d.sha256 }), ' ',
      h('button', { type: 'button', textContent: 'Gỡ liên kết', onclick: () => { if (confirm('Gỡ ảnh này khỏi dự án? Ảnh và dự án đều được giữ.')) send('/api/link', { drawing: d.id, project: null }).then((ok) => ok && go(`#/ban-ve/${d.id}`)); } }))] : [h('h2', { textContent: 'Ảnh gốc' }), h('p', {}, 'Dự án này chưa gắn bản vẽ nào. ', h('a', { href: '#/ban-ve', textContent: 'Đưa ảnh vào' }), ' rồi chọn dự án này.')]));
    paint($('model'), [p.contentHash, p.headline, p.findings], () => [h('h2', { textContent: 'Mô hình, nhìn từ trên' }),
      h('img', { className: 'sheet', id: 'model-picture', src: `/hinh/${p.id}/${p.contentHash}`, alt: `Tấm ${number(p.spec.plate.width)} × ${number(p.spec.plate.height)} mm nhìn từ trên, có tên từng lỗ và hướng trục` }),
      h('p', { id: 'headline', className: p.findings.length ? 'bad' : 'say', textContent: p.headline }),
      p.findings.length > 0 && h('ul', { id: 'findings' }, ...p.findings.map((f) => h('li', { textContent: `${f.title}. ${f.message}` })))]);
    paint($('numbers'), [p.contentHash, p.spec, p.approval, p.origins, shop().contract, d ?? null], () => numbers(p, d));
    paint($('revisions'), [p, d ?? null, compared, shop().contract, shop().exportsFolder], () => revisions(p, d));
  }
  if (!plate) paint($('packages'), [p.id, p.exports, p.revisions, p.page], () => packages(p));
  const { way } = state.connect;
  const [name] = CLIENTS[way] ?? [];
  paint($('handover'), [p.id, p.revisions.length, d?.folder, way], () => [h('details', {}, h('summary', { textContent: name ? `Làm tiếp bằng ${name}` : 'Làm tiếp bằng AI' }),
    ...(name ? [h('p', { className: 'hint', textContent: `Mở phiên ${name} mới rồi dán lời nhờ. Nó tìm lại dự án theo ID, không cần client nào khác. Sửa phần thay đổi cho đúng ý bạn.` }),
      ...consent(way, 'câu hỏi và số của dự án', () => [...(way === 'desktop' ? [] : [d && copyable('Thư mục có ảnh gốc', `${state.connect.windows ? 'Set-Location' : 'cd'} ${quoted(d.folder)}`), copyable('Mở client', way)]), copyable('Lời nhờ', asks.go(p))])]
      : [h('p', {}, h('a', { href: '#/', textContent: 'Chọn Claude Code, Claude Desktop hoặc Codex' }), ' nếu muốn nhờ AI. Không bắt buộc: bạn sửa số trên trang CAD3D được.')]))]);
  paint($('changes'), p.changes, () => [h('h2', { textContent: 'Ai đã làm gì' }), h('ul', { className: 'log' }, ...p.changes.map((c) => h('li', {}, h('time', { textContent: when(c.at) }), ` ${c.what} `, h('code', { textContent: c.by }))))]);
}

$('picture').onchange = async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  const kept = await send('/api/drawing', file);
  if (kept) go(`#/ban-ve/${kept.drawing}`);
};

let formed = false;
export function show(now, view, id) {
  state = now;
  if (!formed) { formed = true; manualForm(); }
  lists();
  if (view === 'drawing') drawing(id);
  if (view === 'project') project(id);
}
