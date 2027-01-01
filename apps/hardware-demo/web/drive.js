// SPDX-License-Identifier: MIT
// Trục và firmware. Một con trỏ thời gian cho mọi thứ: xung, chiều, góc đã lệnh, góc của mô hình, công tắc
// gốc và đầu công tác. Trang chỉ hiện các hàng đã ghi: con trỏ đứng ở đâu thì số là của xung gần nhất TRƯỚC
// đó, không nội suy. Góc đã lệnh và góc của mô hình là hai thứ, và trang không bao giờ lấy cái này thay cái kia.
import { $, h, number, paint, send, short } from './dom.js';
import { cadLink } from './design.js';
import { ticks } from './curve.js';
import { outside } from './pham-vi.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attributes = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v); n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false)); return n; };
const STATE = { PASS: ['good', 'ĐẠT'], FAIL: ['bad', 'KHÔNG ĐẠT'], INCONCLUSIVE: ['notice', 'CHƯA KẾT LUẬN'], BLOCKED: ['notice', 'BỊ CHẶN'] };
const LAYER = {
  drive: 'Firmware chạy trọn chương trình', mechanical: 'Cơ khí: CAD3D chứng minh cơ cấu đi đúng đường ở mọi góc', quantization: 'Lượng tử: bước gần nhất so với góc lý tưởng', stepLoss: 'Mất bước: góc thật của mô hình so với góc đã phát',
  timing: 'Thời gian: góc đã phát so với bước đáng lẽ đã tới', geometry: 'So lại với đường mục tiêu ở đúng các góc có bước', total: 'Tổng mọi sai số theo thời gian, so với lịch lý tưởng: mọi dòng của bảng dưới phải đạt',
};
const CHECK = {
  order: 'Xung nối tiếp, giờ luôn tăng', xyMax: 'XY lệch lịch, lớn nhất', xyRms: 'XY lệch lịch, RMS theo thời gian', zMax: 'Z lệch lịch, kể cả lúc nhấc hạ', zDrawing: 'Z lệch mặt vẽ, lúc vẽ',
  zClear: 'Z thấp nhất, lúc chuyển', xyLifting: 'XY lệch, lúc nhấc hạ', closing: 'Hết mỗi vòng, cách chỗ xuất phát (XYZ)', turns: 'Số vòng liền đã chạy trọn',
  deadline: 'Xung cuối mỗi vòng lệch giờ hẹn, sớm hay muộn', phase: 'Hết mỗi vòng, trục lệch số bước đã phát',
};
const UNIT = { mm: 'mm', turn: 'vòng', us: 'µs', step: 'bước' };
const VERDICT = { onPath: 'Đầu công tác ở đúng chỗ', onTime: 'Chương trình xong đủ và đúng hẹn, trục không mất bước' };
/** Số đứng cạnh ngưỡng: thêm chữ số cho tới khi đọc lên thấy khác nhau, để không có dòng "0,1, tối đa 0,1, KHÔNG ĐẠT". */
const beside = (v, limit) => { for (let n = 4; n < 12; n += 1) { const [a, b] = [v, limit].map((x) => x.toLocaleString('vi-VN', { maximumFractionDigits: n })); if (a !== b || v === limit) return a; } return String(v); };
const checkRow = ([id, c]) => h('tr', { data: { check: id, state: c.status, value: String(c.value) } }, h('td', { textContent: CHECK[id] }),
  h('td', { textContent: c.value === null ? '' : `${beside(c.value, c.limit)} ${UNIT[c.unit]}` }), h('td', { textContent: c.limit === null ? '' : `${c.bound === 'least' ? 'ít nhất' : 'nhiều nhất'} ${number(c.limit)} ${UNIT[c.unit]}` }),
  h('td', { textContent: c.atUs === null ? '' : `${c.side === 'before' ? 'ngay trước ' : ''}${ms(c.atUs)}, góc ${deg(c.angleDeg)}` }),
  h('td', {}, h('b', { className: STATE[c.status][0], textContent: STATE[c.status][1] }), c.status !== 'PASS' && c.why ? `: ${c.why}` : c.status === 'PASS' && c.value === null && c.why ? `: ${c.why}` : ''));
const OUT = { homed: 'đã về gốc', done: 'xong', stopped: 'đã dừng', refused: 'bộ điều khiển từ chối', failed: 'hỏng', restarted: 'đã khởi động lại' };
const WHY = { home_not_found: 'đi hết 1¼ vòng không thấy gốc', home_stuck: 'công tắc gốc luôn báo có', home_not_where_expected: 'gốc không nằm ở chỗ bộ đếm chờ', bad_command: 'lệnh không hợp lệ', not_homed: 'chưa về gốc', too_fast: 'quá tốc độ', not_powered: 'động cơ chưa có điện' };
const FAULT = { none: ['Không có', null], one: ['Mất 1 bước', { kind: 'lost_steps', count: 1 }], many: ['Mất nhiều bước', { kind: 'lost_steps', count: 20 }], open: ['Công tắc gốc không bao giờ đóng', { kind: 'home_stuck', level: 0, afterPulse: -1 }], shut: ['Công tắc gốc kẹt đóng', { kind: 'home_stuck', level: 1, afterPulse: -1 }] };
const DO = { home: 'Về gốc', turn: 'Quay', move: 'Đi', wait: 'Đứng yên', power: 'Điện động cơ', restart: 'Khởi động lại' };
const ms = (us) => `${number(us / 1000)} ms`;
const MECH = { freedom: 'một tư thế cho mọi góc', nominal: 'đi đúng đường', contact: 'con lăn và chỗ tựa luôn chạm', clearance: 'không va chạm' };
const deg = (v) => (v === null ? 'chưa biết' : `${number(v)}°`);

let state;
let card = null;
let shown = null; // lần chạy đang hiện, luôn của đúng nội dung đang mở
let busy = false;
let cursor = 0;
let marks = [];

const read = (id, else_) => { const v = $(id)?.value; return v === undefined || v === '' ? else_ : Number(v); };
const field = (id, label, value, more = {}) => h('label', {}, label, h('input', { id, type: 'number', step: 'any', value, ...more }));
const choose = (id, label, all, on) => h('label', {}, label, h('select', { id }, ...all.map(([value, text]) => h('option', { value, textContent: text, selected: String(value) === String(on) }))));

function form() {
  const { probes } = card.motion;
  const live = state.parts.lab.status === 'ready';
  paint($('dr-input'), [card.id, card.contentHash, probes, busy, live], () => {
    const kept = { spt: read('dr-spt', card.wanted?.ok ? 3200 : 800), rate: read('dr-rate', 360), start: read('dr-start', -90), turns: read('dr-turns', card.wanted?.ok ? 3 : 1), way: read('dr-way', 1), fault: $('dr-fault')?.value ?? 'none', after: read('dr-after', 50), probe: $('dr-probe')?.value };
    return [h('h2', { textContent: 'Trục mô phỏng' }),
      h('div', { className: 'figures' },
        field('dr-spt', 'Bước mỗi vòng', kept.spt, { min: 200, max: 6400, step: 8 }), field('dr-rate', 'Tốc độ, độ mỗi giây', kept.rate), field('dr-turns', 'Số vòng', kept.turns, { min: 1, max: 5, step: 1 }),
        choose('dr-way', 'Chiều', [[1, 'Thuận'], [-1, 'Nghịch']], kept.way), field('dr-start', 'Góc thật lúc bật nguồn, độ', kept.start), choose('dr-probe', 'Đầu công tác', probes.map((p) => [p.id, p.name]), kept.probe)),
      h('div', { className: 'figures' }, choose('dr-fault', 'Lỗi giả, bộ điều khiển không biết', Object.entries(FAULT).map(([k, [t]]) => [k, t]), kept.fault), field('dr-after', 'Mất bước sau xung thứ, kể từ gốc', kept.after, { min: 0, step: 1 })),
      h('div', { className: 'row' }, h('button', { type: 'button', id: 'dr-run', className: 'primary', disabled: busy || !live, textContent: busy ? 'Đang chạy firmware và hỏi CAD3D' : 'Chạy', onclick: run }),
        shown && h('a', { id: 'dr-csv', className: 'button', href: `/truc/${shown.run}.csv`, textContent: 'Tải bảng từng xung' })),
      !live && h('p', { className: 'bad', textContent: 'Mạch Lab chưa sẵn sàng.' }),
      h('p', { className: 'hint', textContent: 'Trục luôn về gốc trước rồi mới quay. Một lần chạy thường mất từ vài giây tới nửa phút, và cả chương trình không quá 8 giây mô phỏng.' }),
      h('p', { id: 'dr-homing', className: 'notice', textContent: `Trước khi coi đây là của máy thật: ${state.workshop.homing}.` })];
  });
}

async function run() {
  if (busy) return;
  const key = card.contentHash;
  const [, fault] = FAULT[$('dr-fault').value];
  const body = { project: card.id, contentHash: key, probe: $('dr-probe').value, stepsPerTurn: read('dr-spt'), speedDegPerS: read('dr-rate'), startDeg: read('dr-start'), turns: read('dr-turns'), direction: read('dr-way'), fault: fault && (fault.kind === 'lost_steps' ? { ...fault, afterPulse: read('dr-after', 0) } : fault) };
  busy = true; shown = null; draw();
  const said = await send('/api/axis', body);
  busy = false;
  // Mô hình đổi trong lúc chờ thì kết quả này là của thứ khác: bỏ.
  if (said && card?.contentHash === key) { shown = said.axis; const w = worst(); cursor = w ? when(w) : shown.rows.at(-1)?.[0] ?? 0; }
  if (card) draw();
}

/** Chỗ lệch lớn nhất: ưu tiên tầng hỏng, rồi tới tầng có số lớn nhất. Không có số nào thì null. */
function worst() {
  const all = Object.entries(shown.report.layers).filter(([, l]) => Number.isFinite(l.worst?.tUs)).map(([id, l]) => ({ ...l, worst: { ...l.worst, layer: id } }));
  const bad = all.filter((l) => l.state === 'FAIL');
  return (bad.length ? bad : all).map((l) => l.worst).sort((a, b) => b.mm - a.mm)[0] ?? null;
}

/** Trễ thì lệch nhất ngay trước sườn: đứng đúng ở sườn thì trục đã bước xong và không còn thấy gì. */
const when = (w) => (w.before ? Math.max(0, w.tUs - 1) : w.tUs);
/** Góc của lịch lý tưởng lúc `us`: đi đều trong lượt quay, ngoài lượt thì không có lịch nào. */
function idealAt(us) { const m = shown.report.ideal.find((x) => us >= x.fromUs && us <= x.toUs); return m ? m.fromDeg + ((us - m.fromUs) / (m.toUs - m.fromUs)) * (m.toDeg - m.fromDeg) : null; }

function layers() {
  paint($('dr-layers'), [shown?.run, busy], () => {
    if (!shown) return [h('h2', { textContent: 'Kết quả' }), h('p', { textContent: busy ? 'Đang chạy.' : 'Chưa chạy lần nào với mô hình này.' })];
    const { report: r, results, audit, final, refused } = shown;
    const c = audit.controller;
    return [h('h2', { textContent: 'Kết quả' }),
      h('p', { id: 'dr-overall', data: { state: r.overall }, className: STATE[r.overall][0], textContent: `Cả chuỗi mô phỏng: ${STATE[r.overall][1]}` }),
      r.layers.total.verdicts && h('ul', { id: 'dr-verdicts', className: 'log' }, ...Object.entries(r.layers.total.verdicts).map(([id, v]) => h('li', { data: { verdict: id, state: v } }, `${VERDICT[id]}: `, h('b', { className: STATE[v][0], textContent: STATE[v][1] })))),
      card.wanted?.ok && h('p', { id: 'dr-outside', data: { told: String(Boolean(shown.scope)) }, className: 'notice', textContent: `${(shown.scope?.says ?? ['Cả máy chưa được chấm, và CAD3D không cho biết phần nào nằm ngoài lời này']).join('. ')}.` }),
      h('div', { className: 'wide' }, h('table', { id: 'dr-layer-list' }, h('tbody', {}, ...Object.entries(r.layers).map(([id, l]) => h('tr', { data: { layer: id, state: l.state } }, h('td', { textContent: LAYER[id] }), h('td', {}, h('b', { className: STATE[l.state][0], textContent: STATE[l.state][1] }), l.why.length > 0 && `: ${l.why.join('; ')}`, l.worst && h('div', { className: 'hint', textContent: `${l.worst.bound ? 'Nhiều nhất, cận cho mọi góc' : l.of === 'zClear' ? 'Z thấp nhất' : 'Lệch nhiều nhất'} ${number(l.worst.mm)} mm${l.limitMm === null ? '' : `, ngưỡng ${number(l.limitMm)} mm`}${Number.isFinite(l.worst.tUs) ? `, ${l.worst.before ? 'ngay trước' : 'ở'} ${ms(l.worst.tUs)}` : ''}${Number.isFinite(l.worst.commandDeg) ? `, góc ${deg(l.worst.commandDeg)}` : ''}${Number.isFinite(l.rmsMm) ? `; RMS ${number(l.rmsMm)} mm` : ''}` }))))))),
      r.layers.total.checks && shown.goal && h('div', { className: 'wide' }, h('table', { id: 'dr-checks' }, h('caption', { textContent: 'Theo thời gian, từng điều kiện' }), h('thead', {}, h('tr', {}, ...['Điều kiện', 'Đo được', 'Ngưỡng', 'Chỗ xấu nhất', 'Kết quả'].map((t) => h('th', { scope: 'col', textContent: t })))), h('tbody', {}, ...Object.entries(r.layers.total.checks).map(checkRow)))),
      shown.proof && h('p', { id: 'dr-proof', className: 'hint', data: { state: shown.proof.status }, textContent: `Bằng chứng cơ khí gồm: ${Object.entries(shown.proof.layers).map(([k, v]) => `${MECH[k]} ${STATE[v][1].toLowerCase()}`).join(', ')}${shown.proof.unproved.degrees ? `; còn ${number(shown.proof.unproved.degrees)}° chưa chứng minh` : ''}.` }),
      h('ul', { id: 'dr-results', className: 'log' }, refused && h('li', { className: 'bad', textContent: `Firmware từ chối cấu hình: ${WHY[refused.reason] ?? refused.reason}. Không xung nào được phát.` }),
        ...results.map((x) => h('li', { data: { outcome: x.outcome }, className: ['failed', 'refused'].includes(x.outcome) ? 'bad' : '', textContent: `${DO[x.op.do]}${x.op.degrees ? ` ${number(x.op.degrees)}°` : ''}: ${OUT[x.outcome]}${x.reason ? `, ${WHY[x.reason] ?? x.reason}` : ''}, lúc ${ms(x.toUs)}` }))),
      h('p', { id: 'dr-home', data: { homed: String(final.homed) }, textContent: final.homed ? `Bộ điều khiển còn giữ gốc, tự đếm được ${final.position} bước.` : 'Bộ điều khiển KHÔNG biết trục đang ở đâu: chưa về gốc hoặc đã mất gốc.' }),
      audit.lostSteps > 0 && h('p', { id: 'dr-lost', data: { lost: String(audit.lostSteps), noticed: String(c.noticed) }, className: 'bad', textContent: `Mô hình mất ${audit.lostSteps} bước, từ ${ms(audit.firstLostUs)}. ${c.noticed ? `Bộ điều khiển chỉ biết lúc ${ms(c.atUs)}${c.delayUs === null ? '' : `, trễ ${ms(c.delayUs)}`}.` : 'Bộ điều khiển KHÔNG nhận ra: lệnh vẫn y như lần không lỗi, và công tắc gốc chỉ nói được khi trục đi qua gốc.'}` }),
      r.wider.length > 0 && h('p', { id: 'dr-wider', className: 'bad', textContent: `Đường mục tiêu này khai ngưỡng rộng hơn mức thường: ${r.wider.join(', ')}. Lần chạy vẫn được chấm theo mức thường.` }),
      shown.trace && h('p', { id: 'dr-files', className: 'row' }, h('a', { className: 'button', href: `/truc/${shown.run}.trace`, textContent: 'Tải drive trace' }), h('a', { className: 'button', href: `/truc/${shown.run}.config`, textContent: 'Tải cấu hình của trace' }), shown.integration && h('a', { id: 'dr-sheet', className: 'button', href: `/truc/${shown.run}.integration`, textContent: 'Tải báo cáo tích hợp' })),
      shown.withoutIntegration.length > 0 && h('p', { id: 'dr-no-sheet', className: 'hint', textContent: `Chưa lập được báo cáo tích hợp: ${shown.withoutIntegration.join('; ')}.` }),
      h('p', { className: 'hint' }, 'Mã của chuỗi lệnh ', h('code', { id: 'dr-command', textContent: short(shown.commandSha256), title: shown.commandSha256 }), ', mã của cả lần chạy ', h('code', { textContent: short(shown.run), title: shown.run }))];
  });
}

/** Hàng của xung gần nhất trước hoặc đúng lúc `us`; -1 là chưa có xung nào. */
function rowAt(us) { const { rows } = shown; let [a, b] = [0, rows.length]; while (a < b) { const m = (a + b) >> 1; if (rows[m][0] <= us) a = m + 1; else b = m; } return a - 1; }
const levelAt = (pin, us) => shown.events.findLast(([t, p]) => p === pin && t <= us)?.[2] ?? 0;
const spanUs = () => Math.max(1, shown.rows.at(-1)?.[0] ?? 0, ...shown.results.map((r) => r.toUs));

function time() {
  $('dr-time').hidden = !shown?.rows.length;
  paint($('dr-time'), [shown?.run], () => {
    marks = [];
    if (!shown?.rows.length) return [];
    const end = spanUs();
    const to = (us) => { cursor = Math.min(end, Math.max(0, us)); place(); };
    const slide = h('input', { type: 'range', id: 'dr-cursor', min: 0, max: end, step: 1, value: cursor, ariaLabel: 'Thời điểm, micro giây', oninput: () => to(Number(slide.value)) });
    const pulse = (d) => () => { const i = rowAt(cursor); const r = shown.rows[d > 0 ? i + 1 : shown.rows[i]?.[0] === cursor ? i - 1 : i]; if (r) to(r[0]); };
    const w = worst();
    const figures = [offsets(to, end), tool(), logic()];
    marks.push(() => { slide.value = cursor; });
    return [h('h2', { textContent: 'Theo thời gian' }), slide,
      h('div', { className: 'row' }, h('button', { type: 'button', id: 'dr-back', textContent: 'Xung trước', onclick: pulse(-1) }), h('button', { type: 'button', id: 'dr-next', textContent: 'Xung sau', onclick: pulse(1) }), h('button', { type: 'button', id: 'dr-worst', disabled: !w, textContent: w ? `Tới chỗ lệch nhất, ${number(w.mm)} mm` : 'Không có số nào để so', onclick: () => to(when(w)) })),
      h('div', { id: 'dr-now' }), h('div', { className: 'curves' }, ...figures)];
  });
  if (shown?.rows.length) place();
}

function place() {
  for (const mark of marks) mark();
  const i = rowAt(cursor);
  const r = shown.rows[i];
  const [cmd, own] = [shown.tip.command[i], shown.tip.model[i]];
  const at = (p) => (p ? p.map((v) => number(v)).join('; ') : 'không có tư thế');
  const gap = cmd && own ? Math.hypot(cmd[0] - own[0], cmd[1] - own[1], cmd[2] - own[2]) : null;
  const due = idealAt(cursor);
  const w = worst();
  const facts = [
    ['Lúc', `${number(cursor / 1000)} ms`, 'time', cursor], ['Xung gần nhất', r ? `thứ ${i + 1}, lúc ${ms(r[0])}` : 'chưa có', 'pulse', i], ['Chân DIR và EN', `DIR ${levelAt('DIR', cursor)}, EN ${levelAt('EN', cursor)}${levelAt('EN', cursor) ? ' (không có điện)' : ' (có điện)'}`, 'pins', ''],
    ['Góc của lịch lý tưởng', due === null ? 'không có lịch lúc này' : deg(due), 'ideal', due ?? ''], ['Góc đã lệnh, từ gốc', r ? `${deg(r[2])}${r[2] === null ? ', vì chưa về gốc' : `, trong vòng ${deg(r[3])}`}` : 'chưa biết', 'command', r?.[2] ?? ''], ['Góc thật của mô hình', r ? `${deg(r[4])}, trong vòng ${deg(r[5])}` : `${deg(shown.config.startDeg)} lúc bật nguồn`, 'model', r?.[4] ?? ''],
    ['Công tắc gốc giả lập', levelAt('HOME', cursor) ? 'đóng' : 'mở', 'home', levelAt('HOME', cursor)], ['Đầu công tác theo lệnh, mm', at(cmd), 'tip-command', cmd ? JSON.stringify(cmd) : ''], ['Đầu công tác của mô hình, mm', at(own), 'tip-model', own ? JSON.stringify(own) : ''], ['Lệnh và mô hình cách nhau', gap === null ? 'không có số' : `${number(gap)} mm`, 'gap', gap ?? ''],
    ...(w && cursor === when(w) ? [['Vì sao đứng ở đây', `${LAYER[w.layer]}: ${number(w.mm)} mm`, 'worst', w.mm]] : []),
  ];
  $('dr-now').replaceChildren(h('dl', { className: 'facts' }, ...facts.flatMap(([k, v, id, exact]) => [h('dt', { textContent: k }), h('dd', { data: { now: id, exact: String(exact) }, textContent: v })])));
}

const [W, H, L, R, T, B] = [560, 240, 62, 16, 12, 30];
const figure = (id, title, legend, svg, note) => h('figure', { className: 'curve', id }, h('figcaption', { textContent: title }), legend.length > 0 && h('ul', { className: 'cv-legend' }, ...legend.map(([c, t]) => h('li', { className: c, textContent: t }))), h('div', { className: 'cv-plot' }, svg), note && h('p', { className: 'hint', textContent: note }));

/** Mô hình trừ lệnh, theo thời gian; dải mờ là lúc công tắc gốc đóng. */
function offsets(to, end) {
  const rows = shown.rows.filter((r) => r[2] !== null);
  const wrap = (v) => { const m = ((v % 360) + 360) % 360; return m > 180 ? m - 360 : m; };
  const values = rows.map((r) => wrap(r[4] - r[2]));
  const step = 360 / shown.config.stepsPerTurn;
  let [low, high] = [Math.min(0, ...values) - step, Math.max(0, ...values) + step];
  const x = (us) => L + (us / end) * (W - L - R);
  const y = (v) => T + ((high - v) / (high - low)) * (H - T - B);
  const homes = shown.events.filter(([, p]) => p === 'HOME');
  const bands = homes.flatMap(([t, , v], i) => (v ? [s('rect', { class: 'dr-home', x: x(t), width: Math.max(1, x(homes[i + 1]?.[0] ?? end) - x(t)), y: T, height: H - T - B })] : []));
  // Bậc thang: góc giữ nguyên tới xung sau. Chỉ ghi chỗ đổi, và ngắt ở chỗ bộ điều khiển không biết gốc.
  let d = '';
  let known = false;
  let was = null;
  for (const r of shown.rows) {
    if (r[2] === null) { if (known) d += `H${x(r[0]).toFixed(1)}`; known = false; was = null; continue; }
    const v = wrap(r[4] - r[2]);
    if (!known) d += `M${x(r[0]).toFixed(1)},${y(v).toFixed(1)}`; else if (v !== was) d += `H${x(r[0]).toFixed(1)}V${y(v).toFixed(1)}`;
    known = true; was = v;
  }
  if (known) d += `H${x(end).toFixed(1)}`;
  const now = s('line', { class: 'dr-now', y1: T, y2: H - B });
  marks.push(() => { now.setAttribute('x1', x(cursor)); now.setAttribute('x2', x(cursor)); });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Góc của mô hình trừ góc đã lệnh theo thời gian' }, bands,
    ticks(low, high).map((v) => s('g', { class: 'cv-grid' }, s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, `${number(v)}°`))),
    ticks(0, end / 1000).map((v) => s('text', { x: x(v * 1000), y: H - 10, 'text-anchor': 'middle' }, `${number(v)} ms`)), d && s('path', { class: 'cv-line cv-0', d }), now);
  svg.addEventListener('click', (e) => { const box = svg.getBoundingClientRect(); to(Math.round((((e.clientX - box.left) / box.width) * W - L) / (W - L - R) * end)); });
  return figure('dr-offsets', 'Góc của mô hình trừ góc đã lệnh', [], svg, 'Dải mờ là lúc công tắc gốc đóng. Trước khi về gốc không có đường nào, vì bộ điều khiển chưa biết góc.');
}

/** Đầu công tác nhìn dọc trục Z, hai trục cùng tỉ lệ. */
function tool() {
  const [cmd, own] = [shown.tip.command, shown.tip.model];
  const goal = shown.goal ?? [];
  const known = [...cmd, ...own, ...goal.flatMap((g) => [g.from, g.to])].filter(Boolean);
  if (!known.length) return h('p', { className: 'bad', textContent: 'CAD3D không có tư thế nào ở các góc đã đi qua.' });
  const box = [0, 1].map((i) => [Math.min(...known.map((p) => p[i])), Math.max(...known.map((p) => p[i]))]);
  const mid = box.map(([a, b]) => (a + b) / 2);
  const k = Math.min((W - L - R) / Math.max(1e-3, box[0][1] - box[0][0]), (H + 60 - T - B) / Math.max(1e-3, box[1][1] - box[1][0])) * 0.9;
  const [cx, cy] = [(L + W - R) / 2, (T + H + 60 - B) / 2];
  const x = (p) => cx + (p[0] - mid[0]) * k;
  const y = (p) => cy - (p[1] - mid[1]) * k;
  const line = (points, cls) => { let [d, on] = ['', false]; for (const p of points) { if (!p) { on = false; continue; } d += `${on ? 'L' : 'M'}${x(p).toFixed(2)},${y(p).toFixed(2)}`; on = true; } return s('path', { class: cls, d }); };
  // Có đường mục tiêu thì biết bút cao bao nhiêu là đang nhấc; phần nhấc vẽ mảnh và đứt để không trông như một nét.
  const heights = goal.flatMap((g) => [g.from[2], g.to[2]]);
  const up = goal.length ? (Math.min(...heights) + Math.max(...heights)) / 2 : Infinity;
  const both = (points, cls) => [line(points.map((p) => (p && p[2] <= up ? p : null)), cls), ...(goal.length ? [line(points.map((p) => (p && p[2] > up ? p : null)), `${cls} dr-lift`)] : [])];
  const dots = ['cv-0', 'cv-1'].map((c) => s('circle', { class: `dr-dot ${c}`, r: c === 'cv-0' ? 8 : 5 }));
  marks.push(() => { const i = rowAt(cursor); [cmd[i], own[i]].forEach((p, n) => { dots[n].setAttribute('visibility', p ? 'visible' : 'hidden'); if (p) { dots[n].setAttribute('cx', x(p)); dots[n].setAttribute('cy', y(p)); } }); });
  const unit = ticks(0, (W - L - R) / k / 4).at(-1) || 1;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H + 60}`, role: 'img', 'aria-label': 'Đường đầu công tác nhìn từ +Z' }, ...goal.map((g) => s('path', { class: g.kind === 'draw' ? 'dr-goal' : 'dr-goal dr-up', d: `M${x(g.from)},${y(g.from)}L${x(g.to)},${y(g.to)}` })), ...both(cmd, 'cv-line cv-0 dr-wide'), ...both(own, 'cv-line cv-1'), dots,
    s('line', { class: 'dr-scale', x1: L, x2: L + unit * k, y1: H + 46, y2: H + 46 }), s('text', { x: L, y: H + 40 }, `${number(unit)} mm`));
  return figure('dr-tool', 'Đầu công tác, nhìn từ +Z', [...(goal.length ? [['dr-want', 'mục tiêu, nét đứt là lúc nhấc']] : []), ['cv-0', 'ở góc đã lệnh'], ['cv-1', 'ở góc thật của mô hình']], svg, 'Mỗi điểm là một góc CAD3D đã giải. Đoạn nối giữa hai điểm chỉ để dễ nhìn.');
}

/** Bốn chân quanh con trỏ. */
function logic() {
  const pins = ['STEP', 'DIR', 'EN', 'HOME'];
  const svg = s('svg', { viewBox: `0 0 ${W} ${H - 20}`, role: 'img', 'aria-label': 'Mức của bốn chân quanh con trỏ' });
  const gapUs = 360e6 / shown.config.stepsPerTurn / shown.config.actualDegPerS;
  const half = 4 * gapUs;
  marks.push(() => {
    const [a, b] = [cursor - half, cursor + half];
    const x = (us) => L + ((us - a) / (b - a)) * (W - L - R);
    svg.replaceChildren(...pins.flatMap((pin, n) => {
      const [hi, lo] = [T + n * 48 + 6, T + n * 48 + 34];
      if (pin === 'STEP') {
        const near = shown.rows.slice(Math.max(0, rowAt(a)), rowAt(b) + 1).filter((r) => r[0] >= a);
        return [s('text', { x: 8, y: lo }, pin), s('path', { class: 'cv-line cv-0', d: `M${L},${lo}H${W - R}` }), ...near.map((r) => s('line', { class: r[7] ? 'dr-pulse dr-gone' : 'dr-pulse', x1: x(r[0]), x2: x(r[0]), y1: hi, y2: lo }))];
      }
      const at = (v) => (v ? hi : lo);
      let d = `M${L},${at(levelAt(pin, a))}`;
      for (const [t, p, v] of shown.events) if (p === pin && t > a && t <= b) d += `H${x(t).toFixed(1)}V${at(v)}`;
      return [s('text', { x: 8, y: lo }, pin === 'HOME' ? 'GỐC' : pin), s('path', { class: 'cv-line cv-0', d: `${d}H${W - R}` })];
    }), s('line', { class: 'dr-now', x1: x(cursor), x2: x(cursor), y1: T, y2: H - 40 }), s('text', { x: L, y: H - 26 }, `${number(a / 1000)} ms`), s('text', { x: W - R, y: H - 26, 'text-anchor': 'end' }, `${number(b / 1000)} ms`));
  });
  return figure('dr-logic', 'Bốn chân quanh con trỏ', [], svg, 'Mỗi vạch STEP là một sườn lên, tức một bước. Vạch đỏ đứt là bước mà mô hình đã đánh mất.');
}

const ASSUME = [
  'Trục, tải và công tắc gốc là mô hình số. Không có động cơ, driver, quán tính, độ rơ hay phép đo thật nào.',
  'Tốc độ đều ngay từ bước đầu, không có tăng giảm tốc. Động cơ thật có thể mất bước ở chỗ mô hình không mất.',
  'Giữa hai xung mô hình đứng yên đúng ở bước đó. Vi bước của động cơ thật không chính xác như vậy.',
  'Công tắc gốc chỉ nói được khi trục đi qua gốc. Mất bước giữa vòng thì bộ điều khiển không biết cho tới lúc đó, và lệch dưới ngưỡng thì không bao giờ báo.',
  'Đầu công tác do CAD3D giải trên khớp lý tưởng, theo hình danh nghĩa.',
  'Hai chi tiết khai là gắn cứng được coi là không trượt trên nhau. Lỗ tròn khít trên trục tròn chỉ giữ đúng chỗ; chưa có then, chốt hay lực kẹp nào được kiểm.',
];

function assume() {
  paint($('dr-assume'), [1, shown?.proof?.assumptions], () => [h('h2', { textContent: 'Những điều đã giả định' }), h('ul', {}, ...ASSUME.map((t) => h('li', { textContent: t })), ...(shown?.proof?.assumptions ?? []).map((t) => h('li', { textContent: `CAD3D: ${t}` })))]);
}

function draw() { form(); layers(); time(); assume(); }
export function show(now, view, id) {
  state = now;
  const p = view === 'drive' ? now.workshop.projects.find((x) => x.id === id && x.motion?.ready) : null;
  for (const part of ['dr-body', 'dr-assume', 'dr-want']) $(part).hidden = !p;
  if (!p) {
    card = null; $('dr-time').hidden = true;
    if (view === 'drive') paint($('dr-head'), [id, now.workshop.readAt === null], () => h('section', { className: 'card' }, h('h2', { textContent: 'Trục và firmware' }), h('p', { id: 'dr-none', textContent: now.workshop.readAt ? 'Mô hình này không có trục dẫn, nên không có gì để trục mô phỏng quay.' : 'Đang đọc kho.' })));
    return;
  }
  if (card?.id !== p.id || card.contentHash !== p.contentHash) shown = null; // số của nội dung cũ không ở lại dưới nội dung mới
  card = p;
  paint($('dr-head'), [p.name, p.id, p.contentHash, p.page], () => h('section', { className: 'card' }, h('div', { className: 'row' }, h('h2', { textContent: p.name }), cadLink(p), h('a', { href: `#/chuyen-dong/${p.id}`, textContent: 'Chuyển động và va chạm' })),
    h('p', { textContent: 'Firmware ATmega328P thật chạy trong engine LabWired và phát STEP/DIR. Một mô hình trục riêng đi theo từng xung; CAD3D trả lời đầu công tác ở đâu tại từng góc.' })));
  paint($('dr-want'), [p.wanted, now.workshop.way], () => {
    const w = p.wanted;
    if (!w) return [h('p', { className: 'hint', textContent: 'Mô hình này không có đường mục tiêu. Vẫn chạy được trục và xem đầu công tác lệch bao nhiêu, nhưng không có gì để nói nó đi đúng đường.' })];
    if (!w.ok) return [h('p', { className: 'bad', textContent: w.why })];
    return [h('p', { textContent: `Đường mục tiêu có ${w.segments.length} đoạn, cho đầu công tác ${w.tool} trong trục tọa độ của ${w.frame}.` }), outside(w, 'dr-outside-before'), !now.workshop.way?.ok && h('p', { className: 'bad', textContent: `Bản CAD3D đi kèm chưa chứng minh được đường${now.workshop.way?.say?.length ? `, thiếu ${now.workshop.way.say.join(', ')}` : ''}. Tầng cơ khí sẽ ghi là bị chặn.` })];
  });
  draw();
}
