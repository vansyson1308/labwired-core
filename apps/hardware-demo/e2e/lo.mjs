// SPDX-License-Identifier: MIT
// Tấm thử ý định của lỗ và rãnh: mô hình đòi gì, và khối thật ra sao. Ai đọc STEP cũng đếm lại được.
// Thể tích, số lỗ xuyên và chỗ mỏng nhất ở đây tính từ kích thước của đề, không hỏi CAD3D.
// `yDinh` viết theo lời của bài; đổi sang tên trường của hợp đồng là việc của noi-cad.mjs.
import { box, circle, dice, part, pick, slot } from './co-cau.mjs';

const { PI, acos, sqrt } = Math;
/** Diện tích chung của hai hình tròn cùng bán kính r, tâm cách nhau d. */
const lens = (r, d) => (d >= 2 * r ? 0 : 2 * r * r * acos(d / (2 * r)) - (d / 2) * sqrt(4 * r * r - d * d));
/** Phần của hình tròn nằm quá một đường thẳng cách tâm h, h < r. */
const cap = (r, h) => r * r * acos(h / r) - h * sqrt(r * r - h * h);

export function plates(seed) {
  const roll = dice(seed, 'lo');
  const [W, H, T, d] = [pick(roll, 56, 70, 1), pick(roll, 40, 50, 1), pick(roll, 5, 8, 1), pick(roll, 5, 7, 1)];
  const r = d / 2;
  const slab = W * H * T;
  const hole = PI * r * r * T;
  const [x, y] = [W / 2 - 9, H / 2 - 9];
  const four = [[x, y], [-x, y], [x, -y], [-x, -y]];
  const want = { loai: 'lo', so: 4, duongKinh: d, tam: four, mepNhoNhat: 3 };
  /** Mỗi mũi khoan là [tâm, bán kính, z dưới]. Khoan từ mặt trên xuống. */
  const plate = (title, drills, more = {}) => {
    const p = part(title, [[{ ngoai: box(-W / 2, -H / 2, W / 2, H / 2), ...more }, 0, T]]);
    drills.forEach(([c, rr, from], i) => {
      p.profiles[`khoan${i + 1}`] = { loops: { o: circle(...c, rr) } };
      p.features[`khoan${i + 1}`] = { op: 'extrude', profile: `khoan${i + 1}`, from: { mm: from }, to: { mm: T + 1 } };
    });
    if (drills.length) { p.features.con = { op: 'cut', from: p.body, tools: drills.map((_, i) => `khoan${i + 1}`) }; p.body = 'con'; }
    return p;
  };
  const all = (list, rr = r) => list.map((c) => [c, rr, -1]);
  const near = pick(roll, 0.15, 0.6, 2); // thành còn lại, mỏng hơn mức đòi
  const over = pick(roll, 0.6, r - 0.6, 2); // tâm cách mép, nhỏ hơn bán kính: lỗ hở ra ngoài
  const shift = pick(roll, 0.02, 0.4, 3);
  const apart = pick(roll, 1, d - 1, 2);
  const w = r + 0.1;
  const swap = (c) => [c, ...four.slice(1)];
  return {
    dung: { tam: plate('Bốn lỗ đúng', all(four)), yDinh: [want], dat: true, xuyen: 4, theTich: slab - 4 * hole },
    'ranh-dung-y': { tam: plate('Rãnh có chủ ý', [], { ranh: slot(0, 0, 8, w, 'x') }), yDinh: [{ loai: 'ranh', so: 1, rong: 2 * w, dai: 16 + 2 * w, tam: [[0, 0]], mepNhoNhat: 3 }], dat: true, xuyen: 1, theTich: slab - T * (PI * w * w + 32 * w) },
    // Chỉ đòi số lượng: đếm mũi khoan thì đủ bốn, đếm lỗ thật thì ba.
    'hai-mui-mot-cho': { tam: plate('Hai mũi khoan cùng một chỗ', all([four[0], four[0], four[2], four[3]])), yDinh: [{ loai: 'lo', so: 4, duongKinh: d }], dat: false, xuyen: 3, theTich: slab - 3 * hole },
    'khoan-chua-thung': { tam: plate('Một lỗ chưa thủng', [...all(four.slice(1)), [four[0], r, T / 2]]), yDinh: [want], dat: false, xuyen: 3, theTich: slab - 3.5 * hole },
    'ho-ra-mep': { tam: plate('Một lỗ hở ra mép', all(swap([W / 2 - over, 0]))), yDinh: [{ ...want, tam: swap([W / 2 - over, 0]) }], dat: false, xuyen: 3, theTich: slab - 4 * hole + T * cap(r, over) },
    'thanh-mong': { tam: plate('Thành còn quá mỏng', all(swap([W / 2 - r - near, 0]))), yDinh: [{ ...want, tam: swap([W / 2 - r - near, 0]) }], dat: false, xuyen: 4, mep: near, theTich: slab - 4 * hole },
    'hai-lo-an-nhau': { tam: plate('Hai lỗ ăn vào nhau', all([[0, 0], [apart, 0], four[2], four[3]])), yDinh: [{ ...want, tam: [[0, 0], [apart, 0], four[2], four[3]] }], dat: false, xuyen: 3, theTich: slab - 4 * hole + T * lens(r, apart) },
    'sai-duong-kinh': { tam: plate('Sai đường kính', all(four, r + shift / 2)), yDinh: [want], dat: false, xuyen: 4, theTich: slab - 4 * PI * (r + shift / 2) ** 2 * T },
    'lech-tam': { tam: plate('Lệch tâm', all(swap([x - shift, y]))), yDinh: [want], dat: false, xuyen: 4, theTich: slab - 4 * hole },
    // Không khai gì thì là mô hình v1 như trước: chỉ được lưu ý, không được chặn.
    'khong-khai': { tam: plate('Không khai ý định', all(swap([W / 2 - over, 0]))), yDinh: [], dat: true, xuyen: 3, theTich: slab - 4 * hole + T * cap(r, over) },
  };
}
export const plateModel = ({ tam }) => ({ schema: 'hsa.parametric-model/v1', parts: { tam }, occurrences: { tam: { part: 'tam' } } });
