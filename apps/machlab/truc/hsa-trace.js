// SPDX-License-Identifier: MIT
// Từ một lần chạy trục sang hsa.drive-trace/v1. CAD3D giữ định dạng và các luật của nó, trong
// docs/round10-contract.json của repo cad3d; ở đây chỉ viết đúng theo, và tự soát lại trước khi giao.
// Trace bắt đầu ở lần về gốc cuối cùng: trước đó bộ điều khiển chưa biết góc, nên không có số bước nào để ghi.
import { BenchError } from '../src/core/bench.js';
import { mod360 } from './truc-bench.js';

export const TRACE_SCHEMA = 'hsa.drive-trace/v1';
const fail = (code, message) => { throw new BenchError(code, message); };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Mọi thiết lập có thể làm đổi một số của lần chạy, đúng từng byte mà configSha256 băm. */
export const configText = (run) => `${JSON.stringify({ schema: 'machlab.axis-config', version: 1, config: run.config, firmware: { program: 'truc-co-goc', sha256: run.elfSha256 }, engineSha256: run.engineSha256, boardSha256: run.boardSha256 })}\n`;

/**
 * @param run bản ghi của drive()
 * @param {{contentHash: string, targetSha256: string, proofSha256: string|null}} mechanism cơ cấu mà lần chạy này quay
 */
export function driveTrace(run, mechanism, hash) {
  const c = Object.fromEntries(run.columns.map((name, i) => [name, i]));
  const homing = run.results.findLastIndex((r) => r.outcome === 'homed');
  if (homing < 0) fail('no-home', 'Lần chạy này chưa về gốc được, nên không có góc nào để ghi thành trace');
  const from = run.results[homing].toUs;
  const spt = run.config.stepsPerTurn;
  const k = gcd(360, spt);
  const step = { num: 360 / k, den: spt / k };
  // Mất gốc, ngắt điện, khởi động lại hoặc về gốc lần nữa thì số bước không còn nối tiếp: trace dừng ở đó.
  const until = run.results.slice(homing + 1).find((r) => ['home', 'restart'].includes(r.op.do) || (r.op.do === 'power' && !r.op.on))?.fromUs ?? run.results.at(-1).toUs;
  const rows = run.rows.filter((r) => r[c.tUs] > from && r[c.tUs] <= until);
  const stepsOf = (deg) => { const n = (deg * spt) / 360; if (Math.abs(n - Math.round(n)) > 1e-6) fail('off-grid', 'Trục đứng lệch lưới bước lúc bật nguồn, nên góc thật không phải số bước nguyên và hsa.drive-trace/v1 không ghi được'); return Math.round(n) + 0; };
  const angle = (steps) => { const a = (steps * step.num) / step.den; return { steps, angleDeg: a, angleMod360Deg: mod360(a) }; };
  const events = [];
  let steps = 0;
  const wrap = (deg) => { const m = mod360(deg); return m > 180 ? m - 360 : m; };
  const last = run.rows.findLast((r) => r[c.tUs] <= from);
  let model = stepsOf(wrap(last ? last[c.modelDeg] : run.config.startDeg));
  let home = null;
  const put = (tUs, kind, more = {}) => events.push({ seq: events.length, tUs, kind, ...angle(steps), model: angle(model), observed: null, ...more });
  const seen = (level) => ({ sensor: 'home', angleDeg: null, active: level === 1 });
  // Việc và sườn xếp theo thời gian; cùng một micro giây thì theo thứ tự đã xảy ra trên chân.
  for (const [, pin, v] of run.events.filter((e) => e[0] <= from)) if (pin === 'HOME') home = v;
  put(from, 'start', { observed: seen(home ?? 0) });
  const holds = run.results.slice(homing + 1).filter((r) => r.op.do === 'wait' && r.fromUs <= until).map((r) => r.fromUs);
  let i = 0;
  for (const [tUs, pin, v] of run.events.filter((e) => e[0] > from && e[0] <= until)) {
    while (holds.length && holds[0] <= tUs) put(Math.max(holds.shift(), events.at(-1).tUs), 'hold');
    if (pin === 'DIR') put(tUs, 'direction');
    if (pin === 'EN') put(tUs, 'fault', { note: v ? 'động cơ bị ngắt điện' : 'động cơ có điện lại' });
    if (pin === 'HOME') put(tUs, 'sensor', { observed: seen(v) });
    if (pin === 'STEP' && v) {
      const r = rows[i]; i += 1;
      steps = r[c.commandStep];
      model = stepsOf(r[c.modelDeg]);
      put(tUs, 'step');
      if (r[c.stepLost]) put(tUs, 'fault', { note: 'mô hình trục mất bước này' });
    }
  }
  while (holds.length) put(Math.max(holds.shift(), events.at(-1).tUs), 'hold');
  put(Math.max(until, events.at(-1).tUs), 'stop');
  const beat = run.config.ticks / 2; // micro giây mỗi bước
  const trace = {
    schema: TRACE_SCHEMA, id: `truc_${run.commandSha256.slice(0, 12)}`, physicallyMeasured: false,
    for: { contentHash: mechanism.contentHash, targetSha256: mechanism.targetSha256, proofSha256: mechanism.proofSha256 ?? null },
    source: { commands: 'firmware_simulated', firmwareSha256: run.elfSha256, configSha256: hash(configText(run)), simulator: `LabWired WASM ${run.engineSha256.slice(0, 16)}` },
    drive: { model: 'Trục đi đúng một bước mỗi sườn STEP, mất bước khi được bảo', step, zeroDeg: 0, turn: 'ccw_seen_from_plus_z', losesSteps: true },
    sensors: [{ id: 'home', kind: 'home', model: `Công tắc gốc giả lập, đóng từ 0° tới ${run.config.homeWindowDeg}°` }],
    clock: { unit: 'us', cycleUs: beat * spt, startUs: rows[0] ? Math.max(0, Math.round(rows[0][c.tUs] - beat)) : from },
    events,
  };
  const wrong = breaks(trace);
  if (wrong) fail('trace-rule', `Trace tự soát không đạt luật ${wrong}`);
  return { trace, text: `${JSON.stringify(trace)}\n`, configText: configText(run) };
}

/** Luật đầu tiên của hợp đồng mà trace phạm, hoặc null. Dạng của từng trường thì lược đồ JSON đã nói. */
export function breaks(t) {
  const { events } = t;
  let time = 0;
  for (const [k, e] of events.entries()) { if (e.seq !== k || e.tUs < time) return 'trace_order'; time = e.tUs; }
  if (events.some((e, k) => (e.kind === 'start') !== (k === 0) || (e.kind === 'stop') !== (k === events.length - 1)) || events[0].steps !== 0) return 'trace_ends';
  const right = (v) => { const a = t.drive.zeroDeg + (v.steps * t.drive.step.num) / t.drive.step.den; return Math.abs(v.angleDeg - a) <= 1e-9 && Math.abs(v.angleMod360Deg - mod360(a)) <= 1e-9; };
  if (!events.every((e) => right(e) && (e.model === null || right(e.model)))) return 'trace_angle';
  if (events.some((e, k) => k > 0 && (events[k - 1].steps !== e.steps) !== (e.kind === 'step'))) return 'trace_steps';
  if (t.drive.losesSteps === false && events.some((e) => e.model !== null)) return 'trace_model';
  if (events.some((e) => e.observed !== null && !t.sensors.some((s) => s.id === e.observed.sensor))) return 'trace_sensor';
  // Công tắc gốc là một bit. Nó không biết góc nào cả.
  if (events.some((e) => e.observed !== null && e.observed.angleDeg !== null && t.sensors.find((s) => s.id === e.observed.sensor).kind === 'home')) return 'trace_home';
  return null;
}

/** Phần của một trace mà báo cáo tích hợp phải nêu, để báo cáo không gắn nhầm vào lần chạy khác. */
export const named = (trace, file, sha256) => ({ file, sha256, commands: trace.source.commands, firmwareSha256: trace.source.firmwareSha256, configSha256: trace.source.configSha256 });

/**
 * Đọc ngược: từ hsa.drive-trace/v1 và tệp cấu hình của nó thành bản ghi mà report() chấm được. Để kiểm lại một
 * trace đã lưu, và để thử những lịch mà firmware không phát; lịch đó mang dấu testSchedule và không bao giờ đạt.
 */
export function runOf(trace, text, hash) {
  const wrong = breaks(trace);
  if (wrong) fail('trace-rule', `Trace phạm luật ${wrong}`);
  if (hash(text) !== trace.source.configSha256) fail('trace-config', 'Tệp cấu hình không phải tệp mà trace nêu mã');
  const { config, firmware } = JSON.parse(text);
  const test = trace.source.commands !== 'firmware_simulated';
  if (!test && firmware.sha256 !== trace.source.firmwareSha256) fail('trace-config', 'Firmware ở cấu hình khác firmware ở trace');
  const { step } = trace.drive;
  if (step.den * 360 !== step.num * config.stepsPerTurn || trace.clock.cycleUs !== (config.ticks / 2) * config.stepsPerTurn) fail('trace-config', 'Cấu hình nói số bước hoặc tốc độ khác trace');
  if (trace.events.some((e) => e.model === null)) fail('trace-model', 'Trace không có góc của mô hình nên không chấm được');
  let home = 0;
  const rows = [];
  for (const e of trace.events) {
    if (e.observed?.sensor === 'home') home = e.observed.active ? 1 : 0;
    if (e.kind === 'step') rows.push([e.tUs, e.steps, e.angleDeg, e.angleMod360Deg, e.model.angleDeg, e.model.angleMod360Deg, home, 0]);
  }
  const [first, last] = [trace.events[0], trace.events.at(-1)];
  // Trace chỉ kể từ lần về gốc cuối. Chương trình có thêm việc gì sau lượt quay đầu thì không dựng lại được ở đây.
  const after = config.program.slice(config.program.findLastIndex((o) => o.do === 'home') + 1);
  const [op] = after;
  if (!['turn', 'move'].includes(op?.do) || after.length > 1) fail('trace-program', 'Chỉ đọc lại được trace của một lượt quay sau khi về gốc');
  const asked = Math.abs(op.steps ?? Math.round((op.degrees * config.stepsPerTurn) / 360));
  return {
    columns: ['tUs', 'commandStep', 'commandDeg', 'commandDegMod360', 'modelDeg', 'modelDegMod360', 'home', 'stepLost'], rows, events: [], refused: null, testSchedule: test,
    config: { ...config, startDeg: first.model.angleMod360Deg }, // chỗ trục đứng ngay sau khi về gốc
    results: [{ op: { do: 'home' }, outcome: 'homed', fromUs: 0, toUs: first.tUs }, { op, outcome: rows.length === asked ? 'done' : 'failed', reason: rows.length === asked ? undefined : 'home_not_where_expected', fromUs: first.tUs, toUs: last.tUs }],
  };
}
