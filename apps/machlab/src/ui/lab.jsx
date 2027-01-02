// SPDX-License-Identifier: MIT
// Bàn thí nghiệm: sơ đồ, thanh chạy, đồ thị, ô xem điểm. Dùng chung cho học
// sinh, chiếu lớp và phần thử bài của giáo viên. Không biết gì về bài cụ thể.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Runner } from '../core/runner.js';
import { pctToMillivolts } from '../core/bench.js';
import { firstDifference } from '../core/observe.js';
import { sameSamples } from '../data/schema.js';
import { Chart } from './chart.jsx';
import { Scene, SceneNote } from './scene.jsx';
import { ruleText, stateWord } from './words.js';

export function useRunner(engine, onComplete) {
  const [state, setState] = useState(null);
  const done = useRef(onComplete);
  done.current = onComplete;
  const runner = useMemo(() => new Runner(engine, setState, (run) => done.current?.(run)), [engine]);
  useEffect(() => () => runner.load(null, null), [runner]);
  return [runner, state ?? runner.state];
}

export function RunBar({ runner, state, disabled }) {
  const total = state.scenario?.samples.length ?? 0;
  const n = state.records.length;
  const done = state.status === 'done';
  return (
    <div class="runbar" role="group" aria-label="Điều khiển lần chạy">
      {state.playing
        ? <button type="button" class="btn primary" onClick={() => runner.pause()}>Tạm dừng</button>
        : <button type="button" class="btn primary" disabled={disabled || done} onClick={() => runner.play()}>{n && !done ? 'Chạy tiếp' : 'Chạy cả chuỗi'}</button>}
      <button type="button" class="btn" disabled={disabled || done || state.playing} onClick={() => runner.step()}>Bước một mẫu</button>
      <button type="button" class="btn" disabled={disabled || (!n && state.status !== 'error')} onClick={() => runner.reset()}>Làm lại từ đầu</button>
      <output class="run-state" aria-live="polite">
        {state.status === 'error' ? `Lần chạy dừng: ${state.error}` : state.status === 'starting' && !n ? 'Đang cấp nguồn cho Nano…' : done ? `Xong ${total} mẫu` : `Mẫu ${n} trên ${total}`}
      </output>
    </div>
  );
}

/** Chuyển một lần chạy đã lưu thành một dải trên đồ thị. */
export const laneOf = (key, name, run) => ({ key, name, presetId: run.presetId, adc: run.adc, outputs: run.outputs });

export function Bench({ lesson, scenario, live, pinned = [], thresholdPreset, selected, onSelect, marks, onMark, canMark, emptyHint, bar }) {
  const { records = [] } = live ?? {};
  const lanes = pinned.filter(({ run }) => sameSamples(run.samples, scenario.samples)).map(({ key, name, run }) => laneOf(key, name, run));
  if (live && (records.length || !lanes.length)) {
    lanes.push({ key: 'live', name: 'Đang chạy', presetId: live.presetId, adc: records.map((r) => r.adc), outputs: records.map((r) => r.after) });
  }
  // Sơ đồ hiện mẫu đang chọn, hoặc mẫu mới nhất, của dải cuối cùng.
  const last = lanes.at(-1);
  const at = selected && last?.outputs[selected - 1] !== undefined ? selected : last?.outputs.length;
  const shown = at ? { pct: scenario.samples[at - 1], mv: pctToMillivolts(scenario.samples[at - 1]), adc: last.adc[at - 1], after: last.outputs[at - 1] } : null;
  const two = lanes.length === 2 && lanes.every((l) => l.outputs.length === scenario.samples.length);
  const diff = two ? firstDifference(lanes[0].outputs, lanes[1].outputs) : null;
  return (
    <section class="bench" aria-label="Bàn thí nghiệm">
      <Scene lesson={lesson} record={shown} pct={scenario.samples[0]} />
      {bar}
      <Chart
        quantity={lesson.words.quantity} device={lesson.words.device} label={`${lesson.words.quantity} và trạng thái ${lesson.words.deviceLower}, chuỗi ${scenario.title}`}
        samples={scenario.samples} lanes={lanes} thresholdPreset={thresholdPreset ?? lanes.at(-1)?.presetId}
        selected={selected} onSelect={onSelect} marks={marks} firstDiff={diff}
      />
      <Inspector {...{ lesson, scenario, lanes, selected, onMark, canMark, marks, emptyHint }} />
    </section>
  );
}

export function Inspector({ lesson, scenario, lanes, selected, onMark, canMark, marks = [], emptyHint }) {
  const w = lesson.words;
  if (!selected) return <p class="inspector is-empty">{emptyHint ?? 'Bấm một cột trên đồ thị để xem mẫu đó.'}</p>;
  const pct = scenario.samples[selected - 1];
  return (
    <div class="inspector" aria-live="polite">
      <p class="inspector-title">Mẫu {selected}: {w.quantityLower} {pct}</p>
      <div class="inspector-rows">
        {lanes.filter((l) => l.outputs[selected - 1] !== undefined).map((l) => {
          const after = l.outputs[selected - 1];
          const before = selected === 1 ? 0 : l.outputs[selected - 2];
          const mark = marks.find((m) => m.lane === l.key && m.sample === selected);
          return (
            <div class="inspector-row" key={l.key}>
              <p><b>{l.name}.</b> A0 đọc {l.adc[selected - 1]}. Trước: {stateWord(before)}. Sau: <b>{stateWord(after)}</b>{before === after ? ', giữ nguyên' : ', vừa đổi'}.</p>
              {canMark?.(l.key) && <button type="button" class="btn small" onClick={() => onMark(l.key, selected)}>{mark ? `Bỏ dấu ${mark.name}` : 'Đánh dấu điểm này'}</button>}
            </div>
          );
        })}
        {!lanes.some((l) => l.outputs[selected - 1] !== undefined) && <p>Mẫu này chưa chạy.</p>}
      </div>
    </div>
  );
}

export function RuleLine({ presetId }) {
  return <p class="rule-line">{ruleText(presetId)}</p>;
}

export { SceneNote };
