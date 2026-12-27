// SPDX-License-Identifier: MIT
// Từng điều kiện theo thời gian, thử riêng. Bản ghi ở đây TỰ VIẾT, không do firmware phát: nó cần những lúc
// phát xung mà firmware đúng không bao giờ phát. Tư thế là chính đường mục tiêu cộng một sai lệch biết trước.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anglesOf, poseTable, readTarget, report, targetAt } from '../truc/bao-cao.js';

const P = { A: [-4, -2], B: [-2, 2], C: [0, 1], D: [1, -1], E: [4, 1] };
const ROWS = [[30, 'A', 0, 'lower'], [60, 'B', 0, 'draw'], [90, 'C', 0, 'draw'], [120, 'C', 2.5, 'lift'], [150, 'D', 2.5, 'travel'], [180, 'D', 0, 'lower'], [210, 'E', 0, 'draw'], [240, 'E', 2.5, 'lift'], [330, 'A', 2.5, 'travel'], [360, 'A', 2.5, 'dwell']];
const made = (rows, more = {}) => ({
  schema: 'hsa.path-target/v1', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
  start: { angle: 0, at: [...P.A, 2.5] }, segments: rows.map(([to, p, z, kind]) => ({ kind, to, at: [...P[p], z] })), ...more,
});
const TARGET = made(ROWS);
/** Cùng bài, không có khoảng dừng cuối: lúc hết vòng đầu bút còn đang về, nên lệch pha ở đó mới thấy được. */
const NO_REST = made([...ROWS.slice(0, -2), [360, 'A', 2.5, 'travel']]);
const PROOF = { status: 'PASS', fastest: { xyMmPerDeg: (Math.sqrt(20) * 1.875) / 30 } };
const COLUMNS = ['tUs', 'commandStep', 'commandDeg', 'commandDegMod360', 'modelDeg', 'modelDegMod360', 'home', 'stepLost'];
const round = (v) => Math.round(v * 1e9) / 1e9;
const mod = (v) => ((v % 360) + 360) % 360;

/** `late(k)` là xung thứ k tới trễ bao nhiêu micro giây; `off(k)` là mô hình hụt bao nhiêu bước sau xung đó. */
function fake({ spt = 3200, turns = 3, late = () => 0, off = () => 0, stopAt = null, startUs = 100000 } = {}) {
  const beat = 1e6 / spt;
  const rows = Array.from({ length: stopAt ?? spt * turns }, (_, i) => {
    const k = i + 1;
    const [c, m] = [k, k - off(k)].map((n) => round((n * 360) / spt));
    return [Math.round(startUs + k * beat) + late(k), k, c, mod(c), m, round(mod(m)), 0, 0];
  });
  const toUs = rows.at(-1)[0] + 10;
  return {
    columns: COLUMNS, rows, events: [], refused: null, config: { stepsPerTurn: spt, startDeg: 0, ticks: beat * 2, homeWindowDeg: 9 },
    results: [{ op: { do: 'home' }, outcome: 'homed', steps: 0, fromUs: 0, toUs: 10 }, { op: { do: 'turn', degrees: 360 * turns }, outcome: stopAt ? 'stopped' : 'done', steps: rows.length, fromUs: 20, toUs }],
  };
}
const judge = (run, { target = TARGET, bend = (p) => p, proof = PROOF, forget = null } = {}) => {
  const goal = readTarget(target);
  const table = anglesOf(run).filter((d) => d !== forget).map((d) => [d, ...bend(targetAt(goal, d).at, d, targetAt(goal, d))]);
  const told = report(run, { poseOf: poseTable(table), target, proof });
  return { ...told, checks: told.layers.total.checks };
};
const states = (checks) => Object.fromEntries(Object.entries(checks).filter(([, c]) => c.status !== 'PASS').map(([k, c]) => [k, c.status]));
const NAMES = ['order', 'xyMax', 'xyRms', 'zMax', 'zDrawing', 'zClear', 'xyLifting', 'closing', 'turns', 'phase', 'deadline'];
/** Cụm xung quanh bước 133 của vòng đầu tới trễ, đúng công thức của QC: lúc đó bút đang hạ. */
export const QC = (k) => Math.round(3000 * Math.max(0, 1 - Math.abs(k - 133) / 30));

test('P0: chỉ dời giờ một cụm xung khi bút đang hạ, Z lệch lịch quá 0,10 mm thì cả chuỗi KHÔNG ĐẠT', () => {
  const [good, bad] = [judge(fake()), judge(fake({ late: QC }))];
  assert.equal(good.overall, 'PASS', JSON.stringify(good.layers.total));
  assert.equal(bad.overall, 'FAIL', `cả chuỗi nói ${bad.overall}`);
  assert.ok(Math.abs(bad.checks.xyMax.value - good.checks.xyMax.value) < 1e-9, 'XY không đổi, nên không được bắt nhờ XY');
  assert.deepEqual([bad.layers.total.state, bad.overall], ['FAIL', 'FAIL']);
  assert.deepEqual(states(bad.checks), { zMax: 'FAIL' });
  assert.ok(bad.checks.zMax.value > 0.18 && bad.checks.zMax.value < 0.19, bad.checks.zMax.value);
  assert.ok(good.checks.zMax.value < 0.02);
  assert.match(bad.layers.total.why.join(' '), /Z lệch lịch/);
});

test('bảng điều kiện: đủ mục, mỗi mục có đơn vị, số, ngưỡng, chỗ xấu nhất và trạng thái', () => {
  const { checks } = judge(fake());
  assert.deepEqual(Object.keys(checks), NAMES);
  for (const [name, c] of Object.entries(checks)) {
    assert.deepEqual(Object.keys(c), ['status', 'unit', 'value', 'limit', 'bound', 'atUs', 'angleDeg', 'side', 'why'], name);
    assert.equal(c.status, 'PASS', name);
    if (name !== 'order') assert.ok(Number.isFinite(c.value) && Number.isFinite(c.limit), name);
  }
  assert.deepEqual([checks.xyMax.limit, checks.xyRms.limit, checks.zMax.limit, checks.zDrawing.limit, checks.zClear.limit, checks.xyLifting.limit, checks.closing.limit, checks.turns.limit, checks.phase.limit, checks.deadline.limit], [0.1, 0.05, 0.1, 0.05, 2, 0.05, 0.01, 3, 0, 313.5]);
  assert.deepEqual([checks.phase.unit, checks.deadline.unit], ['step', 'us']);
  assert.deepEqual([checks.turns.value, checks.xyMax.side, checks.zClear.bound, checks.xyMax.bound], [3, 'before', 'least', 'most']);
});

test('800 bước ở bài chuẩn: trượt vì XY, không vì điều khác', () => {
  const r = judge(fake({ spt: 800 }));
  assert.deepEqual([r.overall, states(r.checks)], ['FAIL', { xyMax: 'FAIL' }]);
  assert.ok(Math.abs(r.checks.xyMax.value - 0.12577) < 2e-4, r.checks.xyMax.value);
});

test('RMS chia cho đúng thời gian: trục trễ trọn một bước mang sai số răng cưa, không phải mẫu của lưới 1 ms', () => {
  // Trong một nhịp đầu bút đứng ở bước trước: bình phương trung bình là 1/3 bình phương quãng một bước, cộng dồn theo s'².
  // Trung bình của s'(u)² trên một đoạn là 10/7; mỗi đoạn đi quãng L trong w độ.
  const goal = readTarget(TARGET);
  for (const spt of [800, 3200]) {
    const step = 360 / spt;
    const want = Math.sqrt(goal.segments.reduce((sum, s) => { const w = s.toDeg - s.fromDeg; const L = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]); return sum + ((((L / w) * step) ** 2) / 3) * (10 / 7) * (w / 360); }, 0));
    const got = judge(fake({ spt })).checks.xyRms.value;
    assert.ok(Math.abs(got / want - 1) < 0.01, `${spt}: ${got} so với ${want}`);
  }
});

const inside = (kind, dx, dy, dz) => (p, d, at) => (at.kind === kind ? [p[0] + dx, p[1] + dy, p[2] + dz] : p);
test('từng điều kiện bị phạm riêng, sát hai phía của ngưỡng', () => {
  // Mỗi hàng: tên, cách bẻ, số ở phía đạt, số ở phía hỏng. Phần còn lại của bảng phải nguyên vẹn.
  const cases = [
    ['zDrawing', (v) => inside('draw', 0, 0, v), 0.0499, 0.0501],
    ['xyLifting', (v) => (p, d, at) => (['lift', 'lower'].includes(at.kind) ? [p[0] + v, p[1], p[2]] : p), 0.0499, 0.0501],
    ['zMax', (v) => (p, d, at) => (at.kind === 'travel' ? [p[0], p[1], p[2] + v] : p), 0.0999, 0.1001],
  ];
  for (const [name, how, ok, no] of cases) {
    assert.deepEqual(states(judge(fake(), { bend: how(ok) }).checks), {}, `${name} ở ${ok}`);
    const bad = judge(fake(), { bend: how(no) });
    assert.deepEqual([states(bad.checks), bad.overall], [{ [name]: 'FAIL' }, 'FAIL'], `${name} ở ${no}`);
    assert.ok(bad.layers.total.why.length === 1 && bad.checks[name].why, name);
  }
  // Khoảng nâng: mục tiêu đi chuyển ở ngay trên 2, nên thiếu khoảng nâng mà không lệch lịch quá 0,10.
  const low = made(ROWS.map(([to, p, z, kind]) => [to, p, z ? 2.05 : 0, kind]), { start: { angle: 0, at: [...P.A, 2.05] } });
  const down = (v) => (p, d, at) => (at.kind === 'travel' ? [p[0], p[1], v] : p);
  assert.deepEqual(states(judge(fake(), { target: low, bend: down(2) }).checks), {});
  assert.deepEqual(states(judge(fake(), { target: low, bend: down(1.9999) }).checks), { zClear: 'FAIL' });
});

test('XY quá ngưỡng ở một chỗ thì trượt cực đại; lệch nhỏ mà kéo dài thì trượt RMS', () => {
  const far = (v) => (p, d) => (d === 45 ? [p[0] + v, p[1], p[2]] : p);
  assert.deepEqual(states(judge(fake(), { bend: far(0.2) }).checks), { xyMax: 'FAIL' });
  // Chừa một độ quanh ranh giới đoạn: ở đó cùng một tư thế còn phải theo ngưỡng của lúc nhấc hạ.
  const all = (v) => (p, d, at) => (['draw', 'travel', 'dwell'].includes(at.kind) && d % 30 > 1 && d % 30 < 29 ? [p[0] + v, p[1], p[2]] : p);
  assert.deepEqual(states(judge(fake(), { bend: all(0.065) }).checks), { xyRms: 'FAIL' });
});

test('khép vòng đo ở đúng lúc hết vòng, theo góc thật của mô hình; sai một vòng rồi tự bù vẫn trượt', () => {
  // Vòng đầu hụt n bước ngay trước lúc hết vòng, rồi bù lại ngay sau. Chỗ đó đầu bút đi rất chậm nên mọi điều kiện khác vẫn đạt.
  const slip = (n) => (k) => (k > 3180 && k < 3220 ? n : 0);
  // Hụt 5 bước thì chỗ khép vẫn trong ngưỡng, và chỉ còn phép đếm bước ở cuối vòng nói trục đã mất đồng bộ.
  assert.deepEqual(states(judge(fake({ off: slip(5) }), { target: NO_REST }).checks), { phase: 'FAIL' });
  const bad = judge(fake({ off: slip(60) }), { target: NO_REST });
  assert.deepEqual(states(bad.checks), { closing: 'FAIL', phase: 'FAIL' });
  assert.ok(Math.abs(bad.checks.closing.atUs - 1100000) < 1, bad.checks.closing.atUs);
  // Mô hình quay thừa trọn một vòng: tư thế trùng, nhưng số vòng thật thì không.
  const extra = judge(fake({ off: (k) => (k >= 9000 ? -3200 : 0) }));
  assert.equal(extra.checks.order.status, 'FAIL');
});

test('chỉ được bảo quay một vòng: chưa kết luận; dừng sớm hay phát trễ: trượt', () => {
  const one = judge(fake({ turns: 1 }));
  assert.deepEqual([states(one.checks), one.overall], [{ turns: 'INCONCLUSIVE' }, 'INCONCLUSIVE']);
  const cut = judge(fake({ stopAt: 9000 }));
  assert.deepEqual([cut.checks.order.status, cut.checks.turns.status, cut.checks.turns.value, cut.overall], ['FAIL', 'FAIL', 2, 'FAIL'], 'được bảo quay ba vòng mà dừng sớm là trượt');
  assert.ok(cut.checks.xyMax.value > 1, 'trục đứng lại trong khi mục tiêu đi tiếp là lệch thật');
  // Chạy chậm dần: xung cuối vẫn là bước 9600 nhưng hết giờ rồi mới tới.
  const late = judge(fake({ late: (k) => (k > 9400 ? (k - 9400) * 400 : 0) }));
  assert.equal(late.checks.order.status, 'FAIL', 'đủ số bước ở sự kiện cuối không phải là đủ bước lúc hết vòng');
});

test('thiếu dữ liệu không thành đạt, và cũng không thành phản ví dụ', () => {
  const hole = judge(fake(), { forget: 200.25 });
  // Tầng hình học bị chặn và nêu đúng góc thiếu (hợp đồng vòng 11, layers.of.geometry); từng điều kiện thì đã xem mà chưa rõ.
  assert.deepEqual([hole.overall, hole.layers.geometry.state, hole.layers.total.state], ['BLOCKED', 'BLOCKED', 'INCONCLUSIVE']);
  assert.match(hole.layers.geometry.why.join(), /200,25/);
  assert.equal(hole.checks.zMax.status, 'INCONCLUSIVE');
  const both = judge(fake({ late: QC }), { forget: 200.25 });
  assert.deepEqual([both.checks.zMax.status, both.checks.xyMax.status, both.overall], ['FAIL', 'INCONCLUSIVE', 'FAIL'], 'thiếu một góc không che được phản ví dụ');
  const lost = fake();
  lost.rows.splice(500, 1);
  const again = fake();
  again.rows[500][0] = again.rows[499][0];
  const back = fake();
  back.rows[500][0] -= 2000;
  for (const [name, run] of Object.entries({ lost, again, back })) {
    const r = judge(run);
    assert.deepEqual([r.checks.order.status, r.layers.total.state], ['BLOCKED', 'BLOCKED'], name);
    assert.notEqual(r.overall, 'PASS', name);
    for (const c of Object.values(r.checks)) assert.ok(c.status !== 'PASS' && c.value === null, name);
  }
});

test('ngưỡng của đề chỉ được chặt hơn, không được nới', () => {
  const loose = { tolerance: { xyMax: 0.5, zMax: 0.5, zDrawing: 0.5, xyLifting: 0.5, xyRms: 0.5, closing: 0.5 }, levels: { clear: 1 } };
  const r = judge(fake({ late: QC }), { target: { ...TARGET, ...loose } });
  assert.deepEqual([states(r.checks), r.checks.zMax.limit, r.checks.zClear.limit], [{ zMax: 'FAIL' }, 0.1, 2]);
  assert.ok(r.wider.includes('zSchedule') && r.wider.includes('zTravel'));
  const tight = judge(fake(), { target: { ...TARGET, tolerance: { zMax: 0.01 } } });
  assert.deepEqual([states(tight.checks), tight.checks.zMax.limit], [{ zMax: 'FAIL' }, 0.01]);
});

test('không phải một lượt quay đều chiều dương từ 0° thì không có lịch chuẩn, nên không đạt', () => {
  const run = fake();
  run.results.push({ op: { do: 'turn', degrees: 90 }, outcome: 'done', steps: 800, fromUs: run.rows.at(-1)[0] + 20, toUs: run.rows.at(-1)[0] + 30 });
  run.rows.push([run.rows.at(-1)[0] + 25, 9601, 1080.1125, 0.1125, 1080.1125, 0.1125, 0, 0]);
  const r = judge(run);
  assert.deepEqual([r.schedule, r.layers.total.state], [false, 'BLOCKED']);
});

// Ở khoảng dừng cuối vòng, đầu công tác đứng yên. Trễ hay hụt ở đó thì XY, Z và khép XYZ đều không đổi một chút nào.
test('xung cuối trễ cả giây: chỉ hạn từng vòng thấy, và cả chuỗi KHÔNG ĐẠT', () => {
  const [good, bad] = [judge(fake()), judge(fake({ late: (k) => (k === 9600 ? 1e6 : 0) }))];
  assert.deepEqual([good.overall, bad.overall, states(bad.checks)], ['PASS', 'FAIL', { deadline: 'FAIL' }]);
  assert.deepEqual(['xyMax', 'zMax', 'closing'].map((n) => bad.checks[n].value), ['xyMax', 'zMax', 'closing'].map((n) => good.checks[n].value));
  assert.match(bad.layers.total.why.join(' '), /Xung cuối của vòng 3 lệch hạn 999999,5 µs, quá 313,5/);
});

test('hạn từng vòng: sát hai phía, ở mọi nhịp firmware phát được, và không vòng nào bù cho vòng khác', () => {
  for (const [spt, cycleUs] of [[200, 1e6], [800, 1e6], [3200, 1e6], [3200, 2e6], [6400, 2e6], [1600, 400000]]) {
    const beat = cycleUs / spt;
    const run = (byUs, v) => {
      const r = fake({ spt });
      r.config.ticks = beat * 2;
      for (const row of r.rows) row[0] = 100000 + row[1] * beat; // giờ thật, không làm tròn
      r.rows[v * spt - 1][0] += byUs;
      r.results[1].toUs = Math.max(r.rows.at(-1)[0], r.rows[v * spt - 1][0]) + 10;
      return judge(r).checks.deadline;
    };
    const most = beat + 1;
    const [at, over] = [run(most, 3), run(most + 0.01, 3)];
    assert.deepEqual([at.status, at.limit, over.status], ['PASS', most, 'FAIL'], `${spt} bước, vòng ${cycleUs} µs`);
    assert.ok(Math.abs(over.value - most - 0.01) < 1e-6, 'số ghi ra chưa làm tròn');
    assert.equal(run(-beat / 2, 3).status, 'PASS', 'sớm một chút không phải trễ');
  }
  // Trễ hết vòng 1 rồi đuổi kịp: vòng 2 và 3 đúng giờ không xóa được vòng 1.
  const caught = judge(fake({ late: (k) => ({ 3200: 400, 3201: 200 }[k] ?? 0) }));
  assert.deepEqual([caught.checks.deadline.status, Math.round(caught.checks.deadline.angleDeg)], ['FAIL', 360]);
  assert.equal(states(caught.checks).order, undefined);
});

test('mô hình hụt một bước ở khoảng dừng: đầu công tác khép đúng chỗ, trục thì không còn đúng pha', () => {
  const { overall, checks } = judge(fake({ off: (k) => (k >= 9500 ? 1 : 0) }));
  assert.deepEqual([overall, states(checks), checks.phase.value, checks.closing.value], ['FAIL', { phase: 'FAIL' }, 1, 0]);
  // Hụt rồi bù lại trước khi hết vòng thì pha cuối vòng đúng; phần lệch ở giữa do XY và Z chấm.
  assert.deepEqual(states(judge(fake({ off: (k) => (k > 9500 && k < 9590 ? 1 : 0) })).checks), {});
  const whole = judge(fake({ off: (k) => (k >= 5000 ? 3200 : 0) })).checks;
  assert.deepEqual([whole.phase.status, whole.phase.value], ['FAIL', 3200], 'hụt trọn một vòng: mọi góc trong vòng vẫn khớp');
  // Lệch sẵn lúc vừa về gốc không phải mất đồng bộ: nó nằm nguyên trong XY và Z.
  const skewed = fake({ off: () => 1 });
  skewed.config.startDeg = mod(-360 / 3200);
  assert.equal(judge(skewed).checks.phase.status, 'PASS');
});

test('không có xung cuối vòng thì hạn và pha trượt mà không bịa số', () => {
  const { checks } = judge(fake({ stopAt: 9599 }));
  assert.deepEqual(['deadline', 'phase', 'order'].map((n) => [checks[n].status, checks[n].value]), [['FAIL', null], ['FAIL', null], ['FAIL', null]]);
  assert.match(checks.deadline.why, /9600/);
});
