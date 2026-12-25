// SPDX-License-Identifier: MIT
// Thiết kế tham số. Trang chỉ hiện những gì CAD3D trả: số, công thức, chi tiết, lần đặt, cảnh báo và
// hình đều của nó. Duyệt chỉ có trên trang CAD3D; ở đây chỉ dẫn tới đó rồi đọc lại.
import { $, copyable, h, number, paint, send, short, when } from './dom.js';
import { APPROVAL, CLIENTS, cadLink, consent, homeOf, link } from './design.js';

let state;
const shop = () => state.workshop;
const ORIGIN = {
  provided: ['', 'được đưa vào'], edited: ['', 'đã sửa sau khi tạo'], derived: ['', 'tính theo công thức'], defaulted: ['bad', 'CAD3D tự điền, không ai cho số này'], unknown: ['bad', 'chưa rõ nguồn'],
};
/** Như của tấm, trừ những câu nói về ảnh gốc: mô hình tham số không cần ảnh. */
const SIGNED = { ...APPROVAL,
  pending: () => ['notice', 'Chưa duyệt. Xem từng tham số, hình và cảnh báo, rồi duyệt trên trang CAD3D.'],
  stale: () => ['notice', 'Thiết kế đã đổi sau lần duyệt trước. Phải duyệt lại trên trang CAD3D.'] };
const WORD = { approved: ['good', 'đã duyệt'], pending: ['', 'chưa duyệt'], stale: ['bad', 'phải duyệt lại'], legacy: ['bad', 'không có bằng chứng duyệt'], unknown: ['bad', 'chưa rõ'] };
const SEVERITY = { error: ['bad', 'Lỗi'], warning: ['bad', 'Cảnh báo'], caution: ['', 'Lưu ý'], unknown: ['', 'Lời báo'] };
const mm = (v) => number(Object.is(v, -0) ? 0 : v);

/** Lời nhờ cho AI, chép được. Nó tự tìm công cụ: ứng dụng không chép tên hay tham số công cụ vào đây. */
const ask = (what) => `Dùng MCP hardware-studio-cad của Hardware Studio AI. Gọi cad_capabilities trước và xem phần mô hình tham số; dataFolder phải là ${shop().folder}, nếu khác thì dừng lại và báo tôi.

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
        : [h('p', {}, h('a', { href: '#/', textContent: 'Chọn Claude Code, Claude Desktop hoặc Codex CLI' }), ' ở màn Bắt đầu để lấy lời nhờ.')]),
    ];
  });
  const mine = shop().projects.filter((p) => (p.parametric || (can?.there && p.kind === can.kind)) && !p.sample);
  paint($('parametric-list'), [mine, can?.there], () => (can?.there ? [
    h('div', { className: 'row' }, h('h2', { textContent: 'Mô hình trong kho' }), h('button', { type: 'button', id: 'pm-reload', textContent: 'Đọc lại kho', onclick: () => send('/api/refresh') })),
    mine.length ? grid('pm-list', ['Tên', 'ID', 'Phiên bản', 'Duyệt', 'Mốc mới nhất', 'Mã nội dung', 'Lưu lúc'], mine.map((p) => (p.problem ? h('tr', {}, h('td', { textContent: p.name || p.id }), h('td', { colSpan: 6, className: 'bad', textContent: `Không mở được: ${p.problem}` })) : h('tr', { data: { project: p.id } },
      h('td', {}, h('a', { href: homeOf(p), textContent: p.name })), h('td', {}, h('code', { textContent: p.id })), h('td', { textContent: String(p.version) }), h('td', { className: WORD[p.approval.status][0], textContent: WORD[p.approval.status][1] }),
      h('td', { textContent: p.revisions.length ? `${p.revisions.at(-1).id} “${p.revisions.at(-1).name}”` : 'chưa có mốc' }), h('td', {}, h('code', { textContent: short(p.contentHash), title: p.contentHash })), h('td', { textContent: when(p.savedAt) }))))) : h('p', { textContent: 'Chưa có mô hình tham số nào.' }),
  ] : []));
}

const grid = (id, heads, rows) => h('div', { className: 'wide' }, h('table', { id }, h('thead', {}, h('tr', {}, ...heads.map((t) => h('th', { textContent: t })))), h('tbody', {}, ...rows)));
const unknown = 'CAD3D không cho biết';

function parameters({ parameters: list }) {
  const doubtful = list.filter((x) => ['defaulted', 'unknown'].includes(x.origin)).length;
  return [
    h('h2', { textContent: 'Tham số' }),
    doubtful > 0 && h('p', { className: 'bad', textContent: `${doubtful} tham số do CAD3D tự điền hoặc chưa rõ nguồn.` }),
    grid('pm-parameter-list', ['Tham số', 'Trị', 'Công thức', 'Nguồn'], list.map((x) => h('tr', { data: { parameter: x.id, origin: x.origin } },
      h('td', { textContent: x.name, title: x.id }), h('td', { className: 'num', textContent: x.value === null ? unknown : `${number(x.value)} ${x.unit}`.trim() }),
      h('td', {}, x.formula ? h('code', { textContent: x.formula }) : ''), h('td', { className: ORIGIN[x.origin][0], textContent: ORIGIN[x.origin][1] })))),
    h('p', { className: 'hint', textContent: '“Được đưa vào” chỉ nói có người hoặc AI đã gửi số đó, không nói số đó đúng ý bạn. Muốn sửa thì bảo AI, hoặc sửa trên trang CAD3D.' }),
  ];
}

function partsOf({ definitions, occurrences, bom, notChecked }) {
  return [
    h('h2', { textContent: 'Chi tiết và lần đặt' }),
    h('p', { id: 'pm-count', textContent: `${definitions.length} chi tiết gốc, ${occurrences.length} lần đặt trong cụm.` }),
    h('div', { className: 'pair' },
      grid('pm-bom', ['Chi tiết', 'Số lượng'], bom.map((b) => h('tr', { data: { definition: b.definition } }, h('td', { textContent: b.name }), h('td', { className: 'num', textContent: b.count === null ? unknown : String(b.count) })))),
      h('details', {}, h('summary', { textContent: 'Vị trí từng lần đặt' }),
        grid('pm-occurrences', ['Lần đặt', 'Chi tiết', 'X', 'Y', 'Z', 'Xoay'], occurrences.map((x) => h('tr', { data: { occurrence: x.id } }, h('td', { textContent: x.name }), h('td', { textContent: x.of ?? unknown }),
          ...(x.placement ? [...x.placement.at.map((v) => h('td', { className: 'num', textContent: mm(v) })), h('td', { textContent: x.placement.turned ? 'có' : 'không' })] : [h('td', { colSpan: 4, textContent: unknown })])))),
        h('p', { className: 'hint', textContent: 'Gốc tọa độ của chi tiết trong cụm, mm, Z hướng lên.' }))),
    notChecked.length > 0 && h('details', {}, h('summary', { textContent: 'CAD3D nói rõ là chưa kiểm' }), h('ul', { id: 'pm-not-checked' }, ...notChecked.map((t) => h('li', { textContent: t })))),
  ];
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
        h('td', {}, h('div', { className: 'row' },
          signed && !made && h('button', { type: 'button', textContent: 'Xuất hồ sơ', data: { export: r.id }, onclick: () => send('/api/export', { project: p.id, revision: r.id }) }),
          made && signed && link(`/ho-so/${p.id}/${r.id}`, `Tải ${made.fileName}`),
          made && h('code', { textContent: `SHA-256 ${short(made.packageSha256)}`, title: made.packageSha256 }),
          made && h('span', { className: made.check?.verdict[0] ?? '', textContent: made.check?.verdict[1] ?? 'chưa kiểm' }))));
    })))),
    saved ? h('p', { textContent: `Bản đang mở trùng mốc ${saved.id}.` })
      : h('div', { className: 'row' }, name, h('button', { type: 'button', id: 'pm-save', className: 'primary', textContent: `Lưu mốc R${p.revisions.length + 1}`, disabled: !approved, onclick: () => send('/api/revision', { project: p.id, contentHash: p.contentHash, name: name.value }) }), !approved && h('span', { className: 'hint', textContent: open ? 'Duyệt trên trang CAD3D trước.' : 'Cần cập nhật CAD3D.' })),
  ];
}

function one(id) {
  const p = shop().projects.find((x) => x.id === id && x.parametric);
  for (const part of ['pm-model', 'pm-parameters', 'pm-parts', 'pm-revisions', 'pm-changes']) $(part).hidden = !p;
  paint($('pm-head'), p ? [p, shop().folder] : shop().readAt, () => {
    if (!p) return [h('p', {}, shop().readAt ? 'Không có mô hình này trong kho. ' : 'Đang đọc kho. ', h('a', { href: '#/tham-so', textContent: 'Xem danh sách' }), '.')];
    const [tone, say] = SIGNED[p.approval.status](p.approval);
    return h('section', { className: 'card' }, h('div', { className: 'row' }, h('h2', { textContent: p.name }), cadLink(p), h('button', { type: 'button', textContent: 'Đọc lại', onclick: () => send('/api/refresh') })),
      h('p', { className: tone, id: 'pm-approval', data: { approval: p.approval.status }, textContent: say }),
      shop().parametric.ok && p.approval.status !== 'approved' && h('div', { className: 'row' }, link(p.approval.page ?? p.page, 'Mở trang duyệt trong CAD3D', { id: 'pm-review', target: `cad-${p.id}`, rel: 'opener', className: 'button primary' }), h('span', { className: 'hint', textContent: 'Duyệt xong, trang này tự cập nhật.' })),
      h('dl', { className: 'facts' }, ...[['ID', p.id], ['Phiên bản', String(p.version)], ['Mã nội dung', p.contentHash], ['Kho', shop().folder]].flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', { data: { fact: k } }, h('code', { textContent: v }))])));
  });
  if (!p) return;
  const m = p.parametric;
  paint($('pm-model'), [p.contentHash, m.findings, m.passes, m.volume], () => [
    h('h2', { textContent: 'Mô hình' }),
    h('img', { className: 'sheet', id: 'pm-picture', src: `/hinh/${p.id}/${p.contentHash}`, alt: `Hình ${p.name} do CAD3D dựng` }),
    m.passes !== null && h('p', { id: 'pm-passes', className: m.passes ? 'say' : 'bad', textContent: m.passes ? 'CAD3D không thấy lỗi nào chặn xuất.' : 'CAD3D thấy lỗi, chưa xuất được. Xem bên dưới.' }),
    m.volume !== null && h('p', { className: 'hint', textContent: `Thể tích danh nghĩa ${number(m.volume)} mm³.` }),
    m.findings.length > 0 && h('ul', { id: 'pm-findings', className: 'log' }, ...m.findings.map((f) => h('li', { className: SEVERITY[f.severity][0], data: { severity: f.severity } }, h('b', { textContent: `${SEVERITY[f.severity][1]}: ${f.title}. ` }), f.message))),
  ]);
  paint($('pm-parameters'), m.parameters, () => parameters(m));
  paint($('pm-parts'), [m.definitions, m.occurrences, m.bom, m.notChecked], () => partsOf(m));
  paint($('pm-revisions'), [p, shop().parametric], () => revisions(p));
  paint($('pm-changes'), p.changes, () => [h('h2', { textContent: 'Ai đã làm gì' }), h('ul', { className: 'log' }, ...p.changes.map((c) => h('li', {}, h('time', { textContent: when(c.at) }), ` ${c.what} `, h('code', { textContent: c.by }))))]);
}

export function show(now, view, id) {
  state = now;
  if (view === 'parametrics') start();
  if (view === 'parametric') one(id);
}
