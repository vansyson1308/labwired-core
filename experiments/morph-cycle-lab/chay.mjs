// SPDX-License-Identifier: MIT
// Tính lại mọi kết quả từ tệp trace đang giữ và ghi ket-qua/. Không mạng, không thiết bị.
//
//   node chay.mjs [THƯ_MỤC_RA]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCHEMA, check, session } from './dinh-dang.mjs';
import { COUNTING, LOADS, bruteForce, dynamic, load, reversed, score } from './vong.mjs';

export function compute() {
  const text = readFileSync(join(import.meta.dirname, 'du-lieu/segment-0-9.json'), 'utf8');
  const trace = JSON.parse(text);
  if (trace.source !== 'labwired-wasm' || trace.digits.join() !== COUNTING.join()) throw new Error('Trace không phải mười chữ số do firmware trong LabWired phát.');
  const { masks } = trace;
  const sha256 = createHash('sha256').update(text).digest('hex');
  const all = bruteForce(masks);
  const again = dynamic(masks);
  if (all.peak !== again.peak || all.total !== again.total || all.orders.length !== again.count) throw new Error(`Hai cách tìm không khớp: ${JSON.stringify([all, again])}`);
  // Đi ngược chỉ đổi tên hai chiều. Lấy vòng có chữ số ở vị trí 1 nhỏ hơn làm đại diện.
  const optimal = [...all.orders].sort((a, b) => a[1] - b[1])[0];
  const cycles = { 'đếm 0…9': COUNTING, 'ít bit đổi': optimal };
  const loads = LOADS.flatMap(([name, sequences]) => Object.entries(cycles).map(([cycle, order]) => ({ load: name, cycle, order, ...load(order, masks, sequences) })));
  return { sha256, trace, masks, all, again, optimal, cycles, loads };
}

/** Chỉ số nào vòng này hơn ở tải này mà thua ở tải khác. Ít hơn là "hơn", chỉ theo nghĩa số học. */
export function tradeoffs(loads) {
  const names = [...new Set(loads.map((l) => l.load))];
  const [a, b] = [...new Set(loads.map((l) => l.cycle))];
  const of = (name, cycle) => loads.find((l) => l.load === name && l.cycle === cycle);
  return ['steps', 'turns', 'bits'].map((metric) => {
    const difference = names.map((load) => ({ load, value: of(load, b)[metric] - of(load, a)[metric] }));
    const values = difference.map((d) => d.value);
    return { metric, difference, mixed: values.some((v) => v < 0) && values.some((v) => v > 0) };
  });
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const out = resolve(process.argv[2] ?? join(import.meta.dirname, 'ket-qua'));
  mkdirSync(out, { recursive: true });
  const { sha256, trace, masks, all, again, optimal, cycles, loads } = compute();
  const csv = (name, head, rows) => writeFileSync(join(out, name), `${[head, ...rows].map((r) => r.map((v) => { if (/[",\n]/.test(String(v))) throw new Error(`Ô CSV có dấu phẩy hay nháy: ${v}`); return v; }).join(',')).join('\n')}\n`);
  const scored = [...Object.entries(cycles), ['ít bit đổi (đi ngược)', reversed(optimal)]].map(([name, order]) => ({ name, order, ...score(order, masks) }));
  csv('vong.csv', ['vong', 'thu_tu', 'dinh_bit_doi', 'tong_bit_doi', 'bit_doi_tung_canh'], scored.map((s) => [s.name, s.order.join(' '), s.peak, s.total, s.edges.join(' ')]));
  csv('tai.csv', ['tai', 'vong', 'so_lenh', 'buoc_truc', 'doi_chieu', 'trang_thai_di_qua', 'tong_bit_doi', 'vi_tri_dung'], loads.map((l) => [l.load, l.cycle, l.commands, l.steps, l.turns, l.passed, l.bits, l.stop ?? '']));
  csv('lenh.csv', ['tai', 'vong', 'tu_so', 'toi_so', 'tu_vi_tri', 'vi_tri_dung', 'chieu', 'buoc', 'hai_chieu_bang_nhau', 'so_di_qua', 'bit_doi', 'doi_chieu'], loads.flatMap((l) => l.rides.flatMap((r) => r.moves.map((m, i) => [l.load, l.cycle, r.digits[i], m.digit, m.from, m.to, m.direction, m.steps, Number(m.tie), m.passed.map((p) => l.order[p]).join(' '), m.bits, Number(m.turned)]))));
  const fixture = {
    schema: SCHEMA, experimental: true, note: 'Dữ liệu thử, ngoài production. Chỉ là phép tính trên mặt nạ; chưa có quan sát nào trên cơ cấu thật.',
    trace: { schema: trace.schema, version: trace.version, sha256, source: trace.source }, masks,
    tieRule: 'Hai chiều bằng nhau thì đi chiều tăng vị trí', directions: { 1: 'tăng vị trí', '-1': 'giảm vị trí', 0: 'đứng yên' },
    sessions: loads.filter((l) => l.rides.length === 1).map((l) => session({ id: `${l.load} | ${l.cycle}`, order: l.order, masks, ride: l.rides[0] })),
  };
  check(fixture);
  writeFileSync(join(out, 'morph-cycle-lab-v1.json'), `${JSON.stringify(fixture, null, 2)}\n`);
  writeFileSync(join(out, 'tom-tat.json'), `${JSON.stringify({ trace: sha256, masks, search: { bruteForce: { orders: all.seen, peak: all.peak, total: all.total, optimal: all.orders }, dynamic: again }, cycles: scored, tradeoffs: tradeoffs(loads) }, null, 2)}\n`);
  for (const s of scored) console.log(`${s.name}: ${s.order.join(' ')}  đỉnh ${s.peak}, tổng ${s.total}`);
  for (const l of loads) console.log(`${l.load} | ${l.cycle}: ${l.steps} bước, ${l.turns} đổi chiều, ${l.passed} trạng thái đi qua, ${l.bits} bit đổi, dừng ở vị trí ${l.stop ?? '-'}`);
  for (const t of tradeoffs(loads)) console.log(`${t.metric}, vòng ít bit đổi trừ vòng đếm: ${t.difference.map((d) => `${d.load}: ${d.value}`).join('; ')}${t.mixed ? '  hơn ở tải này, thua ở tải khác' : ''}`);
}
