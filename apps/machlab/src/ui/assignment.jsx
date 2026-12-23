// SPDX-License-Identifier: MIT
// Mở tệp giao bài. Tệp chỉ là đặc tả; máy này tự kiểm chứng lại trước khi mở.
import { useState } from 'preact/hooks';
import { FileError, readJson } from '../data/schema.js';
import { FileTransport } from '../data/store.js';
import { verifyLesson } from '../platform/gate.js';
import { parseLesson } from '../platform/lesson.js';
import { TEMPLATES } from '../templates/index.js';

/** Đọc bài từ tệp; báo lỗi nếu trùng mã với một bài khác nội dung. */
export function lessonFromFile(text, mine) {
  const lesson = parseLesson(readJson(text));
  const known = [...TEMPLATES, ...mine].find((l) => l.id === lesson.id);
  if (known && JSON.stringify(parseLesson(known)) !== JSON.stringify(lesson)) throw new FileError('conflict', 'Máy này đã có một bài khác cùng mã. Hãy xin lại tệp từ thầy cô.');
  return { lesson, known: Boolean(known) };
}

export function OpenAssignment({ engine, mine, saveMine }) {
  const [note, setNote] = useState(null);
  const receive = async (e) => {
    const input = e.currentTarget;
    const [file] = await new FileTransport().receive(input.files);
    input.value = '';
    if (!file) return;
    try {
      const { lesson, known } = lessonFromFile(file.text, mine);
      setNote({ text: 'Đang kiểm chứng bài trên máy này…' });
      await engine.init();
      const result = await verifyLesson(lesson, engine.release, (id, samples) => engine.run(id, samples));
      if (!result.ok) throw new Error('Bài này không qua kiểm chứng trên máy này nên không mở được.');
      if (!known) saveMine([...mine, lesson]);
      setNote(null);
      location.hash = `#/hoc/${lesson.id}`;
    } catch (error) {
      setNote({ bad: true, text: error.message });
    }
  };
  return (
    <div class="block">
      <p class="hint">Thầy cô giao bài khác bằng tệp?</p>
      <input type="file" accept=".json,application/json" class="sr-only" id="mo-bai-giao" onChange={receive} />
      <label for="mo-bai-giao" class="btn small">Mở tệp giao bài</label>
      {note && <p class={note.bad ? 'alert' : 'hint'} role="status">{note.text}</p>}
    </div>
  );
}
