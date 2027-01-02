// SPDX-License-Identifier: MIT
// Trang báo cáo của một lần chạy. Tệp tĩnh, đọc được khi không có mạng và khi ứng dụng đã tắt.
import { levels, verdict } from './evidence.mjs';

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LETTERS = [...'abcdefg'];
export const lettersOf = (mask) => LETTERS.filter((_, i) => (mask >> i) & 1).join('') || 'không thanh nào';
const STATUS = { done: 'Hoàn tất', stopped: 'Đã dừng giữa chừng', failed: 'Không đạt', running: 'Đang chạy' };
const TITLE = { digit: 'Chữ số lật', file: 'Kiểm một tệp tín hiệu', light: 'Đèn thông minh' };

function digits(run) {
  const [s] = run.series;
  if (!s) return '';
  return `<h2>Từng mẫu</h2><table><tr><th>Mẫu<th>Số gửi<th>Mặt nạ<th>Thanh sáng<th>Thanh lật so với mẫu trước<th>Ảnh CAD3D</tr>${s.frames.map((f) => `<tr${s.unlikeDigits.includes(f.sample) ? ' class="bad"' : ''}><td>${f.sample}<td>${f.digit}<td>${f.mask}<td>${lettersOf(f.mask)}${s.unlikeDigits.includes(f.sample) ? ' (khác hình quen thuộc của chữ số)' : ''}<td>${f.changed === null ? '' : lettersOf(f.changed)}<td><a href="${esc(f.image)}"><img src="${esc(f.image)}" alt="Chữ số ở mẫu ${f.sample}, thanh sáng ${lettersOf(f.mask)}"></a></tr>`).join('')}</table>`;
}

function lights(run) {
  const rows = run.samples.map((input, i) => `<tr><td>${i + 1}<td>${input}${run.series.map((s) => { const f = s.frames[i]; return f ? `<td>${f.on ? 'sáng' : 'tắt'}<td><a href="${esc(f.image)}"><img src="${esc(f.image)}" alt="Mẫu ${i + 1}, đèn ${f.on ? 'sáng' : 'tắt'}"></a>` : '<td><td>'; }).join('')}</tr>`);
  return `<h2>Từng mẫu</h2><table><tr><th>Mẫu<th>Mức sáng${run.series.map((s) => `<th>Bật dưới ${s.onBelow}, tắt từ ${s.offAtOrAbove}<th>Ảnh CAD3D`).join('')}</tr>${rows.join('')}</table>`;
}

const STYLE = 'body{font:16px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#17213a}h1{font-size:1.5rem}h2{font-size:1.15rem;margin-top:2rem}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccd5e4;padding:.4rem .6rem;text-align:left;vertical-align:top;overflow-wrap:anywhere}img{width:7rem;height:auto}.bad{background:#fde9e7}.notice{background:#ffe9a8}.note{color:#4d5872}pre{white-space:pre-wrap;overflow-wrap:anywhere}';
const page = (title, body) => `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}: báo cáo</title>
<style>${STYLE}</style>
<h1>${esc(title)}</h1>
${body}</html>
`;

const KINDS = { digit: 'Hồ sơ chữ số', lightdock: 'Hồ sơ vỏ đèn', plate: 'Hồ sơ tấm', parametric: 'Hồ sơ mô hình tham số', motion: 'Hồ sơ hành trình' };
/** Báo cáo kiểm một ZIP: từng mức xác nhận đứng riêng. */
export function packageReport(r) {
  const facts = [['Tên và mốc ghi trong gói', `${r.name ?? 'không rõ'}, ${r.revision ?? 'không rõ'}`], ['SHA-256 của ZIP', r.packageSha256], ['Mã nội dung', r.contentHash ?? 'không rõ'], ['Xuất lúc, theo gói', r.exportedAt ?? 'không rõ'], ['Kiểm lúc', r.at]];
  return page(`Kiểm ${KINDS[r.kind].toLowerCase()}`, `<p><b>Kết quả: ${esc(verdict(r)[1])}.</b></p>
<table>${levels(r).map(([k, tone, text]) => `<tr class="${tone}"><th>${esc(k)}<td>${esc(text)}</tr>`).join('')}</table>
<h2>Gói</h2><table>${facts.map(([k, v]) => `<tr><th>${esc(k)}<td>${esc(v)}</tr>`).join('')}</table>
<h2>plate-studio verify nói</h2><pre>${esc([r.say, r.traceSay].filter(Boolean).join('\n\n'))}</pre>
<p class="note">Gói không có chữ ký: phép kiểm nói các phần trong gói khớp nhau, không nói ai làm ra gói.</p>`);
}

export function reportPage(run) {
  const { project: p } = run;
  const facts = [
    ['Kết quả', `${STATUS[run.status]}${run.say ? `. ${run.say}` : ''}`],
    ['Bắt đầu', run.startedAt],
    ...run.series.flatMap((s) => [
      [`Firmware chạy lại, ${s.name}`, s.verify ? `${s.verify.message}` : 'chưa kiểm'],
      [`Tệp ${s.file}`, `${s.source === 'fixture' ? 'dữ liệu thử' : 'nguồn ghi trong tệp: ' + s.source}, SHA-256 ${s.sha256}`],
      ['Firmware, SHA-256', s.elfSha256], ['Engine, SHA-256', s.engineSha256],
    ]),
    ...(p ? [['Dự án CAD', `${p.id}, phiên bản ${p.before.version}, mã nội dung ${p.before.contentHash}`], ['Dự án CAD sau khi phát', p.after ? (p.after.contentHash === p.before.contentHash && p.after.version === p.before.version ? 'không đổi' : 'ĐÃ ĐỔI') : 'chưa kiểm']] : []),
    ...(run.again ? [['So với lần chạy trước cùng dữ liệu', run.again.sameTrace && run.again.sameProject ? 'cùng tín hiệu từng byte, cùng phiên bản dự án' : 'KHÁC']] : []),
    ['Thời gian máy tính cho một khung', run.ms.frameP50 === null ? '' : `p50 ${run.ms.frameP50} ms, p95 ${run.ms.frameP95} ms`],
  ];
  return page(TITLE[run.kind], `<table>${facts.map(([k, v]) => `<tr><th>${esc(k)}<td>${esc(v)}</tr>`).join('')}</table>
${run.kind === 'light' ? lights(run) : digits(run)}
<p class="note">Đây là mô phỏng firmware ATmega328P và hình CAD danh nghĩa, phát lại theo số thứ tự mẫu. Không có bo thật, động cơ, lực hay thời gian lật; không chứng minh cơ cấu chế tạo được. Thời gian ở trên là thời gian máy tính dựng hình.${run.kind === 'light' ? ' Mức sáng là thang quy ước 0 đến 100, không phải lux.' : ''}</p>`);
}
