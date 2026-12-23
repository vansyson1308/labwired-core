// SPDX-License-Identifier: MIT
// Đồ thị mức cảm biến và trạng thái thiết bị trên cùng một trục mẫu. Không trục y kép:
// mức cảm biến ở khung trên, mỗi lần chạy là một dải trạng thái riêng ở dưới.
import { useEffect, useRef, useState } from 'preact/hooks';
import { stateWord, presetPct, ruleText } from './words.js';

const LEFT = 76;
const RIGHT = 92;
const TOP = 26;
const LIGHT_H = 170;
const LANE_H = 34;
const LANE_GAP = 26;
const MIN_COL = 34;

export function Chart({ quantity, device, samples, lanes, thresholdPreset, selected, onSelect, marks = [], range, focus = [], firstDiff, label }) {
  const box = useRef(null);
  const [boxWidth, setBoxWidth] = useState(720);
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const n = samples.length;
  const width = Math.max(boxWidth, LEFT + RIGHT + n * MIN_COL);
  const col = (width - LEFT - RIGHT) / n;
  const x = (i) => LEFT + i * col;
  const cx = (i) => x(i) + col / 2;
  const y = (pct) => TOP + LIGHT_H * (1 - pct / 100);
  const lanesTop = TOP + LIGHT_H + 34;
  const laneY = (k) => lanesTop + k * (LANE_H + LANE_GAP);
  const height = laneY(Math.max(lanes.length, 1) - 1) + LANE_H + 10;
  const th = presetPct(thresholdPreset);

  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    let next = null;
    if (step) next = Math.min(n, Math.max(1, (selected ?? (step > 0 ? 0 : n + 1)) + step));
    if (event.key === 'Home') next = 1;
    if (event.key === 'End') next = n;
    if (next) {
      event.preventDefault();
      onSelect(next);
    }
  };

  return (
    <figure class="chart">
      <div class="chart-scroll" ref={box}>
        <svg
          width={width} height={height} viewBox={`0 0 ${width} ${height}`}
          tabindex="0" role="application" onKeyDown={onKeyDown}
          aria-label={`${label}. Dùng phím mũi tên trái phải để chọn mẫu. Số liệu đầy đủ có trong bảng bên dưới.`}
        >
          {range && <rect class="c-range" x={x(range.from - 1)} y={TOP - 18} width={col * (range.to - range.from + 1)} height={height - TOP + 14} />}
          {selected && <rect class="c-selected" x={x(selected - 1)} y={TOP - 18} width={col} height={height - TOP + 14} rx="4" />}

          <text class="c-axis-title" x={0} y={TOP - 10}>{quantity}</text>
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line class="c-grid" x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} />
              <text class="c-tick" x={LEFT - 10} y={y(v) + 4} text-anchor="end">{v}</text>
            </g>
          ))}
          {th && th.on === th.off && <Threshold y={y(th.on)} x1={LEFT} x2={width - RIGHT} label={`Mốc ${th.on}`} />}
          {th && th.on !== th.off && [
            { v: Math.min(th.on, th.off), label: th.sense ? `Tắt dưới ${th.off}` : `Bật dưới ${th.on}`, close: 10 },
            { v: Math.max(th.on, th.off), label: th.sense ? `Bật từ ${th.on}` : `Tắt từ ${th.off}`, close: -4 },
          ].map((t) => <Threshold key={t.v} y={y(t.v)} x1={LEFT} x2={width - RIGHT} label={t.label} dy={Math.abs(th.on - th.off) < 9 ? t.close : 4} />)}

          <polyline class="c-light" points={samples.map((v, i) => `${cx(i)},${y(v)}`).join(' ')} />
          {samples.map((v, i) => (
            <g key={i}>
              <circle class={`c-dot ${focus.includes(i + 1) ? 'is-focus' : ''}`} cx={cx(i)} cy={y(v)} r={focus.includes(i + 1) ? 7 : 4.5} />
              {(focus.length ? focus.includes(i + 1) : n <= 12 || selected === i + 1) && (
                <text class="c-value" x={cx(i)} y={v > 88 ? y(v) + 20 : y(v) - 10} text-anchor="middle">{v}</text>
              )}
              <text class="c-tick" x={cx(i)} y={TOP + LIGHT_H + 18} text-anchor="middle">{i + 1}</text>
            </g>
          ))}
          <text class="c-axis-title" x={0} y={TOP + LIGHT_H + 18}>Mẫu số</text>

          {(lanes.length ? lanes : [{ name: device, outputs: [] }]).map((lane, k) => (
            <Lane key={lane.name} {...{ lane, n, col, x, cx, width, device }} top={laneY(k)} marks={marks.filter((m) => m.lane === lane.key)} />
          ))}
          {firstDiff && (
            <g>
              <rect class="c-diff" x={x(firstDiff - 1) + 1} y={laneY(0) - 5} width={col - 2} height={laneY(1) + LANE_H - laneY(0) + 10} rx="5" />
              <text class="c-diff-text" x={Math.min(cx(firstDiff - 1), width - RIGHT - 60)} y={laneY(1) - 9} text-anchor="middle">khác từ đây</text>
            </g>
          )}
          {samples.map((v, i) => (
            <rect key={i} class="c-hit" x={x(i)} y={TOP - 18} width={col} height={height - TOP + 14} onClick={() => onSelect(i + 1)}>
              <title>{`Mẫu ${i + 1}: ${quantity.toLowerCase()} ${v}`}</title>
            </rect>
          ))}
        </svg>
      </div>
      <details class="chart-table">
        <summary>Xem dạng bảng</summary>
        <div class="chart-scroll">
          <table>
            <caption class="sr-only">{label}</caption>
            <thead>
              <tr><th scope="col">Mẫu</th><th scope="col">{quantity}</th>{lanes.map((l) => [<th scope="col">{l.name}: A0 đọc</th>, <th scope="col">{l.name}: {device.toLowerCase()}</th>])}</tr>
            </thead>
            <tbody>
              {samples.map((v, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th><td>{v}</td>
                  {lanes.map((l) => [<td>{l.adc?.[i] ?? ''}</td>, <td>{l.outputs[i] === undefined ? '' : stateWord(l.outputs[i])}</td>])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lanes.map((l) => <p key={l.name}>{l.name}: {ruleText(l.presetId)}</p>)}
      </details>
    </figure>
  );
}

function Threshold({ y, x1, x2, label, dy = 4 }) {
  return (
    <g>
      <line class="c-threshold" x1={x1} x2={x2} y1={y} y2={y} />
      <text class="c-threshold-text" x={x2 + 6} y={y + dy}>{label}</text>
    </g>
  );
}

function Lane({ lane, n, col, x, cx, width, device, top, marks }) {
  const { outputs } = lane;
  const base = top + LANE_H;
  let path = '';
  outputs.forEach((v, i) => {
    const level = v ? top : base;
    path += `${i ? 'L' : `M${x(0)},${base}L`}${x(i)},${level}L${x(i + 1)},${level}`;
  });
  return (
    <g>
      <text class="c-lane-name" x={0} y={top + 14}>{lane.name}</text>
      <text class="c-tick" x={0} y={top + 29}>{device.toLowerCase()}</text>
      <line class="c-grid" x1={x(0)} x2={x(n)} y1={base} y2={base} />
      {outputs.map((v, i) => (
        <g key={i}>
          {v === 1 && <rect class="c-on" x={x(i)} y={top} width={col + 0.5} height={LANE_H} />}
          <text class={v ? 'c-on-text' : 'c-off-text'} x={cx(i)} y={top + LANE_H / 2 + 5} text-anchor="middle">{v ? 'Bật' : 'Tắt'}</text>
        </g>
      ))}
      {path && <path class="c-wave" d={path} />}
      {!outputs.length && <text class="c-tick" x={x(0) + 8} y={top + LANE_H / 2 + 5}>chưa chạy</text>}
      {marks.map((m) => (
        <g key={m.name} transform={`translate(${cx(m.sample - 1)},${top - 2})`}>
          <path class="c-mark" d="M0,0L-9,-11L-9,-24L9,-24L9,-11Z" />
          <text class="c-mark-text" y={-12} text-anchor="middle">{m.name}</text>
        </g>
      ))}
      {outputs.length === n && n > 0 && lane.note && <text class="c-tick" x={width - RIGHT + 6} y={top + LANE_H / 2 + 5}>{lane.note}</text>}
    </g>
  );
}
