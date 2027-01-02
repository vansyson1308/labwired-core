// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import Ajv from 'ajv';
import { EnginePool } from '../pool.mjs';
import { RawClient } from './raw-client.mjs';

const APP = resolve(import.meta.dirname, '../..');
const SAMPLES = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
const WIDE = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0];
const FLICKER = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0];
const TOOLS = ['lab_capabilities', 'lab_compare_light', 'lab_export_segment_trace', 'lab_export_trace', 'lab_list_presets', 'lab_read_axis_run', 'lab_report_axis_run', 'lab_run_axis', 'lab_run_digit', 'lab_run_light', 'lab_verify_axis_run', 'lab_verify_segment_trace', 'lab_verify_trace'];
const sha = (x) => createHash('sha256').update(x).digest('hex');

describe('máy chủ thật, client viết tay', () => {
  let c;
  let hello;
  let tools;
  before(async () => { c = new RawClient(); hello = await c.start(); tools = (await c.request('tools/list')).result.tools; });
  after(async () => {
    assert.deepEqual(await c.stop(), { code: 0, signal: null }, 'client đóng stdin thì máy chủ thoát sạch');
    for (const line of c.lines) assert.equal(JSON.parse(line).jsonrpc, '2.0', 'stdout chỉ có JSON-RPC');
    assert.match(c.stderr, /sẵn sàng/, 'log nằm ở stderr');
  });
  /** Gọi và kiểm kết quả theo đúng outputSchema máy chủ đã khai. */
  const ok = async (name, args) => {
    const result = await c.call(name, args);
    assert.ok(!result.isError, result.content?.[0]?.text);
    const validate = new Ajv({ strict: false, validateFormats: false }).compile({ ...tools.find((t) => t.name === name).outputSchema, $schema: undefined });
    assert.ok(validate(result.structuredContent), JSON.stringify(validate.errors));
    assert.equal(result.structuredContent.apiVersion, 1);
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    return result.structuredContent;
  };
  const refused = async (name, args, pattern) => {
    const result = await c.call(name, args);
    assert.equal(result.isError, true, JSON.stringify(result).slice(0, 200));
    assert.match(result.content[0].text, pattern);
  };

  test('initialize và tools/list', () => {
    assert.equal(hello.serverInfo.name, 'machlab-light');
    assert.equal(hello.protocolVersion, '2025-06-18');
    assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS);
    for (const t of tools) {
      assert.equal(t.inputSchema.additionalProperties, false, t.name);
      assert.equal(t.outputSchema.additionalProperties, false, t.name);
      assert.equal(t.annotations.readOnlyHint, true, t.name);
      assert.ok(t.title && t.title === t.annotations.title && t.title !== t.name, `${t.name}: thiếu tên cho người đọc`);
      assert.doesNotMatch(JSON.stringify(t.inputSchema.properties ?? {}), /"(path|file|command|url|code|firmware)"/, `${t.name}: không nhận đường dẫn hay mã`);
    }
  });

  test('trục mô phỏng: chạy, đọc từng trang, đối chiếu mã; lỗi mất bước không lộ ra trong lệnh', async () => {
    const config = { stepsPerTurn: 800, speedDegPerS: 720, program: [{ do: 'home' }, { do: 'turn', degrees: 90 }] };
    const good = await ok('lab_run_axis', config);
    assert.deepEqual([good.results.map((r) => r.outcome), good.final.homed, good.final.modelDegMod360, good.audit.lostSteps, good.physicallyMeasured], [['homed', 'done'], true, 90, 0, false]);
    assert.ok(good.rows.length <= 26 && good.counts.steps === 400);
    const bad = await ok('lab_run_axis', { ...config, fault: { kind: 'lost_steps', afterPulse: 50, count: 1 } });
    assert.deepEqual([bad.commandSha256, bad.final.modelDegMod360, bad.audit.controller.noticed], [good.commandSha256, 89.55, false]);
    assert.notEqual(bad.run, good.run);
    const all = [];
    for (let offset = 0; offset !== null;) { const page = await ok('lab_read_axis_run', { run: good.run, what: 'steps', offset, limit: 150 }); all.push(...page.rows); offset = page.next; }
    assert.equal(all.length, 400);
    const angles = await ok('lab_read_axis_run', { run: good.run, what: 'angles', every: 50, limit: 400 });
    assert.deepEqual(angles.rows.flat(), [0, 22.5, 45, 67.5, 90], 'kể cả chỗ trục đứng trước lượt quay');
    // Báo cáo: gửi tư thế làm hai lần thì cộng dồn; chưa đủ thì nói thiếu; thiếu bằng chứng cơ khí thì không đạt.
    const need = (await ok('lab_read_axis_run', { run: bad.run, what: 'angles', limit: 400 })).rows.flat();
    const poses = need.map((d) => [d, 12 * Math.cos((d * Math.PI) / 180), 0, 0]);
    const mechanism = { contentHash: 'c'.repeat(64) };
    const half = await ok('lab_report_axis_run', { run: bad.run, mechanism, poses: poses.slice(0, 100) });
    assert.deepEqual([half.layers.stepLoss.state, half.angles, half.missing.length], ['INCONCLUSIVE', { asked: need.length, missing: need.length - 100 }, 10]);
    const full = await ok('lab_report_axis_run', { run: bad.run, mechanism, poses: poses.slice(100) });
    assert.ok(Math.abs(full.layers.stepLoss.worst.mm - 0.09425) < 5e-6);
    assert.deepEqual([full.layers.stepLoss.state, full.layers.mechanical.state, full.overall, full.angles.missing, full.trace, full.integration], ['PASS', 'BLOCKED', 'BLOCKED', 0, null, null]);
    assert.equal((await ok('lab_report_axis_run', { run: bad.run, mechanism: { contentHash: 'd'.repeat(64) } })).angles.missing, need.length, 'tư thế của cơ cấu khác không được dùng lẫn');
    // Cả vòng trong một lần gọi, đúng dạng atGrid của CAD; lần chạy khác của cùng cơ cấu thì khỏi gửi lại.
    assert.deepEqual(good.angles, { grid: { from: 0, num: 9, den: 20, count: 800 }, others: [] });
    const other = { contentHash: 'a'.repeat(64) };
    const atGrid = { ...good.angles.grid, columns: ['x', 'y', 'z'], rows: Array.from({ length: 800 }, (_, k) => [12 * Math.cos((k * Math.PI) / 400), 0, 0]) };
    assert.equal((await ok('lab_report_axis_run', { run: good.run, mechanism: other, grid: atGrid })).angles.missing, 0);
    assert.equal((await ok('lab_report_axis_run', { run: bad.run, mechanism: other })).layers.stepLoss.worst.mm, full.layers.stepLoss.worst.mm);
    await refused('lab_report_axis_run', { run: good.run, mechanism: other, grid: { ...atGrid, rows: atGrid.rows.slice(1) } }, /bad-grid/);
    await refused('lab_report_axis_run', { run: good.run, mechanism: other, poses: [[45, 0, 0, 5]] }, /pose-conflict/);
    assert.equal((await ok('lab_report_axis_run', { run: good.run, mechanism: other })).angles.missing, 201, 'hai lời khác nhau về một góc thì không giữ lời nào');
    // Báo cáo tích hợp phải có đủ mã và phạm vi. Mã phần mềm do người gọi đưa thì câu trả lời nói rõ như vậy.
    const codes = { run: bad.run, mechanism: { ...mechanism, targetSha256: 'e'.repeat(64), proofSha256: 'f'.repeat(64), packageSha256: '1'.repeat(64), revision: 'R1' }, programs: { cad3dCommit: 'x', labCommit: 'y', contractSha256: '2'.repeat(64) } };
    const bare = await ok('lab_report_axis_run', codes);
    assert.equal(bare.integration, null);
    assert.match(bare.integrationProblem, /thiếu scope/);
    assert.match(bare.outside.says.join(), /Cả máy chưa được chấm.*mọi phần khác đều chưa được chấm.*về gốc/);
    const scope = { schema: 'hsa.scope/v1', contentHash: mechanism.contentHash, judged: { tool: 'dau', frame: 'khung' }, notJudged: [{ part: 'co', probes: ['la_co'] }], otherProbes: [{ probe: 'khuyu', part: 'tay' }], support: [{ joint: 'ray', type: 'prismatic', apartMm: 4.25, status: 'UNVERIFIED' }], assumptions: [], machine: 'NOT_JUDGED' };
    const named = await ok('lab_report_axis_run', { ...codes, scope });
    assert.deepEqual([named.trace.schema, named.integration.schema, named.integration.overall, named.integration.traces[0].sha256, named.programsFrom], ['hsa.drive-trace/v1', 'hsa.path-integration/v3', 'BLOCKED', named.trace.sha256, 'caller']);
    assert.deepEqual([named.integration.scope.notJudged, named.integration.scope.machine, named.outside.notJudged, named.outside.otherProbes, named.outside.unverifiedJoints], [['co'], 'NOT_JUDGED', [{ part: 'co', probes: ['la_co'] }], [{ probe: 'khuyu', part: 'tay' }], ['ray']]);
    assert.match(named.outside.says.join(), /CHƯA CHẤM.*co \(la_co\).*ray 4,3 mm/);
    await refused('lab_report_axis_run', { ...codes, scope: { ...scope, contentHash: 'b'.repeat(64) } }, /bad-scope/);
    await refused('lab_report_axis_run', { ...codes, scope: { ...scope, machine: 'PASS' } }, /bad-scope/);
    await refused('lab_report_axis_run', { run: bad.run, mechanism, target: { schema: 'hsa.path-target/v2' } }, /bad-target/);
    assert.equal((await ok('lab_verify_axis_run', { ...config, run: good.run })).status, 'match');
    assert.equal((await ok('lab_verify_axis_run', { ...config, speedDegPerS: 700, run: good.run })).status, 'mismatch');
    await refused('lab_read_axis_run', { run: 'a'.repeat(64), what: 'steps' }, /run-gone/);
    await refused('lab_run_axis', { ...config, program: [{ do: 'turn', degrees: 0.1 }] }, /bad-config/);
    await refused('lab_run_axis', { ...config, port: 'COM3' }, /port/);
    await refused('lab_run_axis', { ...config, speedDegPerS: 360, program: [{ do: 'home' }, { do: 'turn', degrees: 3600 }] }, /too-long.*tối đa 8/);
    assert.deepEqual([good.waited.atMostSeconds, good.waited.simulatedAtMostSeconds, good.before.length], [55, 8, 1]);
    assert.ok(good.waited.tookMs > 0);
  });

  test('khả năng và danh sách cấu hình', async () => {
    const caps = await ok('lab_capabilities');
    assert.deepEqual(caps.tools.toSorted(), TOOLS);
    assert.deepEqual(caps.contracts, [{ schema: 'hsa.light-trace', version: 1, produces: true }, { schema: 'hsa.segment-trace', version: 1, produces: true }, { schema: 'machlab.axis-run', version: 1, produces: true }, { schema: 'hsa.drive-trace/v1', version: 1, produces: true }, { schema: 'hsa.path-target/v1', version: 1, produces: false }, { schema: 'hsa.path-integration/v3', version: 3, produces: true }, { schema: 'hsa.scope/v1', version: 1, produces: false }]);
    assert.deepEqual([caps.digit.order, caps.digit.pins, caps.digit.activeHigh, caps.digit.maxDigits], ['abcdefg', ['PD2', 'PD3', 'PD4', 'PD5', 'PD6', 'PD7', 'PB0'], true, 24]);
    assert.match(caps.digit.status, /Thử nghiệm.*không phải bo thật/);
    assert.equal(caps.digit.elfSha256, sha(readFileSync(join(APP, 'morph-one/firmware/prebuilt/chu-so.elf'))));
    const { presets } = await ok('lab_list_presets');
    assert.equal(presets.length, 25);
    for (const p of presets) assert.equal(p.elfSha256, sha(readFileSync(join(APP, 'firmware/prebuilt', JSON.parse(readFileSync(join(APP, 'firmware/prebuilt/manifest.json'))).presets.find((x) => x.id === p.id).file))));
  });

  test('chạy bài chạng vạng', async () => {
    const run = await ok('lab_run_light', { preset: 'bat40-tat60', samples: SAMPLES });
    assert.deepEqual([run.outputs, run.changesAt], [WIDE, [6, 11]]);
    assert.deepEqual(run.adc, [819, 501, 522, 491, 532, 204, 522, 501, 532, 491, 819]);
    assert.equal(run.engineSha256, sha(readFileSync(join(APP, 'engine/labwired_wasm_bg.wasm'))));
  });

  test('so một ngưỡng với hai ngưỡng', async () => {
    const both = await ok('lab_compare_light', { presetA: 'bat50-tat50', presetB: 'bat40-tat60', samples: SAMPLES });
    assert.deepEqual([both.a.outputs, both.b.outputs], [FLICKER, WIDE]);
    assert.deepEqual(both.differsAt, [2, 4, 7, 9]);
  });

  test('tín hiệu giống dòng lệnh từng byte', { skip: !existsSync(join(APP, 'dist/release.json')) && 'cần dist/: npm run build' }, async (t) => {
    const out = mkdtempSync(join(tmpdir(), 'mcp-'));
    t.after(() => rmSync(out, { recursive: true, force: true }));
    execFileSync(process.execPath, [join(APP, 'tools/light-trace.mjs'), 'export', '--out', out]);
    for (const preset of ['bat50-tat50', 'bat40-tat60']) {
      const x = await ok('lab_export_trace', { preset, samples: SAMPLES });
      const file = readFileSync(join(out, x.fileName));
      assert.equal(x.text, file.toString());
      assert.equal(x.sha256, sha(file));
      assert.deepEqual(x.trace, JSON.parse(x.text));
    }
  });

  test('kiểm tín hiệu: thật, bị sửa, tệp mẫu, sai hợp đồng', async () => {
    const { trace } = await ok('lab_export_trace', { preset: 'bat40-tat60', samples: SAMPLES });
    const verify = (change) => ok('lab_verify_trace', { trace: { ...trace, ...change } });
    assert.equal((await verify({})).status, 'match');
    const bad = await verify({ outputs: trace.outputs.with(3, 1) });
    assert.deepEqual([bad.ok, bad.status, bad.firstMismatch], [false, 'mismatch', 4]);
    const fixture = JSON.parse(readFileSync(join(APP, 'tests/contracts/light-trace-v1/fixture-40-60.json')));
    assert.deepEqual([(await verify(fixture)).ok, (await verify(fixture)).status], [false, 'fixture']);
    for (const change of [{ version: 2 }, { lop: '8A' }, { samples: [] }, { outputs: 'x' }]) assert.deepEqual([(await verify(change)).ok, (await verify(change)).status], [false, 'invalid']);
  });

  test('chữ số bảy đoạn: chạy, xuất, kiểm', async () => {
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 63];
    const run = await ok('lab_run_digit', { digits });
    assert.deepEqual([run.masks, run.segments[1], run.segments[8], run.order], [masks, 'bc', 'abcdefg', 'abcdefg']);
    const x = await ok('lab_export_segment_trace', { digits });
    assert.deepEqual([x.sha256, x.trace.masks], [sha(x.text), masks]);
    assert.deepEqual(JSON.parse(x.text), x.trace);
    const verify = (change) => ok('lab_verify_segment_trace', { trace: { ...x.trace, ...change } });
    assert.equal((await verify({})).status, 'match');
    const bad = await verify({ masks: masks.with(6, 124) });
    assert.deepEqual([bad.ok, bad.status, bad.firstMismatch], [false, 'mismatch', 7]);
    assert.equal((await verify(JSON.parse(readFileSync(join(APP, 'tests/contracts/segment-trace-v1/fixture-0-9-0.json'))))).status, 'fixture');
    for (const change of [{ version: 2 }, { order: 'gfedcba' }, { activeHigh: false }, { masks: [128] }]) assert.equal((await verify(change)).status, 'invalid');
    assert.equal((await ok('lab_verify_trace', { trace: x.trace })).status, 'invalid', 'hai hợp đồng không lẫn nhau');
    for (const wrong of [[], Array(25).fill(1), [10], [-1], [1.5], ['1'], 'x']) await refused('lab_run_digit', { digits: wrong }, /validation/i);
    await refused('lab_run_digit', { digits, elf: 'x' }, /Unrecognized key/);
  });

  test('từ chối cấu hình lạ, tham số lạ, đầu vào ngoài giới hạn', async () => {
    await refused('lab_run_light', { preset: 'bat41-tat60', samples: SAMPLES }, /unknown-preset/);
    const { presets } = JSON.parse(readFileSync(join(APP, 'firmware/prebuilt/manifest.json')));
    await refused('lab_run_light', { preset: presets.find((p) => p.sense === 1).id, samples: SAMPLES }, /unknown-preset/); // bài quạt không phải đèn
    await refused('lab_compare_light', { presetA: 'bat40-tat60', presetB: '../x', samples: SAMPLES }, /unknown-preset/);
    await refused('lab_run_light', { preset: 'bat40-tat60', samples: SAMPLES, elf: '/tmp/x.elf' }, /Unrecognized key/);
    for (const samples of [[], Array(25).fill(1), [101], [-1], [1.5], ['80'], [true], 'x']) await refused('lab_run_light', { preset: 'bat40-tat60', samples }, /validation/i);
    await refused('lab_shell', { command: 'id' }, /not found/i);
    assert.deepEqual((await ok('lab_run_light', { preset: 'bat40-tat60', samples: [80, 51, 20, 51, 80] })).outputs, [0, 0, 1, 1, 0], 'lỗi trước không ảnh hưởng lần sau');
  });
});

test('mười lần gọi song song đúng, lần thứ 11 báo bận', async () => {
  const c = new RawClient();
  await c.start();
  const jobs = Array.from({ length: 11 }, (_, i) => c.prepare('tools/call', { name: 'lab_run_light', arguments: { preset: i % 2 ? 'bat50-tat50' : 'bat40-tat60', samples: SAMPLES } }));
  c.write(...jobs.map((j) => j.message)); // một lần ghi: tới máy chủ cùng lúc
  const results = (await Promise.all(jobs.map((j) => j.answer))).map((m) => m.result);
  results.slice(0, 10).forEach((r, i) => assert.deepEqual(r.structuredContent?.outputs, i % 2 ? FLICKER : WIDE, `lần ${i + 1}`));
  assert.match(results[10].content[0].text, /^busy:/);
  await c.stop();
});

test('hủy: không trả lời lần đã hủy, trả lại chỗ, lần sau chạy đúng', async () => {
  const c = new RawClient();
  await c.start();
  const jobs = Array.from({ length: 10 }, () => c.prepare('tools/call', { name: 'lab_run_light', arguments: { preset: 'bat50-tat50', samples: SAMPLES } }));
  c.write(...jobs.map((j) => j.message), ...jobs.map((j) => ({ method: 'notifications/cancelled', params: { requestId: j.id, reason: 'thử hủy' } })));
  const again = await Promise.all(Array.from({ length: 10 }, () => c.call('lab_run_light', { preset: 'bat40-tat60', samples: SAMPLES })));
  for (const r of again) assert.deepEqual(r.structuredContent?.outputs, WIDE);
  const answered = new Set(c.lines.map((l) => JSON.parse(l).id));
  assert.deepEqual(jobs.filter((j) => answered.has(j.id)), []);
  await c.stop();
});

test('giết tiến trình rồi mở lại: cùng kết quả, cùng mã băm', async () => {
  const args = { preset: 'bat40-tat60', samples: SAMPLES };
  const first = new RawClient();
  await first.start();
  const before = await first.call('lab_export_trace', args);
  first.write(first.prepare('tools/call', { name: 'lab_run_light', arguments: args }).message);
  first.child.kill('SIGKILL');
  await first.exited;
  const second = new RawClient();
  await second.start();
  assert.equal((await second.call('lab_export_trace', args)).structuredContent.sha256, before.structuredContent.sha256);
  await second.stop();
});

test('tin hỏng hoặc quá lớn không làm máy chủ trả kết quả sai', async () => {
  const c = new RawClient();
  await c.start();
  c.child.stdin.write('không phải json\n');
  assert.equal((await c.call('lab_list_presets')).structuredContent.presets.length, 25);
  c.child.stdin.on('error', () => {}); // máy chủ có thể đóng trước khi ghi xong
  c.child.stdin.write('x'.repeat(2 * 1024 * 1024));
  assert.equal((await c.exited).code, 0);
  assert.match(c.stderr, /exceeded maximum size/);
});

test('thiếu engine: thoát với lỗi rõ ở stderr, không in gì ra stdout', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-thieu-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = join(dir, 'apps/machlab');
  for (const part of ['src', 'tools', 'firmware', 'morph-one', 'truc', 'package.json', 'mcp']) cpSync(join(APP, part), join(app, part), { recursive: true });
  // Worker nhập engine/ khi chạy, còn máy chủ phải dừng trước đó.
  const c = new RawClient(process.execPath, [join(app, 'mcp/server.mjs')]);
  assert.equal((await c.exited).code, 1);
  assert.match(c.stderr, /Chưa có engine/);
  assert.deepEqual(c.lines, []);
});

describe('hàng chờ', () => {
  const pool = (options) => new EnginePool(() => ({ dispose() {} }), { size: 1, maxWaiting: 1, timeoutMs: 1000, ...options });
  test('quá giờ thì dừng và trả lại chỗ', async () => {
    const p = pool({ timeoutMs: 30 });
    const stuck = (_e, signal) => new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
    await assert.rejects(p.run(stuck), { code: 'timeout' });
    assert.equal(await p.run(async () => 'xong'), 'xong');
  });
  test('hủy khi đang chờ không mất chỗ', async () => {
    const p = pool();
    let release;
    const holding = p.run(() => new Promise((ok) => { release = ok; }));
    const stop = new AbortController();
    const waiting = p.run(async () => 'không được chạy', stop.signal);
    await assert.rejects(p.run(async () => {}), { code: 'busy' });
    stop.abort();
    await assert.rejects(waiting, { name: 'AbortError' });
    release('một');
    assert.equal(await holding, 'một');
    assert.equal(await p.run(async () => 'hai'), 'hai');
  });
});
