// SPDX-License-Identifier: MIT
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { observe } from '../core/observe.js';
import { CHALLENGE_SCHEMA, FORMAT_VERSION, FileError, MAX_SAMPLES, challengeKind, newId, parseChallenge, readJson } from '../data/schema.js';
import { SUBMISSION_SCHEMA, parseSubmission } from '../data/submission.js';
import { FileTransport, LocalStore } from '../data/store.js';
import { presetIdFor } from '../platform/gate.js';
import { FIRST_OFF, FIRST_ON, parseLesson, thresholdChoices } from '../platform/lesson.js';
import { Bench, RunBar, RuleLine, SceneNote, useRunner } from './lab.jsx';
import { OpenAssignment } from './assignment.jsx';
import { observationLines, presetPct, ruleText } from './words.js';

const STEPS = ['Dự đoán', 'Chạy thử', 'Cải tiến', 'Đổi thử thách', 'Nộp phiếu'];
const MAX_RUNS = 12;

const fresh = () => ({
  v: 2, id: newId('phieu'), revision: 0, step: 0, alias: '',
  prediction: { changes: '', reason: '', locked: false },
  runs: [], pins: [null, null], marks: [], hints: 0, explanation: '',
  on: null, off: null,
  mine: { title: '', text: '', why: '', id: newId('thach') },
  received: null,
});

/** Màn hẹp xếp dọc: đưa bàn thí nghiệm vào tầm nhìn khi bắt đầu chạy. */
const showStage = () => {
  if (matchMedia('(max-width: 860px)').matches) document.querySelector('.stage')?.scrollIntoView({ block: 'start' });
};

export function Student({ engine, lesson, engineState, mine, saveMine }) {
  const store = useMemo(() => new LocalStore(`machlab.bai.${lesson.id}`), [lesson.id]);
  const [work, setWork] = useState(() => {
    const saved = store.load();
    return saved?.v === 2 ? saved : fresh();
  });
  const [saved, setSaved] = useState(true);
  useEffect(() => { setSaved(store.save(work)); }, [work, store]);
  const patch = (p) => setWork((w) => ({ ...w, ...(typeof p === 'function' ? p(w) : p) }));

  const { sense } = lesson.experiment;
  const firstPreset = presetIdFor(sense, FIRST_ON, FIRST_OFF);
  const tried = work.runs.length > 0;
  const presetId = tried && work.on ? presetIdFor(sense, work.on, work.off) : firstPreset;
  const received = work.received;
  const onTransfer = work.step === 3 && received?.prediction.locked;
  const scenario = onTransfer ? { id: received.challenge.id, version: 0, title: received.challenge.title, samples: received.challenge.samples } : lesson.scenario;

  const [selected, setSelected] = useState(null);
  const [runner, live] = useRunner(engine, (run) => {
    if (onTransfer) patch((w) => ({ received: { ...w.received, run } }));
    else patch((w) => {
      const runs = [...w.runs, run];
      // Giữ hai lần đang ghim khi danh sách đầy.
      while (runs.length > MAX_RUNS) runs.splice(runs.findIndex((r) => !w.pins.includes(r.id)), 1);
      const pins = w.pins[0] ? [w.pins[0], run.id] : [run.id, null];
      return { runs, pins, marks: w.marks.filter((m) => pins.includes(m.runId)) };
    });
  });
  const samplesKey = scenario.samples.join();
  useEffect(() => { runner.load(presetId, scenario); setSelected(null); }, [runner, presetId, samplesKey, scenario.id]);
  // Phím và nút dừng theo màn hình: rời bước đang chạy thì tạm dừng.
  useEffect(() => { if (runner.state.playing) runner.pause(); }, [work.step]);

  const running = live.records.length > 0 && live.status !== 'done';
  const pinnedRuns = work.pins.map((id, i) => {
    const run = work.runs.find((r) => r.id === id);
    return run && { key: run.id, name: `Lần ${i ? 'B' : 'A'}`, run };
  }).filter(Boolean);
  const showPinned = !onTransfer && work.step >= 1;
  const pinned = onTransfer
    ? (received.run && !running ? [{ key: 'transfer', name: 'Thử thách', run: received.run }] : [])
    : showPinned ? (running ? pinnedRuns.slice(0, 1) : pinnedRuns) : [];
  const marks = work.marks.map((m, i) => ({ lane: m.runId, sample: m.sample, name: String(i + 1) }));
  const toggleMark = (runId, sample) => patch((w) => {
    const there = w.marks.some((m) => m.runId === runId && m.sample === sample);
    return { marks: there ? w.marks.filter((m) => !(m.runId === runId && m.sample === sample)) : [...w.marks, { runId, sample }].slice(-2) };
  });

  const go = (step) => patch({ step });
  useEffect(() => { if (matchMedia('(max-width: 860px)').matches) scrollTo(0, 0); }, [work.step]);
  const open = (i) => i === 0 || (work.prediction.locked && (i === 1 || tried));
  const reset = () => {
    if (!confirm('Xóa toàn bộ bài của nhóm trên máy này? Không lấy lại được.')) return;
    store.clear();
    runner.load(firstPreset, lesson.scenario);
    setWork(fresh());
  };

  const Panel = [Predict, FirstRun, Improve, Exchange, Submit][work.step];
  return (
    <main class="student">
      <nav class="steps" aria-label="Các bước của bài">
        <ol>
          {STEPS.map((name, i) => (
            <li key={name}>
              <button type="button" aria-current={work.step === i ? 'step' : undefined} disabled={!open(i)} onClick={() => go(i)}>
                <span class="step-no">{i + 1}</span><span class="step-name">{name}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div class="workspace">
        <div class="task">
          <Panel {...{ lesson, work, patch, go, runner, live, presetId, reset, pinnedRuns, saved, engine, running, onTransfer, mine, saveMine }} />
        </div>
        <div class="stage">
          {engineState.error && <p class="alert" role="alert">Chưa nạp được mô phỏng: {engineState.error} <button type="button" class="btn small" onClick={engineState.retry}>Nạp lại</button></p>}
          <Bench
            {...{ lesson, scenario, pinned, marks, selected }}
            live={running || !pinned.length ? live : null}
            onSelect={setSelected}
            thresholdPreset={presetId}
            canMark={(key) => !onTransfer && pinnedRuns.some((p) => p.key === key) && work.step >= 2}
            onMark={toggleMark}
            emptyHint={work.step === 0 ? 'Đồ thị trên là chuỗi đầu vào. Trạng thái chỉ hiện khi firmware đã chạy.' : undefined}
            bar={(work.step === 1 || work.step === 2 || onTransfer) && <RunBar runner={runner} state={live} disabled={!engineState.ready} />}
          />
          <SceneNote lesson={lesson} />
        </div>
      </div>
    </main>
  );
}

function Lines({ lines }) {
  return <ul class="lines">{lines.map((l) => <li key={l.text} class={`line-${l.tone}`}>{l.text}</li>)}</ul>;
}

function Predict({ lesson, work, patch, go, presetId, engine, mine, saveMine }) {
  const p = work.prediction;
  const set = (v) => patch({ prediction: { ...p, ...v } });
  const valid = /^\d{1,2}$/.test(String(p.changes)) && Number(p.changes) <= MAX_SAMPLES;
  return (
    <><form onSubmit={(e) => { e.preventDefault(); if (valid) { set({ locked: true, changes: Number(p.changes) }); go(1); } }}>
      <h1>{lesson.question}</h1>
      <p>Bộ điều khiển mẫu làm theo một luật:</p>
      <RuleLine presetId={presetId} />
      <p>Hai bạn chung một máy. <b>Bạn dự đoán</b> trả lời câu này, <b>bạn vận hành</b> bấm chạy ở bước sau.</p>
      <label class="field">
        <span>{lesson.predictionQuestion}</span>
        <input class="num" inputMode="numeric" value={p.changes} disabled={p.locked} onInput={(e) => set({ changes: e.currentTarget.value.trim() })} aria-describedby="du-doan" />
      </label>
      <p id="du-doan" class="hint">Một số từ 0 đến {MAX_SAMPLES}. Đoán sai không sao.</p>
      <label class="field">
        <span>Vì sao em đoán vậy? (không bắt buộc)</span>
        <textarea rows={2} maxLength={400} value={p.reason} disabled={p.locked} onInput={(e) => set({ reason: e.currentTarget.value })} />
      </label>
      {p.locked
        ? <p class="hint">Dự đoán đã chốt, giữ nguyên để so với kết quả. <button type="button" class="btn primary" onClick={() => go(1)}>Sang bước chạy thử</button></p>
        : <button class="btn primary" disabled={!valid}>Chốt dự đoán</button>}
    </form>
    <OpenAssignment {...{ engine, mine, saveMine }} /></>
  );
}

function FirstRun({ lesson, work, go, presetId, running }) {
  const run = work.runs[0];
  const w = lesson.words;
  if (!run || running) {
    return (
      <>
        <h1>Chạy bộ điều khiển mẫu</h1>
        <RuleLine presetId={presetId} />
        <p>Bạn vận hành bấm <b>Chạy cả chuỗi</b>, hoặc <b>Bước một mẫu</b> để xem từng quyết định. Lần nào cũng bắt đầu với {w.deviceLower} đang tắt.</p>
        <p>Nhóm em dự đoán: <b>{work.prediction.changes} lần</b> đổi trạng thái.</p>
        <p class="hint">Mỗi mẫu, chương trình trong Nano đọc A0 một lần, quyết định, rồi đặt chân D13.</p>
      </>
    );
  }
  const n = observe(run.samples, run.outputs, lesson.experiment.sense).changesAt.length;
  return (
    <>
      <h1>{n === work.prediction.changes ? 'Đúng như dự đoán' : 'Khác với dự đoán'}</h1>
      <dl class="pair">
        <div><dt>Nhóm em đoán</dt><dd>{work.prediction.changes}</dd></div>
        <div><dt>{w.device} đã đổi</dt><dd>{n}</dd></div>
      </dl>
      <p>Bấm vài cột trên đồ thị. Ở mỗi mẫu, {w.quantityLower} là bao nhiêu và {w.deviceLower} vừa làm gì?</p>
      <div class="swap"><b>Đổi vai.</b> Bạn vừa dự đoán giờ sẽ vận hành.</div>
      <button type="button" class="btn primary" onClick={() => go(2)}>Sang bước cải tiến</button>
    </>
  );
}

function Steps({ legend, rule, values, value, onPick }) {
  return (
    <fieldset class="card">
      <legend>{legend} <span>{rule}</span></legend>
      <div class="choices">
        {values.map((v) => (
          <label key={v} class={`choice ${v === value ? 'is-picked' : ''}`}>
            <input type="radio" name={legend} checked={v === value} onChange={() => onPick(v)} /><span>{v}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Improve({ lesson, work, patch, go, runner, presetId, pinnedRuns, engine, running }) {
  const { sense } = lesson.experiment;
  const w = lesson.words;
  const choice = thresholdChoices(sense);
  const now = presetPct(presetId);
  const pick = (key) => (v) => patch({ on: now.on, off: now.off, [key]: v });
  const [cases, setCases] = useState(null);
  useEffect(() => setCases(null), [presetId]);
  const tryCases = async () => {
    setCases({ busy: true });
    try {
      const out = [];
      for (const c of lesson.cases.filter((x) => x.samples.join() !== lesson.scenario.samples.join())) {
        const r = await engine.run(presetId, c.samples);
        out.push({ ...c, lines: observationLines(lesson.experiment, c.samples, r.outputs), outputs: r.outputs });
      }
      setCases({ out });
    } catch (error) {
      setCases({ error: error.message });
    }
  };
  const latest = pinnedRuns.at(-1)?.run;
  return (
    <>
      <h1>Thay luật, chạy lại cùng chuỗi</h1>
      <Steps legend="Thẻ bật" rule={sense ? 'khi từ mức này trở lên' : 'khi dưới mức này'} values={choice.on} value={now.on} onPick={pick('on')} />
      <Steps legend="Thẻ tắt" rule={sense ? 'khi dưới mức này' : 'khi từ mức này trở lên'} values={choice.off} value={now.off} onPick={pick('off')} />
      {now.on !== now.off && <p class="hint">Còn khi {w.quantityLower} ở giữa {Math.min(now.on, now.off)} và {Math.max(now.on, now.off)}? Chạy rồi nhìn đồ thị để trả lời.</p>}
      <button type="button" class="btn primary" disabled={running} onClick={() => { runner.reset(); runner.play(); showStage(); }}>Chạy lại với luật này</button>

      {latest && !running && (
        <div class="block">
          <h2>Lần chạy gần nhất: {ruleText(latest.presetId).toLowerCase()}</h2>
          <Lines lines={observationLines(lesson.experiment, latest.samples, latest.outputs)} />
          <button type="button" class="btn" disabled={cases?.busy} onClick={tryCases}>{cases?.busy ? 'Đang thử…' : 'Thử luật này với ba chuỗi khác'}</button>
          {cases?.error && <p class="alert" role="alert">{cases.error}</p>}
          {cases?.out?.map((c) => (
            <div class="case" key={c.id}>
              <h3>{c.title}</h3>
              <p class="mono">{c.samples.map((s, i) => `${s} ${c.outputs[i] ? 'bật' : 'tắt'}`).join(' · ')}</p>
              <Lines lines={c.lines} />
            </div>
          ))}
        </div>
      )}

      {work.runs.length > 1 && <PinPicker {...{ work, patch }} />}

      <div class="block">
        <h2>Đánh dấu hai điểm để giải thích</h2>
        <p>Bấm một cột trên đồ thị rồi chọn <b>Đánh dấu điểm này</b>. Đã có {work.marks.length} trên 2 điểm.</p>
        {work.hints > 0 && <ol class="hints">{lesson.hints.slice(0, work.hints).map((h) => <li key={h}>{h}</li>)}</ol>}
        {work.hints < lesson.hints.length && <button type="button" class="btn" onClick={() => patch({ hints: work.hints + 1 })}>{work.hints ? 'Thêm một gợi ý' : 'Cho nhóm em một gợi ý'}</button>}
      </div>
      <button type="button" class="btn primary" onClick={() => go(3)}>Sang bước đổi thử thách</button>
    </>
  );
}

function PinPicker({ work, patch }) {
  const set = (i) => (e) => {
    const pins = [...work.pins];
    pins[i] = e.currentTarget.value;
    if (pins[0] === pins[1]) pins[1 - i] = work.pins[i];
    patch({ pins, marks: work.marks.filter((m) => pins.includes(m.runId)) });
  };
  return (
    <div class="block">
      <h2>Hai lần chạy đang ghim</h2>
      {[0, 1].map((i) => (
        <label class="field inline" key={i}>
          <span>Lần {i ? 'B' : 'A'}</span>
          <select value={work.pins[i] ?? ''} onChange={set(i)}>
            {work.runs.map((r, k) => <option key={r.id} value={r.id}>{`${k + 1}. ${ruleText(r.presetId)}`}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

/** Đọc "80, 60 40" thành mẫu, kèm lỗi dễ hiểu. */
export function parseSeries(raw) {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return { samples: [], error: null };
  const bad = parts.find((p) => !/^\d{1,3}$/.test(p) || Number(p) > 100);
  if (bad) return { samples: [], error: `"${bad.slice(0, 12)}" không phải số nguyên từ 0 đến 100.` };
  if (parts.length > MAX_SAMPLES) return { samples: [], error: `Chuỗi có ${parts.length} mẫu, tối đa ${MAX_SAMPLES}.` };
  return { samples: parts.map(Number), error: null };
}

export function ChallengeForm({ lesson, value, onChange, alias, onAlias, authorLabel }) {
  const { samples, error } = parseSeries(value.text);
  const w = lesson.words;
  const exploring = samples.length > 0 && challengeKind(samples) === 'tham-do';
  const [note, setNote] = useState(null);
  const save = () => {
    try {
      const file = parseChallenge({ schema: CHALLENGE_SCHEMA, version: FORMAT_VERSION, id: value.id, author: alias, title: value.title, samples, why: value.why });
      new FileTransport().send(`thu-thach-${slug(alias)}.json`, file);
      setNote({ ok: true, text: 'Đã lưu tệp thử thách. Chép tệp này cho nhóm khác.' });
    } catch (e) {
      setNote({ ok: false, text: e.message });
    }
  };
  return (
    <div class="block">
      <label class="field"><span>{authorLabel}</span><input maxLength={24} value={alias} onInput={(e) => onAlias(e.currentTarget.value)} /></label>
      <label class="field"><span>Tên thử thách</span><input maxLength={60} value={value.title} onInput={(e) => onChange({ ...value, title: e.currentTarget.value })} /></label>
      <label class="field">
        <span>Chuỗi {w.quantityLower}, tối đa {MAX_SAMPLES} mẫu, mỗi mẫu từ 0 đến 100</span>
        <input class="mono" value={value.text} placeholder="80, 62, 58, 61, 20, 80" onInput={(e) => onChange({ ...value, text: e.currentTarget.value })} aria-invalid={Boolean(error)} />
      </label>
      {error && <p class="alert" role="alert">{error}</p>}
      {samples.length > 0 && <MiniSeries samples={samples} />}
      {exploring && <p class="hint">Chuỗi thăm dò: chưa có đủ mẫu từ 20 trở xuống và từ 80 trở lên. Vẫn chạy được, nhưng chưa kết luận được {w.deviceLower} đúng hay sai.</p>}
      <label class="field"><span>Vì sao chuỗi này có thể làm lộ một lỗi?</span><textarea rows={3} maxLength={600} value={value.why} onInput={(e) => onChange({ ...value, why: e.currentTarget.value })} /></label>
      <button type="button" class="btn primary" disabled={!samples.length} onClick={save}>Lưu thành tệp thử thách</button>
      {note && <p class={note.ok ? 'ok' : 'alert'} role="status">{note.text}</p>}
    </div>
  );
}

export const slug = (s) => (s || 'nhom').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nhom';

function MiniSeries({ samples }) {
  const W = 300;
  const x = (i) => 6 + (samples.length === 1 ? 0 : (i * (W - 12)) / (samples.length - 1));
  const y = (v) => 64 - v * 0.58;
  return (
    <svg class="mini" viewBox={`0 0 ${W} 70`} role="img" aria-label={`Chuỗi ${samples.join(', ')}`}>
      <line class="c-grid" x1="0" x2={W} y1={y(50)} y2={y(50)} />
      <polyline class="c-light" points={samples.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {samples.map((v, i) => <circle key={i} class="c-dot" cx={x(i)} cy={y(v)} r="3" />)}
    </svg>
  );
}

function Exchange({ lesson, work, patch, go, live, runner, presetId, onTransfer, running }) {
  const file = useRef(null);
  const [error, setError] = useState(null);
  const r = work.received;
  const receive = async (e) => {
    const input = e.currentTarget;
    const [f] = await new FileTransport().receive(input.files);
    input.value = '';
    if (!f) return;
    try {
      patch({ received: { challenge: parseChallenge(readJson(f.text)), prediction: { changes: '', reason: '', locked: false }, run: null } });
      setError(null);
    } catch (err) {
      if (!(err instanceof FileError)) throw err;
      setError(`${f.name}: ${err.message}`);
    }
  };
  const setPrediction = (v) => patch({ received: { ...r, prediction: { ...r.prediction, ...v } } });
  const valid = r && /^\d{1,2}$/.test(String(r.prediction.changes)) && Number(r.prediction.changes) <= MAX_SAMPLES;
  return (
    <>
      <h1>Đổi thử thách</h1>
      <p>Viết một chuỗi để thử luật của nhóm khác, rồi đổi tệp cho nhau.</p>
      <details class="fold" open={!r}>
        <summary>Thử thách của nhóm em</summary>
        <ChallengeForm lesson={lesson} value={work.mine} onChange={(mine) => patch({ mine })} alias={work.alias} onAlias={(alias) => patch({ alias })} authorLabel="Bí danh nhóm (đừng dùng tên thật)" />
      </details>
      <div class="block">
        <h2>Nhận thử thách của nhóm khác</h2>
        <input ref={file} type="file" accept=".json,application/json" class="sr-only" id="nhan-thach" onChange={receive} />
        <label for="nhan-thach" class="btn">Mở tệp thử thách</label>
        {error && <p class="alert" role="alert">{error}</p>}
        {r && (
          <div class="case">
            <h3>{r.challenge.title}</h3>
            <p>Từ {r.challenge.author}. {r.challenge.kind === 'tham-do' && <span class="tag">Chuỗi thăm dò</span>}</p>
            <p class="mono">{r.challenge.samples.join(', ')}</p>
            <p>Luật đang dùng: {ruleText(presetId).toLowerCase()}.</p>
            {!r.prediction.locked ? (
              <form onSubmit={(e) => { e.preventDefault(); if (valid) setPrediction({ locked: true, changes: Number(r.prediction.changes) }); }}>
                <label class="field"><span>Trước khi chạy: {lesson.words.deviceLower} sẽ đổi trạng thái mấy lần?</span><input class="num" inputMode="numeric" value={r.prediction.changes} onInput={(e) => setPrediction({ changes: e.currentTarget.value.trim() })} /></label>
                <button class="btn primary" disabled={!valid}>Chốt dự đoán</button>
              </form>
            ) : r.run && !running ? (
              <>
                <p>Nhóm em đoán <b>{r.prediction.changes}</b> lần.</p>
                <Lines lines={observationLines(lesson.experiment, r.run.samples, r.run.outputs)} />
              </>
            ) : onTransfer && <button type="button" class="btn primary" disabled={live.playing} onClick={() => { runner.play(); showStage(); }}>Chạy thử thách</button>}
          </div>
        )}
      </div>
      <button type="button" class="btn primary" onClick={() => go(4)}>Sang bước nộp phiếu</button>
    </>
  );
}

function Submit({ lesson, work, patch, reset, pinnedRuns, saved }) {
  const [note, setNote] = useState(null);
  const missing = [
    !work.alias.trim() && 'bí danh nhóm',
    pinnedRuns.length < 2 && 'lần chạy thứ hai',
    work.marks.length < 2 && 'hai điểm đánh dấu',
    !work.explanation.trim() && 'câu giải thích',
    !parseSeries(work.mine.text).samples.length && 'thử thách của nhóm',
  ].filter(Boolean);
  const send = () => {
    try {
      const mine = parseSeries(work.mine.text).samples;
      const revision = work.revision + 1;
      const file = parseSubmission({
        schema: SUBMISSION_SCHEMA, version: FORMAT_VERSION, id: work.id, revision,
        lesson: parseLesson(lesson),
        alias: work.alias,
        prediction: { changes: work.prediction.changes, reason: work.prediction.reason },
        runs: pinnedRuns.map((p) => p.run),
        marks: work.marks.map((m) => ({ run: pinnedRuns.findIndex((p) => p.key === m.runId) + 1, sample: m.sample })),
        explanation: work.explanation,
        challenge: mine.length ? { id: work.mine.id, author: work.alias, title: work.mine.title || 'Chưa đặt tên', samples: mine, why: work.mine.why } : null,
        transfer: work.received?.run ? { challenge: work.received.challenge, prediction: { changes: work.received.prediction.changes, reason: '' }, run: work.received.run } : null,
      });
      new FileTransport().send(`phieu-${slug(work.alias)}-${revision}.json`, file);
      patch({ revision });
      setNote({ ok: true, text: `Đã lưu phiếu, lần xuất ${revision}. Đưa tệp này cho thầy cô.` });
    } catch (e) {
      setNote({ ok: false, text: e.message });
    }
  };
  return (
    <>
      <h1>Nộp phiếu</h1>
      <label class="field"><span>Bí danh nhóm (đừng dùng tên thật)</span><input maxLength={24} value={work.alias} onInput={(e) => patch({ alias: e.currentTarget.value })} /></label>
      <label class="field">
        <span>Dùng hai điểm đã đánh dấu, giải thích vì sao {lesson.words.deviceLower} đổi trạng thái nhiều lần và luật của nhóm em khắc phục thế nào.</span>
        <textarea rows={6} maxLength={1200} value={work.explanation} onInput={(e) => patch({ explanation: e.currentTarget.value })} />
      </label>
      {work.marks.length > 0 && (
        <ul class="lines">
          {work.marks.map((m, i) => {
            const p = pinnedRuns.find((x) => x.key === m.runId);
            return p && <li key={i}>Điểm {i + 1}: {p.name}, mẫu {m.sample}, {lesson.words.quantityLower} {p.run.samples[m.sample - 1]}, {lesson.words.deviceLower} {p.run.outputs[m.sample - 1] ? 'bật' : 'tắt'}</li>;
          })}
        </ul>
      )}
      {missing.length > 0 && <p class="hint">Phiếu còn thiếu {missing.join(', ')}. Vẫn nộp được nếu hết giờ.</p>}
      <div class="row">
        <button type="button" class="btn primary" onClick={send}>Lưu phiếu JSON</button>
        <button type="button" class="btn danger" onClick={reset}>Xóa bài trên máy này</button>
      </div>
      {note && <p class={note.ok ? 'ok' : 'alert'} role="status">{note.text}</p>}
      <p class="hint">{saved ? 'Bài tự lưu trong trình duyệt của máy này. Không có gì được gửi lên mạng.' : 'Trình duyệt không cho lưu bài. Đừng đóng trang trước khi lưu phiếu JSON.'}</p>
    </>
  );
}
