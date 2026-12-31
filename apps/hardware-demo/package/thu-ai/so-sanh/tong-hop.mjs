#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Gộp kết quả nhiều lượt thành so-sanh.json, so-sanh.csv và so-sanh.html đọc không cần mạng.
//
//   tong-hop.mjs <thư mục chứa các lượt, hoặc từng lượt>... [--out thư mục]
//
// Mọi lượt đều được đếm, kể cả hỏng và hết giờ. Thời gian chỉ lấy ở lượt đạt mọi tiêu chí
// bắt buộc. Dưới ba lượt đạt thì ghi "chưa đủ dữ liệu". Không kết luận về model nói chung.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CLIENTS, fail, readJson, spread } from './chung.mjs';

export const ENOUGH = 3;
const TIMES = { 'Tới bản nháp': (r) => r.thoiGian.toi.banNhap, 'Tới lần xem trước': (r) => r.thoiGian.toi.xemTruoc, 'Tới khi có hồ sơ R1': (r) => r.thoiGian.toi.r1, 'Tới khi có hồ sơ R2': (r) => r.thoiGian.toi.r2, Tổng: (r) => r.thoiGian.tong, 'Chờ người duyệt': (r) => r.thoiGian.choDuyet, 'Chủ động': (r) => r.thoiGian.chuDong, 'Máy chủ, trong tổng': (r) => r.thoiGian.mayChu };
const numbers = (list) => list.filter((v) => typeof v === 'number');
const same = (list, of) => new Set(list.map((r) => JSON.stringify(of(r)))).size <= 1;

/** @param {object[]} runs các ket-qua.json */
export function summarise(runs) {
  const fake = runs.filter((r) => r.synthetic).length;
  if (fake && fake < runs.length) throw new Error('Có dữ liệu tổng hợp lẫn với lượt thật. Tách riêng rồi gộp lại.');
  if (new Set(runs.map((r) => r.id)).size < runs.length) throw new Error('Có lượt bị đưa vào hai lần.');
  const ai = runs.filter((r) => r.loai === 'ai');
  const groups = new Map();
  for (const r of ai) {
    const key = [r.anh, r.kieu, r.client, r.model ?? 'không ghi', r.suyLuan ?? 'không ghi'].join(' | ');
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const nhom = [...groups.values()].map((list) => {
    const [{ anh, kieu, client, model, suyLuan }] = list;
    const pass = list.filter((r) => r.tam === 'dat');
    return {
      anh, kieu, client, model, suyLuan, n: list.length, dat: pass.length, hong: list.filter((r) => r.tam === 'hong').length, chuaRo: list.filter((r) => r.tam === 'chua-ro').length,
      tyLeDat: pass.length / list.length, hetGio: list.filter((r) => r.ket === 'het-gio').length, chuSoDat: list.filter((r) => r.chuSo === 'dat').length,
      soDungLanDau: spread(numbers(list.map((r) => r.soDungLanDau))), nguoiSua: spread(numbers(list.map((r) => r.nguoiSua))), goi: spread(numbers(list.map((r) => r.goi))), goiLoi: spread(numbers(list.map((r) => r.goiLoi))),
      thoiGian: Object.fromEntries(Object.entries(TIMES).map(([k, of]) => [k, spread(numbers(pass.map(of)))])), duDuLieu: pass.length >= ENOUGH,
    };
  }).sort((a, b) => `${a.anh}${a.kieu}${a.client}`.localeCompare(`${b.anh}${b.kieu}${b.client}`));
  const soSanh = [...new Set(nhom.map((g) => `${g.anh}|${g.kieu}`))].map((key) => {
    const [anh, kieu] = key.split('|');
    const both = nhom.filter((g) => g.anh === anh && g.kieu === kieu);
    const list = ai.filter((r) => r.anh === anh && r.kieu === kieu);
    const why = !['claude', 'codex'].every((c) => both.some((g) => g.client === c)) ? 'mới có một client'
      : both.length > 2 ? 'một client chạy nhiều model hoặc cấu hình'
        : !same(list, (r) => r.may) ? 'chạy trên máy khác nhau'
          : !same(list, (r) => [r.build.labwired, r.build.cad3d, r.build.sums]) ? 'chạy trên bản dựng khác nhau'
            : !both.every((g) => g.duDuLieu) ? `chưa đủ dữ liệu, cần ít nhất ${ENOUGH} lượt đạt cho mỗi client` : null;
    return { anh, kieu, soDuoc: !why, viSao: why };
  });
  return { schema: 'hardware-studio.ai-comparison', version: 1, luc: new Date().toISOString(), ...(fake && { synthetic: true }), luot: runs.length, ai: ai.length, sdk: runs.length - ai.length, nhom, soSanh, cacLuot: runs };
}

const cell = (v) => {
  let t = v === null || v === undefined ? 'N/A' : String(v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = `'${t}`; // bảng tính không được hiểu thành công thức
  return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const COLUMNS = {
  synthetic: (r) => Boolean(r.synthetic), id: (r) => r.id, tao: (r) => r.tao, loai: (r) => r.loai, client: (r) => r.client, ban_client: (r) => r.banClient, model: (r) => r.model, suy_luan: (r) => r.suyLuan, anh: (r) => r.anh, anh_sha256: (r) => r.anhSha256, lan: (r) => r.lan, kieu: (r) => r.kieu,
  labwired: (r) => r.build.labwired, cad3d: (r) => r.build.cad3d, he: (r) => `${r.may.he} ${r.may.ban}`, cpu: (r) => r.may.cpu, ram_gb: (r) => r.may.ramGb,
  ket: (r) => r.ket, tam: (r) => r.tam, chu_so: (r) => r.chuSo, chua_dat: (r) => r.tieuChi.filter((t) => t.ok !== true).map((t) => `${t.id}${t.ok === null ? '?' : ''}`).join(' '), so_dung_lan_dau: (r) => r.soDungLanDau, nguoi_sua: (r) => r.nguoiSua, goi: (r) => r.goi, goi_loi: (r) => r.goiLoi, cho_duyet_bi_chan: (r) => r.biChanChoDuyet,
  ms_ban_nhap: (r) => r.thoiGian.toi.banNhap, ms_xem_truoc: (r) => r.thoiGian.toi.xemTruoc, ms_r1: (r) => r.thoiGian.toi.r1, ms_r2: (r) => r.thoiGian.toi.r2, ms_tong: (r) => r.thoiGian.tong, ms_cho_duyet: (r) => r.thoiGian.choDuyet, ms_chu_dong: (r) => r.thoiGian.chuDong, ms_may_chu: (r) => r.thoiGian.mayChu,
  token: (r) => r.token?.so, nguon_token: (r) => r.token?.nguon, chi_phi: (r) => r.chiPhi?.so, nguon_chi_phi: (r) => r.chiPhi?.nguon,
};
/** Có BOM để Excel đọc đúng tiếng Việt. */
export const csv = ({ cacLuot }) => `\ufeff${[Object.keys(COLUMNS).join(','), ...cacLuot.map((r) => Object.values(COLUMNS).map((of) => cell(of(r))).join(','))].join('\r\n')}\r\n`;

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = (v, digits = 1) => v.toLocaleString('vi-VN', { maximumFractionDigits: digits });
const range = (s, scale = 1) => (s.n ? `${n1(s.median / scale)} <small>${n1(s.min / scale)} đến ${n1(s.max / scale)}, n = ${s.n}</small>` : 'N/A');
const table = (head, rows) => `<div class="wide"><table><thead><tr>${head.map((t) => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const KIND = { nguoi: 'mở nguội', nong: 'máy đã chạy trước' };
const VERDICT = { dat: 'Đạt', hong: 'Hỏng', 'chua-ro': 'Chưa rõ', 'khong-ap-dung': 'Không áp dụng' };
const nameOf = (g) => `${esc(CLIENTS[g.client])}<br><small>${esc(g.model ?? 'model không ghi')}, suy luận: ${esc(g.suyLuan ?? 'không ghi')}</small>`;

export function html(all) {
  const parts = all.soSanh.map((s) => {
    const both = all.nhom.filter((g) => g.anh === s.anh && g.kieu === s.kieu);
    const line = (name, of) => [esc(name), ...both.map(of)];
    return `<section><h2>${esc(s.anh)}, ${KIND[s.kieu]}</h2>
<p class="${s.soDuoc ? '' : 'thieu'}">${s.soDuoc ? 'Đủ lượt để đặt cạnh nhau. Số dưới đây chỉ nói về các lượt này, trên máy này.' : `Chưa so tốc độ được: ${esc(s.viSao)}.`}</p>
${table(['', ...both.map((g) => CLIENTS[g.client])], [
    line('Model', (g) => nameOf(g).split('<br>')[1]),
    line('Lượt đạt / đã chạy', (g) => `${g.dat}/${g.n} (${n1(g.tyLeDat * 100, 0)}%)`),
    line('Hỏng, chưa rõ, hết giờ', (g) => `${g.hong}, ${g.chuaRo}, ${g.hetGio}`),
    line('Bài chữ số 808619 đạt', (g) => `${g.chuSoDat}/${g.n}`),
    line('Số đúng lần đầu, trên 13', (g) => range(g.soDungLanDau)),
    line('Lần người phải sửa', (g) => range(g.nguoiSua)),
    line('Lời gọi công cụ', (g) => range(g.goi)),
    line('Lời gọi bị từ chối', (g) => range(g.goiLoi)),
    ...Object.keys(TIMES).map((k) => line(`${k}, giây`, (g) => (g.duDuLieu ? range(g.thoiGian[k], 1000) : `<span class="thieu">chưa đủ dữ liệu</span>${g.thoiGian[k].n ? `<br>${range(g.thoiGian[k], 1000)}` : ''}`))),
  ])}</section>`;
  });
  const runs = table(['Lượt', 'Loại', 'Ảnh', 'Tấm gá', 'Chữ số', 'Kết thúc', 'Chưa đạt'], all.cacLuot.map((r) => [`<code>${esc(r.id)}</code>`, esc(CLIENTS[r.client]), esc(r.anh), VERDICT[r.tam], VERDICT[r.chuSo], esc(r.ket), esc(r.tieuChi.filter((t) => t.ok !== true).map((t) => `${t.id}${t.ok === null ? ' (chưa rõ)' : ''}`).join(', ') || 'không')]));
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>So hai client AI, Hardware Studio AI</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:64rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid #8886;padding:.4rem .8rem;text-align:left;vertical-align:top}thead th{border-bottom-width:2px}tbody th{font-weight:400}small{opacity:.75}.wide{overflow-x:auto}.thieu{color:#b45309}.gia{background:#b91c1c;color:#fff;padding:1rem;font-size:1.3rem;font-weight:700}</style>
${all.synthetic ? '<p class="gia">DỮ LIỆU TỔNG HỢP ĐỂ THỬ BỘ GỘP. KHÔNG PHẢI KẾT QUẢ CỦA CLAUDE CODE HAY CODEX.</p>' : ''}
<h1>So hai client AI trên cùng bài</h1>
<p>${all.ai} lượt AI${all.sdk ? `, và ${all.sdk} lượt SDK chỉ để kiểm phần mềm, không tính vào bảng` : ''}. Số chính là trung vị, kèm nhỏ nhất và lớn nhất. Thời gian chỉ lấy ở lượt đạt mọi tiêu chí bắt buộc. Thời gian máy chủ đo ở máy này; phần còn lại gồm AI, mạng và người.</p>
${parts.join('\n') || '<p class="thieu">Chưa có lượt AI nào.</p>'}
<section><h2>Mọi lượt</h2>${runs}</section>
<p><small>Kết quả của vài lượt trên một máy, với hai bản vẽ. Không cho biết model nào tốt hơn ở việc khác. Lập lúc ${esc(all.luc)}.</small></p></html>\n`;
}

/** Các ket-qua.json trong những thư mục được đưa vào. */
export function collect(folders) {
  return folders.flatMap((f) => {
    const here = resolve(f);
    if (existsSync(join(here, 'ket-qua.json'))) return [readJson(join(here, 'ket-qua.json'))];
    return readdirSync(here, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(here, d.name, 'luot.json'))).sort((a, b) => a.name.localeCompare(b.name)).flatMap((d) => {
      const file = join(here, d.name, 'ket-qua.json');
      if (existsSync(file)) return [readJson(file)];
      console.log(`Chưa chấm, không tính: ${d.name}`);
      return [];
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
  if (!positionals.length || !positionals.every(existsSync)) fail('Cần thư mục chứa các lượt.');
  const runs = collect(positionals);
  if (!runs.length) fail('Chưa có lượt nào được chấm.');
  let all;
  try { all = summarise(runs); } catch (error) { fail(error.message); }
  const out = resolve(values.out ?? positionals[0]);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'so-sanh.json'), `${JSON.stringify(all, null, 2)}\n`);
  writeFileSync(join(out, 'so-sanh.csv'), csv(all));
  writeFileSync(join(out, 'so-sanh.html'), html(all));
  if (all.synthetic) console.log('DỮ LIỆU TỔNG HỢP, không phải kết quả thật.');
  for (const s of all.soSanh) console.log(`${s.anh}, ${KIND[s.kieu]}: ${s.soDuoc ? 'so được' : s.viSao}`);
  console.log(`${all.ai} lượt AI, ${all.sdk} lượt SDK. Đã ghi ${join(out, 'so-sanh.html')}`);
}
