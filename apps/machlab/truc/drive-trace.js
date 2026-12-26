// SPDX-License-Identifier: MIT
// Bản ghi đầy đủ của một lần chạy trục mô phỏng: lệnh, sườn chân, góc của mô hình và công tắc gốc, kể cả
// phần trước khi về gốc. Đây là dạng riêng của Mạch Lab; bản trao đổi với CAD3D là hsa-trace.js.
//
// Thời gian là micro giây nguyên, đổi từ chu kỳ 16 MHz, lệch nhiều nhất nửa micro giây. Hai việc cùng một
// micro giây thì thứ tự trong mảng là thứ tự xảy ra. Cái gì chưa ai biết thì ghi null: bước đã lệnh chỉ có
// nghĩa khi đã về gốc. Không cột nào là phép đo trên vật thật.
import { BenchError } from '../src/core/bench.js';
import { AXIS_PROTOCOL, CHANNELS, HZ, PINS, SETUP_CYCLES, mod360 } from './truc-bench.js';

export const RUN_SCHEMA = 'machlab.axis-run';
export const RUN_VERSION = 1;
export const COLUMNS = ['tUs', 'commandStep', 'commandDeg', 'commandDegMod360', 'modelDeg', 'modelDegMod360', 'home', 'stepLost'];
/** Nhịp của firmware là nửa micro giây. Nhanh hơn 400 nhịp thì firmware từ chối; ở đây không chặn thay nó. */
const TICKS_PER_S = 2e6;
const MAX_TICKS = 65535;
export const LIMITS = Object.freeze({ stepsPerTurn: [200, 6400], homeWindowDeg: [3, 45], ops: 24, stepsPerMove: 40000, waitMs: 5000, simulatedSeconds: 8 });
const HOME_STEP_S = 400e-6;
const FAULT = { 1: 'home_not_found', 2: 'home_stuck', 3: 'home_not_where_expected' };
const REFUSED = { 1: 'bad_command', 2: 'not_homed', 3: 'too_fast', 4: 'not_powered' };

const us = (cycle) => Math.round((cycle * 1e6) / HZ);
const deg = (v) => Math.round(v * 1e9) / 1e9 + 0;
const fail = (code, message) => { throw new BenchError(code, message); };
const within = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;

/** Kiểm cấu hình và đổi thành dòng lệnh. Không làm tròn thầm: góc không trúng bước thì từ chối. */
export function plan(config) {
  const { stepsPerTurn, speedDegPerS, startDeg = -90, homeWindowDeg = 9, program = [{ do: 'home' }, { do: 'turn', degrees: 360 }], fault = null } = config;
  if (!Number.isInteger(stepsPerTurn) || stepsPerTurn % 8 || !within(stepsPerTurn, LIMITS.stepsPerTurn)) fail('bad-config', `Số bước mỗi vòng phải là bội của 8, từ ${LIMITS.stepsPerTurn.join(' tới ')}`);
  if (!within(startDeg, [-360, 360])) fail('bad-config', 'Góc lúc bật nguồn phải từ −360° tới 360°');
  if (!within(homeWindowDeg, LIMITS.homeWindowDeg) || (homeWindowDeg * stepsPerTurn) / 360 < 4) fail('bad-config', `Vùng công tắc gốc phải từ ${LIMITS.homeWindowDeg.join('° tới ')}° và rộng ít nhất 4 bước`);
  const ticks = Math.round((TICKS_PER_S * 360) / (stepsPerTurn * speedDegPerS));
  if (!(speedDegPerS > 0) || ticks < 1 || ticks > MAX_TICKS) fail('bad-config', `Tốc độ phải từ ${Math.ceil((TICKS_PER_S * 360) / (stepsPerTurn * MAX_TICKS))} độ mỗi giây trở lên với ${stepsPerTurn} bước mỗi vòng`);
  if (!Array.isArray(program) || !program.length || program.length > LIMITS.ops) fail('bad-config', `Chương trình phải có từ 1 đến ${LIMITS.ops} việc`);
  if (fault && !(['lost_steps', 'home_stuck'].includes(fault.kind) && Number.isInteger(fault.afterPulse) && fault.afterPulse >= -1)) fail('bad-config', 'Lỗi tiêm vào không đúng dạng');
  const steps = (op) => {
    const n = op.steps ?? (op.degrees * stepsPerTurn) / 360;
    if (!Number.isInteger(n) || n === 0 || Math.abs(n) > LIMITS.stepsPerMove) fail('bad-config', op.steps === undefined ? `${op.degrees}° không phải số bước nguyên khác 0, dưới ${LIMITS.stepsPerMove}, với ${stepsPerTurn} bước mỗi vòng` : `Số bước phải nguyên, khác 0, dưới ${LIMITS.stepsPerMove}`);
    return n;
  };
  const setup = [`N${stepsPerTurn}`, `V${ticks}`, 'P1'];
  const beat = ticks / TICKS_PER_S;
  let seconds = 0.01;
  const ops = program.map((op) => {
    if (op.do === 'home') { seconds += stepsPerTurn * HOME_STEP_S; return { lines: ['H'] }; }
    if (op.do === 'turn' || op.do === 'move') { const n = steps(op); const at = op.stopAfter ?? null; if (at !== null && !(Number.isInteger(at) && at >= 1 && at < Math.abs(n))) fail('bad-config', 'Điểm dừng phải nằm trong lượt đi'); seconds += (at ?? Math.abs(n)) * beat; return { lines: [`M${n > 0 ? '+' : '-'}${Math.abs(n)}`], stopAfter: at }; }
    if (op.do === 'wait') { if (!Number.isInteger(op.ms) || !within(op.ms, [1, LIMITS.waitMs])) fail('bad-config', `Đứng yên từ 1 đến ${LIMITS.waitMs} ms`); seconds += op.ms / 1000; return { lines: [`W${op.ms}`] }; }
    if (op.do === 'power') return { lines: [op.on ? 'P1' : 'P0'] };
    if (op.do === 'restart') return { restart: true, lines: setup };
    return fail('bad-config', `Không có việc "${op.do}"`);
  });
  if (seconds > LIMITS.simulatedSeconds) fail('too-long', `Chương trình dài khoảng ${seconds.toFixed(1)} giây mô phỏng, tối đa ${LIMITS.simulatedSeconds}. Tăng tốc độ hoặc bớt vòng`);
  return {
    setup, ops, ticks,
    config: { stepsPerTurn, speedDegPerS, startDeg, homeWindowDeg, program, fault },
    axis: {
      stepsPerTurn, startDeg, homeWindowDeg,
      drop: fault?.kind === 'lost_steps' ? { afterHome: fault.afterPulse, count: fault.count ?? 1 } : null,
      sensor: fault?.kind === 'home_stuck' ? { stuck: fault.level ?? 0, afterHome: fault.afterPulse } : null,
    },
  };
}

/** Câu trả lời của firmware bằng chữ có nghĩa. Mọi số ở đây là lời khai của bộ điều khiển, không phải của mô hình. */
export function meaning(reply) {
  const [kind, ...rest] = reply.split(',');
  const n = rest.map(Number);
  if (kind === 'E') return { outcome: 'refused', reason: REFUSED[n[0]] ?? 'unknown' };
  if (kind === 'F') return { outcome: 'failed', reason: FAULT[n[0]] ?? 'unknown', steps: n[1] };
  if (kind === 'S') return { outcome: 'stopped', steps: n[0], position: n[1] };
  if (kind === 'T') return { outcome: 'done', steps: n[0], position: n[1], homeCrossings: n[3], homeOffsetSteps: n[3] ? n[2] : null };
  if (kind === 'H') return { outcome: 'homed', steps: n[0] };
  return { outcome: 'done' };
}

/** Chạy một chương trình trên `bench` rồi dựng trace. `hash` là SHA-256 dạng hex của một chuỗi UTF-8. */
export async function drive(bench, { setup, ops, ticks, config }, identity, hash) {
  const results = [];
  const start = async () => { bench.boot(); await bench.command(null).then((said) => { if (said !== `B,${AXIS_PROTOCOL}`) fail('bad-banner', `Lời chào lạ từ firmware: ${said}`); }); };
  const all = async (lines, more) => { let said; for (const line of lines) { said = await bench.command(line, more); if (/^[EF]/.test(said)) break; } return said; };
  await start();
  const ready = await all(setup);
  const refused = meaning(ready).outcome === 'refused' ? meaning(ready) : null; // ví dụ quá tốc độ: chính firmware từ chối
  for (const op of refused ? [] : ops) {
    if (op.restart) await start();
    const from = bench.now;
    const said = await all(op.lines, { stopAfter: op.stopAfter });
    results.push({ op: config.program[results.length], fromUs: us(from), toUs: us(bench.now), reply: said, ...(op.restart ? { outcome: 'restarted' } : meaning(said)) });
  }
  const state = (await bench.command('?')).split(',').map(Number);
  bench.log.pop(); // câu hỏi cuối không phải lệnh cho trục, và lúc hỏi phụ thuộc câu trả lời trước nó dài bao nhiêu

  const events = bench.edges.map(([at, channel, value]) => [us(at), channel, value]);
  // Mức công tắc ngay trước xung kế tiếp: đó là mức mà firmware đọc sau xung này.
  let k = 0;
  let home = 0;
  const seen = bench.pulses.map((p, i) => {
    const until = bench.pulses[i + 1]?.at ?? Infinity;
    for (; k < bench.edges.length && bench.edges[k][0] < until; k += 1) if (bench.edges[k][1] === 'HOME') home = bench.edges[k][2];
    return home;
  });
  const angle = (s) => (s === null ? null : (s * 360) / config.stepsPerTurn);
  const rows = bench.pulses.map((p, i) => {
    const c = angle(p.command);
    return [us(p.at), p.command, c === null ? null : deg(c), c === null ? null : deg(mod360(c)), deg(p.model), deg(mod360(deg(p.model))), seen[i], p.lost ? 1 : 0];
  });
  const commands = bench.log.map((e) => ({ tUs: us(e.at), send: e.send, ...(e.stopAt !== undefined && { stopSentUs: us(e.stopAt) }), reply: e.reply, replyUs: e.repliedAt === null ? null : us(e.repliedAt) }));
  const commandSha256 = hash(JSON.stringify({ firmware: identity.elfSha256, pins: PINS, commands: commands.map(({ tUs, send }) => [tUs, send]), events: events.filter((e) => e[1] !== 'HOME') }));
  const trace = {
    schema: RUN_SCHEMA, version: RUN_VERSION, source: 'labwired-wasm', simulated: true, physicallyMeasured: false, board: 'arduino-nano', ...identity,
    clock: { unit: 'us', engineHz: HZ, rounding: 'nearest', maxErrorUs: 0.5, sameTime: 'array order' },
    pins: PINS, rules: { step: 'rising edge', direction: 'DIR at the STEP edge, 1 is positive', enable: 'EN 0 is powered', setupUs: SETUP_CYCLES / 16, positive: 'counter-clockwise seen from +Z', zero: 'where the home switch turns on in the positive direction' },
    config: { ...config, ticks, actualDegPerS: deg((TICKS_PER_S * 360) / (config.stepsPerTurn * ticks)) },
    sources: { commandStep: 'counted on the STEP and DIR pins since the last homing; null while the controller has no home', modelDeg: 'simulated mechanism, follows the STEP edges only, not known to the controller', home: 'simulated switch, reads modelDeg' },
    sensor: { kind: 'home switch', windowDeg: config.homeWindowDeg, resolutionDeg: 360 / config.stepsPerTurn, latestUs: Math.ceil((bench.lag * 1e6) / HZ), blind: 'between two passes of the window the controller cannot see whether the axis follows' },
    refused, results, final: { homed: state[1] === 1, position: state[1] === 1 ? state[2] : null, powered: state[3] === 1, home: state[4], modelDegMod360: deg(mod360(deg(bench.angle))) },
    commands, events, columns: COLUMNS, rows, commandSha256,
  };
  return { trace, text: `${JSON.stringify(trace)}\n` };
}

/** Điều chỉ người xem mô phỏng biết: trục lệch bao nhiêu so với lệnh, từ lúc nào, và firmware nhận ra lúc nào. */
export function audit(trace) {
  const at = Object.fromEntries(trace.columns.map((c, i) => [c, i]));
  const wrap = (v) => { const m = mod360(v); return m > 180 ? m - 360 : m; };
  let worst = null;
  for (const r of trace.rows) {
    if (r[at.commandDeg] === null) continue;
    const off = deg(wrap(r[at.modelDeg] - r[at.commandDeg]));
    if (!worst || Math.abs(off) > Math.abs(worst.offDeg)) worst = { offDeg: off, tUs: r[0], commandDeg: r[at.commandDeg] };
  }
  const lost = trace.rows.filter((r) => r[at.stepLost]);
  const failed = trace.results.find((r) => r.outcome === 'failed') ?? null;
  const homedAgain = failed && trace.results.slice(trace.results.indexOf(failed) + 1).find((r) => r.outcome === 'homed');
  return {
    seenBy: 'simulation, not the controller', lostSteps: lost.length, firstLostUs: lost[0]?.[0] ?? null, worst,
    controller: { noticed: Boolean(failed), reason: failed?.reason ?? null, atUs: failed?.toUs ?? null, delayUs: failed && lost.length && failed.toUs >= lost[0][0] ? failed.toUs - lost[0][0] : null, homedAgain: Boolean(homedAgain) },
  };
}

export const CSV = (trace) => `${trace.columns.join(',')}\n${trace.rows.map((r) => r.map((v) => v ?? '').join(',')).join('\n')}\n`;
export { CHANNELS };
