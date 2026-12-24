// SPDX-License-Identifier: MIT
// Trang chỉ hiện những gì máy chủ gửi. Hình là ảnh CAD3D trả; không có đèn hay thanh nào vẽ ở đây.
const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  node.append(...kids);
  return node;
};
const letters = (mask) => [...'abcdefg'].filter((_, i) => (mask >> i) & 1);
const PARTS = { files: 'Tệp của gói', lab: 'Mạch Lab', cad: 'CAD3D' };
const BROKEN = ['lost', 'error', 'missing'];
const FAMILY = { digit: 'digit', file: 'digit', light: 'light' };

const flips = (run, sample) => letters(run.series[0].frames[sample - 1]?.changed ?? 0);
const said = (list) => (list.length ? `thanh ${list.join(', ')}` : 'không thanh nào');
/** Câu trả lời lấy từ khung đã quan sát, không viết sẵn. */
const CHALLENGES = [
  { digits: '80', name: 'Một thanh thôi', ask: 'Đi từ 8 sang 0, thanh nào lật?', answer: (run) => `Đã quan sát: ${said(flips(run, 2))}.` },
  { digits: '1881', name: 'Hai số 8', ask: 'Hai số 8 đứng liền nhau. Có thanh nào lật giữa hai mẫu đó không?', answer: (run) => `Đã quan sát giữa hai số 8: ${said(flips(run, 3))}.` },
  { digits: '0123456789', name: 'Đếm lên', ask: 'Bước nào làm nhiều thanh lật nhất?', answer(run) {
    const counts = run.series[0].frames.map((_, i) => (i ? flips(run, i + 1).length : 0));
    const most = Math.max(...counts);
    return `Đã quan sát: ${counts.flatMap((n, i) => (n === most ? [`${run.digits[i - 1]} sang ${run.digits[i]}`] : [])).join(', ')}, ${most} thanh.`;
  } },
];

let state = null;
let kind = 'digit';
let sample = 1;
let followed = null; // lần chạy đang được theo dõi
let timer = null;
let challenge = null;
let online = false;

const run = () => (state?.run && FAMILY[state.run.kind] === kind ? state.run : null);
const ready = () => online && state && ['lab', 'cad'].every((p) => state.parts[p].status === 'ready');

async function send(path, body = {}) {
  $('wrong').hidden = true;
  try {
    const answer = await fetch(path, { method: 'POST', body: JSON.stringify(body) });
    const value = await answer.json();
    if (answer.ok) return value;
    $('wrong').textContent = value.error;
  } catch { $('wrong').textContent = 'Không gửi được tới ứng dụng.'; }
  $('wrong').hidden = false;
  return null;
}

function halt() {
  clearInterval(timer);
  timer = null;
  $('play').textContent = 'Phát';
}
function play() {
  const count = run()?.series[0]?.frames.length ?? 0;
  if (count < 2) return;
  if (sample >= count) sample = 1;
  $('play').textContent = 'Tạm dừng';
  timer = setInterval(() => {
    if (sample >= (run()?.series[0]?.frames.length ?? 0)) { halt(); return; }
    sample += 1;
    stage();
  }, 900);
  stage();
}

// ------------------------------------------------------------------- vẽ

function parts() {
  $('parts').replaceChildren(...Object.entries(state.parts).map(([name, { status, say }]) => {
    const words = { waiting: 'đang chờ', starting: 'đang khởi động', ready: 'sẵn sàng', source: 'chạy từ mã nguồn', missing: 'thiếu', lost: 'mất tiến trình', error: 'lỗi', blocked: 'chưa mở' };
    const li = h('li', { title: say ?? '', data: { part: name, status } }, `${PARTS[name]}: ${words[status]}`);
    if (name !== 'files' && BROKEN.includes(status)) li.append(h('button', { type: 'button', textContent: 'Mở lại', onclick: () => send('/api/restart', { part: name }) }));
    return li;
  }));
  const bad = Object.values(state.parts).filter((p) => BROKEN.includes(p.status)).map((p) => p.say);
  $('alert').textContent = online ? bad.join(' ') : 'Mất kết nối với ứng dụng. Có thể nó đã tắt; mở lại bằng Start-Hardware-Studio.cmd.';
  $('alert').hidden = online && !bad.length;
}

function stage() {
  const r = run();
  const frames = r?.series[0]?.frames ?? [];
  const seen = Math.min(sample, frames.length);
  const differs = r?.series.some((s) => s.verify && s.verify.status !== 'match');
  const opening = state.parts && Object.values(state.parts).some((p) => ['waiting', 'starting'].includes(p.status));
  $('say').textContent = r ? (r.status === 'done' ? `Đã xong ${frames.length} mẫu.${differs ? ' Tín hiệu khác kết quả firmware.' : ''}` : r.say)
    : ready() ? 'Nhập dữ liệu rồi bấm Chạy firmware.' : opening ? 'Đợi hai phần của ứng dụng sẵn sàng.' : 'Chưa chạy được. Xem thông báo ở trên.';
  $('say').className = r?.status === 'failed' || differs ? 'say bad' : 'say';

  // Chỉ ghép ảnh của cùng một mẫu: với đèn, cả hai cấu hình phải đã có mẫu này.
  const shown = seen ? r.series.map((s) => [s, s.frames[seen - 1]]).filter(([, f]) => f) : [];
  const keys = shown.map(([, f]) => `/runs/${r.id}/${f.image}`);
  if ($('pictures').dataset.keys !== keys.join()) {
    $('pictures').dataset.keys = keys.join();
    $('pictures').replaceChildren(...shown.map(([s, f], i) => h('figure', {},
      ...(r.kind === 'light' ? [h('figcaption', { textContent: `${s.onBelow === s.offAtOrAbove ? `Một ngưỡng ${s.onBelow}` : `Hai ngưỡng ${s.onBelow}/${s.offAtOrAbove}`}: đèn ${f.on ? 'sáng' : 'tắt'}` })] : []),
      h('img', { src: keys[i], alt: r.kind === 'light' ? `Hộp đèn ở mẫu ${f.sample}, đèn ${f.on ? 'sáng' : 'tắt'}` : `Chữ số ở mẫu ${f.sample}, thanh sáng ${letters(f.mask).join('')}` }))));
  }

  $('player').hidden = !seen;
  if (seen) {
    const f = frames[seen - 1];
    const odd = r.series[0].unlikeDigits ?? [];
    $('strip').replaceChildren(...frames.map((x) => h('button', { type: 'button', className: odd.includes(x.sample) ? 'odd' : '', textContent: String(x.digit ?? x.input), title: `Mẫu ${x.sample}`, ariaPressed: String(x.sample === seen), onclick: () => { halt(); sample = x.sample; stage(); } })));
    const total = (r.series[0].masks ?? r.series[0].outputs).length;
    $('caption').textContent = r.kind === 'light'
      ? `Mẫu ${seen}/${total}. Mức sáng ${f.input}.`
      : `Mẫu ${seen}/${total}. Gửi số ${f.digit}, mặt nạ bảy chân ${f.mask}, thanh sáng: ${letters(f.mask).join(' ') || 'không'}.${f.changed === null ? '' : ` Vừa lật: ${letters(f.changed).join(' ') || 'không thanh nào'}.`}${odd.includes(seen) ? ' Khác hình quen thuộc của chữ số này.' : ''}`;
    // Ứng dụng đã kiểm địa chỉ này nằm trên máy; CAD3D tắt thì trang của nó cũng tắt.
    $('page').href = f.page;
    $('page').hidden = state.parts.cad.status !== 'ready' || !online;
  }

  const over = r && r.status !== 'running' && r.series.length;
  $('result').hidden = !over;
  if (over) result(r);
  const c = challenge;
  const solved = c && r?.status === 'done' && r.kind === 'digit' && r.digits.join('') === c.digits;
  $('question').hidden = !c;
  $('question').textContent = c?.ask ?? '';
  $('answer').hidden = !solved;
  $('answer').textContent = solved ? c.answer(r) : '';
}

function result(r) {
  const row = (name, value, tone = '') => [h('dt', { textContent: name }), h('dd', { textContent: value, className: tone })];
  const same = r.project?.after && r.project.after.contentHash === r.project.before.contentHash && r.project.after.version === r.project.before.version;
  $('result').replaceChildren(
    h('dl', {},
      ...r.series.flatMap((s) => [
        ...row(r.kind === 'light' ? `Chạy lại ${s.onBelow}/${s.offAtOrAbove}` : 'Chạy lại firmware', s.verify ? s.verify.message : 'chưa kiểm', s.verify?.ok ? 'good' : 'bad'),
        ...row('SHA-256 của tín hiệu', s.sha256),
      ]),
      ...(r.project ? row('Dự án CAD3D', `${r.project.id}, phiên bản ${r.project.before.version}. ${same ? 'Không đổi sau khi phát.' : r.project.after ? 'ĐÃ ĐỔI trong lúc phát.' : 'Chưa kiểm lại vì dừng giữa chừng.'}`, r.project.after && !same ? 'bad' : '') : []),
      ...(r.again ? row('So với lần trước', r.again.sameTrace && r.again.sameProject ? 'Giống từng byte, cùng phiên bản dự án.' : 'KHÁC lần trước.', r.again.sameTrace && r.again.sameProject ? 'good' : 'bad') : [])),
    h('div', { className: 'row' },
      h('a', { className: 'button', id: 'report', href: `/runs/${r.id}/bao-cao.html`, target: '_blank', rel: 'noopener', textContent: 'Mở báo cáo' }),
      ...r.series.map((s) => h('a', { className: 'button', data: { trace: s.name }, href: `/runs/${r.id}/${s.file}`, download: s.file, textContent: r.series.length > 1 ? `Tải tín hiệu ${s.onBelow}/${s.offAtOrAbove}` : 'Tải tín hiệu' }))));
}

function draw() {
  if (!state) return;
  const r = run();
  if (r?.id !== followed) { followed = r?.id ?? null; sample = 1; halt(); }
  // Trong lúc chạy thì theo mẫu mới nhất; xong thì phát lại từ đầu một lần.
  const frames = r?.series[0]?.frames.length ?? 0;
  if (r?.status === 'running' && !timer) sample = Math.max(1, frames);
  parts();
  document.querySelector('.stage').dataset.kind = kind;
  stage();
  for (const button of document.querySelectorAll('[data-kind]')) button.ariaPressed = String(button.dataset.kind === kind);
  $('digit-form').hidden = kind !== 'digit';
  $('light-form').hidden = kind !== 'light';
  $('check').hidden = kind !== 'digit';
  const busy = r?.status === 'running';
  $('run').disabled = $('verify').disabled = !ready();
  $('stop').disabled = !busy || !online;
  $('again').disabled = !ready() || busy || !r || r.kind === 'file';
}

// ------------------------------------------------------------------ nghe

$('samples').value = '80 49 51 48 52 20 51 49 52 48 80';
$('challenges').append(...CHALLENGES.map((c) => h('button', { type: 'button', onclick: () => { challenge = c; $('digits').value = c.digits; draw(); } }, c.name, h('b', { textContent: c.digits }))));
for (const button of document.querySelectorAll('[data-kind]')) button.onclick = () => {
  if (kind === button.dataset.kind) return;
  if (run()?.status === 'running') send('/api/stop');
  kind = button.dataset.kind;
  $('wrong').hidden = true;
  draw();
};
const start = () => {
  if (kind === 'digit') return send('/api/run', { kind, digits: $('digits').value.trim() });
  const words = $('samples').value.trim().split(/[\s,;]+/);
  return send('/api/run', { kind, samples: words.map((w) => (/^\d{1,3}$/.test(w) ? Number(w) : null)) });
};
$('run').onclick = start;
for (const form of ['digit-form', 'light-form']) $(form).onsubmit = (e) => { e.preventDefault(); if (!$('run').disabled) start(); };
$('again').onclick = () => { const r = run(); send('/api/run', r.kind === 'light' ? { kind: 'light', samples: r.samples } : { kind: 'digit', digits: r.digits.join('') }); };
$('stop').onclick = () => send('/api/stop');
$('verify').onclick = async () => {
  const [file] = $('file').files;
  if (!file) { $('wrong').textContent = 'Chọn một tệp trước.'; $('wrong').hidden = false; return; }
  const sha = $('sha').value.trim().toLowerCase();
  send('/api/run', { kind: 'file', text: await file.text(), ...(sha && { sha256: sha }) });
};
$('play').onclick = () => (timer ? halt() : play());
$('quit').onclick = async () => { if (await send('/api/quit')) { events.close(); online = false; draw(); $('alert').textContent = 'Ứng dụng đã tắt. Có thể đóng trang này.'; } };

let wasRunning = null;
const events = new EventSource('/api/events');
events.onmessage = ({ data }) => {
  state = JSON.parse(data);
  online = true;
  $('version').textContent = `bản xem thử ${state.about.version}`;
  $('where').textContent = `Dữ liệu ghi ở ${state.about.dataFolder}.`;
  draw();
  const r = run();
  if (r?.status === 'done' && wasRunning === r.id && !matchMedia('(prefers-reduced-motion: reduce)').matches) { sample = 1; play(); }
  wasRunning = r?.status === 'running' ? r.id : null;
};
events.onerror = () => { online = false; draw(); };
