// SPDX-License-Identifier: MIT
// Chuyển động. Trang chỉ chọn góc và hiện câu trả lời của CAD3D: không giải khớp, không nội suy tư thế,
// không có đồng hồ nào chạy trước kết quả. Tua không ghi gì vào dự án.
import { $, h, number, paint, request, seen, send, short } from './dom.js';
import { Poses, Walk } from './ask-pose.js';
import { AXES, curve, moving } from './curve.js';
import { cadLink } from './design.js';
import { WAY, wayVerdict } from './way.js';

let state;
let card = null;
let path = null; // hành trình đang hiện, luôn mang mã mô hình của nó
let sweep = null; // phép quét đang chạy hoặc đã xong của đúng mô hình đang mở
let packed = null; // hồ sơ hành trình vừa xuất
let busy = '';
let curves = [];
let walk = null;
const KIND = { fixed: 'cố định', revolute: 'quay', prismatic: 'trượt thẳng', pin_in_slot: 'chốt trong rãnh', cam_roller: 'con lăn tựa cam', point_on_plane: 'tựa mặt phẳng', unknown: 'loại lạ' };
const PAIR = { overlap: ['bad', 'LẤN vào nhau'], touching: ['bad', 'chạm nhau, chưa khai là chỗ tiếp xúc'], declared: ['good', 'chỉ chạm trong vùng tiếp xúc đã khai'], apart: ['good', 'tách rời'], inconclusive: ['bad', 'chưa kết luận'], unknown: ['bad', 'chưa rõ'] };
const COVER = { continuous: ['good', 'Đã chứng minh sạch cả đoạn'], partial: ['bad', 'Mới chứng minh được một phần đoạn'], sampled: ['bad', 'Chỉ thử từng góc, chưa nói được về khoảng giữa'], inconclusive: ['bad', 'Chưa kết luận được cho cả đoạn'], none: ['', 'Chưa kiểm đoạn nào'], unknown: ['bad', 'CAD3D không cho biết'] };
const SOURCE = { request: 'góc được hỏi từ trang này', test: 'góc thử do trang này đặt', firmware: 'lịch lệnh của firmware mô phỏng', measured: 'phép đo thật', unknown: 'CAD3D không cho biết' };
const mm = (v) => (v === null || v === undefined ? 'không có' : number(Math.abs(v) < 5e-4 ? 0 : v));
const nameOf = (all, id) => all.find((x) => x.id === id)?.name ?? id;
const deg = (v) => (v === null ? '?' : `${number(v)}°`);
const grid = (id, heads, rows, numeric = []) => h('div', { className: 'wide' }, h('table', { id }, h('thead', {}, h('tr', {}, ...heads.map((t, i) => h('th', { className: numeric.includes(i) ? 'num' : '', textContent: t })))), h('tbody', {}, ...rows)));

const poses = new Poses(
  async ({ project, contentHash }, angle) => (await request('/api/pose', { project, contentHash, angle })).pose,
  () => { if (card) pose(); },
);
const live = () => document.body.dataset.stale !== 'true';

/** Góc trên thanh kéo là góc đang được yêu cầu; số ở dưới luôn ghi rõ nó là của góc nào. */
function go(angle) {
  const { min, max } = card.motion.driver;
  walk?.stop();
  poses.ask(Math.min(max, Math.max(min, angle)));
}

function controls() {
  const { driver } = card.motion;
  paint($('mo-input'), [card.id, card.contentHash, driver, state.workshop.motion], () => {
    walk?.stop();
    walk = new Walk(poses, driver);
    const slide = h('input', { type: 'range', id: 'mo-slider', min: driver.min, max: driver.max, step: 0.01, value: driver.home, ariaLabel: `Góc của ${driver.name}, độ`, oninput: () => go(Number(slide.value)) });
    const typed = h('input', { type: 'number', id: 'mo-angle', min: driver.min, max: driver.max, step: 'any', value: driver.home, ariaLabel: 'Góc, độ', onchange: () => { if (typed.value !== '') go(Number(typed.value)); } });
    const speed = h('select', { id: 'mo-speed', ariaLabel: 'Tốc độ', onchange: () => walk.setSpeed(Number(speed.value), performance.now()) }, ...[10, 30, 90].map((v) => h('option', { value: v, selected: v === 30, textContent: `${v}° mỗi giây` })));
    const play = h('button', { type: 'button', id: 'mo-play', textContent: 'Chạy', onclick: () => { if (walk.going) walk.stop(); else { walk.setSpeed(Number(speed.value), performance.now()); walk.start(performance.now()); step(); } pose(); } });
    const by = (d) => h('button', { type: 'button', textContent: d > 0 ? `+${d}°` : `−${-d}°`, onclick: () => go((poses.wanted ?? driver.home) + d) });
    return [h('h2', { textContent: `Góc vào: ${driver.name}` }), slide, h('div', { className: 'row' }, play, by(-1), typed, by(1), speed),
      h('p', { className: 'hint', textContent: `Từ ${deg(driver.min)} tới ${deg(driver.max)}, dương ngược chiều kim đồng hồ khi nhìn từ đầu mũi tên của trục. Tua không đổi thiết kế, mốc hay việc duyệt.` })];
  });
}
function step() {
  if (!walk?.going || !card) return;
  walk.tick(performance.now());
  if (walk.going) requestAnimationFrame(step); else pose();
}

const say = (v, yes, no) => (v === true ? ['good', yes] : v === false ? ['', no] : ['bad', 'CAD3D không cho biết']);

function pose() {
  const p = poses.shown;
  const [slide, typed, play] = ['mo-slider', 'mo-angle', 'mo-play'].map($);
  if (slide && poses.wanted !== null && document.activeElement !== typed) typed.value = poses.wanted;
  if (slide && poses.wanted !== null) slide.value = poses.wanted;
  if (play) play.textContent = walk?.going ? 'Dừng' : 'Chạy';
  const status = $('mo-status');
  status.dataset.fresh = String(poses.fresh);
  status.dataset.angle = p ? String(p.angle) : '';
  status.dataset.pose = p?.poseHash ?? '';
  status.className = poses.trouble || !poses.live || (poses.fresh && !p.solved) ? 'bad' : poses.fresh ? 'say' : 'notice';
  status.textContent = !poses.live ? `Mất kết nối. ${p ? `Số dưới là lần trả lời cũ, ở ${deg(p.angle)}.` : 'Chưa có số nào.'}`
    : poses.trouble ? `Không có kết quả ở ${deg(poses.wanted)}: ${poses.trouble}${p ? ` Số dưới vẫn là của ${deg(p.angle)}.` : ''}`
      : poses.fresh ? (p.solved ? `Tư thế ở ${deg(p.angle)}, do CAD3D giải.${p.poseHash ? ` Mã tư thế ${short(p.poseHash)}.` : ''}` : `CAD3D không có tư thế ở ${deg(p.angle)}: ${p.trouble}.`) : poses.wanted === null ? 'Chọn một góc.' : `Đang hỏi ${deg(poses.wanted)}.${p ? ` Số dưới vẫn là của ${deg(p.angle)}.` : ''}`;
  $('mo-pose').dataset.fresh = String(poses.fresh);
  paint($('mo-pose'), [p, poses.fresh], () => (p ? [
    h('h2', { textContent: `Đầu đo ở ${deg(p.angle)}` }),
    grid('mo-probes', ['Đầu đo', 'X, mm', 'Y, mm', 'Z, mm'], p.probes.map((x) => h('tr', { data: { probe: x.id } }, h('td', { textContent: nameOf(card.motion.probes, x.id) }), ...[0, 1, 2].map((i) => h('td', { className: 'num', data: { exact: x.at ? String(x.at[i]) : '' }, textContent: mm(x.at?.[i]) })))), [1, 2, 3]),
    h('p', { className: 'hint', textContent: `Tọa độ tuyệt đối trong hệ của cụm. Sai số còn lại của bộ giải: ${tiny(p.residual)}.` }),
    p.limits.length > 0 && h('ul', { id: 'mo-limits', className: 'log' }, ...p.limits.map((l) => h('li', { className: l.ok === false ? 'bad' : '', data: { joint: l.joint, ok: String(l.ok) } }, `${nameOf(card.motion.joints, l.joint)}: ${l.value === null ? 'không cho biết' : `${number(l.value)} ${l.unit}`}${l.min === null && l.max === null ? '' : `, giới hạn ${l.min === null ? 'không khai' : number(l.min)} tới ${l.max === null ? 'không khai' : number(l.max)}`}${l.ok === false ? '. VƯỢT GIỚI HẠN' : ''}`))),
    p.contacts?.length > 0 && h('ul', { id: 'mo-contacts', className: 'log' }, ...p.contacts.map((c) => h('li', { className: PAIR[c.state][0], data: { state: c.state } }, `${c.between.join(' và ')}: ${PAIR[c.state][1]} ở góc này`))),
    p.warnings.map((w) => h('p', { className: 'bad', textContent: w })),
  ] : [h('h2', { textContent: 'Đầu đo' }), h('p', { textContent: 'Chưa có tư thế nào.' })]));
  paint($('mo-levels'), [p?.states, p?.angle, sweep, card?.motion.seen, card?.approval.status, p?.notChecked], () => levels(p));
  for (const c of curves) c.mark(p && p.model === path?.model ? p.angle : null, p?.probes.find((x) => x.id === c.id)?.at ?? null);
}

/** Xét hết mọi góc là một chuyện, sạch hay không là chuyện khác: đã xét hết mà có lấn thì phải nói là có lấn. */
function covered(r) {
  if (!r) return COVER.none;
  const { state: found, why } = wayVerdict({ ...r, wholeRange: true, said: undefined }); // chỉ nói về đoạn đã quét; cả hành trình là dòng riêng
  if (found === 'PASS') return COVER.continuous;
  return found === 'FAIL' ? ['bad', `${r.coverage === 'continuous' ? 'Đã xét hết mọi góc, ' : ''}CÓ CHỖ KHÔNG ĐẠT: ${why.join('; ')}`] : ['bad', `${COVER.inconclusive[1]}: ${why.join('; ')}`];
}
/** Kết luận kỹ thuật về cả hành trình. Không xét việc duyệt: duyệt rồi mà chưa chứng minh thì vẫn là chưa kết luận. */
function wholeWay(r) {
  const { state: found, why } = wayVerdict(r, Boolean(state.workshop.motion?.canSweep));
  return [found, WAY[found][0], `${WAY[found][1]}${why.length ? `: ${why.join('; ')}` : ''}`];
}
/** Năm việc khác nhau. Việc trên đạt không kéo việc dưới đạt theo. */
function levels(p) {
  const s = p?.states ?? {};
  const r = done() ?? card.motion.seen; // vừa quét ở đây, hoặc phép quét mà người duyệt đã thấy
  const cover = covered(r);
  const way = wholeWay(sweep && !done() ? sweep : r);
  const signed = card.approval.status === 'approved';
  const rows = [
    ['kinematicSolved', 'Giải khớp', ...(p ? say(s.kinematicSolved, `Đã giải ở ${deg(p.angle)}, và cả khoảng của trục dẫn`, p.solved ? 'Góc này có tư thế, nhưng cả khoảng của trục dẫn thì CHƯA giải được' : `CHƯA giải được ở ${deg(p.angle)}`) : ['', 'Chưa hỏi góc nào'])],
    ['geometryVerified', 'Khối ở góc này', ...(p ? !p.contacts ? ['', 'Chưa thử khối ở góc này'] : s.geometryVerified ? ['good', `Đã thử khối ở ${deg(p.angle)}, không cặp nào lấn vào nhau`] : ['bad', `Đã thử khối ở ${deg(p.angle)}, KHÔNG đạt`] : ['', 'Chưa hỏi góc nào'])],
    ['pathCoverage', 'Cả đoạn', cover[0], r ? `${cover[1]}, từ ${deg(r.from)} tới ${deg(r.to)}${r.unverified ? `. Còn ${r.unverified} khoảng chưa xác minh` : ''}${done() ? '' : ' (phép quét ghi cùng lời duyệt)'}` : cover[1]],
    ['wayVerdict', 'Cả hành trình của trục dẫn', way[1], way[2]],
    ['approval', 'Người duyệt', signed ? 'good' : '', signed ? 'Đã duyệt nội dung này. Duyệt là lời của người, không thay cho kết luận kỹ thuật ở dòng trên' : 'Chưa duyệt nội dung này'],
    ['commandSource', 'Góc lấy từ đâu', '', p ? SOURCE[s.commandSource] : 'Chưa hỏi góc nào'],
    ['physicallyMeasured', 'Đo trên vật thật', '', s.physicallyMeasured === true ? 'CAD3D khai là có; ứng dụng này không có phép đo nào' : 'Không. Chưa có phép đo thật nào'],
  ];
  return [h('h2', { textContent: 'Đã kiểm tới đâu' }),
    grid('mo-level-list', ['Việc', 'Kết quả'], rows.map(([id, name, tone, text]) => h('tr', { data: { level: id, value: String({ pathCoverage: r?.coverage ?? 'none', wayVerdict: way[0], approval: signed ? 'approved' : 'none' }[id] ?? s[id] ?? null) } }, h('td', { textContent: name }), h('td', { className: tone, textContent: text })))),
    p?.notChecked.length > 0 && h('details', {}, h('summary', { textContent: 'CAD3D nói rõ là chưa kiểm' }), h('ul', { id: 'mo-not-checked' }, ...p.notChecked.map((t) => h('li', { textContent: t }))))];
}

let scanning = null;
/** Hỏi CAD3D tới khi quét xong. Mô hình đổi, rời trang hay bấm Dừng thì không nhận kết quả của phép quét đó nữa. */
async function scan() {
  if (busy) return;
  // Đang chọn lịch bước thì ô góc bị ẩn: quét cả khoảng của trục dẫn, không dùng số người dùng không thấy.
  const { min, max } = card.motion.driver;
  const [project, { from, to }] = [card.id, plan().kind === 'range' ? span() : { from: min, to: max }];
  const body = { project, contentHash: card.contentHash, from, to };
  const mine = { stop: false };
  scanning = mine;
  busy = 'sweep'; sweep = null; route();
  for (let going = true; going;) {
    const said = (await send('/api/sweep', body))?.sweep ?? null;
    going = ['waiting', 'running'].includes(said?.state);
    if (scanning !== mine) {
      if (mine.stop && going) await request('/api/sweep', { project, scan: said.id, cancel: true }).catch(() => {});
      return;
    }
    sweep = said; // null là mất liên lạc hoặc bị từ chối: không giữ tiến độ cũ
    body.scan = said?.id;
    if (going) route();
  }
  scanning = null; busy = '';
  if (card) { route(); pose(); }
}
/** Bỏ phép quét. CAD3D dùng chung một phép quét cho cùng nội dung, nên chỉ bảo nó dừng khi người dùng bấm Dừng hoặc mô hình đã đổi. */
function dropScan(stop) { if (scanning) { scanning.stop = stop; scanning = null; busy = ''; } sweep = null; }
const done = () => (sweep?.state === 'done' ? sweep : null);

/** Chỉ nhận kết quả của đúng mô hình đang mở. Mô hình đổi trong lúc chờ thì bỏ. */
async function run(what, url, body, keep) {
  if (busy) return;
  const key = card.contentHash;
  busy = what; route();
  const said = await send(url, { project: card.id, contentHash: key, ...body });
  busy = '';
  if (said && card?.contentHash === key) keep(said);
  if (card) { route(); pose(); }
}

function span() {
  const { min, max } = card.motion.driver;
  const read = (id, else_) => { const v = $(id)?.value; return v === undefined || v === '' ? else_ : Number(v); };
  return { from: read('mo-from', min), to: read('mo-to', max), step: read('mo-step', 1) };
}

/** Lịch bước đang chọn; thời gian chỉ nằm trong lịch, không đổi tư thế ở một góc. */
function plan() {
  const read = (id, else_) => { const v = $(id)?.value; return v === undefined || v === '' ? else_ : Number(v); };
  return { kind: $('mo-source')?.value ?? 'range', stepsPerTurn: read('mo-turn', 3200), every: read('mo-every', 32), speed: read('mo-rate', 30), direction: read('mo-direction', 1) };
}

/** Các góc hỏng liền nhau, cùng một lý do, gộp thành một đoạn. */
function stretches({ angles, faults }) {
  const what = new Map(faults.map((f) => [f.angle, f.what]));
  const all = [];
  let open = null;
  for (const g of angles) {
    const w = what.get(g);
    if (w && open?.what === w) open.to = g; else { open = w ? { what: w, from: g, to: g } : null; if (open) all.push(open); }
  }
  return all;
}
const tiny = (v) => (v === null ? 'không cho biết' : v === 0 ? '0 mm' : `${v.toExponential(1)} mm`);
const about = ({ schedule: s }) => { const last = s.samples.at(-1); return `Lịch bước thử, ${s.samples.length} mẫu, ${Math.abs(last.step - s.samples[0].step)} bước, ${s.stepsPerTurn} bước mỗi vòng, chiều ${s.direction === 1 ? 'thuận' : 'nghịch'}, gốc ${deg(s.homeDeg)}, dài ${number(last.tUs / 1e6)} giây. Đây là lệnh, không phải phản hồi đo được. SHA-256 `; };

let shownFor = null; // mô hình mà các ô góc đang nói về
function route() {
  const { driver } = card.motion;
  const canSweep = Boolean(state.workshop.motion?.canSweep);
  paint($('mo-route'), [card.id, card.contentHash, path?.id, busy, driver, canSweep], () => {
    const { min, max } = driver;
    const kept = shownFor === card.id ? span() : { from: min, to: max, step: 1 }; // mô hình khác thì khoảng góc khác
    shownFor = card.id;
    const was = plan();
    const field = (id, label, value) => h('label', {}, label, h('input', { id, type: 'number', step: 'any', value }));
    const bad = path ? stretches(path) : [];
    const kind = h('select', { id: 'mo-source', onchange: () => { for (const [k, box] of Object.entries(boxes)) box.hidden = k !== kind.value; } }, ...[['range', 'Đoạn góc nhập tay'], ['steps', 'Lịch bước thử cho trục']].map(([v, t]) => h('option', { value: v, textContent: t, selected: v === was.kind })));
    const way = h('select', { id: 'mo-direction' }, ...[['1', 'Thuận, từ góc nhỏ'], ['-1', 'Nghịch, từ góc lớn']].map(([v, t]) => h('option', { value: v, textContent: t, selected: Number(v) === was.direction })));
    const boxes = {
      range: h('div', { className: 'figures', hidden: was.kind !== 'range' }, field('mo-from', 'Từ, độ', kept.from), field('mo-to', 'Tới, độ', kept.to), field('mo-step', 'Mỗi bước, độ', kept.step)),
      steps: h('div', { className: 'figures', hidden: was.kind !== 'steps' }, field('mo-turn', 'Bước mỗi vòng', was.stepsPerTurn), field('mo-every', 'Lấy mẫu mỗi, bước', was.every), field('mo-rate', 'Tốc độ, độ mỗi giây', was.speed), h('label', {}, 'Chiều', way)),
    };
    curves = path ? path.probes.map((x) => ({ id: x.id, ...curve({ name: x.name, angles: path.angles, points: x.points, faults: bad, pick: go }) })) : [];
    return [
      h('h2', { textContent: 'Hành trình' }),
      h('label', {}, 'Góc lấy từ ', kind), boxes.range, boxes.steps,
      h('div', { className: 'row' },
        h('button', { type: 'button', id: 'mo-path', className: 'primary', disabled: Boolean(busy), textContent: busy === 'path' ? 'Đang tính' : 'Tính hành trình', onclick: () => run('path', '/api/path', plan().kind === 'steps' ? { schedule: plan() } : span(), ({ path: p }) => { path = p; }) }),
        canSweep && h('button', { type: 'button', id: 'mo-sweep', disabled: Boolean(busy), textContent: busy === 'sweep' ? 'Đang kiểm' : 'Kiểm va chạm cả đoạn', onclick: scan }),
        busy === 'sweep' && h('button', { type: 'button', id: 'mo-sweep-stop', textContent: 'Dừng kiểm', onclick: () => { dropScan(true); route(); pose(); } }),
        path && h('a', { id: 'mo-csv', className: 'button', href: `/hanh-trinh/${path.id}.csv`, textContent: 'Tải CSV' }),
        path?.schedule && h('a', { id: 'mo-schedule', className: 'button', href: `/hanh-trinh/${path.id}.json`, textContent: 'Tải lịch góc' })),
      path && h('p', { id: 'mo-path-say', data: { model: path.model, count: path.angles.length }, textContent: `${path.angles.length} góc do CAD3D giải, mô hình ${short(path.model)}. Sai số còn lại lớn nhất ${tiny(path.residual)}.` }),
      path?.schedule && h('p', { id: 'mo-command', data: { sha: path.schedule.sha256 } }, about(path), h('code', { textContent: path.schedule.sha256 })),
      bad.length > 0 && h('ul', { id: 'mo-faults', className: 'log' }, ...bad.slice(0, 20).map((f) => h('li', { className: 'bad', data: { from: String(f.from), to: String(f.to) } }, `${f.from === f.to ? deg(f.from) : `${deg(f.from)} tới ${deg(f.to)}`}: ${f.what} `, toAngle(f.from)))),
      bad.length > 20 && h('p', { textContent: `Còn ${bad.length - 20} đoạn nữa, xem trong CSV.` }),
      path && h('p', { className: 'hint', textContent: 'Đường nối giữa hai góc chỉ để dễ nhìn, không phải số đo. Bấm vào đồ thị để tới góc đó.' }),
      path && h('div', { className: 'curves' }, ...curves.map((c) => c.node)),
      path && grid('mo-travel', ['Đầu đo', ...AXES.map((a) => `Hành trình ${a}, mm`)], path.probes.map((x) => h('tr', { data: { probe: x.id } }, h('td', { textContent: x.name }), ...[0, 1, 2].map((i) => { const all = x.points.filter(Boolean).map((q) => q[i]); const v = all.length ? Math.max(...all) - Math.min(...all) : null; return h('td', { className: 'num', data: { exact: v === null ? '' : String(v) }, textContent: mm(v) }); }))), [1, 2, 3]),
      path && h('details', {}, h('summary', { textContent: 'Bảng số' }), grid('mo-table', ['Góc', ...path.probes.flatMap((x) => moving(x.points).map((i) => `${x.name} ${AXES[i]}`))], path.angles.map((g, k) => h('tr', {}, h('td', { textContent: deg(g) }), ...path.probes.flatMap((x) => moving(x.points).map((i) => h('td', { className: 'num', textContent: mm(x.points[k]?.[i]) })))))))];
  });
  paint($('mo-collision'), [card.contentHash, sweep, canSweep], () => [h('h2', { textContent: 'Va chạm trên cả đoạn' }), ...collision(canSweep)]);
  files();
}
function collision(canSweep) {
  if (!canSweep) return [h('p', { textContent: 'Bản CAD3D này chưa kiểm được va chạm giữa hai góc.' })];
  if (!sweep) return [h('p', { textContent: 'Chưa kiểm. Hai góc đầu cuối sạch không có nghĩa là ở giữa cũng sạch.' })];
  if (sweep.state !== 'done') {
    const going = ['waiting', 'running'].includes(sweep.state);
    return [h('p', { id: 'mo-scanning', data: { state: sweep.state }, className: going ? '' : 'bad', textContent: going ? `Đang quét từ ${deg(sweep.from)} tới ${deg(sweep.to)}, xong ${Math.floor(sweep.progress * 100)}%. Chưa có kết luận nào.` : `Phép quét ${sweep.state === 'canceled' ? 'đã bị dừng' : 'hỏng'}, không có kết luận.${sweep.why ? ` ${sweep.why}` : ''}` })];
  }
  const { pairs, pairsInAll } = sweep;
  // Hở thì gộp lại một dòng; chỗ đáng xem mới kể từng cặp.
  const [clear, worth] = [pairs.filter((c) => c.state === 'apart'), pairs.filter((c) => c.state !== 'apart')];
  const gaps = clear.map((c) => c.gap).filter((v) => v !== null);
  const names = new Map(card.motion.joints.map((j) => [j.id, j.name]));
  return [
    h('p', { id: 'mo-coverage', data: { coverage: sweep.coverage, unverified: String(sweep.unverified), model: sweep.model }, className: covered(sweep)[0], textContent: `${covered(sweep)[1]}, từ ${deg(sweep.from)} tới ${deg(sweep.to)}.${sweep.unverified ? ` Còn ${sweep.unverified} khoảng chưa xác minh, tổng ${number(sweep.unverifiedDegrees)}°.` : ''}${sweep.wholeRange ? '' : ' Đây chưa phải cả hành trình của trục dẫn.'}` }),
    h('p', { id: 'mo-way', data: { way: wholeWay(sweep)[0] }, className: wholeWay(sweep)[1], textContent: `Cả hành trình: ${wholeWay(sweep)[2]}.` }),
    sweep.withoutSolid.length > 0 && h('p', { className: 'bad', textContent: `Không có khối để thử: ${sweep.withoutSolid.join(', ')}.` }),
    sweep.gaps > 0 && h('p', { className: 'bad', textContent: `Có ${sweep.gaps} đoạn cơ cấu không có tư thế, nên không thử được khối ở đó.` }),
    ...sweep.over.map((j) => h('p', { className: 'bad', data: { over: j.joint } }, `${names.get(j.joint) ?? j.joint} vượt giới hạn`, j.at !== null && [`, từ ${deg(j.at)} `, toAngle(j.at)])),
    worth.length > 0 && h('ul', { id: 'mo-pairs', className: 'log' }, ...worth.map((c) => h('li', { data: { pair: c.between.join(' '), state: c.state, witness: String(c.witness) } }, h('b', { textContent: c.between.join(' và ') }), ': ', h('span', { className: PAIR[c.state][0], textContent: PAIR[c.state][1] }),
      c.intervals.length > 0 && `, ${c.state === 'overlap' ? 'lấn trong khoảng' : 'chưa chứng minh được ở'} ${c.intervals.map(([a, b]) => `${deg(a)} tới ${deg(b)}`).join('; ')}`, c.shared !== null && `, phần chung ${number(c.shared)} mm³`, c.witness !== null && [`, thấy ở ${deg(c.witness)} `, toAngle(c.witness)]))),
    clear.length > 0 && h('p', { id: 'mo-clear', data: { count: String(clear.length), gap: gaps.length ? String(Math.min(...gaps)) : '' }, textContent: `${clear.length} trên ${pairsInAll} cặp đã chứng minh tách rời ở mọi góc${gaps.length ? `, khe ít nhất ${mm(Math.min(...gaps))} mm` : ''}.` }),
    pairs.length < pairsInAll && h('p', { textContent: `CAD3D mới trả ${pairs.length} cặp xấu nhất trong ${pairsInAll} cặp.` }),
    h('p', { className: 'hint', textContent: 'Xét khối danh nghĩa trên khớp lý tưởng, chưa có dung sai, độ rơ hay biến dạng. Không phải kết luận an toàn khi vận hành.' })];
}

/** Hồ sơ hành trình: chỉ của mốc đã duyệt. Mỗi tệp STEP là một tư thế, hành trình nằm ở bảng số. */
function files() {
  if (!state.workshop.motion?.canPack) return;
  const signed = card.revisions.filter((r) => r.approval.status === 'approved');
  paint($('mo-travel-files'), [card.id, card.contentHash, signed.map((r) => r.id), busy, packed], () => {
    const at = $('mo-steps')?.value ?? '0; 90; 180; 270';
    const chosen = $('mo-revision')?.value;
    const pick = h('select', { id: 'mo-revision', ariaLabel: 'Mốc' }, ...signed.toReversed().map((r) => h('option', { value: r.id, textContent: `${r.id} ${r.name}`, selected: r.id === chosen })));
    const steps = h('input', { id: 'mo-steps', value: at });
    // Dấu phẩy là dấu thập phân của người Việt, nên các góc cách nhau bằng chấm phẩy.
    const angles = () => steps.value.split(';').map((x) => x.trim()).filter(Boolean).map((x) => (/^-?\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : null));
    return [h('h2', { textContent: 'Hồ sơ hành trình' }),
      ...(signed.length ? [
        h('p', { className: 'hint', textContent: 'Bảng vị trí và sai số ở từng độ, kết quả quét cả hành trình, và ở mỗi góc chọn dưới đây một tệp STEP. Một tệp STEP chỉ giữ đúng một tư thế.' }),
        h('div', { className: 'row' }, pick, h('label', {}, 'STEP ở các góc, độ ', steps), h('button', { type: 'button', id: 'mo-pack', disabled: Boolean(busy), textContent: busy === 'pack' ? 'Đang quét và xuất' : 'Xuất hồ sơ hành trình', onclick: () => run('pack', '/api/travel', { revision: pick.value, steps: angles() }, ({ travel }) => { packed = travel; }) })),
      ] : [h('p', { textContent: 'Chưa có mốc nào đã duyệt. Duyệt và lưu mốc ở trang Tham số trước.' })]),
      packed && h('p', { id: 'mo-packed', data: { sha: packed.sha256, revision: packed.revision }, className: packed.verdict[0] }, `Đã xuất ${packed.revision}: ${packed.verdict[1]}. `, h('a', { href: `#/kiem-ho-so/${packed.sha256.slice(0, 16)}`, textContent: 'Xem kết quả kiểm' }), h('div', {}, 'Tệp nằm ở ', h('code', { textContent: packed.file })))];
  });
}
const toAngle = (angle) => h('button', { type: 'button', textContent: 'Tới góc này', data: { goto: String(angle) }, onclick: () => go(angle) });

function none(id) {
  for (const part of ['mo-body', 'mo-route', 'mo-collision', 'mo-travel-files', 'mo-levels']) $(part).hidden = true;
  const p = state.workshop.projects.find((x) => x.id === id && x.parametric);
  const can = state.workshop.motion;
  paint($('mo-head'), [p?.id, p?.motion, can, state.workshop.readAt === null], () => {
    const text = !state.workshop.readAt ? 'Đang đọc kho.' : !p ? 'Không có mô hình này trong kho.' : !can?.there ? 'Bản CAD3D đi kèm chưa có chuyển động. Mô hình này vẫn xem, duyệt và xuất được như một cụm đứng yên.'
      : !can.ok ? `Bản CAD3D đi kèm chưa đủ phần chuyển động: ${can.say.join('; ')}.` : p.motion ? 'Mô hình này có khớp nhưng chưa có trục dẫn dùng được.' : 'Mô hình này là cụm đứng yên, chưa khai khớp nào.';
    return h('section', { className: 'card' }, h('h2', { textContent: 'Chuyển động' }), h('p', { id: 'mo-none', textContent: text }), troubles(p?.motion), h('p', {}, h('a', { href: p ? `#/tham-so/${p.id}` : '#/tham-so', textContent: p ? 'Về thiết kế tham số' : 'Xem các mô hình' })));
  });
}
const troubles = (m) => m?.problems.length > 0 && h('ul', { id: 'mo-problems', className: 'log' }, ...m.problems.map((x) => h('li', { className: x.severity === 'caution' ? '' : 'bad', data: { code: x.code } }, x.reason, x.remedy && ` ${x.remedy}`, x.angle !== null && card && [' ', toAngle(x.angle)], x.path && h('div', {}, h('code', { textContent: x.path })))));

export function show(now, view, id) {
  state = now;
  if (view !== 'motion') { walk?.stop(); dropScan(false); card = null; return; }
  const p = now.workshop.projects.find((x) => x.id === id && x.motion?.ready);
  if (!p) { walk?.stop(); dropScan(false); card = null; none(id); return; }
  card = p;
  for (const part of ['mo-body', 'mo-route', 'mo-collision', 'mo-levels']) $(part).hidden = false;
  $('mo-travel-files').hidden = !now.workshop.motion?.canPack;
  if (poses.open({ project: p.id, contentHash: p.contentHash, line: seen.line })) { path = null; packed = null; dropScan(true); }
  poses.online(live());
  const m = p.motion;
  paint($('mo-head'), [p.name, p.id, p.contentHash, p.approval, m, p.page], () => h('section', { className: 'card' },
    h('div', { className: 'row' }, h('h2', { textContent: p.name }), cadLink(p), h('a', { href: `#/tham-so/${p.id}`, textContent: 'Tham số, duyệt và hồ sơ' }), h('a', { id: 'mo-drive', href: `#/truc/${p.id}`, textContent: 'Chạy với trục và firmware mô phỏng' })),
    h('dl', { className: 'facts' }, ...[['Mã nội dung', p.contentHash], ['Phiên bản', String(p.version)], ['Duyệt', p.approval.status === 'approved' ? 'đã duyệt đúng nội dung này' : 'chưa duyệt nội dung này'], ['Bậc tự do khi bỏ trục dẫn', m.freedom === null ? 'CAD3D không cho biết' : String(m.freedom)], ['Cả khoảng của trục dẫn', m.solved ? 'đã giải' : 'CHƯA giải được']].flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', { data: { fact: k } }, h('code', { textContent: v }))])),
    troubles(m),
    h('details', {}, h('summary', { textContent: `${m.joints.length} khớp` }), grid('mo-joints', ['Khớp', 'Loại', 'Giữa', 'Giới hạn'], m.joints.map((j) => h('tr', { data: { joint: j.id, kind: j.kind } }, h('td', { textContent: j.name }), h('td', { textContent: KIND[j.kind] }), h('td', { textContent: j.between.join(' và ') }), h('td', { textContent: j.bounded ? 'có khai, xem ở từng góc' : 'không khai' })))))));
  controls();
  route();
  if (poses.wanted === null) poses.ask(m.driver.home);
  pose();
}
