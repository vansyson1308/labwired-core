// SPDX-License-Identifier: MIT
// Đọc PNG, tìm đèn sáng và đọc bảy thanh bằng điểm ảnh, không dựa vào chữ hay nhãn trên ảnh.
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

/** Các vùng liền nhau gồm những điểm mà wanted(r, g, b) nhận: số điểm, tâm, khung bao. */
function regions({ width, height, channels, pixels }, wanted) {
  const left = new Uint8Array(width * height);
  for (let i = 0; i < left.length; i += 1) {
    const p = i * channels;
    if (wanted(pixels[p], pixels[p + 1], pixels[p + 2])) left[i] = 1;
  }
  const found = [];
  for (let start = 0; start < left.length; start += 1) {
    if (!left[start]) continue;
    const queue = [start];
    left[start] = 0;
    const r = { size: 0, x: 0, y: 0, x0: width, x1: 0, y0: height, y1: 0 };
    for (let q = 0; q < queue.length; q += 1) {
      const at = queue[q];
      const x = at % width;
      const y = (at - x) / width;
      r.x += x;
      r.y += y;
      r.x0 = Math.min(r.x0, x);
      r.x1 = Math.max(r.x1, x + 1);
      r.y0 = Math.min(r.y0, y);
      r.y1 = Math.max(r.y1, y + 1);
      for (const [next, inside] of [[at - 1, x > 0], [at + 1, x < width - 1], [at - width, y > 0], [at + width, y < height - 1]]) {
        if (inside && left[next]) { left[next] = 0; queue.push(next); }
      }
    }
    r.size = queue.length;
    r.x = Math.round(r.x / r.size);
    r.y = Math.round(r.y / r.size);
    found.push(r);
  }
  return found.sort((a, b) => b.size - a.size);
}

/**
 * Vùng liền màu hổ phách lớn nhất, và tổng số điểm màu này trên cả ảnh. Vùng của
 * đèn lớn hơn hẳn các ô màu trong chú thích.
 */
export function findLamp(picture) {
  const all = regions(picture, amber);
  const { size, x, y } = all[0] ?? { size: 0, x: null, y: null };
  return { size, x, y, total: all.reduce((n, r) => n + r.size, 0) };
}

const slate = (r, g, b) => r >= 105 && r <= 145 && g > r && b > g && b <= 165;
const dark = (r, g, b) => Math.max(r, g, b) < 95;

/**
 * Bảy thanh của chữ số nhìn từ trên xuống, chỉ đọc từ điểm ảnh. Kích thước của khung
 * và thanh (mm) cho biết mỗi thanh nằm đâu; màu ở giữa thanh cho biết mặt nào ra ngoài.
 * Trả mặt nạ, a là bit 0. Thanh không rõ mặt nào thì ném lỗi.
 */
export function readBars(picture, { bar, tray }) {
  // Trục hai thanh kề nhau cắt nhau ở góc chữ số; mũi mỗi thanh dừng cách góc một khoảng bar.gap.
  const half = bar.length / 2 + bar.gap;
  const rim = bar.width + 2 * (tray.side + tray.wall);
  const [wide, high] = [2 * half + rim, 4 * half + rim];
  const box = regions(picture, slate).reduce((best, r) => ((r.x1 - r.x0) * (r.y1 - r.y0) > (best.x1 - best.x0) * (best.y1 - best.y0) ? r : best), { x0: 0, x1: 0, y0: 0, y1: 0 });
  const [kx, ky] = [(box.x1 - box.x0) / wide, (box.y1 - box.y0) / high];
  if (!(kx > 1) || Math.abs(kx / ky - 1) > 0.01) throw new Error(`khung trong ảnh không đúng tỉ lệ ${wide} × ${high} mm`);
  const [cx, cy] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
  const at = [[0, 2], [1, 1], [1, -1], [0, -2], [-1, -1], [-1, 1], [0, 0]];
  return at.reduce((mask, [ix, iy], i) => {
    const flat = ix === 0; // thanh ngang: a, d, g
    const [rx, ry] = (flat ? [bar.length, bar.width] : [bar.width, bar.length]).map((v) => 0.3 * v);
    let [lit, off, all] = [0, 0, 0];
    for (let y = Math.ceil(cy - (iy * half + ry) * ky); y <= cy - (iy * half - ry) * ky; y += 1) {
      for (let x = Math.ceil(cx + (ix * half - rx) * kx); x <= cx + (ix * half + rx) * kx; x += 1) {
        const p = (y * picture.width + x) * picture.channels;
        const rgb = [picture.pixels[p], picture.pixels[p + 1], picture.pixels[p + 2]];
        all += 1;
        if (amber(...rgb)) lit += 1;
        else if (dark(...rgb)) off += 1;
      }
    }
    if (!(all > 50) || Math.max(lit, off) < 0.98 * all) throw new Error(`thanh ${'abcdefg'[i]} không rõ mặt nào: ${lit} điểm sáng, ${off} điểm tối trên ${all}`);
    return mask | (Number(lit > off) << i);
  }, 0);
}
