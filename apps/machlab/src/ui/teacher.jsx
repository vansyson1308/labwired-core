// SPDX-License-Identifier: MIT
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isStandalone, saveOffline } from '../assets.js';
import { groupOf, groupsFor, mergeSubmissions, segmentOf, suggestDiscussion, verifySubmission } from '../data/classset.js';
import { isLightLesson } from '../data/light-trace.js';
import { FileError, newId } from '../data/schema.js';
import { FileTransport } from '../data/store.js';
import { curriculumStatement, findReferences } from '../platform/curriculum.js';
import { compileLesson, parseLesson } from '../platform/lesson.js';
import { MAX_REQUEST, approveDraft, chooseCount, pairName, readRequest, ruleInterpreter, ruleOf, scopeOf } from '../platform/interpret.js';
import { verifyLesson } from '../platform/gate.js';
import { ACTUATORS, BOARDS, NOT_AVAILABLE, PAIRINGS, SENSORS } from '../platform/registry.js';
import { SERIES, SUBJECTS } from '../platform/curriculum.js';
import { TEMPLATES } from '../templates/index.js';
import { lessonFromFile } from './assignment.jsx';
import { Chart } from './chart.jsx';
import { Inspector, laneOf } from './lab.jsx';
import { SignalExport } from './signal.jsx';
import { ChallengeForm, slug } from './student.jsx';
import { observationLines, ruleText } from './words.js';

const rerunner = (engine) => {
  const cache = new Map();
  return (presetId, samples) => {
    const key = `${presetId}:${samples.join()}`;
    if (!cache.has(key)) cache.set(key, engine.run(presetId, samples));
    return cache.get(key);
  };
};

export function Teacher({ engine, engineState, mine, saveMine, tab }) {
  const isClass = tab === 'nhan-phieu';
  return (
    <main class="teacher">
      <nav class="tabs" aria-label="Việc của giáo viên">
        <a href="#/giao-vien" aria-current={!isClass ? 'page' : undefined}>Soạn và giao bài</a>
        <a href="#/giao-vien/nhan-phieu" aria-current={isClass ? 'page' : undefined}>Nhận phiếu, thảo luận</a>
      </nav>
      {/* Cả hai phần luôn được giữ, để đổi thẻ không làm mất phiếu vừa nhập. */}
      <div hidden={isClass}><Compose {...{ engine, engineState, mine, saveMine }} /></div>
      <div hidden={!isClass}><ClassSet {...{ engine, engineState }} /></div>
    </main>
  );
}

// ---------------------------------------------------------------- soạn bài

function Compose({ engine, engineState, mine, saveMine }) {
  const [mode, setMode] = useState('mo-ta');
  return (
    <div class="compose">
      <section class="architect">
        <div class="modes" role="group" aria-label="Cách tạo bài">
          <button type="button" aria-pressed={mode === 'mo-ta'} onClick={() => setMode('mo-ta')}>Mô tả bằng lời</button>
          <button type="button" aria-pressed={mode === 'co-san'} onClick={() => setMode('co-san')}>Chọn bài có sẵn</button>
        </div>
        <div hidden={mode !== 'mo-ta'}><Architect {...{ engine, engineState, mine, saveMine }} /></div>
        <div hidden={mode !== 'co-san'}><Library {...{ engine, engineState, mine, saveMine }} /></div>
      </section>
      <aside class="side">
        <OfflineKit />
        <TransferChallenge />
        <Capabilities />
      </aside>
    </div>
  );
}

const EXAMPLES = [
  'Dạy bài mạch điều khiển dùng cảm biến ánh sáng cho lớp 8, môn Công nghệ, sách Cánh Diều. Mục tiêu: học sinh giải thích được vì sao đèn nhấp nháy.',
  'Lớp 8 Công nghệ, tưới cây tự động: máy bơm chạy khi đất khô.',
  'Quạt tự bật khi trời nóng, môn Khoa học tự nhiên lớp 7.',
];

function Architect({ engine, engineState, mine, saveMine }) {
  const [text, setText] = useState('');
  const [read, setRead] = useState(null); // {text, result, sheets: [{key, draft, split}]}
  const submit = async (e) => {
    e.preventDefault();
    const result = await readRequest(text);
    setRead({ text, result, sheets: [{ key: newId('phieu'), draft: result.draft }] });
  };
  const take = (options, split) => setRead({ ...read, sheets: options.map((o) => ({ key: newId('phieu'), draft: { ...read.result.draft, ...o }, split })) });
  const { result, sheets = [] } = read ?? {};
  // Sửa câu yêu cầu thì phiếu và kết quả kiểm chứng cũ không còn đúng nữa.
  const stale = read && read.text !== text;
  return (
    <>
      <form class="ask" onSubmit={submit}>
        <label for="yeu-cau"><h1>Thầy cô muốn dạy bài gì hôm nay?</h1></label>
        <textarea id="yeu-cau" rows={3} maxLength={MAX_REQUEST} value={text} placeholder="Nêu hiện tượng, lớp, môn, bộ sách và mục tiêu của bài." onInput={(e) => setText(e.currentTarget.value)} />
        <div class="row">
          <button class="btn primary" disabled={!text.trim()}>Đọc yêu cầu</button>
          <span class="hint">{ruleInterpreter.label}</span>
        </div>
      </form>
      {!read && (
        <div class="examples">
          <h2>Ví dụ</h2>
          {EXAMPLES.map((x) => <button type="button" key={x} onClick={() => setText(x)}>{x}</button>)}
        </div>
      )}
      {stale && <p class="notice" role="status">Yêu cầu đã đổi. Bấm Đọc yêu cầu để lập phiếu mới.</p>}
      {read && !stale && (
        <>
          {result.problem && (
            <div class="notice" role="status">
              <h2>Cần thầy cô quyết định</h2>
              <p>{result.problem}</p>
              {result.blocked.length > 0 && <ul aria-label="Phần chưa làm được">{result.blocked.map((b) => <li key={b.name}><b>{b.name}.</b> {b.reason}</li>)}</ul>}
              {result.options.length > 1 && (
                <>
                  <ul class="pick">
                    {result.options.map((o) => <li key={o.actuatorId}><span><b>{pairName(o)}.</b> {ruleOf(o)}</span><button type="button" class="btn small" onClick={() => take([o])}>Chỉ làm bài này</button></li>)}
                  </ul>
                  <button type="button" class="btn" onClick={() => take(result.options, true)}>Tách thành {result.options.length} phiếu riêng</button>
                </>
              )}
            </div>
          )}
          {sheets.map((s, i) => <SpecSheet key={s.key} {...{ engine, engineState, mine, saveMine, result, split: s.split }} first={s.draft} no={s.split && `Phiếu ${i + 1} trong ${sheets.length}`} />)}
        </>
      )}
    </>
  );
}

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Một phiếu, một mô phỏng. Sửa bất cứ ô nào là bỏ xác nhận và kiểm chứng cũ. */
function SpecSheet({ engine, engineState, mine, saveMine, result, first, split, no }) {
  const [draft, setDraft] = useState(first);
  const [accepted, setAccepted] = useState(false);
  const [lesson, setLesson] = useState(null);
  const change = (p) => { setDraft({ ...draft, ...p }); setAccepted(false); setLesson(null); };
  const { rule, issues, missing, notes } = scopeOf(result, draft);
  const list = (topic, must) => issues.filter((i) => i.topic === topic && i.must === must).map((i) => i.text);
  const unclear = list('lop-mon', true);
  const asking = result.ambiguous && !draft.grade && !draft.countNotGrade && result.ambiguous;
  const heading = no ? (rule ? `${no}: ${lowerFirst(pairName(draft))}` : no) : 'Phiếu đặc tả, thầy cô xem và sửa';
  const ready = !missing.length && (!notes.length || accepted);
  const found = (key, label) => ((result.choices[key].length > 1 || (key === 'grade' && asking)) && !draft[key] ? `${label} (cần chọn)` : label);
  return (
    <section class="spec" aria-label={heading}>
      <h2>{heading}</h2>
      <div class="spec-grid">
        <Select label="Cảm biến" value={draft.sensorId} onChange={(v) => change({ sensorId: v, actuatorId: !v || PAIRINGS.some((p) => p.sensorId === v && p.actuatorId === draft.actuatorId) ? draft.actuatorId : null })} options={Object.values(SENSORS).map((s) => [s.id, s.name])} />
        <Select label="Thiết bị điều khiển" value={draft.actuatorId} onChange={(v) => change({ actuatorId: v })} options={PAIRINGS.filter((p) => !draft.sensorId || p.sensorId === draft.sensorId).map((p) => [p.actuatorId, ACTUATORS[p.actuatorId].name])} />
        <Select label={found('grade', 'Lớp')} value={draft.grade} onChange={(v) => change({ grade: v && Number(v), countNotGrade: false })} options={Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)])} />
        <Select label={found('subject', 'Môn')} value={draft.subject} onChange={(v) => change({ subject: v })} options={SUBJECTS.map((s) => [s, s])} />
        <Select label={found('series', 'Bộ sách')} value={draft.series} onChange={(v) => change({ series: v })} options={SERIES.map((s) => [s, s])} />
      </div>
      <label class="field"><span>Mục tiêu, mỗi dòng một mục tiêu</span><textarea rows={2} value={draft.objectives.join('\n')} onInput={(e) => change({ objectives: e.currentTarget.value.split('\n').slice(0, 5) })} /></label>
      <Curriculum refs={findReferences(draft)} />
      {rule && (
        <div class="scope">
          <h3>Bài này chỉ có</h3>
          <p><b>{rule}</b> Một cảm biến, một thiết bị, một bo Arduino Nano. Điều gì không ghi ở đây thì không có trong bài.</p>
        </div>
      )}
      {unclear.length > 0 && (
        <div class="notice">
          <h3>Chưa rõ lớp, môn hoặc bộ sách</h3>
          <ul>{unclear.map((m) => <li key={m}>{m}</li>)}</ul>
          {asking && (
            <div class="row">
              <button type="button" class="btn small" onClick={() => change({ grade: asking.value })}>Lớp {asking.value}</button>
              <button type="button" class="btn small" onClick={() => change(chooseCount(draft))}>{asking.text}, không phải lớp</button>
            </div>
          )}
        </div>
      )}
      {notes.length > 0 && (
        <div class="notice">
          {[['thi-nghiem', 'Khác với yêu cầu của thầy cô'], ['nang-luc', 'Mạch Lab chưa mô phỏng được']].map(([topic, title]) => list(topic, false).length > 0 && (
            <div key={topic}><h3>{title}</h3><ul>{list(topic, false).map((n) => <li key={n}>{n}</li>)}</ul></div>
          ))}
          {split && <p>Các phiếu khác được dựng, kiểm chứng và giao riêng.</p>}
          <label class="check"><input type="checkbox" checked={accepted} onChange={(e) => { setAccepted(e.currentTarget.checked); setLesson(null); }} /> Tôi đã đọc và đồng ý dựng bài trong phạm vi này.</label>
        </div>
      )}
      {list('thi-nghiem', true).length > 0 && <ul class="missing">{list('thi-nghiem', true).map((m) => <li key={m}>{m}</li>)}</ul>}
      {ready && !lesson && <button type="button" class="btn primary" onClick={() => setLesson(approveDraft(result, draft, { accepted, id: newId('bai') }))}>Dựng và kiểm chứng</button>}
      {lesson && <Verify key={lesson.id} {...{ engine, engineState, lesson, mine, saveMine }} />}
    </section>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label class="field"><span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)}>
        <option value="">Chưa chọn</option>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  );
}

function Curriculum({ refs }) {
  return (
    <div class="curriculum">
      <p>{curriculumStatement(refs)}</p>
      {refs.length > 0 && <ul>{refs.map((r) => <li key={r.id}>{r.subject} {r.grade}, {r.series}. {r.lesson} (<a href={r.source} target="_blank" rel="noreferrer">nguồn</a>, xem ngày {r.seenOn.split('-').reverse().join('/')})</li>)}</ul>}
    </div>
  );
}

/** Cổng kiểm chứng. Nút mở và giao bài chỉ xuất hiện khi mọi phép kiểm đạt. */
function Verify({ engine, engineState, lesson, mine, saveMine }) {
  const [checks, setChecks] = useState([]);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let live = true;
    engine.init()
      .then(() => verifyLesson(lesson, engine.release, rerunner(engine), (c) => live && setChecks((all) => [...all, c])))
      .then((r) => live && setResult(r), (error) => live && setResult({ ok: false, error: error.message }));
    return () => { live = false; };
  }, []);
  const inLibrary = TEMPLATES.some((t) => t.id === lesson.id) || mine.some((l) => l.id === lesson.id);
  const [note, setNote] = useState(null);
  const keep = () => { if (!inLibrary) saveMine([...mine, lesson]); };
  return (
    <div class="verify">
      <h2>{lesson.title}</h2>
      <p>{result ? (result.ok ? 'Đã kiểm chứng bằng cách chạy firmware thật trong engine LabWired trên máy này.' : 'Chưa đạt, nên bài này không được mở.') : engineState.error ? `Chưa nạp được mô phỏng: ${engineState.error}` : 'Đang chạy kiểm chứng…'}</p>
      <ol class="checks">
        {checks.map((c) => <li key={c.id} class={c.ok ? 'is-ok' : 'is-bad'}><b>{c.ok ? 'Đạt' : 'Không đạt'}</b> {c.label}<span>{c.detail}</span></li>)}
      </ol>
      {result?.error && <p class="alert" role="alert">{result.error}</p>}
      {result?.ok && (
        <>
          <div class="row">
            <a class="btn primary" href={`#/hoc/${lesson.id}`} onClick={keep}>Mở thử bài</a>
            <a class="btn" href={`#/chieu/${lesson.id}`} onClick={keep}>Mở bài chiếu lớp</a>
            <button type="button" class="btn" onClick={() => { keep(); new FileTransport().send(`bai-${slug(lesson.title)}.json`, parseLesson(lesson)); setNote('Đã lưu tệp giao bài. Học sinh bấm Mở tệp giao bài ở bước 1.'); }}>Lưu tệp giao bài</button>
            <a class="btn" href={`#/phieu-in/${lesson.id}`} onClick={keep}>Phiếu in một trang</a>
          </div>
          {note && <p class="ok" role="status">{note}</p>}
          {isLightLesson(lesson.experiment) && <SignalExport engine={engine} lesson={lesson} />}
          <Guide lesson={lesson} result={result} />
        </>
      )}
    </div>
  );
}

/** Hướng dẫn giáo viên sinh từ đặc tả và kết quả kiểm chứng. */
export function Guide({ lesson, result }) {
  const c = useMemo(() => compileLesson(lesson), [lesson]);
  const w = c.words;
  return (
    <details class="fold">
      <summary>Hướng dẫn tổ chức 45 phút</summary>
      <ol>
        <li><b>5 phút, dự đoán.</b> Chiếu câu hỏi "{c.question}" Mỗi nhóm hai bạn ghi một con số trước khi chạy.</li>
        <li><b>8 phút, chạy và đọc.</b> Chạy luật mẫu, bấm từng cột, đọc mức vào và trạng thái trước, sau. Rồi đổi vai.</li>
        <li><b>12 phút, cải tiến.</b> Mở thẻ quy tắc, chạy lại cùng chuỗi, ghim hai lần. Có {result.solutions.length} cấu hình đạt mọi ca, nên đừng đòi một đáp án duy nhất.</li>
        <li><b>10 phút, đổi thử thách.</b> Mỗi nhóm viết một chuỗi, đổi tệp, dự đoán rồi mới chạy.</li>
        <li><b>7 phút, thảo luận.</b> Mở một ca có hai lần cùng mức vào mà {w.deviceLower} khác nhau. Hỏi: ngoài {w.quantityLower}, bộ điều khiển còn dựa vào điều gì?</li>
        <li><b>3 phút, nộp phiếu.</b></li>
      </ol>
      <p>Thầy cô đánh giá dự đoán, lập luận, thiết kế phép thử và hợp tác. Ứng dụng chỉ nêu điều quan sát được.</p>
    </details>
  );
}

function Library({ engine, engineState, mine, saveMine }) {
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const receive = async (e) => {
    const input = e.currentTarget;
    const files = await new FileTransport().receive(input.files);
    input.value = '';
    try {
      // Bài từ tệp cũng phải qua cổng trên máy này rồi mới có nút mở.
      if (files.length) setOpen(lessonFromFile(files[0].text, mine).lesson);
      setError(null);
    } catch (err) {
      if (!(err instanceof FileError)) throw err;
      setError(err.message);
    }
  };
  const row = (l, removable) => (
    <li key={l.id}>
      <div>
        <h3>{l.title}</h3>
        <p>{[l.subject, l.grade && `lớp ${l.grade}`, l.series].filter(Boolean).join(', ') || 'Chưa ghi lớp và môn'}. {SENSORS[l.experiment.sensorId].name}, {ACTUATORS[l.experiment.actuatorId].name.toLowerCase()}.</p>
        <Curriculum refs={findReferences({ ...l, sensorId: l.experiment.sensorId })} />
      </div>
      <div class="row">
        <button type="button" class="btn primary" onClick={() => setOpen(l)}>Chọn bài này</button>
        {removable && <button type="button" class="btn danger" onClick={() => confirm(`Xóa bài "${l.title}" khỏi máy này?`) && saveMine(mine.filter((x) => x.id !== l.id))}>Xóa</button>}
      </div>
    </li>
  );
  return (
    <>
      <h1>Chọn bài có sẵn</h1>
      <ul class="library">{TEMPLATES.map((l) => row(l, false))}{mine.map((l) => row(l, true))}</ul>
      <input type="file" accept=".json,application/json" class="sr-only" id="nhan-bai" onChange={receive} />
      <label for="nhan-bai" class="btn">Mở tệp giao bài</label>
      {error && <p class="alert" role="alert">{error}</p>}
      {open && <Verify key={open.id} {...{ engine, engineState, mine, saveMine }} lesson={open} />}
    </>
  );
}

function OfflineKit() {
  const [state, setState] = useState(null);
  const save = async () => {
    setState({ text: 'Đang lưu…' });
    try {
      const total = await saveOffline(({ done, total: t }) => setState({ text: `Đang lưu ${done} trên ${t} tệp…` }));
      setState({ ok: true, text: `Đã lưu ${total} tệp. Máy này mở lại được bài khi mất mạng.` });
    } catch (error) {
      setState({ bad: true, text: `${error.message} Hãy dùng bản một tệp bên dưới.` });
    }
  };
  return (
    <section>
      <h2>Bộ bài học</h2>
      <a class="btn primary block-btn" href="#/chieu/den-san-truong">Mở bài chiếu lớp</a>
      {isStandalone ? <p>Đây là bản một tệp. Chép tệp HTML này sang máy khác là dùng được, không cần mạng.</p> : (
        <>
          <button type="button" class="btn block-btn" onClick={save}>Tải bộ bài học về máy này</button>
          {state && <p class={state.bad ? 'alert' : state.ok ? 'ok' : 'hint'} role="status">{state.text}</p>}
          <p class="hint">Cần chép qua USB? <a href="mach-lab-mot-tep.html" download>Tải bản một tệp HTML</a>.</p>
        </>
      )}
      <a class="btn block-btn" href="#/phieu-in/den-san-truong">Phiếu in một trang</a>
    </section>
  );
}

function TransferChallenge() {
  const lesson = useMemo(() => compileLesson(TEMPLATES[0]), []);
  const [value, setValue] = useState(() => ({ id: newId('thach'), title: 'Thử chuyển giao', text: '90, 62, 58, 63, 57, 10, 58, 62, 57, 63, 90', why: '' }));
  const [alias, setAlias] = useState('Giáo viên');
  return (
    <details class="fold">
      <summary>Tạo thử thách chuyển giao</summary>
      <p>Một chuỗi mới có vùng nhiễu ở chỗ khác. Học sinh dự đoán trước, kết quả tính bằng cách chạy firmware.</p>
      <ChallengeForm {...{ lesson, value, alias }} onChange={setValue} onAlias={setAlias} authorLabel="Người tạo" />
    </details>
  );
}

function Capabilities() {
  return (
    <details class="fold">
      <summary>Mạch Lab dựng được gì</summary>
      <h3>Đã kiểm chứng</h3>
      <ul>{[...Object.values(BOARDS), ...Object.values(SENSORS), ...Object.values(ACTUATORS)].map((c) => <li key={c.id}>{c.name}{c.chip ? ` (${c.chip})` : ''}</li>)}</ul>
      <p class="hint">{SENSORS['anh-sang'].note} {ACTUATORS.den.note}</p>
      <h3>LabWired có mô hình, Mạch Lab chưa kiểm chứng</h3>
      <ul>{NOT_AVAILABLE.filter((n) => n.status === 'engine-only').map((n) => <li key={n.name}>{n.name}</li>)}</ul>
    </details>
  );
}

// ------------------------------------------------------------- nhận phiếu

function ClassSet({ engine, engineState }) {
  const [entries, setEntries] = useState([]);
  const [report, setReport] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [lessonId, setLessonId] = useState(null);
  const [openGroup, setOpenGroup] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [showNames, setShowNames] = useState(false);
  const rerun = useMemo(() => rerunner(engine), [engine]);

  const receive = async (e) => {
    const input = e.currentTarget;
    const files = await new FileTransport().receive(input.files);
    input.value = '';
    if (!files.length) return;
    setError(null);
    setBusy(`Đang chạy lại ${files.length} phiếu…`);
    try {
      const merged = mergeSubmissions(entries, files);
      setReport(merged.report);
      await engine.init();
      const out = [];
      for (const entry of merged.entries) out.push(entry.checks ? entry : await verifySubmission(entry, engine.release, rerun));
      setEntries(out);
      setOpenId(null);
      setOpenGroup(null);
      performance.mark('machlab-imported');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const lessons = [...new Map(entries.map((v) => [v.submission.lesson.id, v.submission.lesson])).values()];
  const lesson = lessons.find((l) => l.id === lessonId) ?? lessons[0];
  const mine = entries.filter((v) => v.submission.lesson.id === lesson?.id);
  const groups = lesson ? groupsFor(lesson).map((g) => ({ ...g, items: mine.filter((v) => groupOf(v) === g.id) })) : [];
  const suggestion = suggestDiscussion(mine);
  const current = mine.find((v) => v.submission.id === openId);
  const code = (v) => `Nhóm ${mine.indexOf(v) + 1}`;
  const nameOf = (v) => (showNames ? v.submission.alias : code(v));
  const bad = report.filter((r) => !['added', 'updated'].includes(r.status));
  const testData = mine.some((v) => v.submission.testData);

  return (
    <div class="classset">
      <div class="class-head">
        <h1>Nhận phiếu, thảo luận</h1>
        <div class="row">
          <input type="file" multiple accept=".json,application/json" class="sr-only" id="nhan-phieu" onChange={receive} disabled={!!busy} />
          <label for="nhan-phieu" class="btn primary">Nhập phiếu JSON</label>
          {entries.length > 0 && <label class="check"><input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.currentTarget.checked)} /> Hiện bí danh (tắt khi chiếu)</label>}
          {lessons.length > 1 && <Select label="Bài" value={lesson.id} onChange={(v) => { setLessonId(v); setOpenId(null); setOpenGroup(null); }} options={lessons.map((l) => [l.id, l.title])} />}
        </div>
      </div>
      {busy && <p role="status" class="hint">{busy}</p>}
      {(error || engineState.error) && <p class="alert" role="alert">{error ?? engineState.error}</p>}
      {!entries.length && !busy && <p class="empty">Chọn mọi tệp phiếu của lớp cùng lúc. Ứng dụng chạy lại từng phiếu từ cấu hình và đầu vào, không dùng kết quả ghi sẵn trong tệp.</p>}
      {testData && <p class="tag wide">Có dữ liệu thử, không phải bài của học sinh</p>}
      {report.length > 0 && (
        <p role="status" class="hint">Đã nhận {report.length - bad.length} trên {report.length} tệp.</p>
      )}
      {bad.length > 0 && (
        <details class="fold">
          <summary>{bad.length} tệp không nhận hoặc bỏ qua</summary>
          <ul>{bad.map((r, i) => <li key={i}><b>{r.name}.</b> {r.message}</li>)}</ul>
        </details>
      )}
      {mine.length > 0 && (
        <div class="class-body">
          <div class="groups">
            {suggestion && (
              <div class="suggest">
                <h2>Ca nên mở trước: {nameOf(suggestion.entry)}</h2>
                <p>{suggestion.reason}</p>
                <button type="button" class="btn primary" onClick={() => { setOpenId(suggestion.entry.submission.id); setOpenGroup(groupOf(suggestion.entry)); }}>Mở ca này</button>
              </div>
            )}
            <ul>
              {groups.filter((g) => g.items.length).map((g) => (
                <li key={g.id}>
                  <button type="button" class="group" aria-expanded={openGroup === g.id} onClick={() => { setOpenGroup(openGroup === g.id ? null : g.id); setOpenId(g.items[0].submission.id); }}>
                    <span>{g.title}</span><b>{g.items.length}</b>
                  </button>
                  {openGroup === g.id && (
                    <div class="group-body">
                      <p class="hint">{g.note}</p>
                      <div class="row">{g.items.map((v) => <button type="button" key={v.submission.id} class="btn small" aria-pressed={openId === v.submission.id} onClick={() => setOpenId(v.submission.id)}>{nameOf(v)}</button>)}</div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {current ? <Evidence key={current.submission.id} entry={current} name={nameOf(current)} /> : <p class="empty">Chọn một nhóm bài để phát lại đúng đoạn đáng xem.</p>}
        </div>
      )}
    </div>
  );
}

/** Phát lại dữ liệu vừa chạy lại từ ELF. Không vẽ kết quả ghi trong tệp. */
function Evidence({ entry, name }) {
  const { submission: s, checks } = entry;
  const lesson = useMemo(() => compileLesson(s.lesson), [entry]);
  const segment = segmentOf(entry);
  const [run, setRun] = useState(segment?.run ?? 0);
  const fresh = checks[run]?.fresh;
  const samples = s.runs[run]?.samples ?? [];
  const seg = segment && segment.run === run ? segment : null;
  const [upTo, setUpTo] = useState(samples.length);
  const [selected, setSelected] = useState(segment?.focus.at(-1) ?? null);
  const timer = useRef(null);
  useEffect(() => () => clearInterval(timer.current), []);
  const replay = () => {
    clearInterval(timer.current);
    let n = Math.max(0, (seg?.from ?? 1) - 1);
    setUpTo(n);
    setSelected(null);
    timer.current = setInterval(() => {
      n += 1;
      setUpTo(n);
      setSelected(n);
      if (n >= (seg?.to ?? samples.length)) { clearInterval(timer.current); setUpTo(samples.length); }
    }, 900);
  };
  if (!s.runs.length) return <section class="evidence"><h2>{name}</h2><p>Phiếu này không có lần chạy nào.</p></section>;
  const lane = fresh && laneOf('run', 'Chạy lại', { presetId: s.runs[run].presetId, adc: fresh.adc.slice(0, upTo), outputs: fresh.outputs.slice(0, upTo) });
  const marks = s.marks.filter((m) => m.run === run + 1).map((m, i) => ({ lane: 'run', sample: m.sample, name: String(i + 1) }));
  const w = lesson.words;
  return (
    <section class="evidence" aria-label={`Bằng chứng của ${name}`}>
      <div class="class-head">
        <h2>{name}{s.testData && <span class="tag">Dữ liệu thử</span>}</h2>
        <div class="row">
          {s.runs.map((r, i) => <button type="button" class="btn small" key={r.id} aria-pressed={i === run} onClick={() => { clearInterval(timer.current); setRun(i); setUpTo(r.samples.length); setSelected(null); }}>Lần {i ? 'B' : 'A'}</button>)}
          <button type="button" class="btn primary small" disabled={!fresh} onClick={replay}>{seg ? `Phát lại mẫu ${seg.from} đến ${seg.to}` : 'Phát lại'}</button>
        </div>
      </div>
      <p class="rule-line">{ruleText(s.runs[run].presetId)}</p>
      <p class={checks[run].status.startsWith('ok') ? 'hint' : 'alert'}>{checks[run].message}.</p>
      {fresh && (
        <>
          <Chart quantity={w.quantity} device={w.device} label={`Lần ${run ? 'B' : 'A'} của ${name}`} samples={samples} lanes={[lane]} thresholdPreset={s.runs[run].presetId} selected={selected} onSelect={setSelected} marks={marks} range={seg} focus={seg?.focus} />
          {seg?.focus.length === 2 && samples[seg.focus[0] - 1] === samples[seg.focus[1] - 1] && (
            <div class="twins">
              {seg.focus.map((n) => (
                <button type="button" key={n} aria-pressed={selected === n} onClick={() => setSelected(n)}>
                  <span>Mẫu {n}</span><b>{w.quantity} {samples[n - 1]}</b>
                  <span>Trước đó {w.deviceLower} {fresh.outputs[n - 2] ? 'bật' : 'tắt'}</span><strong>{w.device} {fresh.outputs[n - 1] ? 'bật' : 'tắt'}</strong>
                </button>
              ))}
            </div>
          )}
          <Inspector lesson={lesson} scenario={{ samples }} lanes={[lane]} selected={selected} />
          <ul class="lines">{observationLines(s.lesson.experiment, samples, fresh.outputs).map((l) => <li key={l.text} class={`line-${l.tone}`}>{l.text}</li>)}</ul>
        </>
      )}
      <dl class="notes">
        <dt>Dự đoán</dt><dd>{s.prediction.changes ?? 'chưa có'} lần{s.prediction.reason && `. ${s.prediction.reason}`}</dd>
        <dt>Giải thích</dt><dd class="pre">{s.explanation || 'Chưa có.'}</dd>
        {s.challenge && <><dt>Thử thách nhóm viết</dt><dd>{s.challenge.samples.join(', ')}{s.challenge.kind === 'tham-do' && <span class="tag">Chuỗi thăm dò</span>}{s.challenge.why && <span class="pre">{s.challenge.why}</span>}</dd></>}
        {s.transfer && <><dt>Thử thách nhận được</dt><dd>Đoán {s.transfer.prediction.changes ?? '?'} lần. {entry.transfer.fresh ? observationLines(s.lesson.experiment, s.transfer.run.samples, entry.transfer.fresh.outputs)[0].text : entry.transfer.message}{entry.transfer.status === 'mismatch' && ` ${entry.transfer.message}.`}</dd></>}
      </dl>
    </section>
  );
}
