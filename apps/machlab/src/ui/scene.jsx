// SPDX-License-Identifier: MIT
// Sơ đồ chức năng: cảm biến → A0 của Nano → D13 → LED đại diện cho thiết bị.
// Mọi giá trị hiển thị lấy từ bản ghi của engine, không tự suy ra.
import { ACTUATORS, BOARDS, SENSORS } from '../platform/registry.js';
import { stateWord } from './words.js';

export function Scene({ lesson, record, pct }) {
  const { sensorId, actuatorId, boardId } = lesson.experiment;
  const on = record?.after === 1;
  const level = record?.pct ?? pct ?? 80;
  const schoolyard = lesson.setting === 'san-truong';
  const w = lesson.words;
  // Nền vẽ rộng hơn khung nhìn để lấp kín khi khung rất ngang.
  const state = record ? `${w.device} đang ${stateWord(record.after)}` : 'Chưa cấp nguồn';
  return (
    <svg class={`scene ${on ? 'is-on' : ''}`} viewBox="0 0 760 250" role="img" aria-label={`${SENSORS[sensorId].name} nối vào A0, ${BOARDS[boardId].name}, D13 nối ra ${w.deviceLower}. ${record ? `${w.quantity} ${record.pct}, A0 đọc ${record.adc}. ` : ''}${state}.`}>
      {schoolyard ? <Schoolyard level={level} on={on} /> : <Bench />}

      {/* dây cố định */}
      <path class={`wire ${record ? 'is-live' : ''}`} d="M150 128 V182 H300" />
      <path class={`wire wire-out ${on ? 'is-live' : ''}`} d="M460 182 H610 V150" />

      <g transform="translate(118,64)">
        <rect class="part" width="64" height="64" rx="8" />
        <circle class="part-face" cx="32" cy="28" r="17" />
        <path class="part-line" d={sensorId === 'anh-sang' ? 'M22 24h7v8h7v-8h7' : sensorId === 'do-am-dat' ? 'M32 15c7 9 9 12 9 16a9 9 0 0 1-18 0c0-4 2-7 9-16z' : 'M29 16h6v14a7 7 0 1 1-6 0z'} />
        <text class="part-text" x="32" y="58" text-anchor="middle">OUT</text>
      </g>
      <Label x={150} y={52} anchor="middle" text={SENSORS[sensorId].name} />

      <g transform="translate(300,150)">
        <rect class="nano" width="160" height="64" rx="6" />
        {Array.from({ length: 12 }, (_, i) => <g key={i}><circle class="pad" cx={16 + i * 11.6} cy="7" r="2.6" /><circle class="pad" cx={16 + i * 11.6} cy="57" r="2.6" /></g>)}
        <rect class="chip" x="58" y="18" width="42" height="28" rx="2" />
        <text class="pin" x="8" y="36">A0</text>
        <text class="pin" x="152" y="36" text-anchor="end">D13</text>
      </g>
      <Label x={380} y={236} anchor="middle" text="Arduino Nano chạy firmware thật" />

      <g transform="translate(610,122)">
        {on && <circle class="led-glow" r="34" />}
        <path class={`led ${on ? 'is-on' : ''}`} d="M-14 14V-4a14 14 0 0 1 28 0V14z" />
        <path class="part-line" d="M-18 14H18M0 14V28" />
      </g>
      <Label x={610} y={72} anchor="middle" text="LED D13" strong={state} />

      {record && (
        <g>
          <Label x={225} y={174} anchor="middle" text={`${record.mv} mV`} />
          <Label x={225} y={202} anchor="middle" text={`đọc ${record.adc}`} />
          <Label x={535} y={174} anchor="middle" text={`mức ${record.after}`} />
        </g>
      )}
    </svg>
  );
}

export function SceneNote({ lesson }) {
  return (
    <p class="note">
      LED D13 đại diện cho {lesson.setting === 'san-truong' ? 'đèn sân trường' : ACTUATORS[lesson.experiment.actuatorId].name.toLowerCase()}. Đây là mô hình chức năng với dây cố định, không mô phỏng mạch công suất. {lesson.words.quantity} là thang quy ước từ 0 đến 100{lesson.experiment.sensorId === 'anh-sang' ? ', không phải lux' : ''}.
    </p>
  );
}

function Label({ x, y, anchor, text, strong }) {
  return (
    <text class="scene-label" x={x} y={y} text-anchor={anchor}>
      {text}
      {strong && <tspan class="scene-strong" x={x} dy="17">{strong}</tspan>}
    </text>
  );
}

function Bench() {
  return <g><rect class="bench-back" x="-1000" width="2760" height="250" /><rect class="bench-mat" x="20" y="16" width="720" height="218" rx="10" /></g>;
}

function Schoolyard({ level, on }) {
  return (
    <g>
      <rect class="sky-night" x="-1000" width="2760" height="250" />
      <rect class="sky-day" x="-1000" width="2760" height="250" style={{ opacity: level / 100 }} />
      <path class="hill" d="M-1000 214H1760V250H-1000z" />
      <g class="school">
        <path d="M232 214V104h40V84l58-28 58 28v20h122v110z" />
        <path class="school-roof" d="M224 104h52M384 104h134M266 86l64-31 64 31" />
        <g class={`window ${level < 50 ? 'is-lit' : ''}`}>
          {[246, 408, 436, 464].map((wx) => <rect key={wx} x={wx} y="120" width="16" height="20" />)}
          <rect x="296" y="96" width="16" height="20" /><rect x="348" y="96" width="16" height="20" />
        </g>
      </g>
      <g transform="translate(690,60)">
        {on && <path class="lamp-beam" d="M-14 8L-62 154H62L14 8z" />}
        <path class="lamp-post" d="M0 154V8M-14 154H14" />
        <path class={`lamp-head ${on ? 'is-on' : ''}`} d="M-18 8L-10-8H10L18 8z" />
      </g>
    </g>
  );
}
