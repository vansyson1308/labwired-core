// SPDX-License-Identifier: MIT
// Dữ liệu thử của Lab cho bài thiết kế tham số: những gì một client gửi cho CAD3D, và con số phải ra
// tính bằng công thức ở đây. Không lấy từ fixture của CAD3D, không nằm trong gói cài đặt.
import { createHash } from 'node:crypto';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const p = (param) => ({ param });
const box = (plane, loops) => ({ ...(plane && { plane }), loops });
const circle = (diameter, center) => ({ rim: { circle: { ...(center && { center }), diameter } } });
const Z = [0, 0, 1];

/** Giá đỡ, bích và N ống lót, theo đề nghiệm thu công khai. Tâm C là (x, 3). */
export function stand({ n, x, d, goc_dau: start }) {
  const axis = { origin: [p('x'), p('y'), 0], direction: Z };
  const ring = (center) => ({ axis: center, count: p('N'), step: p('step'), start: p('start') });
  const holed = (outline, height, bore, hole, center) => ({
    profiles: { outline: box(null, outline), bore: box(null, circle(p('D'), bore)), hole: box(null, circle(p('hole'), hole)) },
    features: {
      solid: { op: 'extrude', profile: 'outline', to: height }, middle: { op: 'extrude', profile: 'bore', from: { neg: { mm: 1 } }, to: { add: [height, { mm: 1 }] } },
      drill: { op: 'extrude', profile: 'hole', from: { neg: { mm: 1 } }, to: { add: [height, { mm: 1 }] } }, drills: { op: 'circular_pattern', of: 'drill', ...ring(center) },
      holed: { op: 'cut', from: 'solid', tools: ['middle', 'drills'] },
    }, body: 'holed',
  });
  const length = (title, value, more) => ({ title, kind: 'length', value, ...more });
  return {
    schema: 'hsa.parametric-model/v1',
    parameters: {
      N: { title: 'Số ống lót', kind: 'count', value: n, min: 3, max: 12 }, x: length('Tâm C theo X', x), y: length('Tâm C theo Y', 3), D: length('Lỗ giữa', d, { min: 10, max: 40 }),
      ring: length('Bán kính vòng lỗ', 29), hole: length('Lỗ lắp ống', 8.4), start: { title: 'Góc lỗ đầu', kind: 'angle', value: start }, step: { title: 'Bước góc', kind: 'angle', value: { div: [{ deg: 360 }, p('N')] } },
      base: length('Giá dày', 8), flange: length('Bích dày', 6), tube: length('Ống dài', { add: [p('base'), p('flange')] }), outer: length('Ống, đường kính ngoài', 8), inner: length('Ống, đường kính trong', 4),
    },
    parts: {
      gia: { title: 'Giá đỡ', ...holed({ edge: { polygon: [[-74, -50], [74, -50], [74, 38], [62, 50], [-74, 50]] } }, p('base'), [p('x'), p('y')], [{ add: [p('x'), p('ring')] }, p('y')], axis) },
      bich: { title: 'Bích', ...holed(circle({ mm: 76 }), p('flange'), [0, 0], [p('ring'), 0], { direction: Z }) },
      ong: { title: 'Ống lót', profiles: { wall: box(null, { ...circle(p('outer')), bore: { circle: { diameter: p('inner') } } }) }, features: { tube: { op: 'extrude', profile: 'wall', to: p('tube') } }, body: 'tube' },
    },
    occurrences: { gia: { part: 'gia' }, bich: { part: 'bich', place: [{ translate: [p('x'), p('y'), p('base')] }] }, ong: { part: 'ong', place: [{ translate: [{ add: [p('x'), p('ring')] }, p('y'), 0] }], pattern: ring(axis) } },
  };
}

/** Chữ L có một lỗ lệch, không đối xứng qua phép nào: hình học khác hẳn cụm trên. */
export const angle = (dat, day = 7) => ({
  schema: 'hsa.parametric-model/v1',
  parameters: { day: { title: 'Dày', kind: 'length', value: day, min: 2, max: 20 } },
  parts: { l: { title: 'Chữ L', profiles: { edge: box(null, { edge: { polygon: [[0, 0], [40, 0], [40, 12], [15, 12], [15, 30], [0, 30]] }, hole: { circle: { center: [31, 5], diameter: 5 } } }) }, features: { solid: { op: 'extrude', profile: 'edge', to: p('day') } }, body: 'solid' } },
  occurrences: Object.fromEntries(dat.map(({ ten, truc, do: turn, dich }) => [ten, { part: 'l', ...((turn || dich.some(Boolean)) && { place: [...(turn ? [{ rotate: { axis: truc, angle: turn } }] : []), { translate: dich }] }) }])),
});

/** Thể tích phải có của từng chi tiết trong cụm, theo công thức của đề. */
export function volumes({ n, d }) {
  const holes = Math.PI * ((d / 2) ** 2 + n * 4.2 ** 2);
  return { gia: (14800 - 72 - holes) * 8, bich: (Math.PI * 38 ** 2 - holes) * 6, ong: Math.PI * (4 ** 2 - 2 ** 2) * 14 };
}
/** Một ống R4 lệch `off` mm trong lỗ R4,2: diện tích hình liềm lấn ra ngoài lỗ. */
export function bite(off, r = 4, R = 4.2) {
  const a = Math.acos((off ** 2 + r ** 2 - R ** 2) / (2 * off * r));
  const b = Math.acos((off ** 2 + R ** 2 - r ** 2) / (2 * off * R));
  const lens = r * r * (a - Math.sin(2 * a) / 2) + R * R * (b - Math.sin(2 * b) / 2);
  return Math.PI * r * r - lens;
}

/** Bộ số của biến thể, chỉ phụ thuộc seed. In lại seed là dựng lại đúng bộ số. */
export function variant(seed) {
  const h = createHash('sha256').update(`hardware-studio bien the ${seed}`).digest();
  const pick = (at, low, high) => Number((low + (h.readUInt32BE(at) / 2 ** 32) * (high - low)).toFixed(2));
  const goc = 1 + (h[12] % 58) / 2;
  return { n: [4, 6, 8][h[0] % 3], x: pick(4, -8, 8), d: pick(8, 16, 26), goc_dau: goc === 13 ? 13.5 : goc };
}

/** Các tệp trong một ZIP của CAD3D, theo thứ tự trong mục lục. */
export function unzip(zip) {
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  const files = [];
  for (let left = zip.readUInt16LE(end + 10), at = zip.readUInt32LE(end + 16); left > 0; left -= 1) {
    const [method, packed, name, extra, note, from] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const data = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
    const raw = zip.subarray(data, data + packed);
    files.push([zip.toString('utf8', at + 46, at + 46 + name), method === 8 ? inflateRawSync(raw) : raw]);
    at += 46 + name + extra + note;
  }
  return files;
}
/** Đóng lại thành ZIP hợp lệ. Chỉ để làm gói cố ý sai cho verifier bắt. */
export function rezip(files) {
  const [body, index] = [[], []];
  let at = 0;
  for (const [name, bytes] of files) {
    const [n, packed] = [Buffer.from(name), deflateRawSync(bytes)];
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0x21, 8);
    head.writeUInt32LE(crc32(bytes), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(bytes.length, 18); head.writeUInt16LE(n.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    body.push(Buffer.from('PK\x03\x04', 'latin1'), head, n, packed);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head, tail, n);
    at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, dir, end]);
}
/** Sửa bên trong một gói rồi tính lại mọi mã băm trong manifest cho khớp, như một người cố giấu chỗ sửa. */
export function retold(zip, bend) {
  const files = new Map(unzip(zip));
  const m = JSON.parse(files.get('manifest.json').toString('utf8'));
  bend(files, m);
  for (const f of m.files) { const bytes = files.get(f.path); f.bytes = bytes.length; f.sha256 = createHash('sha256').update(bytes).digest('hex'); }
  files.set('manifest.json', Buffer.from(`${JSON.stringify(m, null, 2)}\n`));
  return rezip([...files]);
}
