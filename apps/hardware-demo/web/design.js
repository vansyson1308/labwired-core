// SPDX-License-Identifier: MIT
// Bản vẽ, dự án, duyệt số, mốc và hồ sơ. Mọi số ở đây đọc từ kho; hình là ảnh kernel dựng.
import { $, copyable, h, number, paint, send, short, when } from './dom.js';

const KINDS = { plate: 'Tấm', lightdock: 'Vỏ đèn', digit: 'Chữ số' };
const link = (href, text, extra = {}) => h('a', { href, className: 'button', textContent: text, ...extra });
const go = (hash) => { location.hash = hash; };
const figure = (spec, path) => path.split('.').reduce((v, k) => v?.[k], spec);
let state;
const shop = () => state.workshop;
const ticks = new Map(); // mã nội dung → các số đã đối chiếu
let compared = null;

/** Trang CAD3D của một dự án mở lại đúng thẻ của dự án đó, không đẻ thêm thẻ. */
const cadLink = (p, text = 'Mở và sửa trong CAD3D') => link(p.page, text, { target: `cad-${p.id}`, rel: 'opener', className: 'button cad' });

function row(p) {
  if (p.problem) return h('tr', {}, h('td', { textContent: p.name || p.id }), h('td', { colSpan: 5, className: 'bad', textContent: `Không mở được: ${p.problem}` }));
  const last = p.revisions.at(-1);
  return h('tr', { data: { project: p.id } },
    h('td', {}, h('a', { href: `#/du-an/${p.id}`, textContent: p.name }), p.sample && h('small', { textContent: ' dự án mẫu của Plate Studio' })),
    h('td', { textContent: KINDS[p.kind] }),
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
  paint($('old'), [old, busy], () => [
    h('h2', { textContent: 'Dữ liệu cũ' }),
    h('p', { textContent: 'Tìm dự án tấm ở Plate Studio cài riêng và ở các phiên của bản trước. Kho cũ không bị sửa hay xóa: nhập là chép một bản sao sang kho này, giữ mốc, có ID mới.' }),
    h('button', { type: 'button', id: 'find-old', textContent: 'Tìm kho cũ', onclick: () => send('/api/old') }),
    old && !old.length && h('p', { textContent: 'Không thấy dự án tấm nào ngoài dự án mẫu.' }),
    ...(old ?? []).map((s) => h('div', { className: 'old', data: { store: s.id } },
      h('h3', { textContent: s.label }), h('code', { textContent: s.folder }),
      h('ul', {}, ...s.plates.map((p) => h('li', {}, `${p.name}, ${p.revisions} mốc, ${p.id} `,
        p.imported ? h('a', { href: `#/du-an/${p.imported}`, textContent: `đã nhập thành ${p.imported}` })
          : h('button', { type: 'button', textContent: 'Nhập bản sao', disabled: busy.includes('import'), onclick: async () => {
            if (!confirm(`Chép “${p.name}” sang kho thiết kế?\n\nKho cũ ở ${s.folder} giữ nguyên. Từ lúc đó hai bản tách rời nhau.`)) return;
            const made = await send('/api/import', { store: s.id, project: p.id });
            if (made) go(`#/du-an/${made.project}`);
          } })))),
      s.others > 0 && h('p', { className: 'hint', textContent: `Còn ${s.others} dự án vỏ đèn hoặc chữ số. CAD3D chưa có cửa nhập cho hai loại này; mở kho cũ để xem.` }),
      h('button', { type: 'button', textContent: 'Mở kho cũ tại chỗ', onclick: async () => {
        if (!confirm(`Mở ${s.folder} bằng Plate Studio của gói này?\n\nThay đổi bạn làm ở đó được ghi vào kho cũ, không sang kho mới.`)) return;
        const opened = await send('/api/open-old', { store: s.id });
        if (opened) open(opened.url, `cad-kho-${s.id}`);
      } }))),
  ]);
}

// ------------------------------------------------- một bản vẽ chưa có dự án

/** Lời nhờ cho AI. Nó chép được, sửa được; ứng dụng không tự gửi. */
const asks = {
  design: (d, name) => `Đọc ảnh ${d.file} trong thư mục này. Chỉ lấy số ghi trên hình, không đo trên ảnh.

1. Liệt kê mọi kích thước, gốc tọa độ, hướng trục, và chỗ nào chưa chắc hay còn thiếu. Thiếu số thì hỏi tôi, đừng tự điền. Nếu không mở được ảnh, nói thẳng.
2. Dùng MCP hardware-studio-cad. Gọi cad_capabilities trước; dataFolder phải là ${shop().folder}. Nếu khác, dừng lại và báo tôi.
3. Lập dự án tấm mới tên “${name}”. Gửi đủ 13 số của tấm, cụm A và cụm B trong một lần: cad_create_plate tự điền số nào bạn bỏ sót rồi liệt kê ở startingValues. Nêu tên mọi số trong danh sách đó cho tôi, đừng coi là số của bản vẽ. Cho tôi xem bảng số, tọa độ từng lỗ và hình. Chưa lưu mốc.
4. Chờ tôi đối chiếu với ảnh và đồng ý. Sau đó mới lưu mốc R1 và xuất hồ sơ đã kiểm.
5. Trả lại ID dự án, phiên bản, contentHash và đường dẫn tệp ZIP.`,
  go: (p) => `Mở dự án ${p.id} (“${p.name}”) qua MCP hardware-studio-cad. Gọi cad_capabilities trước; dataFolder phải là ${shop().folder}. Nếu khác, dừng lại và báo tôi.

Thay đổi tôi muốn: [viết ở đây, chỉ nêu phần cần đổi]

Đọc phiên bản mới nhất rồi mới đề xuất. Cho tôi xem trước và sau, từng lỗ có dịch không, chỗ nào chưa đạt. Chờ tôi đồng ý mới áp dụng, lưu mốc mới và xuất hồ sơ đã kiểm. Không sửa mốc cũ. Nếu báo xung đột thì đọc lại dự án, đừng ghi đè.`,
};
const quoted = (text) => (state.connect.windows ? `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'` : `'${text.replaceAll("'", "'\\''")}'`);

const AI_NOTICE = 'Claude Code và Codex CLI là dịch vụ ngoài. Khi bạn chạy lệnh dưới, chính bạn gửi ảnh và câu hỏi cho Anthropic hoặc OpenAI. Ứng dụng không tự gửi gì.';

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
        h('p', { id: 'waiting', className: 'say', textContent: 'Chưa có dự án. Chọn một trong hai cách dưới đây; khi dự án xuất hiện, trang tự chuyển sang bảng duyệt số.' }),
        copyable('Đường dẫn ảnh', d.path),
        h('p', { className: 'hint' }, 'SHA-256 ', h('code', { textContent: d.sha256 })),
        mine.length > 0 && h('div', { className: 'row' }, h('label', { htmlFor: 'pick', textContent: 'Dự án đã có sẵn trong kho?' }), pick, h('button', { type: 'button', id: 'link', textContent: 'Gắn với bản vẽ này', onclick: () => send('/api/link', { drawing: d.id, project: pick.value }) }))));
  });
  if (!d) return;
  const name = `${d.file.replace(/\.png$/i, '')} ${d.id}`;
  paint($('way-ai'), [d, shop().folder], () => [
    h('h2', { textContent: 'Nhờ AI đọc bản vẽ' }),
    h('p', { className: 'notice', textContent: AI_NOTICE }),
    h('p', {}, 'Lần đầu dùng: ', h('a', { href: '#/ket-noi', textContent: 'kết nối client' }), ' trước.'),
    copyable('1. Vào thư mục chỉ có ảnh này', `${state.connect.windows ? 'Set-Location' : 'cd'} ${quoted(d.folder)}`),
    copyable('2a. Mở Claude Code', 'claude'),
    copyable('2b. Hoặc mở Codex, kèm luôn ảnh', `codex -i ${quoted(d.file)}`),
    copyable('3. Dán lời nhờ', asks.design(d, name)),
    h('p', { className: 'hint', textContent: `Mã ${d.id} trong tên dự án giúp trang này nhận ra dự án. Sau đó đổi tên thoải mái, liên kết giữ theo ID.` }),
  ]);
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

function numbers(p, d) {
  const approved = d?.approved?.contentHash === p.contentHash;
  const seen = ticks.get(p.contentHash) ?? ticks.set(p.contentHash, new Set()).get(p.contentHash);
  const paths = Object.keys(shop().figures);
  const button = h('button', { type: 'button', id: 'approve', className: 'primary', textContent: 'Tôi đã đối chiếu, số đúng', disabled: seen.size < paths.length, onclick: () => send('/api/approve', { drawing: d.id, project: p.id, contentHash: p.contentHash }) });
  const count = h('span', { className: 'hint', textContent: `Đã đánh dấu ${seen.size}/${paths.length}` });
  const all = Boolean(d) && !approved;
  const byHand = d?.linkedBy === 'số nhập tay';
  const from = d?.linkedBy === 'số nhập tay' ? 'do bạn nhập tay' : 'do AI hoặc trang CAD3D ghi';
  return [
    h('h2', { textContent: d ? (approved ? 'Số đã duyệt' : 'Số cần duyệt') : 'Số của mô hình' }),
    d && h('p', { className: approved ? 'good' : 'notice', id: 'approval', textContent: approved ? `Bạn đã duyệt lúc ${when(d.approved.at)}, đúng mã nội dung ${short(p.contentHash)}.`
      : `${d.approved ? 'Số đã đổi sau lần duyệt trước. ' : ''}Bảng này ${from}, chưa được duyệt. Đối chiếu từng dòng với ảnh gốc rồi đánh dấu.` }),
    h('div', { className: 'pair' },
      h('table', { id: 'figures' }, h('tbody', {}, ...paths.map((path) => h('tr', { data: { figure: path } },
        all && h('td', {}, h('input', { type: 'checkbox', checked: seen.has(path), ariaLabel: `Đúng: ${shop().figures[path]}`, onchange: (e) => { seen[e.target.checked ? 'add' : 'delete'](path); button.disabled = seen.size < paths.length; count.textContent = `Đã đánh dấu ${seen.size}/${paths.length}`; } })),
        h('td', {}, shop().figures[path], all && !byHand && figure(p.spec, path) === shop().filled[path] && h('small', { className: 'filled', textContent: 'trùng số CAD3D tự điền khi AI bỏ sót, xem kỹ' })), h('td', { className: 'num', textContent: `${number(figure(p.spec, path))} mm` }))),
      ...(p.spec.b.rotation ? [h('tr', {}, all && h('td'), h('td', { textContent: 'Cụm B xoay' }), h('td', { className: 'num', textContent: `${p.spec.b.rotation}°` }))] : []))),
      h('div', { className: 'stack' },
        h('table', { id: 'holes' }, h('thead', {}, h('tr', {}, ...['Lỗ', 'X', 'Y', 'Ø'].map((t) => h('th', { textContent: t })))), h('tbody', {}, ...p.holes.map((o) => h('tr', { data: { hole: o.id } }, h('td', { textContent: o.id }), ...[o.x, o.y, o.d].map((v) => h('td', { className: 'num', textContent: number(v) })))))),
        h('p', { className: 'hint', textContent: `Gốc ở tâm tấm, X sang phải, Y lên trên, đơn vị mm. ${p.volume === null ? 'Chưa dựng được khối.' : `Thể tích danh nghĩa ${number(p.volume)} mm³.`}` }),
        h('p', { className: 'hint', textContent: `Ngưỡng kiểm không có trong bản vẽ: giữa hai lỗ ${number(p.spec.rules.minHoleGap)} mm, tới mép ${number(p.spec.rules.minEdgeGap)} mm. Nguồn: ${p.spec.rules.source}.` }))),
    all && h('div', { className: 'row' }, button, count),
  ];
}

function revisions(p, d) {
  const approved = !d || d.approved?.contentHash === p.contentHash;
  const saved = p.revisions.find((r) => r.contentHash === p.contentHash);
  const name = h('input', { id: 'revision-name', maxLength: 80, value: p.revisions.length ? '' : 'Bản đầu', placeholder: 'Tên mốc', ariaLabel: 'Tên mốc' });
  const both = p.revisions.slice(-2);
  const early = d && p.revisions.some((r) => r.contentHash === p.contentHash) && !approved;
  return [
    h('h2', { textContent: 'Mốc và hồ sơ' }),
    h('p', { className: 'hint', textContent: 'Mốc đã lưu không đổi được nữa. Hồ sơ gồm STEP, DXF, bảng lỗ, bản vẽ soát và mã kiểm; “đạt” chỉ nói hình học danh nghĩa, chưa phải duyệt gia công.' }),
    early && h('p', { className: 'bad', textContent: 'Mốc này được lưu khi bạn chưa duyệt bảng số ở trên. Đối chiếu trước khi dùng.' }),
    p.revisions.length > 0 && h('div', { className: 'wide' }, h('table', { id: 'revision-list' }, h('tbody', {}, ...p.revisions.map((r) => {
      const made = p.exports.findLast((e) => e.revision === r.id);
      return h('tr', { data: { revision: r.id } }, h('td', {}, h('b', { textContent: r.id }), ` ${r.name}`), h('td', { textContent: when(r.createdAt) }), h('td', {}, h('code', { textContent: short(r.contentHash), title: r.contentHash })),
        h('td', { className: r.passes ? 'good' : 'bad', textContent: r.passes ? 'đạt ngưỡng' : 'chưa đạt, không xuất được' }),
        h('td', {}, h('div', { className: 'row' },
          r.passes && h('button', { type: 'button', textContent: made ? 'Kiểm lại gói' : 'Xuất hồ sơ', data: { export: r.id }, onclick: () => send('/api/export', { project: p.id, revision: r.id }) }),
          made && link(`/ho-so/${p.id}/${r.id}`, `Tải ${made.fileName}`),
          made && h('code', { textContent: `SHA-256 ${short(made.packageSha256)}`, title: made.packageSha256 }),
          made?.check && h('span', { className: made.check.ok ? 'good' : 'bad', data: { check: String(made.check.ok) }, title: made.check.say, textContent: made.check.ok ? 'plate-studio verify: đạt' : 'plate-studio verify: HỎNG' }))));
    })))),
    both.length === 2 && h('div', {}, h('button', { type: 'button', id: 'compare', textContent: `So ${both[0].id} với ${both[1].id}`, onclick: async () => { compared = { of: p.id, version: p.version, from: both[0].id, to: both[1].id, ...await send('/api/compare', { project: p.id, from: both[0].id, to: both[1].id }) }; project(p.id); } }),
      compared?.of === p.id && compared.version === p.version && compared.figures && h('p', { id: 'compared', textContent: `${compared.from} sang ${compared.to}: ${compared.figures.length ? compared.figures.map((f) => `${f.label} ${f.from} thành ${f.to}`).join('; ') : 'không số nào đổi'}. ${compared.moved.length ? `Lỗ dịch chỗ: ${compared.moved.join(', ')}.` : 'Không lỗ nào dịch chỗ.'}` })),
    saved ? h('p', { textContent: `Bản đang mở trùng mốc ${saved.id}.` })
      : h('div', { className: 'row' }, name, h('button', { type: 'button', id: 'save-revision', className: 'primary', textContent: `Lưu mốc R${p.revisions.length + 1}`, disabled: !approved, onclick: () => send('/api/revision', { project: p.id, contentHash: p.contentHash, name: name.value }) }), !approved && h('span', { className: 'hint', textContent: 'Duyệt bảng số trước.' })),
    h('p', { className: 'hint' }, 'Thư mục hồ sơ: ', h('code', { textContent: shop().exportsFolder ?? '' })),
  ];
}

function project(id) {
  const p = shop().projects.find((x) => x.id === id);
  const d = p && shop().drawings.find((x) => x.project === id);
  const plate = p?.kind === 'plate' && !p.problem;
  for (const part of ['origin', 'model', 'numbers', 'revisions']) $(part).hidden = !plate;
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
    paint($('numbers'), [p.contentHash, p.spec, d ?? null], () => numbers(p, d));
    paint($('revisions'), [p, d ?? null, compared, shop().exportsFolder], () => revisions(p, d));
  }
  paint($('handover'), [p.id, p.name, d?.folder], () => [h('details', {}, h('summary', { textContent: 'Đưa cho Claude Code hoặc Codex làm tiếp' }),
    h('p', { className: 'notice', textContent: AI_NOTICE }), d && copyable('Thư mục có ảnh gốc', `${state.connect.windows ? 'Set-Location' : 'cd'} ${quoted(d.folder)}`), copyable('Lời nhờ', asks.go(p)))]);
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
