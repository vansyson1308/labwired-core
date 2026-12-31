// SPDX-License-Identifier: MIT
// Bài chiếu lớp: câu hỏi, đồ thị lớn, nút chạy. Không hiện bí danh hay phiếu nào.
import { useEffect, useState } from 'preact/hooks';
import { presetIdFor } from '../platform/gate.js';
import { FIRST_OFF, FIRST_ON, thresholdChoices } from '../platform/lesson.js';
import { Bench, RunBar, SceneNote, useRunner } from './lab.jsx';
import { ruleText } from './words.js';

export function Projector({ engine, engineState, lesson }) {
  const { sense } = lesson.experiment;
  const [on, setOn] = useState(FIRST_ON);
  const [off, setOff] = useState(FIRST_OFF);
  const [first, setFirst] = useState(null);
  const [cards, setCards] = useState(false);
  const [selected, setSelected] = useState(null);
  const preset = presetIdFor(sense, on, off);
  const [runner, live] = useRunner(engine, (run) => setFirst((f) => f ?? run));
  useEffect(() => { runner.load(preset, lesson.scenario); }, [runner, preset, lesson]);
  const choice = thresholdChoices(sense);
  const comparing = first && preset !== first.presetId;
  return (
    <main class="projector">
      <div class="projector-head">
        <h1>{lesson.question}</h1>
        <p>{lesson.predictionQuestion}</p>
      </div>
      {engineState.error && <p class="alert" role="alert">Chưa nạp được mô phỏng: {engineState.error} <button type="button" class="btn small" onClick={engineState.retry}>Nạp lại</button></p>}
      <Bench lesson={lesson} scenario={lesson.scenario} live={live} pinned={comparing ? [{ key: 'first', name: 'Lần đầu', run: first }] : []} thresholdPreset={preset} selected={selected} onSelect={setSelected}
        bar={<RunBar runner={runner} state={live} disabled={!engineState.ready} />} />
      <div class="projector-rule">
        <p class="rule-line">{ruleText(preset)}</p>
        {first && !cards && <button type="button" class="btn" onClick={() => setCards(true)}>Mở thẻ quy tắc</button>}
        {cards && (
          <>
            <label class="field inline"><span>Ngưỡng bật</span><select value={on} onChange={(e) => setOn(Number(e.currentTarget.value))}>{choice.on.map((v) => <option key={v}>{v}</option>)}</select></label>
            <label class="field inline"><span>Ngưỡng tắt</span><select value={off} onChange={(e) => setOff(Number(e.currentTarget.value))}>{choice.off.map((v) => <option key={v}>{v}</option>)}</select></label>
          </>
        )}
      </div>
      <SceneNote lesson={lesson} />
    </main>
  );
}
