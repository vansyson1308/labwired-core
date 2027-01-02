// SPDX-License-Identifier: MIT
// Kiểm hồ sơ ZIP. Từng mức xác nhận đứng riêng một dòng; câu chữ do ứng dụng gửi, giống báo cáo.
import { $, h, paint, send, short, when } from './dom.js';

const KINDS = { plate: 'tấm', lightdock: 'vỏ đèn', digit: 'chữ số', parametric: 'mô hình tham số', motion: 'hành trình' };
const report = (r) => h('a', { className: 'button', href: `/kiem-ho-so/${r.packageSha256}.html`, target: '_blank', rel: 'noopener', textContent: 'Mở báo cáo' });

function card(r) {
  const pick = h('input', { type: 'file', accept: '.json,application/json', ariaLabel: 'Tệp trace gốc', data: { trace: r.packageSha256 }, onchange: async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (file) await send('/api/trace', file, { 'x-goi': r.packageSha256 });
  } });
  return h('section', { className: 'card', data: { package: r.packageSha256, trace: r.traceStatus } },
    h('h2', { textContent: `Hồ sơ ${KINDS[r.kind]}: ${r.name ?? ''} ${r.revision ?? ''}` }),
    h('p', { className: r.verdict[0], data: { verdict: r.traceStatus, check: r.check.verdict }, textContent: `Kết quả: ${r.verdict[1]}.` }),
    h('table', {}, h('tbody', {}, ...r.rows.map(([name, tone, text]) => h('tr', {}, h('td', { textContent: name }), h('td', { className: tone === 'notice' ? '' : tone, textContent: text }))))),
    r.traceStatus === 'missing' && (r.held
      ? h('div', { className: 'stack' }, h('p', { textContent: `Có tệp trace gốc thì chọn ở đây. Chỉ nhận đúng tệp có SHA-256 ${r.trace.sha256}.` }), pick)
      : h('p', { className: 'hint', textContent: 'Muốn đối chiếu thì chọn lại ZIP ở trên, rồi đưa tệp trace gốc.' })),
    h('div', { className: 'row' }, r.project && h('a', { className: 'button', href: `#/${{ parametric: 'tham-so', motion: 'chuyen-dong' }[r.kind] ?? 'du-an'}/${r.project}`, textContent: 'Mở dự án' }), report(r),
      h('span', { className: 'hint' }, `Kiểm lúc ${when(r.at)}. SHA-256 của ZIP `, h('code', { textContent: short(r.packageSha256), title: r.packageSha256 }))));
}

/** Mốc và hồ sơ của vỏ đèn, chữ số: xuất ở trang CAD3D, kiểm ở đây. */
export function packages(p) {
  return [
    h('h2', { textContent: 'Mốc và hồ sơ' }),
    h('p', { className: 'hint' }, 'Loại dự án này lưu mốc và xuất ở trang CAD3D. Trình duyệt tải ZIP về thư mục tải; ', h('a', { href: '#/kiem-ho-so', textContent: 'chọn tệp đó ở màn Kiểm hồ sơ' }), ' để đối chiếu.'),
    p.revisions.length === 0 && h('p', { textContent: 'Chưa có mốc nào.' }),
    ...p.revisions.map((r) => h('p', {}, h('b', { textContent: r.id }), ` ${r.name}, ${when(r.createdAt)} `, h('code', { textContent: short(r.contentHash), title: r.contentHash }))),
    p.exports.length > 0 && h('div', { className: 'wide' }, h('table', { id: 'package-list' }, h('tbody', {}, ...p.exports.toReversed().map((e) => h('tr', { data: { export: e.packageSha256 } },
      h('td', { textContent: e.revision }), h('td', { textContent: when(e.exportedAt) }), h('td', {}, h('code', { textContent: e.fileName })),
      h('td', { className: e.check?.verdict[0] ?? '', textContent: e.check ? e.check.verdict[1] : 'chưa kiểm' }),
      h('td', {}, h('div', { className: 'row' }, h('button', { type: 'button', textContent: 'Kiểm trong thư mục hồ sơ', onclick: () => send('/api/check', { project: p.id, revision: e.revision, sha256: e.packageSha256 }) }), e.check && report(e.check)))))))),
  ];
}

$('package').onchange = async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  $('examining').hidden = false;
  $('package').disabled = true;
  const made = await send('/api/package', file);
  $('examining').hidden = true;
  $('package').disabled = false;
  if (made) location.hash = `#/kiem-ho-so/${made.package.slice(0, 16)}`;
};

export function show({ workshop }, view, id) {
  if (view !== 'examine') return;
  const { list, note } = workshop.evidence;
  paint($('examined'), [list, note, id], () => {
    const now = list.find((r) => id && r.packageSha256.startsWith(id)) ?? null;
    const rest = list.filter((r) => r !== now);
    return [
      note && h('p', { className: 'alert', textContent: note }),
      now && card(now),
      rest.length > 0 && h('div', { className: 'stack' }, h('h2', { textContent: 'Đã kiểm trước đây' }), h('div', { className: 'wide' }, h('table', {}, h('tbody', {}, ...rest.map((r) => h('tr', {},
        h('td', {}, h('a', { href: `#/kiem-ho-so/${r.packageSha256.slice(0, 16)}`, textContent: `${r.name ?? r.packageSha256.slice(0, 12)} ${r.revision ?? ''}` })), h('td', { textContent: KINDS[r.kind] }), h('td', { className: r.verdict[0], textContent: r.verdict[1] }), h('td', { textContent: when(r.at) }))))))),
    ];
  });
}
