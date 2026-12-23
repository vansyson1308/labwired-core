// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import Ajv from 'ajv';
import Ajv2020 from 'ajv/dist/2020.js';
import { LIGHT_EXPERIMENT, captureLightTrace, formatLightTrace, isLightLesson, packLightTrace, parseLightTrace, readLightTrace, verifyLightTrace } from '../src/data/light-trace.js';
import { EngineClient } from '../src/data/engine.js';
import { APP, readLab } from '../tools/lab-files.mjs';
import { NEAR, exportTraces } from '../tools/light-trace.mjs';
import { nodeEngine } from '../tools/node-engine.mjs';

const DIR = join(APP, 'tests/contracts/light-trace-v1');
const json = (name) => JSON.parse(readFileSync(join(DIR, name), 'utf8'));
const golden = json('fixture-40-60.json');
const SAMPLES = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
const lab = readLab();
const engine = nodeEngine({ lab });
after(() => engine.dispose());

// Kỳ vọng viết riêng trong test, theo lời của hợp đồng. Mã sản phẩm không có luật này.
const oracle = (samples, on, off) => { let lamp = 0; return samples.map((x) => { if (x < on) lamp = 1; else if (x >= off) lamp = 0; return lamp; }); };
const capture = (presetId, samples, extra = {}) => captureLightTrace(engine, { experiment: LIGHT_EXPERIMENT, presetId, samples, ...extra });
const job = async (presetId = 'bat40-tat60', samples = SAMPLES) => {
  await engine.init();
  return { experiment: LIGHT_EXPERIMENT, presetId, samples, release: engine.release, run: await engine.run(presetId, samples, undefined, { identify: true }) };
};

describe('hợp đồng light-trace/v1', () => {
  const schema = new Ajv({ strict: true }).compile(json('schema.json'));

  test('tệp mẫu đúng nguyên văn hợp đồng', () => {
    assert.deepEqual(golden, {
      schema: 'hsa.light-trace', version: 1, source: 'fixture', board: 'arduino-nano', signal: 'PB5', input: 'ADC0', timebase: 'sample-index',
      engineSha256: 'a'.repeat(64), elfSha256: 'b'.repeat(64), boardSha256: 'c'.repeat(64), onBelow: 40, offAtOrAbove: 60, initial: 0,
      samples: SAMPLES, outputs: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0],
    });
    const other = json('fixture-50.json');
    assert.deepEqual(other.outputs, [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
    assert.deepEqual(other.samples, SAMPLES);
    assert.notEqual(other.elfSha256, golden.elfSha256);
    assert.deepEqual([json('fixture-40-60-history.json').samples, json('fixture-40-60-history.json').outputs], [[80, 51, 20, 51, 80], [0, 0, 1, 1, 0]]);
    for (const name of readdirSync(DIR).filter((n) => n.startsWith('fixture'))) {
      assert.equal(json(name).source, 'fixture', name);
      assert.ok(schema(json(name)), name);
      const text = readFileSync(join(DIR, name), 'utf8');
      assert.equal(formatLightTrace(readLightTrace(text)), text, name);
    }
  });

  const bad = {
    'sai schema': { schema: 'hsa.trace' }, 'sai phiên bản': { version: 2 }, 'phiên bản là chữ': { version: '1' }, 'nguồn lạ': { source: 'real' },
    'chân khác': { signal: 'PB4' }, 'bo khác': { board: 'arduino-uno' }, 'đầu vào khác': { input: 'ADC1' }, 'mốc giây': { timebase: 'ms' }, 'bắt đầu sáng': { initial: 1 },
    'initial là false': { initial: false }, 'trường lạ': { lop: '8A' }, 'mã băm ngắn': { engineSha256: 'a'.repeat(63) }, 'mã băm hoa': { elfSha256: 'B'.repeat(64) }, 'mã băm số': { boardSha256: 1 },
    'ngưỡng quá 100': { offAtOrAbove: 101 }, 'ngưỡng lẻ': { onBelow: 40.5 }, 'ngưỡng chữ': { onBelow: '40' },
    'mẫu quá 100': { samples: [101, ...SAMPLES.slice(1)] }, 'mẫu âm': { samples: [-1, ...SAMPLES.slice(1)] }, 'mẫu lẻ': { samples: [80.5, ...SAMPLES.slice(1)] }, 'mẫu chữ': { samples: ['80', ...SAMPLES.slice(1)] }, 'mẫu null': { samples: [null, ...SAMPLES.slice(1)] },
    'đầu ra true': { outputs: [false, ...golden.outputs.slice(1)] }, 'đầu ra 2': { outputs: [2, ...golden.outputs.slice(1)] }, 'đầu ra chữ': { outputs: '00000111110' },
    'không mẫu': { samples: [], outputs: [] }, '25 mẫu': { samples: Array(25).fill(1), outputs: Array(25).fill(1) },
  };
  for (const [name, change] of Object.entries(bad)) {
    test(`từ chối ${name}`, () => {
      assert.throws(() => parseLightTrace({ ...golden, ...change }), { name: 'FileError' });
      assert.equal(schema({ ...golden, ...change }), false, 'schema.json phải từ chối như mã');
    });
  }
  test('từ chối điều JSON Schema không diễn đạt được', () => {
    for (const change of [{ onBelow: 61 }, { outputs: golden.outputs.slice(1) }]) {
      assert.throws(() => parseLightTrace({ ...golden, ...change }), { name: 'FileError' });
      assert.ok(schema({ ...golden, ...change }));
    }
    assert.throws(() => readLightTrace(JSON.stringify(golden).padEnd(64 * 1024 + 1)), { code: 'too-big' });
    assert.throws(() => readLightTrace(new Uint8Array([0x7b, 0xff, 0x7d])), { code: 'corrupt' });
    for (const text of ['', '{', '[]', 'null', '1']) assert.throws(() => readLightTrace(text), { name: 'FileError' }, text);
  });
  // cad3d/ là bản sao nguyên văn từ repo CAD3D. Hai bên phải nhận và từ chối cùng một tập tệp.
  const cad = new Ajv2020({ strict: true }).compile(json('cad3d/schema.json'));
  const OUTSIDE_SCHEMA = ['thresholds-crossed', 'missing-sample']; // hai luật JSON Schema không diễn đạt được
  const theirs = json('cad3d/rejected.json');
  test('bộ ca âm của CAD3D đủ 22 tệp', () => assert.equal(theirs.length, 22));
  for (const { name, file } of theirs) {
    test(`từ chối tệp âm của CAD3D: ${name}`, () => {
      assert.throws(() => readLightTrace(file), { name: 'FileError' });
      assert.throws(() => readLightTrace(new TextEncoder().encode(file)), { name: 'FileError' });
      const outside = OUTSIDE_SCHEMA.includes(name);
      assert.deepEqual([schema(JSON.parse(file)), cad(JSON.parse(file))], [outside, outside]);
    });
  }
  test('hai schema cho cùng phán quyết trên mọi tệp mẫu và mọi ca sửa', () => {
    const files = [...readdirSync(DIR).filter((n) => n.startsWith('fixture')).map(json), ...Object.values(bad).map((change) => ({ ...golden, ...change }))];
    for (const key of Object.keys(golden)) files.push(Object.fromEntries(Object.entries(golden).filter(([k]) => k !== key)));
    for (const file of files) assert.equal(cad(file), schema(file), JSON.stringify(file));
    assert.deepEqual(Object.keys(json('cad3d/schema.json').properties).sort(), Object.keys(golden).sort());
  });
  for (const { name, file } of json('rejected-text.json')) {
    test(`từ chối cách viết mà CAD3D không nhận: ${name}`, () => {
      assert.throws(() => readLightTrace(file), { name: 'FileError' });
      assert.throws(() => readLightTrace(new TextEncoder().encode(file)), { name: 'FileError' });
    });
  }
  test('khoảng trắng và xuống dòng không làm tệp hỏng', () => {
    for (const text of [JSON.stringify(golden, null, 2), `${JSON.stringify(golden)} \r\n`]) assert.deepEqual(readLightTrace(text), golden);
  });
  test('thiếu bất kỳ trường nào cũng bị từ chối', () => {
    for (const key of Object.keys(golden)) {
      const { [key]: _, ...rest } = golden;
      assert.throws(() => parseLightTrace(rest), { name: 'FileError' }, key);
      assert.equal(schema(rest), false, key);
    }
  });
});

describe('xuất từ firmware thật', () => {
  test('hai bài mẫu: 40/60 đổi ở mẫu 6 và 11, 50/50 đổi mười lần', async () => {
    const [fifty, wide] = await exportTraces(engine, SAMPLES);
    assert.deepEqual([fifty.name, wide.name], ['light-50.json', 'light-40-60.json']);
    assert.deepEqual(JSON.parse(wide.text).outputs, golden.outputs);
    assert.deepEqual(wide.evidence.changesAt, [6, 11]);
    assert.deepEqual(JSON.parse(fifty.text).outputs, json('fixture-50.json').outputs);
    assert.deepEqual(fifty.evidence.changesAt, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const f of [fifty, wide]) {
      const trace = readLightTrace(f.text);
      assert.equal(trace.source, 'labwired-wasm');
      assert.equal(trace.elfSha256, createHash('sha256').update(lab.elfs[f.evidence.preset]).digest('hex'));
      assert.equal(trace.engineSha256, createHash('sha256').update(lab.wasm).digest('hex'));
      assert.equal(f.evidence.identicalResets, 20);
      assert.equal(f.text, `${JSON.stringify(trace)}\n`);
      const near = f.evidence.nearThreshold;
      assert.deepEqual(near.samples, NEAR[f.evidence.preset]);
      assert.deepEqual(near.outputs, oracle(near.samples, trace.onBelow, trace.offAtOrAbove));
    }
  });
  test('cùng mức 51, đầu ra khác nhau tùy lịch sử', async () => {
    const expected = json('fixture-40-60-history.json');
    assert.deepEqual((await capture('bat40-tat60', expected.samples)).trace.outputs, expected.outputs);
  });
  test('mọi cấu hình đèn: ngay hai bên ngưỡng, so mức và so mã ADC cho cùng quyết định', async () => {
    const presets = lab.release.presets.filter((p) => p.sense === 0);
    assert.ok(presets.length >= 20);
    for (const { id, onPct: on, offPct: off } of presets) {
      const samples = [100, on, on - 1, on, off - 1, off, off - 1, 0, 100];
      const run = await engine.run(id, samples, undefined, { identify: true });
      const trace = packLightTrace({ experiment: LIGHT_EXPERIMENT, presetId: id, samples, run, release: engine.release });
      assert.deepEqual(trace.outputs, oracle(samples, on, off), id);
    }
  });
});

describe('không đóng gói khi thiếu bằng chứng', () => {
  const cases = {
    'bài quạt': [(j) => { j.experiment = { ...LIGHT_EXPERIMENT, sensorId: 'nhiet-do', actuatorId: 'quat', sense: 1 }; }, 'not-light'],
    'đèn sưởi': [(j) => { j.experiment = { ...LIGHT_EXPERIMENT, actuatorId: 'den-suoi' }; }, 'not-light'],
    'cấu hình của bài quạt': [(j) => { j.presetId = lab.release.presets.find((p) => p.sense === 1).id; }, 'unknown-preset'],
    'cấu hình khác lần chạy': [(j) => { j.presetId = 'bat50-tat50'; }, 'wrong-preset'],
    'thiếu mẫu': [(j) => { j.run.records.pop(); }, 'incomplete'],
    'không có mẫu': [(j) => { j.samples = []; j.run.records = []; }, 'incomplete'],
    'đổi đầu vào sau khi chạy': [(j) => { j.samples[3] = 47; }, 'sequence'],
    'sai thứ tự': [(j) => { j.run.records[2].n = 9; }, 'sequence'],
    'ADC không khớp': [(j) => { j.run.records[2].adc += 1; }, 'adc'],
    'PB5 khác quyết định': [(j) => { j.run.records[5].pad = 0; }, 'pin-mismatch'],
    'đọc lại PINB khác': [(j) => { j.run.records[5].pin = 0; }, 'pin-mismatch'],
    'đèn trên bo khác': [(j) => { j.run.records[5].led = 0; }, 'pin-mismatch'],
    'cả ba cách đọc PB5 đều khác quyết định': [(j) => { Object.assign(j.run.records[5], { pad: 0, pin: 0, led: 0 }); }, 'pin-mismatch'],
    'đứt chuỗi trước sau': [(j) => { j.run.records[6].before = 0; }, 'pin-mismatch'],
    'không quan sát PB5': [(j) => { delete j.run.records[0].pad; }, 'unobserved'],
    'không có mã băm': [(j) => { delete j.run.identity; }, 'unverified'],
    'engine phiên bản khác': [(j) => { j.run.identity.engineSha256 = 'e'.repeat(64); }, 'wrong-version'],
    'cấu hình bo khác': [(j) => { j.run.identity.boardSha256 = 'e'.repeat(64); }, 'wrong-version'],
  };
  for (const [name, [damage, code]] of Object.entries(cases)) {
    test(name, async () => {
      const good = structuredClone({ ...await job(), release: undefined });
      good.release = engine.release;
      assert.deepEqual(packLightTrace(good).outputs, golden.outputs);
      damage(good);
      assert.throws(() => packLightTrace(good), { name: 'TraceError', code });
    });
  }
  test('chỉ bài đèn theo ánh sáng mới có tín hiệu', () => {
    assert.ok(isLightLesson(LIGHT_EXPERIMENT));
    for (const actuatorId of ['quat', 'may-bom', 'den-suoi']) assert.equal(isLightLesson({ ...LIGHT_EXPERIMENT, actuatorId }), false);
    assert.equal(isLightLesson({ ...LIGHT_EXPERIMENT, sensorId: 'nhiet-do' }), false);
    assert.equal(isLightLesson(null), false);
  });
  test('đầu vào ngoài thang bị chặn trước khi tới engine', async () => {
    for (const samples of [[101], [-1], [1.5], ['80'], []]) await assert.rejects(capture('bat40-tat60', samples), JSON.stringify(samples));
  });
  test('hủy giữa chừng không để lại tín hiệu, lần sau chạy lại được', async () => {
    const stop = new AbortController();
    const pending = capture('bat40-tat60', SAMPLES, { signal: stop.signal });
    stop.abort();
    await assert.rejects(pending);
    assert.deepEqual((await capture('bat40-tat60', SAMPLES)).trace.outputs, golden.outputs);
  });
  test('worker chết giữa chừng thì báo lỗi, lần sau mở worker mới', async () => {
    const own = nodeEngine({ lab });
    try {
      await own.init();
      const pending = captureLightTrace(own, { experiment: LIGHT_EXPERIMENT, presetId: 'bat40-tat60', samples: SAMPLES });
      setImmediate(() => own.dispose());
      await assert.rejects(pending);
      assert.deepEqual((await captureLightTrace(own, { experiment: LIGHT_EXPERIMENT, presetId: 'bat40-tat60', samples: SAMPLES })).trace.outputs, golden.outputs);
    } finally {
      own.dispose();
    }
  });
  test('byte WASM khác release thì worker từ chối, dù kết quả vẫn đúng', async () => {
    // Thêm một custom section rỗng nghĩa: engine chạy y hệt nhưng là tệp khác.
    const wasm = Buffer.concat([lab.wasm, Buffer.from([0, 2, 1, 0x78])]);
    const own = nodeEngine({ lab: { ...lab, wasm } });
    try {
      await assert.rejects(captureLightTrace(own, { experiment: LIGHT_EXPERIMENT, presetId: 'bat40-tat60', samples: SAMPLES }), /không khớp bộ bài/);
    } finally {
      own.dispose();
    }
  });
  test('đổi phiên bản giữa hai lần chạy thì từ chối', async () => {
    let calls = 0;
    const real = await job();
    const swap = { release: real.release, init: async () => {}, run: async () => { calls += 1; if (calls === 2) swap.release = { ...real.release }; return structuredClone(real.run); } };
    await assert.rejects(captureLightTrace(swap, real), { code: 'wrong-version' });
  });
  test('hai lần chạy khác nhau thì từ chối', async () => {
    let calls = 0;
    const real = await job();
    const flaky = { release: real.release, init: async () => {}, run: async () => { const r = structuredClone(real.run); calls += 1; r.records[5].cycle += calls; return r; } };
    await assert.rejects(captureLightTrace(flaky, real), { code: 'not-repeatable' });
  });
  test('worker không trả lời thì hết giờ', async () => {
    const mute = new EngineClient({ loadAssets: async () => lab, createWorker: () => ({ postMessage() {}, terminate() {} }) }, { watchdogMs: 20 });
    await assert.rejects(captureLightTrace(mute, { experiment: LIGHT_EXPERIMENT, presetId: 'bat40-tat60', samples: SAMPLES }));
  });
});

describe('chạy lại để kiểm tệp', () => {
  test('tệp thật khớp; sửa bất kỳ đầu ra nào cũng bị phát hiện đúng mẫu', async () => {
    const { trace } = await capture('bat40-tat60', SAMPLES);
    assert.equal((await verifyLightTrace(engine, trace)).status, 'match');
    for (let i = 0; i < trace.outputs.length; i += 1) {
      const outputs = trace.outputs.with(i, 1 - trace.outputs[i]);
      const result = await verifyLightTrace(engine, { ...trace, outputs });
      assert.deepEqual([result.ok, result.status, result.firstMismatch], [false, 'mismatch', i + 1]);
    }
  });
  test('nói rõ khi tệp là mẫu, firmware lạ, ngưỡng sai hoặc engine khác', async () => {
    const { trace } = await capture('bat40-tat60', SAMPLES);
    const status = async (change) => { const r = await verifyLightTrace(engine, { ...trace, ...change }); return [r.ok, r.status]; };
    assert.deepEqual(await status({ source: 'fixture' }), [false, 'fixture']);
    assert.deepEqual(await status({ elfSha256: 'b'.repeat(64) }), [false, 'unknown-firmware']);
    assert.deepEqual(await status({ onBelow: 30 }), [false, 'wrong-thresholds']);
    assert.deepEqual(await status({ engineSha256: 'e'.repeat(64) }), [true, 'other-engine']);
  });
});

describe('dòng lệnh', () => {
  const CLI = join(APP, 'tools/light-trace.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'light-trace-'));
  after(() => rmSync(tmp, { recursive: true, force: true }));

  test('xuất hai lần giống nhau từng byte; tệp bị sửa làm lệnh kiểm thất bại', { skip: !existsSync(join(APP, 'dist/release.json')) && 'cần dist/: npm run build' }, () => {
    const out = [join(tmp, 'a'), join(tmp, 'b')];
    for (const dir of out) execFileSync(process.execPath, [CLI, 'export', '--out', dir]);
    for (const name of ['light-50.json', 'light-40-60.json']) {
      const bytes = readFileSync(join(out[0], name));
      assert.deepEqual(bytes, readFileSync(join(out[1], name)));
      const evidence = JSON.parse(readFileSync(join(out[0], 'evidence.json'), 'utf8'));
      assert.equal(evidence.files[name].sha256, createHash('sha256').update(bytes).digest('hex'));
      assert.match(evidence.commit, /^[0-9a-f]{40}$/);
      assert.ok(evidence.buildId);
    }
    const good = join(out[0], 'light-40-60.json');
    const edited = join(tmp, 'sua.json');
    writeFileSync(edited, readFileSync(good, 'utf8').replace('"outputs":[0,0,0', '"outputs":[0,1,0'));
    assert.equal(spawnSync(process.execPath, [CLI, 'verify', good]).status, 0);
    const caught = spawnSync(process.execPath, [CLI, 'verify', good, edited], { encoding: 'utf8' });
    assert.equal(caught.status, 1);
    assert.match(caught.stdout, /HỎNG sua\.json: mismatch.*mẫu 2/);
  });
  test('không có engine thì không tạo tệp', () => {
    const app = join(tmp, 'app');
    for (const dir of ['firmware/prebuilt', 'engine']) mkdirSync(join(app, dir), { recursive: true });
    copyFileSync(join(APP, 'firmware/prebuilt/manifest.json'), join(app, 'firmware/prebuilt/manifest.json'));
    assert.throws(() => readLab({ app }), /Chưa có engine/);
  });
});
