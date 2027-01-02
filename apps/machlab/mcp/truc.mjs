// SPDX-License-Identifier: MIT
// Công cụ MCP của trục mô phỏng: chạy, đọc lại từng phần, và chạy lại để đối chiếu mã băm. Một lần chạy dài
// có hàng nghìn sườn, nên câu trả lời chỉ mang bản tóm tắt; phần còn lại đọc theo trang bằng mã `run`.
import * as z from 'zod/v4';
import { sha256 } from '../tools/lab-files.mjs';
import { INTEGRATION_SCHEMA, TARGET_SCHEMA, anglesOf, integration, key, poseTable, readTarget, report } from '../truc/bao-cao.js';
import { COLUMNS, LIMITS, RUN_SCHEMA, RUN_VERSION, audit } from '../truc/drive-trace.js';
import { TRACE_SCHEMA, driveTrace, named } from '../truc/hsa-trace.js';
import { HOMING, SCOPE_SCHEMA, readScope, scopeSays } from '../truc/pham-vi.js';
import { CLOCK_US, TIMED } from '../truc/theo-gio.js';
import { mod360 } from '../truc/truc-bench.js';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';
import { EnginePool } from './pool.mjs';

const KEEP = 8; // số lần chạy giữ lại trong bộ nhớ
const PAGE = 400;
const GRID = 6400; // một vòng ở mức bước mịn nhất
const TIMEOUT_S = 55;
/** Mức của chính sách thời gian, nói cho AI trước khi nó thiết kế. */
export const TIMED_TEXT = `XY lệch nhiều nhất ${TIMED.xyMax} mm, trung bình bình phương ${TIMED.xyRms}, Z ${TIMED.zMax}, Z khi vẽ ${TIMED.zDrawing}, XY khi nhấc hạ ${TIMED.xyLifting}, khép vòng ${TIMED.closing}, đi ngang trên cao ít nhất ${TIMED.zClear} mm tính từ mặt vẽ, ít nhất ${TIMED.turns} vòng, xung cuối mỗi vòng lệch giờ hẹn nhiều nhất một nhịp bước cộng ${CLOCK_US} µs, sớm hay muộn cũng vậy, và lúc đó trục không thiếu bước nào`;
export const AXIS_TOOLS = ['lab_run_axis', 'lab_read_axis_run', 'lab_report_axis_run', 'lab_verify_axis_run'];
const STATUS = 'Mô phỏng: firmware ATmega328P thật chạy trong engine LabWired, trục và công tắc gốc là mô hình số. Không cổng COM, không động cơ, không phép đo thật.';

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const num = z.number();
const maybe = num.nullable();
/** Lưới của CAD: hàng k là góc from + k·num/den. Đúng dạng atGrid của cad_path_check, để chép nguyên. */
const grid = z.strictObject({ from: num.default(0), num: z.number().int().min(1), den: z.number().int().min(1), count: z.number().int().min(1).max(GRID), columns: z.array(z.string()).optional(), rows: z.array(z.array(maybe).length(3).nullable()).max(GRID) });
const op = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('home').describe('Về gốc bằng công tắc') }),
  z.strictObject({ do: z.literal('turn'), degrees: num.describe('Góc có dấu; phải đúng bằng một số bước nguyên'), stopAfter: z.number().int().min(1).optional().describe('Gửi lệnh dừng sau chừng này xung') }),
  z.strictObject({ do: z.literal('move'), steps: z.number().int().describe('Số bước có dấu'), stopAfter: z.number().int().min(1).optional() }),
  z.strictObject({ do: z.literal('wait'), ms: z.number().int().min(1).max(LIMITS.waitMs) }),
  z.strictObject({ do: z.literal('power'), on: z.boolean().describe('Ngắt điện động cơ thì mất gốc') }),
  z.strictObject({ do: z.literal('restart').describe('Khởi động lại bộ điều khiển; trục vẫn đứng nguyên chỗ') }),
]);
const fault = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('lost_steps'), afterPulse: z.number().int().min(-1).describe('Tính từ sau xung thứ mấy kể từ lần về gốc gần nhất; -1 là từ lúc bật nguồn'), count: z.number().int().min(1).max(LIMITS.stepsPerMove) }),
  z.strictObject({ kind: z.literal('home_stuck'), afterPulse: z.number().int().min(-1), level: z.union([z.literal(0), z.literal(1)]) }),
]);
const config = {
  stepsPerTurn: z.number().int().min(LIMITS.stepsPerTurn[0]).max(LIMITS.stepsPerTurn[1]).describe('Bội của 8'),
  speedDegPerS: num.positive().describe('Tốc độ đều, không có tăng giảm tốc. Quá 5000 bước mỗi giây thì firmware từ chối'),
  startDeg: num.min(-360).max(360).optional().describe('Góc thật của trục lúc bật nguồn, bộ điều khiển không biết. Mặc định −90'),
  homeWindowDeg: num.min(LIMITS.homeWindowDeg[0]).max(LIMITS.homeWindowDeg[1]).optional().describe('Bề rộng vùng công tắc gốc, tính từ 0° về phía dương. Mặc định 9'),
  program: z.array(op).min(1).max(LIMITS.ops).optional().describe('Mặc định: về gốc rồi quay một vòng'),
  fault: fault.nullable().optional().describe('Lỗi tiêm vào mô hình cơ cấu hoặc công tắc. Bộ điều khiển không được báo'),
};
const result = z.strictObject({
  op: z.record(z.string(), z.unknown()), fromUs: num, toUs: num, reply: z.string(), outcome: z.enum(['homed', 'done', 'stopped', 'refused', 'failed', 'restarted']),
  reason: z.string().optional(), steps: num.optional(), position: num.optional(), homeCrossings: num.optional(), homeOffsetSteps: maybe.optional(),
});
const row = z.array(maybe);
const summaryShape = {
  run: hash.describe('SHA-256 của toàn bộ trace; dùng để đọc tiếp và để đối chiếu'), schema: z.literal(RUN_SCHEMA), status: z.string(), simulated: z.literal(true), physicallyMeasured: z.literal(false),
  config: z.record(z.string(), z.unknown()), refused: z.strictObject({ outcome: z.string(), reason: z.string() }).nullable(), results: z.array(result),
  final: z.strictObject({ homed: z.boolean(), position: maybe, powered: z.boolean(), home: num, modelDegMod360: num }).describe('homed và position là điều bộ điều khiển biết; modelDegMod360 chỉ mô phỏng biết'),
  audit: z.strictObject({
    seenBy: z.string(), lostSteps: num, firstLostUs: maybe, worst: z.strictObject({ offDeg: num, tUs: num, commandDeg: num }).nullable(),
    controller: z.strictObject({ noticed: z.boolean(), reason: z.string().nullable(), atUs: maybe, delayUs: maybe, homedAgain: z.boolean() }),
  }),
  commandSha256: hash.describe('Chỉ gồm lệnh và sườn STEP, DIR, EN: mất bước trong mô hình không làm nó đổi cho tới khi trục qua công tắc gốc; từ đó công tắc đổi lúc khác nên vài xung có thể xê dịch vài micro giây'),
  counts: z.strictObject({ steps: num, events: num, simulatedUs: num }), columns: z.array(z.string()), rows: z.array(row).describe('Vài hàng rải đều; đọc đủ bằng lab_read_axis_run'),
  engineSha256: hash, boardSha256: hash, elfSha256: hash,
  angles: z.strictObject({ grid: z.strictObject({ from: num, num, den: num, count: num }), others: z.array(num) }).describe('Mọi góc cần tư thế: đưa grid nguyên văn cho cad_path_check, rồi gửi atGrid của nó cho lab_report_axis_run. others là góc lẻ nằm ngoài lưới, hỏi riêng'),
  waited: z.strictObject({ tookMs: num, atMostSeconds: num, simulatedAtMostSeconds: num }).describe('Chờ thật bao lâu, và hai giới hạn: chờ thật, và thời gian mô phỏng của cả chương trình'),
  before: z.array(z.string()).describe('Điều phải biết trước khi coi lần chạy này là của một máy thật'),
};

const near = (a, b) => Math.abs(a - b) <= 1e-9;
/** Lưới bước của trục và những góc cần tư thế mà không nằm trên lưới. */
function gridOf(trace) {
  const n = trace.config.stepsPerTurn;
  let [a, b] = [360, n];
  while (b) [a, b] = [b, a % b];
  const grid = { from: 0, num: 360 / a, den: n / a, count: n };
  return { grid, others: anglesOf(trace).filter((g) => !near(g, (Math.round((g * n) / 360) * 360) / n)) };
}

/** @param build mã của hai phần mềm ghi trong bản đóng gói đang chạy; null là chạy từ mã nguồn */
export function axisTools(tool, lab, { build = null, timeoutMs = TIMEOUT_S * 1000, engine = null } = {}) {
  const axisLab = readAxisLab(lab);
  const pool = new EnginePool(engine ?? (() => axisEngine({ lab: axisLab, watchdogMs: timeoutMs })), { size: 1, maxWaiting: 4, timeoutMs });
  const kept = new Map();
  // Tư thế là của cơ cấu, không phải của lần chạy: chạy lại với tốc độ hay lỗi khác thì không phải hỏi CAD lần nữa.
  const tips = new Map();
  const find = (run) => { const x = kept.get(run); if (!x) throw Object.assign(new Error('Không còn giữ lần chạy này. Gọi lab_run_axis với đúng cấu hình cũ sẽ ra lại đúng mã đó.'), { code: 'run-gone' }); return x; };
  const drive = async (args, signal) => {
    const { trace, text } = await pool.run((engine, s) => runAxis(engine, args, s), signal);
    const run = sha256(text);
    kept.delete(run);
    kept.set(run, { trace, text });
    if (kept.size > KEEP) kept.delete(kept.keys().next().value);
    return { run, trace, text };
  };
  /** Ghép tư thế vừa gửi vào những gì đã biết về đúng đầu công tác này của đúng cơ cấu này. */
  const learn = (contentHash, tool_, sent, poses) => {
    const id = `${contentHash} ${tool_ ?? ''}`;
    const known = tips.get(id) ?? new Map();
    if (sent && sent.rows.length !== sent.count) throw Object.assign(new Error(`grid có ${sent.rows.length} hàng, count là ${sent.count}. Chép nguyên atGrid, không bỏ hàng nào`), { code: 'bad-grid' });
    const rows = [...(sent?.rows.map((p, k) => [mod360(sent.from + (k * sent.num) / sent.den), ...(p ?? [])]) ?? []), ...poses];
    for (const [deg, ...p] of rows) {
      const was = known.get(key(deg));
      // Một góc của một cơ cấu chỉ có một tư thế. Hai lời khác nhau là lẫn hai đầu đo hoặc hai mô hình: bỏ cả, không chọn hộ.
      if (was && p.length && was.length > 1 && p.some((v, i) => Math.abs(v - was[i + 1]) > 1e-6)) { tips.delete(id); throw Object.assign(new Error(`Ở ${deg}° tư thế vừa gửi khác tư thế đã nhận của cùng cơ cấu. Đã bỏ hết các tư thế của cơ cấu này; gửi lại từ đầu, của đúng một đầu công tác`), { code: 'pose-conflict' }); }
      known.set(key(deg), [deg, ...p]);
    }
    tips.delete(id);
    tips.set(id, known);
    if (tips.size > KEEP) tips.delete(tips.keys().next().value);
    return known;
  };
  const spread = (rows, most) => { const n = Math.max(1, Math.ceil((rows.length - 1) / (most - 1))); return rows.filter((_, i) => i % n === 0 || i === rows.length - 1); };

  tool('lab_run_axis', 'Chạy trục mô phỏng: firmware thật phát STEP/DIR, mô hình cơ cấu đi theo từng sườn xung, công tắc gốc đọc góc của mô hình. Trả bản tóm tắt, mã run và lưới góc để hỏi CAD một lần. Cùng cấu hình thì luôn ra cùng một trace. Gọi rồi chờ, không cần hỏi lại: thường vài giây, quá ' + TIMEOUT_S + ' giây thì dừng và báo timeout. Cả chương trình không quá ' + LIMITS.simulatedSeconds + ' giây mô phỏng, kể cả lượt về gốc; dài hơn bị từ chối trước khi chạy. ' + HOMING + '.', config, summaryShape, async (args, signal) => {
    const at = performance.now();
    const { run, trace: t } = await drive(args, signal);
    return {
      run, schema: RUN_SCHEMA, status: STATUS, simulated: true, physicallyMeasured: false, config: t.config, refused: t.refused, results: t.results, final: t.final, audit: audit(t), commandSha256: t.commandSha256,
      counts: { steps: t.rows.length, events: t.events.length, simulatedUs: Math.max(0, ...t.results.map((r) => r.toUs)) }, columns: COLUMNS, rows: spread(t.rows, 25), engineSha256: t.engineSha256, boardSha256: t.boardSha256, elfSha256: t.elfSha256,
      angles: gridOf(t), waited: { tookMs: Math.round(performance.now() - at), atMostSeconds: timeoutMs / 1000, simulatedAtMostSeconds: LIMITS.simulatedSeconds }, before: t.config.program.some((o) => o.do === 'home') ? [HOMING] : [],
    };
  });

  tool('lab_read_axis_run', `Đọc một phần của lần chạy đã có, tối đa ${PAGE} hàng mỗi lần. what: steps là mỗi xung một hàng; events là từng sườn chân; angles là các góc cần tư thế, ít khi phải đọc: lab_run_axis đã trả sẵn chúng thành một lưới.`, {
    run: hash, what: z.enum(['steps', 'events', 'angles']), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(PAGE).default(100), every: z.number().int().min(1).max(6400).default(1).describe('Lấy thưa: mỗi chừng này hàng một hàng'),
  }, { run: hash, what: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.union([num, z.string()]).nullable())), total: num, next: maybe }, async ({ run, what, offset, limit, every }) => {
    const { trace: t } = find(run);
    const [columns, all] = {
      steps: [COLUMNS, t.rows], events: [['tUs', 'pin', 'level'], t.events],
      angles: [['deg'], anglesOf(t).map((g) => [g])],
    }[what];
    const thin = every === 1 ? all : all.filter((_, i) => i % every === 0);
    const rows = thin.slice(offset, offset + limit);
    return { run, what, columns: [...columns], rows, total: thin.length, next: offset + rows.length < thin.length ? offset + rows.length : null };
  });

  tool('lab_report_axis_run', `Báo cáo từng tầng của một lần chạy trên một cơ cấu. Tư thế đầu công tác do CAD giải: đưa angles.grid của lab_run_axis cho cad_path_check rồi chép nguyên atGrid vào grid ở đây, cả vòng trong một lần gọi. Tư thế được nhớ theo cơ cấu, nên chạy lại với tốc độ hay lỗi khác thì khỏi gửi lại. Thiếu góc nào thì báo cáo nói thiếu, không nội suy. Lưới 3200 góc dài khoảng 90 KB: client không có chỗ chạy mã để chép thì nên nhờ người dùng bấm Chạy ở màn Trục và firmware, trang tự hỏi cả hai bên. Chấm theo thời gian cần đúng một lượt turn liền từ 0°, ít nhất ba vòng. onPath nói đầu công tác có đi đúng đường, onTime nói chương trình có xong đủ và đúng hẹn; đạt là cả hai. Đi ngang trên cao phải từ ${TIMED.zClear} mm trở lên tính từ mặt vẽ, dù đề khai thấp hơn.`, {
    run: hash, mechanism: z.strictObject({ contentHash: hash, targetSha256: hash.nullable().default(null), proofSha256: hash.nullable().default(null), packageSha256: hash.nullable().default(null), revision: z.string().max(20).nullable().default(null) }).describe('Mã của đúng bản cơ cấu đã giải, lấy từ câu trả lời của CAD'),
    grid: grid.nullable().default(null).describe('atGrid của cad_path_check, nguyên văn'),
    poses: z.array(z.array(num).length(4)).max(GRID).default([]).describe('Góc lẻ ngoài lưới, hoặc gửi dần thay cho grid. Mỗi góc một hàng [độ, x, y, z] của đầu công tác, mm, trong trục tọa độ của khung'),
    target: z.record(z.string(), z.unknown()).nullable().default(null).describe(`Đường mục tiêu ${TARGET_SCHEMA}, nguyên văn`),
    proof: z.strictObject({ status: z.enum(['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED']), xyMmPerDeg: num.nonnegative().nullable().default(null).describe('proof.fastest.xyMmPerDeg của cad_path_check; brief thì không có') }).nullable().default(null).describe('Phần kết luận của hsa.path-proof/v1. Mạch Lab chép lại, không tự kiểm'),
    scope: z.record(z.string(), z.unknown()).nullable().default(null).describe(`${SCOPE_SCHEMA} trong câu trả lời của cad_path_check, nguyên văn: phần nào của máy không được chấm. Thiếu nó thì không lập ${INTEGRATION_SCHEMA}`),
    programs: z.strictObject({ cad3dCommit: z.string().max(80), labCommit: z.string().max(80), contractSha256: hash }).nullable().default(null).describe('Bỏ trống. Bản đóng gói tự biết mã của nó, và mã khác thì bị từ chối. Chỉ dùng khi chạy từ mã nguồn, và câu trả lời ghi rõ đó là lời của người gọi'),
  }, {
    run: hash, overall: z.enum(['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED']), layers: z.record(z.string(), z.unknown()), wider: z.array(z.string()).describe('Ngưỡng mà đường mục tiêu khai rộng hơn chính sách. Vẫn chấm theo chính sách, không theo số đó'), angles: z.strictObject({ asked: num, missing: num }), missing: z.array(num).describe('Vài góc đầu còn thiếu'), schedule: z.boolean(), physicallyMeasured: z.literal(false),
    trace: z.strictObject({ schema: z.literal(TRACE_SCHEMA), id: z.string(), sha256: hash, bytes: num, events: num, configSha256: hash }).nullable().describe('Trace trao đổi với CAD; null là cơ cấu này không có đường mục tiêu hoặc lần chạy không về gốc được'), traceProblem: z.string().nullable(),
    onPath: z.enum(['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED']), onTime: z.enum(['PASS', 'FAIL', 'INCONCLUSIVE', 'BLOCKED']),
    integration: z.record(z.string(), z.unknown()).nullable(), integrationProblem: z.string().nullable(), programsFrom: z.enum(['build', 'caller']).nullable(),
    outside: z.strictObject({ says: z.array(z.string()), notJudged: z.array(z.strictObject({ part: z.string(), probes: z.array(z.string()) })).nullable(), otherProbes: z.array(z.strictObject({ probe: z.string(), part: z.string() })).nullable(), unverifiedJoints: z.array(z.string()).nullable() }).describe('Điều mà không lời đạt nào ở đây nói tới. Nói lại cho người dùng, nhất là phần CHƯA CHẤM'),
  }, async ({ run, mechanism, grid: sent, poses, target, proof, programs, scope }) => {
    const { trace: t } = find(run);
    const goal = target && readTarget(target);
    const said = scope && readScope(scope, { contentHash: mechanism.contentHash, ...(goal && { tool: goal.tool, frame: goal.frame }) });
    if (build && programs && Object.keys(build).some((k) => build[k] !== programs[k])) throw Object.assign(new Error(`programs không phải của bản đang chạy: bản này là CAD3D ${build.cad3dCommit}, Mạch Lab ${build.labCommit}, hợp đồng ${build.contractSha256}. Bỏ trống mục đó`), { code: 'programs-mismatch' });
    const made_ = build ?? programs;
    const known = learn(mechanism.contentHash, goal?.tool ?? said?.sheet.tool ?? null, sent, poses);
    const poseOf = poseTable([...known.values()]);
    const told = report(t, { poseOf: known.size ? poseOf : null, target, proof: proof && { status: proof.status, fastest: proof.xyMmPerDeg === null ? null : { xyMmPerDeg: proof.xyMmPerDeg } } });
    let made = null;
    let traceProblem = mechanism.targetSha256 ? null : 'Cơ cấu này không có đường mục tiêu nên chưa lập được trace trao đổi';
    if (!traceProblem) try { made = driveTrace(t, mechanism, sha256); } catch (e) { if (!e.code) throw e; traceProblem = e.message; }
    const names = made && { schema: TRACE_SCHEMA, id: made.trace.id, sha256: sha256(made.text), bytes: Buffer.byteLength(made.text), events: made.trace.events.length, configSha256: made.trace.source.configSha256 };
    const { contentHash, targetSha256, proofSha256, packageSha256, revision } = mechanism;
    const integrationProblem = [
      !made && 'chưa có trace trao đổi', !(proofSha256 && packageSha256 && revision) && 'thiếu mã của bằng chứng, của gói hoặc tên mốc: cần hồ sơ đã xuất từ mốc đã duyệt',
      !said && `thiếu scope (${SCOPE_SCHEMA}) của cad_path_check`, !made_ && 'chạy từ mã nguồn nên không biết mã của hai phần mềm',
    ].filter(Boolean).join('; ') || null;
    return {
      run, overall: told.overall, layers: told.layers, wider: told.wider, angles: told.angles, missing: anglesOf(t).filter((g) => !poseOf(g)).slice(0, 10), schedule: told.schedule, physicallyMeasured: false, trace: names, traceProblem,
      onPath: told.layers.total.verdicts?.onPath ?? 'BLOCKED', onTime: told.layers.total.verdicts?.onTime ?? 'BLOCKED',
      outside: { says: [...scopeSays(said), HOMING, 'Mã của cơ cấu, đường mục tiêu, tư thế và lời PASS của bằng chứng là do người gọi đưa vào. Mạch Lab chưa mở hồ sơ để so; việc đó là của bộ chấm lại từ hồ sơ.'], notJudged: said?.outputs ?? null, otherProbes: said?.watched ?? null, unverifiedJoints: said?.sheet.unverifiedJoints ?? null }, integrationProblem, programsFrom: build ? 'build' : programs ? 'caller' : null,
      integration: !integrationProblem ? integration(told, { proof: { sha256: proofSha256, packageSha256, contentHash, targetSha256, revision }, programs: made_, scope: said.sheet, traces: [named(made.trace, `${made.trace.id}.json`, names.sha256)] }).doc : null,
    };
  });

  tool('lab_verify_axis_run', 'Chạy lại từ đầu theo cấu hình rồi so SHA-256 của trace với mã đã ghi. Khác một byte là không khớp.', { ...config, run: hash }, { ok: z.boolean(), status: z.enum(['match', 'mismatch']), message: z.string(), run: hash.describe('Mã của lần chạy lại') }, async ({ run, ...args }, signal) => {
    const again = await drive(args, signal);
    const ok = again.run === run;
    return { ok, status: ok ? 'match' : 'mismatch', message: ok ? 'Chạy lại ra đúng từng byte.' : 'Trace chạy lại khác mã đã ghi: cấu hình, engine, bo hoặc firmware không phải bản đó, hoặc trace đã bị sửa.', run: again.run };
  });

  return {
    dispose: () => pool.dispose(),
    about: { status: STATUS, contract: RUN_SCHEMA, exchange: [TRACE_SCHEMA, INTEGRATION_SCHEMA], stepsPerTurn: [...LIMITS.stepsPerTurn], maxStepsPerSecond: 5000, maxSimulatedSeconds: LIMITS.simulatedSeconds, timeoutSeconds: timeoutMs / 1000, keptRuns: KEEP, elfSha256: axisLab.release.elfSha256, boardSha256: axisLab.release.boardSha256 },
    contracts: [{ schema: RUN_SCHEMA, version: RUN_VERSION, produces: true }, { schema: TRACE_SCHEMA, version: 1, produces: true }, { schema: TARGET_SCHEMA, version: 1, produces: false }, { schema: INTEGRATION_SCHEMA, version: 3, produces: true }, { schema: SCOPE_SCHEMA, version: 1, produces: false }],
  };
}
