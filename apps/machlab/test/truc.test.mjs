// SPDX-License-Identifier: MIT
// Trục mô phỏng: firmware thật trong engine, mô hình cơ cấu và công tắc gốc đứng ngoài nó. Cơ cấu mẫu ở đây
// là X = 12·cos θ, tính riêng trong phép thử; trục không biết gì về nó.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, describe, test } from 'node:test';
import { CSV, LIMITS, audit, plan } from '../truc/drive-trace.js';
import { HZ, REPLY_BUDGET } from '../truc/truc-bench.js';
import { SLOW_MS } from './cham.mjs';
import { axisEngine, readAxisLab, runAxis } from '../truc/files.mjs';

const lab = readAxisLab();
// Vài máy chạy song song: mỗi lần chạy độc lập và luôn ra cùng một kết quả.
const engines = Array.from({ length: 3 }, () => axisEngine({ lab, watchdogMs: SLOW_MS }));
after(() => { for (const e of engines) e.dispose(); });
let turn = 0;
const run = (config) => runAxis(engines[(turn += 1) % engines.length], { stepsPerTurn: 800, speedDegPerS: 360, ...config });
const HOME = { do: 'home' };
const go = (steps, more) => ({ do: 'move', steps, ...more });
const col = (t, name) => t.rows.map((r) => r[t.columns.indexOf(name)]);
const x = (deg) => 12 * Math.cos((deg * Math.PI) / 180);
const outcomes = (t) => t.results.map((r) => (r.reason ? `${r.outcome}:${r.reason}` : r.outcome));
const quarter = { program: [HOME, go(200)] };

describe('trục mô phỏng', { concurrency: 3 }, () => {
  test('không lỗi: 200 xung đưa trục tới đúng 90°, lệnh và mô hình trùng nhau', async () => {
    const { trace: t, text } = await run(quarter);
    assert.deepEqual(outcomes(t), ['homed', 'done']);
    assert.equal(t.rows.length, 400);
    assert.deepEqual(t.rows.at(-1).slice(1, 6), [200, 90, 90, 90, 90]);
    assert.deepEqual(t.final, { homed: true, position: 200, powered: true, home: 0, modelDegMod360: 90 });
    assert.deepEqual([audit(t).lostSteps, audit(t).worst.offDeg, audit(t).controller.noticed], [0, 0, false]);
    assert.ok(Math.abs(x(90) - x(t.rows.at(-1)[4])) < 1e-12);
    // Trước khi về gốc, bộ điều khiển không biết mình ở đâu: null, không phải 0.
    assert.ok(col(t, 'commandStep').slice(0, 199).every((v) => v === null));
    assert.deepEqual([t.physicallyMeasured, t.simulated, t.schema], [false, true, 'machlab.axis-run']);
    // Đếm lại từ sườn chân, không từ cột nào.
    assert.equal(t.events.filter(([, c, v]) => c === 'STEP' && v).length, 400);
    assert.ok(t.events.every(([us], i) => Number.isInteger(us) && (!i || us >= t.events[i - 1][0])));
    // Nhịp đều, đúng tốc độ: 1250 µs mỗi bước ở 360°/s.
    const at = col(t, 'tUs').slice(200);
    assert.ok(at.every((v, i) => !i || Math.abs(v - at[i - 1] - 1250) <= 1));
    assert.equal(JSON.stringify((await run(quarter)).trace), text.trimEnd(), 'chạy lại ra đúng từng byte');
    assert.equal(CSV(t).split('\n').length, 402);
  });

  test('mất một bước sau xung thứ 50: lệnh không đổi một byte, đầu trượt lệch 0,09425 mm ở 90°', async () => {
    const [{ trace: a }, { trace: b }] = await Promise.all([run(quarter), run({ ...quarter, fault: { kind: 'lost_steps', afterPulse: 50, count: 1 } })]);
    assert.equal(b.commandSha256, a.commandSha256);
    assert.deepEqual(b.results.map((r) => r.reply), a.results.map((r) => r.reply));
    const last = b.rows.at(-1);
    assert.deepEqual([last[1], last[2], last[4]], [200, 90, 89.55]);
    assert.ok(Math.abs(Math.abs(x(last[4]) - x(last[2])) - 0.09425) < 5e-6);
    const { lostSteps, firstLostUs, controller } = audit(b);
    assert.deepEqual([lostSteps, controller.noticed, controller.delayUs], [1, false, null], 'giữa vòng, firmware không thể biết');
    assert.equal(firstLostUs, b.rows[250][0]);
  });

  test('mất một bước rồi đi qua gốc: firmware đo được lệch một bước, dưới ngưỡng nên không dừng', async () => {
    const { trace: t } = await run({ program: [HOME, go(816)], fault: { kind: 'lost_steps', afterPulse: 50, count: 1 } });
    assert.deepEqual([outcomes(t)[1], t.results[1].homeCrossings, t.results[1].homeOffsetSteps, t.final.homed], ['done', 1, 1, true]);
  });

  test('mất nhiều bước: chỉ biết khi gặp gốc, lúc đó mất gốc và từ chối đi; về gốc lại thì hết lệch', async () => {
    const { trace: t } = await run({ program: [HOME, go(200), go(800), go(8), HOME, go(200)], fault: { kind: 'lost_steps', afterPulse: 50, count: 5 } });
    assert.deepEqual(outcomes(t), ['homed', 'done', 'failed:home_not_where_expected', 'refused:not_homed', 'homed', 'done']);
    const { controller, worst, lostSteps } = audit(t);
    assert.deepEqual([lostSteps, worst.offDeg, controller.noticed, controller.homedAgain], [5, -2.25, true, true]);
    assert.ok(controller.delayUs > 700 * 1250, 'phát hiện trễ gần một vòng');
    assert.deepEqual(t.rows.at(-1).slice(1, 6), [200, 90, 90, 90, 90]);
    assert.ok(Math.abs(x(90 - 2.25) - x(90)) > 0.4, 'quá dung sai');
  });

  test('công tắc hỏng: không bao giờ báo đã về gốc', async () => {
    const [a, b, c] = await Promise.all([
      run({ program: [HOME, go(8)], fault: { kind: 'home_stuck', level: 0, afterPulse: -1 } }),
      run({ program: [HOME, go(8)], fault: { kind: 'home_stuck', level: 1, afterPulse: -1 } }),
      run({ program: [HOME, go(808)], fault: { kind: 'home_stuck', level: 0, afterPulse: 300 } })]);
    assert.deepEqual(outcomes(a.trace), ['failed:home_not_found', 'refused:not_homed']);
    assert.deepEqual(outcomes(b.trace), ['failed:home_stuck', 'refused:not_homed']);
    assert.deepEqual(outcomes(c.trace), ['homed', 'failed:home_not_where_expected']);
    for (const { trace: t } of [a, b, c]) assert.deepEqual([t.final.homed, t.final.position], [false, null]);
  });

  test('về gốc từ nhiều chỗ: trong vùng gốc, sát hai bên, và lệch lưới bước', async () => {
    for (const startDeg of [0, 4.5, -0.45, 180]) {
      const { trace: t } = await run({ startDeg, program: [HOME, go(8)] });
      assert.deepEqual([outcomes(t), t.final.modelDegMod360], [['homed', 'done'], 3.6], String(startDeg));
    }
    // Gốc chỉ đúng tới một bước: trục đứng lệch lưới 0,2° thì sau khi về gốc vẫn lệch, và bộ điều khiển không biết.
    const { trace: t } = await run({ startDeg: -90.2, program: [HOME, go(8)] });
    assert.deepEqual([t.final.homed, audit(t).worst.offDeg], [true, 0.25]);
  });

  test('ba vòng, qua 0°, quay ngược: góc cộng dồn và góc trong vòng là hai cột', async () => {
    const { trace: t } = await run({ stepsPerTurn: 200, speedDegPerS: 1080, program: [HOME, { do: 'turn', degrees: 1080 }, go(-250)] });
    assert.deepEqual(t.results.slice(1).map((r) => [r.outcome, r.position, r.homeCrossings, r.homeOffsetSteps]), [['done', 600, 3, 0], ['done', 350, 2, 0]], 'rời 600 về phía âm cũng là một lần qua gốc');
    const row = t.rows.find((r) => r[1] === 401);
    assert.deepEqual(row.slice(1, 6), [401, 721.8, 1.8, 721.8, 1.8]);
    assert.deepEqual(t.rows.at(-1).slice(1, 6), [350, 630, 270, 630, 270]);
  });

  test('dừng giữa chừng giữ gốc; khởi động lại và ngắt điện thì mất gốc', async () => {
    const { trace: t } = await run({ program: [HOME, go(400, { stopAfter: 120 }), { do: 'restart' }, go(8), HOME, { do: 'power', on: false }, go(8), { do: 'power', on: true }, go(8)] });
    assert.deepEqual(outcomes(t), ['homed', 'stopped', 'restarted', 'refused:not_homed', 'homed', 'done', 'refused:not_powered', 'done', 'refused:not_homed']);
    assert.ok(t.results[1].steps >= 120 && t.results[1].steps <= 122);
    assert.equal(t.final.homed, false);
  });

  test('quá tốc độ: chính firmware từ chối, không xung nào được phát', async () => {
    const { trace: t } = await run({ stepsPerTurn: 6400, speedDegPerS: 300 });
    assert.deepEqual([t.refused, t.results, t.rows, t.final.homed], [{ outcome: 'refused', reason: 'too_fast' }, [], [], false]);
  });

  test('hủy được giữa chừng, và máy dùng tiếp được', async () => {
    const stop = new AbortController();
    const asked = runAxis(engines[0], { stepsPerTurn: 800, speedDegPerS: 360, program: [HOME, go(1600)] }, stop.signal);
    setTimeout(() => stop.abort(), 200);
    await assert.rejects(asked, { code: 'cancelled' });
  });
});

test('chương trình được nhận thì chạy được tới hết: ba vòng chậm và lần đứng yên dài nhất không bị coi là firmware câm', async () => {
  const [slow, still] = await Promise.all([
    runAxis(engines[0], { stepsPerTurn: 800, speedDegPerS: 180, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] }),
    runAxis(engines[1], { stepsPerTurn: 200, speedDegPerS: 360, program: [{ do: 'home' }, { do: 'wait', ms: LIMITS.waitMs }] }),
  ]);
  assert.deepEqual([slow.trace.results.at(-1).outcome, still.trace.results.at(-1).outcome], ['done', 'done']);
  assert.ok(slow.trace.results.at(-1).toUs > 6e6 && still.trace.results.at(-1).toUs > 5e6);
  assert.ok(REPLY_BUDGET > LIMITS.simulatedSeconds * HZ);
});

test('cấu hình sai bị từ chối trước khi chạy, không làm tròn thầm', () => {
  const ok = { stepsPerTurn: 800, speedDegPerS: 360 };
  for (const [more, say] of [[{ stepsPerTurn: 801 }, /bội của 8/], [{ stepsPerTurn: 100 }, /bội của 8/], [{ speedDegPerS: 0 }, /Tốc độ/], [{ speedDegPerS: 1 }, /Tốc độ/], [{ homeWindowDeg: 90 }, /Vùng công tắc/], [{ program: [] }, /Chương trình/], [{ program: [{ do: 'turn', degrees: 1 }] }, /không phải số bước nguyên/], [{ program: [{ do: 'move', steps: 0 }] }, /khác 0/], [{ program: [{ do: 'gcode' }] }, /Không có việc/], [{ program: [{ do: 'turn', degrees: 3600 }] }, /giây mô phỏng/], [{ fault: { kind: 'x', afterPulse: 1 } }, /Lỗi tiêm/]]) assert.throws(() => plan({ ...ok, ...more }), say, JSON.stringify(more));
  assert.deepEqual(plan(ok).setup, ['N800', 'V2500', 'P1']);
});

test('trace mang mã băm của đúng engine, bo và firmware đã chạy', async () => {
  const { trace: t } = await run(quarter);
  const { release } = lab;
  assert.deepEqual([t.engineSha256, t.elfSha256, t.boardSha256], [release.engine.wasmSha256, release.elfSha256, release.boardSha256]);
  assert.match(t.commandSha256, /^[0-9a-f]{64}$/);
  assert.equal(createHash('sha256').update(lab.elf).digest('hex'), t.elfSha256);
});
