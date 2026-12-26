// SPDX-License-Identifier: MIT
// Đồ thị tọa độ của một đầu đo theo góc vào. Mỗi điểm là một góc CAD3D đã trả lời; đoạn nối giữa hai
// điểm chỉ để dễ nhìn, không phải số đo, và chú thích dưới đồ thị nói vậy.
import { number } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attributes, ...kids) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return node;
};
export const AXES = ['X', 'Y', 'Z'];
const [W, H, LEFT, RIGHT, TOP, BOTTOM] = [560, 240, 52, 30, 12, 30];

/** Vạch chia tròn số, từ ba tới bảy vạch. */
export function ticks(low, high) {
  const span = high - low || 1;
  const rough = 10 ** Math.floor(Math.log10(span / 4));
  const step = [1, 2, 5, 10].map((k) => k * rough).find((k) => span / k <= 6);
  const out = [];
  for (let k = Math.ceil(low / step - 1e-9); k * step <= high + step * 1e-9; k += 1) out.push(Number((k * step).toPrecision(12)));
  return out;
}

/** Trục nào có dịch chuyển trong các góc này. Đứng yên cả ba thì vẽ cả ba. */
export function moving(points) {
  const known = points.filter(Boolean);
  const all = [0, 1, 2].filter((i) => Math.max(...known.map((p) => p[i])) - Math.min(...known.map((p) => p[i])) > 1e-6);
  return all.length ? all : [0, 1, 2];
}

/**
 * @param {{name: string, angles: number[], points: number[][], faults: {from: number, to: number}[], pick: (angle: number) => void}} given
 * @returns {{node: Element, mark: (angle: number | null, at: number[] | null) => void}} `mark` đặt vạch ở tư thế đang hiện.
 */
export function curve({ name, angles, points, faults, pick }) {
  if (!points.some(Boolean)) return { node: Object.assign(document.createElement('p'), { textContent: `${name}: không góc nào có số.` }), mark() {} };
  const shown = moving(points);
  const values = points.filter(Boolean).flatMap((p) => shown.map((i) => p[i]));
  const [from, to] = [Math.min(...angles), Math.max(...angles)];
  let [low, high] = [Math.min(...values), Math.max(...values)];
  const pad = (high - low || 1) * 0.06;
  low -= pad; high += pad;
  const x = (g) => LEFT + ((g - from) / (to - from || 1)) * (W - LEFT - RIGHT);
  const y = (v) => TOP + ((high - v) / (high - low)) * (H - TOP - BOTTOM);
  // Vẽ theo góc tăng dần, dù đã hỏi theo thứ tự nào. Góc chưa có số thì đường đứt ở đó.
  const order = angles.map((_, k) => k).sort((a, b) => angles[a] - angles[b]);
  const pieces = [[]];
  for (const k of order) if (points[k]) pieces.at(-1).push(k); else if (pieces.at(-1).length) pieces.push([]);
  const last = order.findLast((k) => points[k]);
  const cross = s('line', { class: 'cv-cross', y1: TOP, y2: H - BOTTOM, visibility: 'hidden' });
  const now = s('g', { class: 'cv-now', visibility: 'hidden' }, s('line', { y1: TOP, y2: H - BOTTOM }), ...shown.map((i) => s('circle', { class: `cv-${i}`, r: 5 })));
  const tip = document.createElement('output');
  tip.className = 'cv-tip';
  tip.hidden = true;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Tọa độ ${shown.map((i) => AXES[i]).join(', ')} của ${name} theo góc vào, từ ${number(from)}° tới ${number(to)}°` },
    ...ticks(low, high).map((v) => s('g', { class: 'cv-grid' }, s('line', { x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v) }), s('text', { x: LEFT - 8, y: y(v) + 4, 'text-anchor': 'end' }, number(v)))),
    ...(to - from === 360 ? [0, 90, 180, 270, 360].map((k) => from + k) : ticks(from, to)).map((g) => s('text', { class: 'cv-tick', x: x(g), y: H - 10, 'text-anchor': 'middle' }, `${number(g)}°`)),
    ...faults.map((f) => (f.from === f.to ? s('line', { class: 'cv-fault', x1: x(f.from), x2: x(f.from), y1: TOP, y2: H - BOTTOM }) : s('rect', { class: 'cv-band', x: Math.min(x(f.from), x(f.to)), width: Math.abs(x(f.to) - x(f.from)), y: TOP, height: H - TOP - BOTTOM }))),
    ...shown.flatMap((i) => pieces.filter((p) => p.length).map((piece) => s('polyline', { class: `cv-line cv-${i}`, points: piece.map((k) => `${x(angles[k]).toFixed(2)},${y(points[k][i]).toFixed(2)}`).join(' ') }))),
    ...shown.map((i) => s('text', { class: 'cv-end', x: x(angles[last]) + 8, y: y(points[last][i]) + 4 }, AXES[i])),
    cross, now);
  const nearest = (event) => {
    const box = svg.getBoundingClientRect();
    const g = from + (((event.clientX - box.left) / box.width) * W - LEFT) / (W - LEFT - RIGHT) * (to - from);
    return angles.reduce((best, a, k) => (Math.abs(a - g) < Math.abs(angles[best] - g) ? k : best), 0);
  };
  svg.addEventListener('pointermove', (event) => {
    const k = nearest(event);
    cross.setAttribute('x1', x(angles[k])); cross.setAttribute('x2', x(angles[k]));
    cross.setAttribute('visibility', 'visible');
    tip.textContent = `${number(angles[k])}°  ${points[k] ? `${shown.map((i) => `${AXES[i]} ${number(points[k][i])}`).join('  ')} mm` : 'chưa giải được'}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(70, (x(angles[k]) / W) * 100)}%`;
  });
  svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; });
  svg.addEventListener('click', (event) => pick(angles[nearest(event)]));
  const legend = document.createElement('ul');
  legend.className = 'cv-legend';
  legend.append(...shown.map((i) => { const li = document.createElement('li'); li.className = `cv-${i}`; li.textContent = AXES[i]; return li; }));
  const node = document.createElement('figure');
  node.className = 'curve';
  const title = document.createElement('figcaption');
  title.textContent = `${name}, mm`;
  const plot = document.createElement('div');
  plot.className = 'cv-plot';
  plot.append(svg, tip);
  node.append(title, legend, plot);
  return {
    node,
    mark(angle, at) {
      const on = angle !== null && at && angle >= from && angle <= to;
      now.setAttribute('visibility', on ? 'visible' : 'hidden');
      if (!on) return;
      const [line, ...dots] = now.children;
      line.setAttribute('x1', x(angle)); line.setAttribute('x2', x(angle));
      dots.forEach((dot, k) => { dot.setAttribute('cx', x(angle)); dot.setAttribute('cy', y(at[shown[k]])); });
    },
  };
}
