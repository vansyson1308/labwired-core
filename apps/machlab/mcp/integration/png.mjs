// SPDX-License-Identifier: MIT
// Đọc PNG và tìm đèn sáng bằng điểm ảnh, không dựa vào chữ hay nhãn trên ảnh.
import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const CHANNELS = { 2: 3, 6: 4 };

/** PNG 8 bit, RGB hoặc RGBA, không xen dòng. Trả điểm ảnh và các thẻ chữ. */
export function decodePng(bytes) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) throw new Error('không phải PNG');
  let head;
  let ended = false;
  const data = [];
  const tags = {};
  for (let at = 8; at < bytes.length && !ended;) {
    const size = bytes.readUInt32BE(at);
    const kind = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + size);
    if (body.length !== size) throw new Error('PNG bị cụt');
    if (kind === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], interlace: body[12] };
    else if (kind === 'IDAT') data.push(body);
    else if (kind === 'tEXt') tags[body.toString('latin1', 0, body.indexOf(0))] = body.toString('latin1', body.indexOf(0) + 1);
    else if (kind === 'IEND') ended = true;
    at += size + 12;
  }
  const channels = CHANNELS[head?.color];
  if (!ended || head.depth !== 8 || head.interlace || !channels) throw new Error('PNG bị cụt hoặc không phải RGB 8 bit');
  const { width, height } = head;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(data));
  if (raw.length !== (stride + 1) * height) throw new Error('PNG thiếu điểm ảnh');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const here = y * stride + i;
      const left = i < channels ? 0 : pixels[here - channels];
      const up = y ? pixels[here - stride] : 0;
      const corner = y && i >= channels ? pixels[here - stride - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      } else if (filter) throw new Error(`PNG có bộ lọc lạ ${filter}`);
      pixels[here] = raw[y * (stride + 1) + 1 + i] + guess;
    }
  }
  return { width, height, channels, pixels, tags };
}

/** Màu hổ phách của đèn sáng: đỏ mạnh, lục vừa, gần như không có lam. */
const amber = (r, g, b) => r >= 200 && g >= 120 && g <= 215 && b <= 60;

/**
 * Vùng liền màu hổ phách lớn nhất, và tổng số điểm màu này trên cả ảnh. Vùng của
 * đèn lớn hơn hẳn các ô màu trong chú thích.
 */
export function findLamp({ width, height, channels, pixels }) {
  const lit = new Uint8Array(width * height);
  let total = 0;
  for (let i = 0; i < lit.length; i += 1) {
    const p = i * channels;
    if (amber(pixels[p], pixels[p + 1], pixels[p + 2])) { lit[i] = 1; total += 1; }
  }
  let best = { size: 0, x: null, y: null };
  for (let start = 0; start < lit.length; start += 1) {
    if (!lit[start]) continue;
    const queue = [start];
    lit[start] = 0;
    let [sumX, sumY] = [0, 0];
    for (let q = 0; q < queue.length; q += 1) {
      const at = queue[q];
      const x = at % width;
      sumX += x;
      sumY += (at - x) / width;
      for (const [next, inside] of [[at - 1, x > 0], [at + 1, x < width - 1], [at - width, at >= width], [at + width, at + width < lit.length]]) {
        if (inside && lit[next]) { lit[next] = 0; queue.push(next); }
      }
    }
    if (queue.length > best.size) best = { size: queue.length, x: Math.round(sumX / queue.length), y: Math.round(sumY / queue.length) };
  }
  return { ...best, total };
}
