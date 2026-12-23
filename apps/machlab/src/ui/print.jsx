// SPDX-License-Identifier: MIT
// Phiếu học tập một trang A4, sinh từ đặc tả bài. Dùng được cả khi máy hỏng.
import { presetIdFor } from '../platform/gate.js';
import { FIRST_OFF, FIRST_ON } from '../platform/lesson.js';
import { ruleText } from './words.js';

export function PrintSheet({ lesson }) {
  const w = lesson.words;
  const { samples } = lesson.scenario;
  const first = presetIdFor(lesson.experiment.sense, FIRST_ON, FIRST_OFF);
  const W = 680;
  const x = (i) => 40 + ((i + 0.5) * (W - 50)) / samples.length;
  const y = (v) => 118 - v;
  const Row = ({ name }) => <tr><th scope="row">{name}</th>{samples.map((_, i) => <td key={i} />)}</tr>;
  return (
    <main class="sheet">
      <div class="sheet-tools no-print">
        <a class="btn" href="#/giao-vien">Quay lại</a>
        <button type="button" class="btn primary" onClick={() => print()}>In phiếu này</button>
      </div>
      <article class="page">
        <header><h1>{lesson.question}</h1><p>Phiếu học tập Mạch Lab{lesson.grade ? `, lớp ${lesson.grade}` : ''}</p></header>
        <p class="blanks"><span>Bí danh nhóm</span><span>Bạn dự đoán</span><span>Bạn vận hành</span></p>
        <h2>1. Dự đoán</h2>
        <p>Luật mẫu: {ruleText(first).toLowerCase()}. {lesson.predictionQuestion}</p>
        <p class="blanks"><span>Nhóm em đoán (số lần)</span><span class="wide">Vì sao</span></p>
        <h2>2. Chạy và ghi lại</h2>
        <svg viewBox={`0 0 ${W} 142`} role="img" aria-label={`Chuỗi ${samples.join(', ')}`}>
          {[0, 50, 100].map((v) => <g key={v}><line class="c-grid" x1="40" x2={W - 10} y1={y(v)} y2={y(v)} /><text class="c-tick" x="32" y={y(v) + 4} text-anchor="end">{v}</text></g>)}
          <polyline class="c-light" points={samples.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
          {samples.map((v, i) => <g key={i}><circle class="c-dot" cx={x(i)} cy={y(v)} r="4" /><text class="c-tick" x={x(i)} y="138" text-anchor="middle">{i + 1}</text></g>)}
        </svg>
        <table>
          <tbody>
            <tr><th scope="row">Mẫu</th>{samples.map((_, i) => <th scope="col" key={i}>{i + 1}</th>)}</tr>
            <tr><th scope="row">{w.quantity}</th>{samples.map((v, i) => <td key={i}>{v}</td>)}</tr>
            <Row name="Luật mẫu (B hoặc T)" /><Row name="Luật của em (B hoặc T)" />
          </tbody>
        </table>
        <h2>3. Cải tiến</h2>
        <p class="blanks"><span>Luật của em: bật khi</span><span>tắt khi</span><span>Số lần đổi</span></p>
        <h2>4. Giải thích bằng hai điểm trên đồ thị</h2>
        <p class="blanks"><span>Mẫu thứ nhất</span><span>Mẫu thứ hai</span></p>
        <p class="ruled" /><p class="ruled" /><p class="ruled" />
        <h2>5. Thử thách cho nhóm khác</h2>
        <p>Viết tối đa 24 số từ 0 đến 100. Chuỗi này có thể làm lộ lỗi gì?</p>
        <p class="ruled" /><p class="ruled" />
        <footer>LED D13 đại diện cho {w.deviceLower}. {w.quantity} là thang quy ước 0 đến 100. Kết quả mô phỏng, chưa đối chiếu với bo thật.</footer>
      </article>
    </main>
  );
}
