// SPDX-License-Identifier: MIT
// Màn Chuyển động: cách hỏi góc và cách đọc câu trả lời. Không có gì ở đây tính ra tư thế; máy chủ là
// giả (TEST ONLY), nên đạt ở đây không nói gì về động học. Động học do dong-hoc/ kiểm trên CAD3D thật.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { angleAt, readSchedule, testSchedule } from '../angle-source.mjs';
import { motionOf } from '../diagnose.mjs';
import { workspace } from '../layout.mjs';
import { RESULT, SCHEMA, TOOL, anglesOf, csvOf, deviates, pathOf, readMotion, readMotionAbility, readPoses, readSeen, readSweep } from '../motion.mjs';
import { conclude, levels, readAnswer, verdict } from '../evidence.mjs';
import { Studio } from '../studio.mjs';
import { Workshop } from '../workshop.mjs';
import { variants } from '../e2e/co-cau.mjs';
import { Poses, Walk } from '../web/ask-pose.js';

const KEY = { project: 'a-0123456789ab', contentHash: 'a'.repeat(64), line: '1' };
const settle = () => new Promise((done) => { setImmediate(done); });
/** Máy chủ giả: mỗi câu hỏi nằm chờ tới khi phép thử thả ra, theo thứ tự nào cũng được. */
function held() {
  const waiting = [];
  const poses = new Poses((key, angle) => new Promise((done, failed) => { waiting.push({ key, angle, done: (more) => done({ angle, model: key.contentHash, ...more }), failed }); }), () => {});
  poses.open(KEY);
  return { poses, waiting };
}

describe('hỏi tư thế', () => {
  test('tua nhanh: mỗi lúc một câu, bỏ các góc ở giữa, dừng ở góc cuối', async () => {
    const { poses, waiting } = held();
    for (const g of [1, 2, 3, 40]) poses.ask(g);
    assert.deepEqual([waiting.map((w) => w.angle), poses.fresh, poses.shown], [[1], false, null]);
    waiting[0].done();
    await settle();
    // Tư thế 1° được hiện, nhưng mang nhãn 1° và không được coi là câu trả lời cho 40°.
    assert.deepEqual([poses.shown.angle, poses.fresh, waiting.map((w) => w.angle)], [1, false, [1, 40]]);
    waiting[1].done();
    await settle();
    assert.deepEqual([poses.shown.angle, poses.fresh, poses.asking, waiting.length], [40, true, false, 2]);
  });

  test('mô hình đổi giữa chừng: câu trả lời tới trễ bị bỏ, số cũ bị xóa', async () => {
    const { poses, waiting } = held();
    poses.ask(10); waiting[0].done(); await settle();
    poses.ask(20);
    poses.open({ ...KEY, contentHash: 'b'.repeat(64) });
    assert.deepEqual([poses.shown, poses.wanted], [null, null]);
    poses.ask(20);
    waiting[1].done();
    await settle();
    assert.equal(poses.shown, null);
    assert.equal(waiting[2].key.contentHash, 'b'.repeat(64));
    waiting[2].done();
    await settle();
    assert.deepEqual([poses.shown.model, poses.fresh], ['b'.repeat(64), true]);
  });

  test('mất kết nối: số đang hiện thành số cũ, câu đang chờ bị bỏ; có lại thì hỏi lại đúng góc đó', async () => {
    const { poses, waiting } = held();
    poses.ask(10); waiting[0].done(); await settle();
    poses.ask(20);
    poses.online(false);
    assert.deepEqual([poses.fresh, poses.shown.angle], [false, 10]);
    waiting[1].done();
    await settle();
    assert.equal(poses.shown.angle, 10);
    poses.ask(25);
    assert.equal(waiting.length, 2);
    poses.online(true);
    await settle();
    assert.deepEqual([waiting.length, waiting[2].angle, poses.fresh], [3, 25, false]);
    waiting[2].done();
    await settle();
    assert.equal(poses.fresh, true);
  });

  test('câu trả lời mang góc khác hay mô hình khác thì không nhận', async () => {
    const { poses, waiting } = held();
    for (const [i, more] of [{ angle: 11 }, { model: 'b'.repeat(64) }, { angle: undefined }].entries()) {
      poses.ask(10 + i / 10);
      waiting[i].done(more);
      await settle();
      assert.deepEqual([poses.shown, poses.fresh], [null, false]);
      assert.match(poses.trouble, /góc khác/);
    }
  });

  test('hỏng: lỗi của góc cũ không đè góc mới, hỏi lại thì hết lỗi', async () => {
    const { poses, waiting } = held();
    poses.ask(1); poses.ask(2);
    waiting[0].failed(new Error('hết giờ'));
    await settle();
    assert.equal(poses.trouble, '');
    waiting[1].failed(new Error('quá giới hạn'));
    await settle();
    assert.deepEqual([poses.trouble, poses.fresh], ['quá giới hạn', false]);
    poses.ask(2);
    assert.equal(poses.trouble, '');
  });
});

test('chạy theo thời gian: không hỏi góc kế khi góc trước chưa trả lời; tốc độ chỉ đổi lúc tới', async () => {
  const { poses, waiting } = held();
  const walk = new Walk(poses, { min: 0, max: 360 });
  poses.ask(350); waiting[0].done(); await settle();
  walk.start(0);
  walk.tick(100);
  walk.tick(900); // vẫn đang chờ
  assert.deepEqual(waiting.map((w) => w.angle), [350, 353]);
  waiting[1].done(); await settle();
  walk.tick(1000);
  assert.equal(waiting[2].angle, 20 % 360);
  waiting[2].done(); await settle();
  walk.setSpeed(90, 1000);
  assert.equal(walk.at(1000), 20);
  assert.equal(walk.at(2000), 110);
  walk.stop();
  walk.tick(3000);
  assert.equal(waiting.length, 3);
  walk.start(0);
  poses.online(false);
  walk.tick(10);
  assert.equal(walk.going, false);
});

// Câu trả lời thật của CAD3D, cắt nguyên từ docs/round9-contract.json. Cập nhật bằng cách chép lại, không sửa tay.
// Trong CI, HOP_DONG_R9 trỏ thẳng vào tệp của đúng commit CAD3D đang ghim, nên lệch hợp đồng là hỏng ở đây.
const HOP_DONG = JSON.parse(readFileSync(process.env.HOP_DONG_R9 || new URL('./cad-gia/hop-dong-r9.json', import.meta.url), 'utf8'));
/** Hợp đồng rút ngắn vài mảng dài và ghi "…4…" ở chỗ bỏ; bỏ dấu đó đi, không thêm gì vào. */
const full = (v) => (Array.isArray(v) ? v.filter((x) => !(typeof x === 'string' && /^….*…$/.test(x))).map(full) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, full(x)])) : v);
/** Một ví dụ theo tên; "mot" là ví dụ "poses" chỉ giữ một góc 90°. */
function vd(name) {
  const a = full(HOP_DONG.examples.find((e) => e.name === (name === 'mot' ? 'poses' : name)).answer);
  if (name === 'mot') Object.assign(a, { poses: a.poses.filter((p) => p.angle === 90), asked: { count: 1, given: 1, next: null, offset: 0 } });
  return a;
}
const GIA = { kind: 'parametric', schema: 'hsa.parametric-model/v1', parameterKinds: [], notChecked: [] };
const MOTION = { schema: SCHEMA, result: RESULT };
const tool = (...names) => names.map((name) => ({ name }));

test('khả năng: bản CAD3D cũ không có chuyển động thì không phải lỗi, khai thiếu thì nói thiếu gì', () => {
  for (const can of [{}, { projectKinds: [GIA] }, { projectKinds: [{ ...GIA, motion: true }] }]) assert.deepEqual([readMotionAbility(can).there, readMotionAbility(can).ok, readMotionAbility(can).missing], [false, false, []]);
  const all = { projectKinds: [{ ...GIA, motion: MOTION }], tools: tool(...Object.values(TOOL)) };
  assert.deepEqual(readMotionAbility(all), { there: true, ok: true, missing: [], canSweep: true, canPack: true });
  assert.deepEqual(readMotionAbility({ ...all, projectKinds: [{ ...GIA, motion: HOP_DONG.motion }] }).missing, []);
  for (const other of [{ schema: 'hsa.motion/v2' }, { result: 'hsa.motion-result/v2' }]) assert.deepEqual(readMotionAbility({ ...all, projectKinds: [{ ...GIA, motion: { ...MOTION, ...other } }] }).missing, ['schema']);
  assert.deepEqual(readMotionAbility({ ...all, tools: tool(TOOL.scan) }).missing, ['solve']);
  assert.deepEqual([null, { there: false }, { there: true, ok: false }, { there: true, ok: true }].map(motionOf), [null, 'no', 'partial', 'yes']);
});

test('khớp và trục dẫn: đọc từ mô hình và phần đánh giá thật của CAD3D', () => {
  assert.equal(readMotion({ draft: { model: {} } }), null);
  const o = { draft: { model: HOP_DONG.model }, evaluation: { motion: vd('underconstrained').evaluation.motion, problems: vd('underconstrained').evaluation.problems } };
  const m = readMotion(o);
  assert.deepEqual([m.solved, m.ready, m.freedom, m.left, m.driver.min, m.driver.max, m.driver.home], [false, true, 2, 1, 0, 360, 0]);
  assert.deepEqual(m.joints.map((j) => [j.id, j.kind, j.between]), [['bearing', 'revolute', ['frame', 'shaft']], ['guide', 'prismatic', ['frame', 'slide']], ['pin', 'pin_in_slot', ['shaft', 'slide']]]);
  assert.deepEqual(m.problems.map((p) => p.code), ['underconstrained']);
  assert.equal(readMotion({ draft: { model: HOP_DONG.model }, evaluation: {} }).ready, false);
});

const H = vd('mot').contentHash;

test('tư thế: đọc đúng câu trả lời thật; sai góc, sai mô hình hay sai thứ tự thì ném lỗi', () => {
  const [p] = readPoses(vd('mot'), { angles: [90], model: H });
  assert.deepEqual([p.solved, p.residual, p.contacts, p.states.kinematicSolved, p.states.physicallyMeasured], [true, 0, null, true, false]);
  assert.deepEqual(p.probes.map((x) => [x.id, x.at[1]]), [['pin', 10], ['slot', 0]]);
  assert.deepEqual(p.limits.map((l) => [l.joint, l.min, l.max, l.ok]), [['guide', -13, 13, true], ['pin', -14, 14, true]]);
  const met = readPoses(vd('geometry'), { angles: [0, 90], model: H });
  assert.deepEqual([met[0].contacts, met[0].states.geometryVerified], [[], true]);
  const over = vd('travelExceededSolved');
  assert.deepEqual(readPoses(over, { angles: [0, 90], model: over.contentHash }).map((x) => x.limits.find((l) => l.joint === 'guide').ok), [false, true]);
  for (const [angles, model] of [[[90.000001], H], [[90], 'b'.repeat(64)], [[90, 91], H], [[], H]]) assert.throws(() => readPoses(vd('mot'), { angles, model }), { code: 'mismatch' });
  const two = structuredClone(vd('geometry'));
  two.poses.forEach((p) => { p.poseHash = 'c'.repeat(64); });
  assert.throws(() => readPoses(two, { angles: [0, 90], model: H }), { code: 'mismatch' }, 'một mã tư thế cho hai góc');
  two.poses.forEach((p, i) => { p.poseHash = String(i).repeat(64); });
  assert.deepEqual(readPoses(two, { angles: [0, 90], model: H }).map((x) => x.poseHash), ['0'.repeat(64), '1'.repeat(64)]);
  two.poses[1].poseHash = 'ngắn';
  assert.throws(() => readPoses(two, { angles: [0, 90], model: H }), /poses\.1\.poseHash/);
  assert.throws(() => readPoses({ ...vd('mot'), asked: { count: 2, given: 1, next: 1, offset: 0 } }, { angles: [90], model: H }), { code: 'mismatch' });
});

test('góc có tư thế mà cả khoảng của trục dẫn chưa giải thì không được gọi là đã giải', () => {
  const a = vd('contradictionSolved');
  const poses = readPoses(a, { angles: [0, 90], model: a.contentHash });
  assert.deepEqual(poses.map((p) => [p.solved, p.states.kinematicSolved, p.trouble]), [[true, false, null], [false, false, 'các khớp trái nhau']]);
  assert.match(poses[1].warnings[0], /mâu thuẫn/);
});

test('hợp đồng: câu trả lời thật nào cũng đúng dạng; lệch một trường thì hỏng và nêu tên trường', () => {
  const answers = HOP_DONG.examples.filter((e) => e.tool === TOOL.solve && e.answer);
  assert.ok(answers.length >= 6);
  for (const e of answers) assert.equal(deviates(full(e.answer)), null, e.name);
  const breaks = { schema: (a) => { a.schema = 'hsa.motion-result/v2'; }, 'poses.0.solved': (a) => { a.poses[0].solved = 'yes'; }, 'poses.0.residualMm': (a) => { delete a.poses[0].residualMm; }, 'poses.0.probes': (a) => { a.poses[0].probes[0].world = [0, 1]; }, 'poses.0.limits': (a) => { a.poses[0].limits = []; }, 'poses.0.joints': (a) => { delete a.poses[0].joints[0].pastBound; },
    'poses.0.geometry': (a) => { a.poses[0].geometry = { clear: true, near: [{ a: 'x', b: 'y', contact: 'near' }] }; }, 'states.physicallyMeasured': (a) => { delete a.states.physicallyMeasured; }, 'states.commandSource': (a) => { a.states.commandSource = 'motor'; }, 'states.pathCoverage': (a) => { a.states.pathCoverage = 'full'; }, 'asked.next': (a) => { delete a.asked.next; }, 'mechanism.solver': (a) => { a.mechanism = {}; }, contentHash: (a) => { a.hash = a.contentHash; delete a.contentHash; }, notChecked: (a) => { delete a.notChecked; } };
  for (const [name, work] of Object.entries(breaks)) {
    const a = vd('mot');
    work(a);
    assert.equal(deviates(a), name);
    assert.throws(() => readPoses(a, { angles: [90], model: H }), (e) => e.code === 'contract' && e.message.includes(name));
  }
  // Tựa mặt phẳng không có số để vượt, như khớp cố định; các khớp khác thì thiếu là sai dạng.
  for (const [type, due] of [['fixed', null], ['point_on_plane', null], ['cam_roller', 'poses.0.joints']]) {
    const a = vd('mot');
    a.mechanism.joints.find((j) => j.id === a.poses[0].joints[0].id).type = type;
    delete a.poses[0].joints[0].pastBound;
    assert.equal(deviates(a), due, type);
  }
  for (const a of [null, {}, [], 'x']) assert.throws(() => readPoses(a, { angles: [90], model: H }), { code: 'contract' });
});

test('các góc của hành trình: đủ hai đầu, không cộng dồn sai số, đi ngược được', () => {
  const d = { min: 0, max: 360 };
  assert.equal(anglesOf({ from: 0, to: 360, step: 1 }, d).length, 361);
  assert.deepEqual(anglesOf({ from: 0, to: 1, step: 0.1 }, d).slice(2, 4), [0.2, 0.3]);
  assert.deepEqual(anglesOf({ from: 5, to: 0, step: 2 }, d), [5, 3, 1, 0]);
  for (const bad of [{ from: 0, to: 0, step: 1 }, { from: 0, to: 361, step: 1 }, { from: 0, to: 360, step: 0.1 }, { from: 0, to: 9, step: 0 }, { from: 0, to: NaN, step: 1 }]) assert.throws(() => anglesOf(bad, d), { code: 'input' });
});

test('lịch góc thử: cùng đầu vào cùng từng byte, bước tính ra góc được, tốc độ chỉ đổi thời điểm', () => {
  const d = { joint: 'r', min: 0, max: 360 };
  const plan = { stepsPerTurn: 3200, direction: 1, every: 32, speed: 30 };
  const s = testSchedule(plan, d);
  assert.deepEqual([s.source, s.samples.length, s.samples.at(-1), s.angles[1], s.angles.at(-1)], ['test', 101, { tUs: 12000000, step: 3200 }, 3.6, 360]);
  assert.equal(testSchedule(plan, d).sha256, s.sha256);
  assert.equal(createHash('sha256').update(s.text).digest('hex'), s.sha256);
  assert.deepEqual(JSON.parse(s.text).samples.map((x) => angleAt(s, x.step)), s.angles);
  const fast = testSchedule({ ...plan, speed: 90 }, d);
  assert.deepEqual(fast.angles, s.angles);
  assert.notEqual(fast.sha256, s.sha256);
  const back = testSchedule({ ...plan, direction: -1 }, d);
  assert.deepEqual([back.homeDeg, back.angles[0], back.angles.at(-1)], [360, 360, 0]);
  // Không lịch nào được nhận là phép đo, dành cho trục khác, đi lùi thời gian hay ra ngoài giới hạn.
  const said = JSON.parse(s.text);
  for (const bad of [{ source: 'measured' }, { axis: 'x' }, { samples: [{ tUs: 5, step: 0 }, { tUs: 5, step: 1 }] }, { samples: [{ tUs: 0, step: 0 }, { tUs: 5, step: 3201 }] }, { samples: [{ tUs: 0, step: 0.5 }, { tUs: 5, step: 1 }] }, { schema: 'khac' }]) assert.throws(() => readSchedule({ ...said, ...bad }, d), { code: 'input' });
  assert.throws(() => testSchedule({ ...plan, every: 1 }, d), { code: 'input' });
});

test('hành trình và CSV: góc không có tư thế thì để trống, hàng nào cũng mang mã mô hình', () => {
  const a = { ...vd('mot'), asked: { count: 3, given: 3, next: null, offset: 0 } };
  const [good] = a.poses;
  a.poses = [{ ...good, angle: 0, poseHash: 'd'.repeat(64) }, { angle: 1, solved: false, geometry: null, problem: { code: 'no_solution', reason: 'Không có.' } }, { ...good, angle: 2, poseHash: 'e'.repeat(64), limits: 'exceeded', joints: good.joints.map((j) => (j.id === 'guide' ? { ...j, pastBound: 1 } : j)), geometry: { clear: false, near: [{ a: 'p', b: 'q', contact: 'overlapping' }], problems: [] } }];
  const poses = readPoses(a, { angles: [0, 1, 2], model: H });
  const path = pathOf(poses, { probes: [{ id: 'pin', name: 'Chốt' }], joints: [{ id: 'guide', name: 'Trượt, X' }], model: H, source: 'test' });
  assert.deepEqual(path.probes[0].points.map((x) => x && x[1]), [10, null, 10]);
  assert.deepEqual(path.faults, [{ angle: 1, what: 'cơ cấu không tới được góc này' }, { angle: 2, what: 'Trượt, X vượt giới hạn; p và q lấn vào nhau' }]);
  const rows = csvOf(path).trimEnd().split('\r\n');
  assert.equal(rows[2], `1,,,,,${H},,draft,kinematics/1,test,,,,cơ cấu không tới được góc này`);
  assert.ok(rows[3].includes(`,${H},${'e'.repeat(64)},draft,`));
  assert.match(rows[3], /,"Trượt, X vượt giới hạn; p và q lấn vào nhau"$/);
});

test('quét cả đoạn: đọc đúng ví dụ của hợp đồng; còn điều gì bỏ ngỏ thì không được gọi là đã chứng minh', () => {
  const a = vd('scan');
  const ask = { from: 0, to: 360, model: H };
  const read = (more, scan) => readSweep({ ...a, result: { ...a.result, ...more }, scan: { ...a.scan, ...scan } }, ask);
  const good = read();
  assert.deepEqual([good.state, good.coverage, good.wholeRange, good.unverified, good.pairsInAll, good.pairs.every((p) => p.state === 'apart' && p.gap > 0)], ['done', 'continuous', true, 0, 3, true]);
  const [pair] = a.result.pairs;
  const none = { intervals: 0, degrees: 0 };
  for (const more of [{ unproved: { intervals: 2, degrees: 0.1 } }, { noPose: [[3, 4]] }, { withoutSolid: ['p'] }, { counts: { ...a.result.counts, inconclusive: 1 } }, { pairs: [{ ...pair, status: 'inconclusive' }], unproved: none }]) assert.equal(read(more).coverage, 'inconclusive', JSON.stringify(more).slice(0, 80));
  // Một đoạn ngắn đã chứng minh xong thì nói về đúng đoạn đó, và nói rõ chưa phải cả hành trình.
  const part = vd('scanPart');
  const short = readSweep(part, { from: 0, to: 90, model: part.contentHash });
  assert.deepEqual([short.coverage, short.wholeRange, short.pairs.length, short.pairsInAll], ['continuous', false, 0, 3]);
  assert.deepEqual(read({ pairs: [{ ...pair, status: 'overlap', gapAtLeastMm: null, overlaps: [{ first: [1.9, 1.95], last: [3, 3.1], witness: 2.5, sharedMm3: 3.9 }] }] }).pairs[0], { between: ['frame', 'shaft'], state: 'overlap', gap: null, shared: 3.9, witness: 2.5, intervals: [[1.9, 3.1]] });
  assert.deepEqual(read({ joints: [{ joint: 'guide', bounds: 'past', detail: { first: 1, at: 2, value: 3 } }] }).over, [{ joint: 'guide', at: 2 }]);
  // Chưa xong thì không có kết luận nào để hiện.
  assert.deepEqual(Object.keys(readSweep({ ...a, result: null, scan: { ...a.scan, state: 'running', progress: 0.4 } }, ask)).toSorted(), ['from', 'id', 'model', 'progress', 'state', 'to', 'why']);
  for (const wrong of [() => read({ to: 5 }), () => read({ contentHash: 'c'.repeat(64) }), () => read({}, { from: 1 }), () => readSweep(a, { ...ask, scan: 's-khac' }), () => readSweep({ ...a, contentHash: 'c'.repeat(64) }, ask)]) assert.throws(wrong, { code: 'mismatch' });
  for (const more of [{ schema: 'x' }, { unproved: {} }, { counts: {} }, { pairs: [{ ...pair, status: 'sạch' }] }, { pairs: [{ ...pair, status: 'overlap', overlaps: [{ first: 1, last: 2, witness: 1.5 }] }] }, { pairs: null }, { noPose: null }]) assert.throws(() => read(more), { code: 'contract' });
});

test('phép quét ghi cùng lời duyệt: chỉ của đúng nội dung đang mở', () => {
  const o = vd('save');
  assert.deepEqual(readSeen(o), { from: 0, to: 360, coverage: 'continuous', wholeRange: true, unverified: 0, verdict: 'apart' });
  assert.equal(readSeen({ ...o, contentHash: 'c'.repeat(64) }), null);
  assert.equal(readSeen({ ...o, approval: { ...o.approval, state: 'stale' } }), null);
  assert.equal(readSeen({ ...o, approval: { ...o.approval, path: { ...o.approval.path, unprovedIntervals: 2 } } }).coverage, 'inconclusive');
});

test('verifier nói về hồ sơ hành trình: nguyên vẹn mà chưa duyệt hay chưa chứng minh thì là chưa đủ, không phải đạt', () => {
  const PACK = 'd'.repeat(64);
  const j = { ...vd('verify'), package: { bytes: 1, sha256: PACK } };
  const read = (more, motion) => { const v = { ...j, ...more, holds: { ...j.holds, motion: { ...j.holds.motion, ...motion } } }; return readAnswer(JSON.stringify(v), v.exitCode, [PACK]); };
  const of = (said) => ({ kind: 'motion', revision: 'R1', geometryVerified: said.answer.geometryVerified, motion: said.motion, traceStatus: 'moving', cad: 'same-content', project: 'a-1' });
  const good = read();
  assert.deepEqual([good.ok, good.motion.steps, conclude(of(good)).verdict, verdict(of(good))[0]], [true, [0, 37.5], 'PASS', 'good']);
  const only = read({ verdict: 'INCOMPLETE', exitCode: 3 }, { approved: false });
  assert.deepEqual([only.ok, conclude(of(only)).verdict], [true, 'INCOMPLETE']);
  assert.match(verdict(of(only))[1], /CHƯA ĐẠT/);
  assert.match(levels(of(only)).find(([k]) => k === 'Duyệt')[2], /CHẨN ĐOÁN/);
  const open = read({ verdict: 'INCOMPLETE', exitCode: 3, geometryVerified: false });
  assert.deepEqual([conclude(of(open)).verdict, verdict(of(open))[0]], ['INCOMPLETE', 'notice']);
  assert.equal(read({}, { approved: undefined }), null);
  assert.equal(read({ verdict: 'FAIL', exitCode: 1, geometryVerified: false }).ok, false);
});

test('biến thể của Lab: tay quay không tự đâm vào đầu rãnh ở seed nào', () => {
  for (let i = 0; i < 2000; i += 1) {
    const { r, l, e } = variants(`thu ${i}`)['tay-quay'];
    const [near, far] = [Math.sqrt((l - r) ** 2 - e ** 2), Math.sqrt((l + r) ** 2 - e ** 2)];
    assert.ok(near - 6 > 16.1 && far + 6 < 51.9, JSON.stringify({ r, l, e, near, far }));
  }
});

const GIA_CO_KHOP = {
  draft: { model: { motion: { schema: SCHEMA, ground: ['khung'], driver: { joint: 'r', from: 0, to: 360 }, probes: { A: { on: 'truotA', title: 'Đầu A' }, B: { on: 'truotB' } }, joints: { r: { type: 'revolute', title: 'Trục quay', base: { on: 'khung' }, moving: { on: 'rotor' } }, s: { type: 'prismatic', base: { on: 'khung' }, moving: { on: 'truotA' }, min: 0, max: 30 } } } } },
  evaluation: { problems: [], motion: { kinematicSolved: true, placedAngle: 0, driver: { joint: 'r', from: 0, to: 360, unit: 'deg' }, freedom: { withoutDriver: 1, withDriver: 0 } } },
};

describe('qua máy chủ giả', { skip: process.platform === 'win32' && 'máy chủ giả là script; Windows thử với CAD3D thật' }, () => {
  test('hỏi góc không ghi gì; mô hình đổi thì tư thế cũ bị từ chối; trả nhầm góc thì không nhận', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'chuyển động '));
    const place = workspace({ HARDWARE_STUDIO_DATA: dir });
    mkdirSync(place.cad, { recursive: true });
    const file = join(place.cad, 'gia.json');
    const base = { project: 'a-0123456789ab', kind: 'parametric', name: 'Giả', version: 1, contentHash: H, status: 'ready', approval: { state: 'approved', contentHash: H }, ...GIA_CO_KHOP };
    const put = (more) => writeFileSync(file, JSON.stringify({ projects: [{ ...base, ...more }], kinds: [{ ...GIA, motion: MOTION }] }));
    put({});
    const studio = new Studio({ home: join(place.root, 'phien'), servers: { store: { command: join(import.meta.dirname, 'cad-gia/cad3d-mcp.mjs'), args: ['--data-dir', place.cad] } }, check: null });
    t.after(async () => { await studio.close(); rmSync(dir, { recursive: true, force: true }); });
    studio.roles = ['store'];
    await studio.start('store');
    const w = new Workshop({ studio, place, verifier: '' });
    await w.refresh();
    const before = readFileSync(file, 'utf8');
    const at = { project: base.project, contentHash: H };
    assert.equal((await w.pose({ ...at, angle: 40 })).pose.angle, 40);
    // Dài hơn một lần hỏi của ứng dụng: phải nối đủ, đúng thứ tự.
    const { path } = await w.path({ ...at, from: 0, to: 250, step: 1 });
    assert.deepEqual(path.angles, Array.from({ length: 251 }, (_, i) => i));
    assert.equal(w.csv(path.id).text.split('\r\n').length, 253);
    const own = (await w.path({ ...at, schedule: { stepsPerTurn: 200, direction: -1, every: 50, speed: 30 } })).path;
    assert.deepEqual(own.angles, [360, 270, 180, 90, 0]);
    assert.equal(createHash('sha256').update(w.schedule(own.id).text).digest('hex'), own.schedule.sha256);
    assert.match(w.csv(own.id).text.split('\r\n')[2], new RegExp(`,test,3000000,50,${own.schedule.sha256},`));
    assert.equal(w.schedule(path.id), null);
    const begun = (await w.sweep({ ...at, from: 0, to: 360 })).sweep;
    assert.deepEqual([begun.state, begun.coverage], ['running', undefined]);
    const swept = (await w.sweep({ ...at, from: 0, to: 360, scan: begun.id })).sweep;
    assert.deepEqual([swept.coverage, swept.unverified, swept.pairs[0].witness], ['inconclusive', 3, 90]);
    await assert.rejects(w.sweep({ ...at, from: 0, to: 90, scan: begun.id }), { code: 'mismatch' });
    assert.deepEqual(await w.sweep({ project: base.project, scan: begun.id, cancel: true }), { sweep: null });
    assert.equal(readFileSync(file, 'utf8'), before);
    await assert.rejects(w.pose({ ...at, angle: 361 }), { code: 'input' });
    put({ fake: { wrongAngle: true } });
    await assert.rejects(w.pose({ ...at, angle: 40 }), { code: 'mismatch' });
    put({ fake: { wrongModel: true } });
    await assert.rejects(w.path({ ...at, from: 0, to: 10, step: 1 }), { code: 'mismatch' });
    put({ fake: { answer: { states: {} } } });
    await assert.rejects(w.pose({ ...at, angle: 40 }), { code: 'contract' });
    put({ contentHash: 'b'.repeat(64), version: 2 });
    await assert.rejects(w.pose({ ...at, angle: 40 }), { code: 'refused' });
    await w.refresh();
    await assert.rejects(w.pose({ ...at, angle: 40 }), { code: 'conflict' });
    // CAD3D cũ, không khai chuyển động: mô hình vẫn đọc và duyệt được như trước.
    writeFileSync(file, JSON.stringify({ projects: [{ ...base, draft: { model: {} }, evaluation: {} }], kinds: [GIA] }));
    await w.refresh();
    assert.deepEqual([w.trouble, w.motion.there, w.projects[0].motion, w.projects[0].approval.status], ['', false, null, 'approved']);
    await assert.rejects(w.pose({ ...at, angle: 40 }), { code: 'outdated' });
  });
});
