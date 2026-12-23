// SPDX-License-Identifier: MIT
// Xuất dãy đo của bài đèn cho mô hình CAD. Luôn chạy lại firmware lúc bấm nút;
// không lấy từ phiếu học sinh hay từ lần chạy đang hiện trên màn hình.
import { useEffect, useRef, useState } from 'preact/hooks';
import { changesOf } from '../core/observe.js';
import { captureLightTrace, presetName } from '../data/light-trace.js';
import { downloadBlob } from '../data/store.js';
import { presetIdFor } from '../platform/gate.js';
import { compileLesson, thresholdChoices } from '../platform/lesson.js';

export function SignalExport({ engine, lesson }) {
  const { cases, main, experiment } = compileLesson(lesson);
  const inputs = [{ id: 'chinh', title: main.title, samples: main.samples }, ...cases.filter((c) => c.samples.join() !== main.samples.join())];
  const choices = thresholdChoices(experiment.sense);
  const [on, setOn] = useState(40);
  const [off, setOff] = useState(60);
  const [inputId, setInputId] = useState('chinh');
  const [state, setState] = useState(null);
  const job = useRef(null);
  const input = inputs.find((i) => i.id === inputId);

  // Đổi lựa chọn hay rời trang giữa chừng thì bỏ lần xuất đang dở.
  const cancel = () => { job.current?.abort(); job.current = null; };
  useEffect(() => cancel, []);
  const pick = (set) => (e) => {
    const running = job.current;
    cancel();
    set(e.currentTarget.value);
    setState(running ? { text: 'Đã bỏ lần xuất đang dở vì lựa chọn thay đổi.' } : null);
  };

  const run = async () => {
    const mine = new AbortController();
    job.current = mine;
    setState({ busy: true, text: 'Đang chạy firmware hai lần để đối chiếu…' });
    try {
      const { trace, text } = await captureLightTrace(engine, { experiment, presetId: presetIdFor(0, on, off), samples: input.samples, signal: mine.signal });
      if (job.current !== mine) return;
      const name = `light-${presetName({ onPct: on, offPct: off })}${inputId === 'chinh' ? '' : `-${inputId}`}.json`;
      downloadBlob(name, new Blob([text], { type: 'application/json' }));
      const at = changesOf(trace.outputs);
      setState({ ok: true, text: `Đã lưu ${name}. ${trace.samples.length} mẫu, đèn đổi trạng thái ${at.length} lần${at.length ? `, ở mẫu ${at.join(', ')}` : ''}.` });
    } catch (error) {
      if (job.current === mine) setState({ bad: true, text: `Chưa xuất được: ${error.message}` });
    } finally {
      if (job.current === mine) job.current = null;
    }
  };

  return (
    <section class="signal" aria-label="Tín hiệu cho mô hình CAD3D">
      <h3>Tín hiệu cho mô hình CAD3D</h3>
      <p>Lưu dãy đo của firmware: mức ánh sáng và trạng thái chân đèn ở từng mẫu. Tệp chỉ có dãy đo, ngưỡng và mã phiên bản, không có thông tin cá nhân hay bài làm của học sinh.</p>
      <div class="spec-grid">
        <label class="field"><span>Bật khi dưới</span><select value={on} onChange={pick((v) => setOn(Number(v)))}>{choices.on.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label class="field"><span>Tắt khi từ</span><select value={off} onChange={pick((v) => setOff(Number(v)))}>{choices.off.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label class="field"><span>Dãy đầu vào</span><select value={inputId} onChange={pick(setInputId)}>{inputs.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select></label>
      </div>
      <p class="hint">{input.samples.join(', ')}</p>
      <button type="button" class="btn" disabled={state?.busy} onClick={run}>Xuất tín hiệu cho CAD3D</button>
      {state && <p class={state.bad ? 'alert' : state.ok ? 'ok' : 'hint'} role={state.bad ? 'alert' : 'status'}>{state.text}</p>}
      <p class="hint">Mốc thời gian là số thứ tự mẫu, không phải giây. Mức ánh sáng là thang quy ước 0 đến 100, không phải lux.</p>
    </section>
  );
}
