// SPDX-License-Identifier: MIT
import { render } from 'preact';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { assetSource } from './assets.js';
import { EngineClient } from './data/engine.js';
import { LocalStore } from './data/store.js';
import { compileLesson, parseLesson } from './platform/lesson.js';
import { TEMPLATES } from './templates/index.js';
import { Projector } from './ui/projector.jsx';
import { PrintSheet } from './ui/print.jsx';
import { Student } from './ui/student.jsx';
import { Teacher } from './ui/teacher.jsx';

const engine = new EngineClient(assetSource);

/** Kho bài: mẫu có sẵn và bài đã kiểm chứng lưu trên máy này. */
const library = new LocalStore('machlab.kho-bai');
function readLibrary() {
  return (Array.isArray(library.load()) ? library.load() : []).flatMap((raw) => {
    try {
      return [parseLesson(raw)];
    } catch {
      return []; // bài cũ dùng linh kiện không còn hỗ trợ
    }
  });
}

function useRoute() {
  const read = () => {
    const [page = '', id = ''] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
    return { page, id };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

function useEngine() {
  const [state, setState] = useState({ ready: false, error: null });
  const load = useCallback(() => {
    setState({ ready: false, error: null });
    engine.init().then(() => {
      performance.mark('machlab-ready');
      setState({ ready: true, error: null });
    }, (error) => setState({ ready: false, error: error.message }));
  }, []);
  useEffect(load, [load]);
  return { ...state, retry: load };
}

function App() {
  const { page, id } = useRoute();
  const engineState = useEngine();
  const [mine, setMine] = useState(readLibrary);
  const saveMine = (list) => { library.save(list); setMine(list); };
  const lessons = [...TEMPLATES, ...mine];
  const raw = lessons.find((l) => l.id === id) ?? TEMPLATES[0];
  const lesson = useMemo(() => compileLesson(raw), [raw]);
  const known = !id || page === 'giao-vien' || lessons.some((l) => l.id === id);

  if (page === 'phieu-in') return <PrintSheet lesson={lesson} />;
  return (
    <>
      <header class="top">
        <a class="brand" href="#/">Mạch Lab<span>bản thử nghiệm</span></a>
        <p class="top-title">{page === 'giao-vien' ? 'Dành cho giáo viên' : lesson.title}</p>
        <nav aria-label="Vai trò">
          <a href={`#/hoc/${lesson.id}`} aria-current={page !== 'giao-vien' && page !== 'chieu' ? 'page' : undefined}>Học sinh</a>
          <a href="#/giao-vien" aria-current={page === 'giao-vien' ? 'page' : undefined}>Giáo viên</a>
        </nav>
      </header>
      {!engineState.ready && !engineState.error && <p class="loading" role="status">Đang nạp mô phỏng Arduino. Lần đầu có thể mất vài giây.</p>}
      {!known && <p class="alert" role="alert">Máy này không có bài "{id.slice(0, 40)}". Đang mở bài mẫu.</p>}
      {page === 'giao-vien' ? <Teacher {...{ engine, engineState, mine, saveMine }} tab={id} />
        : page === 'chieu' ? <Projector key={lesson.id} {...{ engine, engineState, lesson }} />
          : <Student key={lesson.id} {...{ engine, engineState, lesson, mine, saveMine }} />}
    </>
  );
}

const root = document.getElementById('app');
root.replaceChildren();
render(<App />, root);
