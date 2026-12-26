// SPDX-License-Identifier: MIT
// Công cụ MCP của trục mô phỏng: chạy, đọc lại từng phần, và chạy lại để đối chiếu mã băm. Một lần chạy dài
// có hàng nghìn sườn, nên câu trả lời chỉ mang bản tóm tắt; phần còn lại đọc theo trang bằng mã `run`.
import * as z from 'zod/v4';
import { sha256 } from '../tools/lab-files.mjs';
import { COLUMNS, DRIVE_SCHEMA, DRIVE_VERSION, LIMITS, audit } from '../truc/drive-trace.js';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';
import { EnginePool } from './pool.mjs';

const KEEP = 8; // số lần chạy giữ lại trong bộ nhớ
const PAGE = 400;
const TIMEOUT_S = 55;
export const AXIS_TOOLS = ['lab_run_axis', 'lab_read_axis_run', 'lab_verify_axis_run'];
const STATUS = 'Mô phỏng: firmware ATmega328P thật chạy trong engine LabWired, trục và công tắc gốc là mô hình số. Không cổng COM, không động cơ, không phép đo thật.';

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const num = z.number();
const maybe = num.nullable();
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
  run: hash.describe('SHA-256 của toàn bộ trace; dùng để đọc tiếp và để đối chiếu'), schema: z.literal(DRIVE_SCHEMA), status: z.string(), simulated: z.literal(true), physicallyMeasured: z.literal(false),
  config: z.record(z.string(), z.unknown()), refused: z.strictObject({ outcome: z.string(), reason: z.string() }).nullable(), results: z.array(result),
  final: z.strictObject({ homed: z.boolean(), position: maybe, powered: z.boolean(), home: num, modelDegMod360: num }).describe('homed và position là điều bộ điều khiển biết; modelDegMod360 chỉ mô phỏng biết'),
  audit: z.strictObject({
    seenBy: z.string(), lostSteps: num, firstLostUs: maybe, worst: z.strictObject({ offDeg: num, tUs: num, commandDeg: num }).nullable(),
    controller: z.strictObject({ noticed: z.boolean(), reason: z.string().nullable(), atUs: maybe, delayUs: maybe, homedAgain: z.boolean() }),
  }),
  commandSha256: hash.describe('Chỉ gồm lệnh và sườn STEP, DIR, EN: mất bước trong mô hình không làm nó đổi, chừng nào bộ điều khiển chưa nhận ra'),
  counts: z.strictObject({ steps: num, events: num, simulatedUs: num }), columns: z.array(z.string()), rows: z.array(row).describe('Vài hàng rải đều; đọc đủ bằng lab_read_axis_run'),
  engineSha256: hash, boardSha256: hash, elfSha256: hash,
};

export function axisTools(tool, lab) {
  const axisLab = readAxisLab(lab);
  const pool = new EnginePool(() => axisEngine({ lab: axisLab, watchdogMs: TIMEOUT_S * 1000 }), { size: 1, maxWaiting: 4, timeoutMs: TIMEOUT_S * 1000 });
  const kept = new Map();
  const drive = async (args, signal) => {
    const { trace, text } = await pool.run((engine, s) => runAxis(engine, args, s), signal);
    const run = sha256(text);
    kept.delete(run);
    kept.set(run, { trace, text });
    if (kept.size > KEEP) kept.delete(kept.keys().next().value);
    return { run, trace, text };
  };
  const spread = (rows, most) => { const n = Math.max(1, Math.ceil((rows.length - 1) / (most - 1))); return rows.filter((_, i) => i % n === 0 || i === rows.length - 1); };

  tool('lab_run_axis', 'Chạy trục mô phỏng: firmware thật phát STEP/DIR, mô hình cơ cấu đi theo từng sườn xung, công tắc gốc đọc góc của mô hình. Trả bản tóm tắt và mã run. Cùng cấu hình thì luôn ra cùng một trace.', config, summaryShape, async (args, signal) => {
    const { run, trace: t } = await drive(args, signal);
    return {
      run, schema: DRIVE_SCHEMA, status: STATUS, simulated: true, physicallyMeasured: false, config: t.config, refused: t.refused, results: t.results, final: t.final, audit: audit(t), commandSha256: t.commandSha256,
      counts: { steps: t.rows.length, events: t.events.length, simulatedUs: Math.max(0, ...t.results.map((r) => r.toUs)) }, columns: COLUMNS, rows: spread(t.rows, 25), engineSha256: t.engineSha256, boardSha256: t.boardSha256, elfSha256: t.elfSha256,
    };
  });

  tool('lab_read_axis_run', `Đọc một phần của lần chạy đã có, tối đa ${PAGE} hàng mỗi lần. what: steps là mỗi xung một hàng; events là từng sườn chân; angles là các góc trong một vòng để hỏi CAD bằng cad_motion_solve, mỗi góc một lần.`, {
    run: hash, what: z.enum(['steps', 'events', 'angles']), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(PAGE).default(100), every: z.number().int().min(1).max(6400).default(1).describe('Lấy thưa: mỗi chừng này hàng một hàng'),
  }, { run: hash, what: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.union([num, z.string()]).nullable())), total: num, next: maybe }, async ({ run, what, offset, limit, every }) => {
    const { trace: t } = kept.get(run) ?? {};
    if (!t) throw Object.assign(new Error('Không còn giữ lần chạy này. Gọi lab_run_axis với đúng cấu hình cũ sẽ ra lại đúng mã đó.'), { code: 'run-gone' });
    const [columns, all] = {
      steps: [COLUMNS, t.rows], events: [['tUs', 'pin', 'level'], t.events],
      angles: [['deg'], [...new Set(t.rows.filter((r) => r[1] !== null).flatMap((r) => [r[COLUMNS.indexOf('commandDegMod360')], r[COLUMNS.indexOf('modelDegMod360')]]))].toSorted((a, b) => a - b).map((g) => [g])],
    }[what];
    const thin = every === 1 ? all : all.filter((_, i) => i % every === 0);
    const rows = thin.slice(offset, offset + limit);
    return { run, what, columns: [...columns], rows, total: thin.length, next: offset + rows.length < thin.length ? offset + rows.length : null };
  });

  tool('lab_verify_axis_run', 'Chạy lại từ đầu theo cấu hình rồi so SHA-256 của trace với mã đã ghi. Khác một byte là không khớp.', { ...config, run: hash }, { ok: z.boolean(), status: z.enum(['match', 'mismatch']), message: z.string(), run: hash.describe('Mã của lần chạy lại') }, async ({ run, ...args }, signal) => {
    const again = await drive(args, signal);
    const ok = again.run === run;
    return { ok, status: ok ? 'match' : 'mismatch', message: ok ? 'Chạy lại ra đúng từng byte.' : 'Trace chạy lại khác mã đã ghi: cấu hình, engine, bo hoặc firmware không phải bản đó, hoặc trace đã bị sửa.', run: again.run };
  });

  return {
    dispose: () => pool.dispose(),
    about: { status: STATUS, contract: DRIVE_SCHEMA, stepsPerTurn: [...LIMITS.stepsPerTurn], maxStepsPerSecond: 5000, maxSimulatedSeconds: LIMITS.simulatedSeconds, timeoutSeconds: TIMEOUT_S, keptRuns: KEEP, elfSha256: axisLab.release.elfSha256, boardSha256: axisLab.release.boardSha256 },
    contract: { schema: DRIVE_SCHEMA, version: DRIVE_VERSION, produces: true },
  };
}
