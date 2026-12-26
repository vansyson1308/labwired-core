// SPDX-License-Identifier: MIT
// Dữ liệu thử của Lab cho bài động học: hình của từng chi tiết, viết theo hsa.parametric-model/v1, đúng
// những kích thước mà dong-hoc/hinh.py tính riêng. Không lấy từ fixture của CAD3D, không nằm trong gói.
// Tệp này chỉ dựng hình và chỗ đứng ở góc 0. Khớp ghi bằng lời
// của bài (joints); đổi sang tên trường của hợp đồng là việc của noi-cad.mjs.
import { createHash } from 'node:crypto';

const p = (param) => ({ param });
const num = (kind, title, value, more) => ({ title, kind, value, ...more });
const mm = (title, value, more) => num('length', title, value, more);
const deg = (title, value) => num('angle', title, value);
export const circle = (x, y, r) => ({ circle: { center: [x, y], diameter: typeof r === 'number' ? 2 * r : { mul: [2, r] } } });
export const box = (x0, y0, x1, y1) => ({ polygon: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
/** Rãnh hai đầu tròn: tâm, nửa chiều dài giữa hai tâm cung, nửa bề rộng. */
export const slot = (x, y, half, r, along) => (along === 'x'
  ? { path: { start: [x - half, y - r], segments: [{ line: [x + half, y - r] }, { arc: { center: [x + half, y], turn: 180 } }, { line: [x - half, y + r] }, { arc: { center: [x - half, y], turn: 180 } }] } }
  : { path: { start: [x + r, y - half], segments: [{ line: [x + r, y + half] }, { arc: { center: [x, y + half], turn: 180 } }, { line: [x - r, y - half] }, { arc: { center: [x, y - half], turn: 180 } }] } });

/** Một chi tiết từ các lớp [vòng ngoài và các lỗ của nó, z dưới, z trên]. Nhiều lớp thì hợp lại. */
export function part(title, layers) {
  const names = layers.map((_, i) => `lop${i + 1}`);
  const features = Object.fromEntries(layers.map(([, from, to], i) => [names[i], { op: 'extrude', profile: names[i], ...(from && { from: { mm: from } }), to: { mm: to } }]));
  if (layers.length > 1) features.ca = { op: 'union', of: names };
  return { title, profiles: Object.fromEntries(layers.map(([loops], i) => [names[i], { loops }])), features, body: layers.length > 1 ? 'ca' : names[0] };
}
const at = (r, turn) => [{ mul: [r, { cos: turn }] }, { mul: [r, { sin: turn }] }];
const cuc = (r, turn) => [r * Math.cos((turn * Math.PI) / 180), r * Math.sin((turn * Math.PI) / 180)];

const HINH = {
  /** Bài công khai: hai chốt trên một trục, hai con trượt có rãnh, vuông góc nhau. */
  'hai-ranh': (c) => ({
    parameters: { rA: mm('Chốt A, bán kính quay', c.rA, { min: 0 }), phaA: deg('Chốt A, pha', c.phaA), rB: mm('Chốt B, bán kính quay', c.rB, { min: 0 }), phaB: deg('Chốt B, pha', c.phaB) },
    parts: {
      khung: part('Khung', [[{ ngoai: box(-32, -32, 32, 32), o: circle(0, 0, 20.2), dau: circle(28, 28, 1.5) }, 0, 4],
        [{ ray: box(-30, 20.3, 30, 24.3) }, 4, 10], [{ ray: box(-30, -24.3, 30, -20.3) }, 4, 10], [{ ray: box(20.3, -30, 24.3, 30) }, -6, 0], [{ ray: box(-24.3, -30, -20.3, 30) }, -6, 0]]),
      rotor: part('Trục quay mang hai chốt', [[{ dia: circle(0, 0, 20), dau: circle(...cuc(15, 200), 1.5) }, 0, 4], [{ chot: circle(...at(p('rA'), p('phaA')), 2) }, 4, 11], [{ chot: circle(...at(p('rB'), p('phaB')), 2) }, -7, 0]]),
      truotA: part('Con trượt A', [[{ ngoai: box(-8, -20.2, 8, 20.2), ranh: slot(0, 0, 12, 2.1, 'y'), dau: circle(5, -16.5, 1.5) }, 6, 10]]),
      truotB: part('Con trượt B', [[{ ngoai: box(-20.2, -8, 20.2, 8), ranh: slot(0, 0, 12, 2.1, 'x'), dau: circle(17, 5, 1.5) }, -6, -2]]),
    },
    cho: { truotA: [{ translate: [at(p('rA'), p('phaA'))[0], 0, 0] }], truotB: [{ translate: [0, at(p('rB'), p('phaB'))[1], 0] }] },
  }),
  /** Tay quay, thanh truyền, con trượt trên đường y = e. */
  'tay-quay': ({ r, l, e }) => {
    const run = Math.sqrt(l * l - e * e);
    return {
      parameters: { r: mm('Tay quay', r), l: mm('Thanh truyền', l), e: mm('Đường trượt lệch tâm', e) },
      parts: {
        khung: part('Khung', [[{ ngoai: box(-18, -18, 56, 18), o: circle(0, 0, 14.2), ranh: { polygon: [[16, -4.1], [52, -4.1], [52, 4.1], [16, 4.1]].map(([x, y]) => [x, { add: [p('e'), { mm: y }] }]) }, dau: circle(-15, 14, 1.5) }, 0, 4]]),
        rotor: part('Tay quay', [[{ dia: circle(0, 0, 14), dau: circle(...cuc(9, 130), 1.5) }, 0, 4], [{ chot: circle(p('r'), 0, 2) }, 4, 11]]),
        thanh: part('Thanh truyền', [[{ ngoai: { polygon: [[-5, -4], [{ add: [p('l'), { mm: 5 }] }, -4], [{ add: [p('l'), { mm: 5 }] }, 4], [-5, 4]] }, lon: circle(0, 0, 2.1), nho: circle(p('l'), 0, 2.1), dau: circle(12, 1.5, 1) }, 6, 9]]),
        truot: part('Con trượt', [[{ ngoai: box(-6, -4, 6, 4), dau: circle(4, 2, 1) }, 0, 4], [{ chot: circle(0, 0, 2) }, 4, 11]]),
      },
      cho: { thanh: [{ rotate: { axis: [0, 0, 1], angle: (Math.asin(e / l) * 180) / Math.PI } }, { translate: [p('r'), 0, 0] }], truot: [{ translate: [r + run, p('e'), 0] }] },
    };
  },
  /** Chốt chạy trong rãnh của một cần lắc có tâm ở (−d, 0). */
  'cu-lit': ({ r, d, L }) => ({
    parameters: { r: mm('Chốt, bán kính quay', r), d: mm('Khoảng hai tâm', d), L: mm('Đầu cần', L) },
    parts: {
      khung: part('Khung', [[{ ngoai: box(-d - 6, -18, 18, 18), o: circle(0, 0, 14.2), dau: circle(15, 14, 1.5) }, 0, 4], [{ tru: circle({ neg: p('d') }, 0, 2) }, 4, 11]]),
      rotor: part('Trục quay mang chốt', [[{ dia: circle(0, 0, 14), dau: circle(...cuc(9, 130), 1.5) }, 0, 4], [{ chot: circle(p('r'), 0, 2) }, 4, 11]]),
      can: part('Cần lắc', [[{ ngoai: box(-5, -5, L + 4, 5), tam: circle(0, 0, 2.1), ranh: slot(d, 0, r + 2, 2.1, 'x'), dau: circle(8, 2.5, 1), mui: circle(p('L'), 0, 1) }, 6, 9]]),
    },
    cho: { can: [{ translate: [{ neg: p('d') }, 0, 0] }] },
  }),
  /** Một chốt đi ngang những trụ đứng yên: bài va chạm giữa hai góc. */
  'chot-tru': ({ R, r, z: [z0, z1], vat_can }) => ({
    parameters: { R: mm('Chốt, bán kính quay', R) },
    parts: {
      khung: part('Khung', [[{ ngoai: box(-105, -105, 105, 105), dau: circle(90, 80, 3) }, -6, -4]]),
      rotor: part('Trục quay mang chốt', [[{ dia: circle(0, 0, R + 3), dau: circle(...cuc(60, 200), 3) }, z0 - 2, z0], [{ chot: circle(p('R'), 0, r) }, z0, z1]]),
      ...Object.fromEntries(vat_can.map((v) => [v.ten, part('Trụ đứng yên', [[{ tru: circle(...cuc(v.rho, v.goc), v.r) }, ...v.z]])])),
    },
    cho: {},
  }),
};

/** Mô hình hình học của một cơ cấu, đứng ở góc 0. `dat` quay rồi dời cả cụm, như dong-hoc/loi_giai.py. */
export function shape(co_cau) {
  const { parameters, parts, cho } = HINH[co_cau.loai](co_cau);
  const whole = co_cau.dat ? [{ rotate: { axis: co_cau.dat.truc, angle: co_cau.dat.do } }, { translate: co_cau.dat.dich }] : [];
  return {
    schema: 'hsa.parametric-model/v1', parameters, parts,
    occurrences: Object.fromEntries(Object.keys(parts).map((id) => { const place = [...(cho[id] ?? []), ...whole]; return [id, { part: id, ...(place.length && { place }) }]; })),
  };
}

const Z = [0, 0, 1];
/** Khớp của từng cơ cấu, theo hình học của bài chứ chưa theo tên trường nào: điểm và hướng đều nằm trong hệ của chi tiết. */
// Rãnh dài hơn đường tâm hai cung 0,1 mm mỗi đầu: chốt nhỏ hơn rãnh chừng đó.
const KHOP = {
  'hai-ranh': (c) => ({
    khop: [
      { ten: 'truc', loai: 'quay', nen: 'khung', dong: 'rotor', tamNen: [0, 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'raiA', loai: 'truot', nen: 'khung', dong: 'truotA', huong: [1, 0, 0], min: -12.5, max: 12.5 },
      { ten: 'raiB', loai: 'truot', nen: 'khung', dong: 'truotB', huong: [0, 1, 0], min: -12.5, max: 12.5 },
      { ten: 'ranhA', loai: 'chot-ranh', chot: 'rotor', tamChot: [...at(p('rA'), p('phaA')), 0], ranh: 'truotA', tamRanh: [0, 0, 0], doc: [0, 1, 0], huong: Z, nua: 12.1 },
      { ten: 'ranhB', loai: 'chot-ranh', chot: 'rotor', tamChot: [...at(p('rB'), p('phaB')), 0], ranh: 'truotB', tamRanh: [0, 0, 0], doc: [1, 0, 0], huong: Z, nua: 12.1 },
    ],
    dau: { A: ['truotA', [0, 0, 0]], B: ['truotB', [0, 0, 0]] },
  }),
  'tay-quay': () => ({
    khop: [
      { ten: 'truc', loai: 'quay', nen: 'khung', dong: 'rotor', tamNen: [0, 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'dauLon', loai: 'quay', nen: 'rotor', dong: 'thanh', tamNen: [p('r'), 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'dauNho', loai: 'quay', nen: 'thanh', dong: 'truot', tamNen: [p('l'), 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'rai', loai: 'truot', nen: 'khung', dong: 'truot', tamNen: [0, p('e'), 0], tamDong: [0, 0, 0], huong: [1, 0, 0] },
    ],
    dau: { A: ['truot', [0, 0, 0]], B: ['thanh', [{ div: [p('l'), 2] }, 0, 0]] },
  }),
  'cu-lit': ({ r }) => ({
    khop: [
      { ten: 'truc', loai: 'quay', nen: 'khung', dong: 'rotor', tamNen: [0, 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'tamCan', loai: 'quay', nen: 'khung', dong: 'can', tamNen: [{ neg: p('d') }, 0, 0], tamDong: [0, 0, 0], huong: Z },
      { ten: 'ranh', loai: 'chot-ranh', chot: 'rotor', tamChot: [p('r'), 0, 0], ranh: 'can', tamRanh: [p('d'), 0, 0], doc: [1, 0, 0], huong: Z, nua: r + 2 },
    ],
    dau: { A: ['rotor', [p('r'), 0, 0]], B: ['can', [p('L'), 0, 0]] },
  }),
  'chot-tru': ({ vat_can }) => ({
    khop: [{ ten: 'truc', loai: 'quay', nen: 'khung', dong: 'rotor', tamNen: [0, 0, 0], tamDong: [0, 0, 0], huong: Z }, ...vat_can.map((v) => ({ ten: `giu-${v.ten}`, loai: 'co-dinh', nen: 'khung', dong: v.ten }))],
    dau: { A: ['rotor', [p('R'), 0, 0]] },
  }),
};
/** `chieu` −1 là trục dẫn quay quanh −Z: góc dương thì mọi thứ đi ngược lại. */
export function joints(co_cau) {
  const { khop, dau } = KHOP[co_cau.loai](co_cau);
  return { khop: khop.map((k) => (k.ten === 'truc' && co_cau.chieu === -1 ? { ...k, huong: [0, 0, -1] } : k)), dau, dat: 'khung', dan: { khop: 'truc', min: 0, max: 360, goc: 0 } };
}

export const R1 = { loai: 'hai-ranh', rA: 12, phaA: 0, rB: 8, phaB: 30 };
export const R2 = { ...R1, rB: 10, phaB: -15 };
export const POST = { loai: 'chot-tru', R: 100, r: 0.5, z: [0, 6], vat_can: [{ ten: 'tru1', rho: 100, goc: 2.5, r: 0.5, z: [2, 8] }] };

/** Số ngẫu nhiên chỉ phụ thuộc seed. In lại seed là dựng lại đúng mọi biến thể. */
export function dice(seed, name) {
  let n = 0;
  return () => createHash('sha256').update(`hardware-studio dong hoc ${seed} ${name} ${n++}`).digest().readUInt32BE(0) / 2 ** 32;
}
export const pick = (roll, low, high, digits = 2) => Number((low + roll() * (high - low)).toFixed(digits));
const placed = (roll) => ({ truc: [pick(roll, 0.2, 1), pick(roll, -1, -0.2), pick(roll, 0.2, 1)], do: pick(roll, 20, 160), dich: [pick(roll, -60, 60), pick(roll, -60, 60), pick(roll, -60, 60)] });

/** Các dãy góc của tiêu chí. Góc lẻ có ba chữ số thập phân và không bao giờ là số nguyên. */
export function angles(seed, name = 'goc') {
  const roll = dice(seed, name);
  const odd = () => Math.floor(roll() * 360) + (1 + Math.floor(roll() * 998)) / 1000;
  const up = Array.from({ length: 361 }, (_, i) => i);
  const [stop, back, away] = [odd(), odd(), odd()];
  const jump = up.filter((g) => g % 5 === 0);
  for (let i = jump.length - 1; i > 0; i -= 1) { const j = Math.floor(roll() * (i + 1)); [jump[i], jump[j]] = [jump[j], jump[i]]; }
  return { xuoi: up, dao: up.toReversed(), dung: [30, stop, stop, stop, stop, 31], lap: [back, away, back, 0, back, 360, back], nhay: jump, le: Array.from({ length: 48 }, odd) };
}

/** Các biến thể giữ kín: chỉ có số khi đã có seed, và seed chỉ có khi CAD3D đã khóa commit. */
export function variants(seed) {
  const roll = dice(seed, 'bien the');
  const turned = { loai: 'hai-ranh', rA: pick(roll, 6, 11.5), phaA: pick(roll, -170, 170), rB: pick(roll, 5, 11.5), phaB: pick(roll, -170, 170), dat: placed(roll) };
  if (Math.abs(turned.phaA) % 90 < 1) turned.phaA += 7;
  const post = (goc, rho) => ({ ...POST, vat_can: [{ ...POST.vat_can[0], goc, rho }] });
  const near = pick(roll, 0.9, 1.9, 3);
  return {
    'quay-ca-cum': turned,
    'dao-chieu': { ...turned, dat: placed(roll), chieu: -1 },
    // l − r phải đủ lớn: con trượt dài 12 mm không được lùi quá đầu rãnh ở x = 16. CAD3D đã bắt được một biến thể cũ tự lấn vì thế.
    'tay-quay': { loai: 'tay-quay', r: pick(roll, 7, 9), l: pick(roll, 32, 34), e: pick(roll, 1, 5), dat: placed(roll) },
    'cu-lit': { loai: 'cu-lit', r: pick(roll, 6, 10), d: 30, L: 48, chieu: roll() < 0.5 ? -1 : 1 },
    'vat-can-lech': post(roll() < 0.5 ? near : Number((5 - near).toFixed(3)), pick(roll, 99.7, 100.3)),
    'vat-can-sat': post(pick(roll, 1, 4, 3), 101.02),
  };
}
