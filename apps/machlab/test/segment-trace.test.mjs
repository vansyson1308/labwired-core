// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import Ajv from 'ajv';
import Ajv2020 from 'ajv/dist/2020.js';
import { DigitBench, PINS } from '../morph-one/digit-bench.js';
import { DEMOS } from '../morph-one/cli.mjs';
import { digitEngine, readDigitLab } from '../morph-one/files.mjs';
import { captureSegmentTrace, formatSegmentTrace, packSegmentTrace, parseSegmentTrace, readSegmentTrace, verifySegmentTrace } from '../morph-one/segment-trace.js';
import { APP, WasmSimulator, sha256 } from './engine-node.js';

const DIR = join(APP, 'tests/contracts/segment-trace-v1');
const json = (name) => JSON.parse(readFileSync(join(DIR, name), 'utf8'));
// Bảng chỉ có trong test và trong firmware C. Mã sản phẩm không được biết nó.
const ORACLE = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
const VECTOR = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
const lab = readDigitLab();
const engine = digitEngine({ lab });
after(() => engine.dispose());

function play(digits, { elf = lab.elf, Sim = WasmSimulator } = {}) {
  const bench = new DigitBench(Sim, { ...lab, elf });
  try {
    bench.boot();
    const records = digits.map((d) => bench.digit(d));
    bench.settle();
    return records;
  } finally {
    bench.dispose();
  }
}
/** Tìm bảng hình trong ELF; phải có đúng một chỗ. */
function patched(change) {
  const elf = Buffer.from(lab.elf);
  const at = elf.indexOf(Buffer.from(ORACLE));
  assert.ok(at > 0 && elf.indexOf(Buffer.from(ORACLE), at + 1) < 0);
  change(elf, at);
  return new Uint8Array(elf);
}

describe('hợp đồng segment-trace/v1', () => {
  const schema = new Ajv({ strict: true }).compile(json('schema.json'));
  test('tệp mẫu đúng vector của đặc tả', () => {
    assert.deepEqual(json('fixture-0-9-0.json'), {
      schema: 'hsa.segment-trace', version: 1, source: 'fixture', board: 'arduino-nano', timebase: 'sample-index', order: 'abcdefg',
      pins: ['PD2', 'PD3', 'PD4', 'PD5', 'PD6', 'PD7', 'PB0'], activeHigh: true, engineSha256: 'a'.repeat(64), elfSha256: 'b'.repeat(64), boardSha256: 'c'.repeat(64),
      digits: VECTOR, masks: [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 63],
    });
    const names = readdirSync(DIR).filter((n) => n.startsWith('fixture'));
    assert.equal(names.length, 3);
    for (const name of names) {
      const text = readFileSync(join(DIR, name), 'utf8');
      const trace = readSegmentTrace(text);
      assert.equal(formatSegmentTrace(trace), text.replace(/\r\n/g, '\n'), name);
      assert.equal(trace.source, 'fixture');
      assert.ok(schema(trace), name);
      assert.deepEqual(trace.masks, trace.digits.map((d) => ORACLE[d]), name);
    }
  });
  const TEXT_ONLY = /viết|lặp|BOM/; // JSON Schema không thấy cách viết
  for (const { name, file } of json('rejected.json')) {
    test(`từ chối ${name}`, () => {
      assert.throws(() => readSegmentTrace(file), { name: 'FileError' });
      assert.throws(() => readSegmentTrace(new TextEncoder().encode(file)), { name: 'FileError' });
      if (!TEXT_ONLY.test(name)) assert.equal(schema(JSON.parse(file)), name === 'thiếu một mặt nạ');
    });
  }
  // cad3d/ là bản sao nguyên văn từ repo CAD3D. Hai bên phải nhận và từ chối cùng một tập tệp.
  const cad = new Ajv2020({ strict: true }).compile(json('cad3d/schema.json'));
  const theirs = json('cad3d/rejected.json');
  test('bộ ca âm: 32 tệp của Mạch Lab, 45 tệp của CAD3D', () => assert.deepEqual([json('rejected.json').length, theirs.length], [32, 45]));
  for (const { name, file } of theirs) {
    test(`từ chối tệp âm của CAD3D: ${name}`, () => {
      assert.throws(() => readSegmentTrace(file), { name: 'FileError' });
      assert.throws(() => readSegmentTrace(new TextEncoder().encode(file)), { name: 'FileError' });
    });
  }
  test('hai schema cho cùng phán quyết', () => {
    const golden = json('fixture-0-9-0.json');
    const files = [golden, ...Object.keys(golden).map((key) => Object.fromEntries(Object.entries(golden).filter(([k]) => k !== key)))];
    for (const { file } of [...theirs, ...json('rejected.json')]) try { files.push(JSON.parse(file)); } catch { /* không phải JSON: bên đọc tự từ chối */ }
    assert.ok(files.length > 80);
    for (const file of files) assert.equal(cad(file), schema(file), JSON.stringify(file));
  });
  test('thiếu bất kỳ trường nào, quá 64 KiB hoặc không phải đối tượng đều bị từ chối', () => {
    const golden = json('fixture-0-9-0.json');
    for (const key of Object.keys(golden)) assert.throws(() => parseSegmentTrace(Object.fromEntries(Object.entries(golden).filter(([k]) => k !== key))), { name: 'FileError' }, key);
    assert.throws(() => readSegmentTrace(JSON.stringify(golden).padEnd(64 * 1024 + 1)), { code: 'too-big' });
    for (const raw of [null, [], 'x', 1]) assert.throws(() => parseSegmentTrace(raw), { name: 'FileError' });
  });
});

describe('firmware thật', () => {
  for (const [name, digits] of Object.entries({ 'vector của đặc tả': VECTOR, 'chuỗi ngược': VECTOR.toReversed(), 'hai số 8 liền nhau': [1, 8, 8, 1], 'một mẫu': [4], '24 mẫu': Array.from({ length: 24 }, (_, i) => (i * 7) % 10) })) {
    test(`${name}: mức chân đúng bảng độc lập`, async () => {
      const { trace, text, run } = await captureSegmentTrace(engine, digits);
      assert.deepEqual(trace.masks, digits.map((d) => ORACLE[d]));
      assert.deepEqual([trace.source, trace.digits], ['labwired-wasm', digits]);
      assert.deepEqual([trace.elfSha256, trace.engineSha256], [sha256(lab.elf), sha256(lab.wasm)]);
      assert.equal(formatSegmentTrace(readSegmentTrace(text)), text);
      assert.deepEqual(run.records.map((r) => r.n), digits.map((_, i) => i + 1));
    });
  }
  test('mọi cặp chữ số liền nhau: hình sau không phụ thuộc hình trước', () => {
    for (let a = 0; a < 10; a += 1) {
      const digits = Array.from({ length: 10 }, (_, b) => [a, b]).flat();
      assert.deepEqual(play(digits).map((r) => r.mask), digits.map((d) => ORACLE[d]));
    }
  });
  test('hai số 8 liền nhau: mẫu sau vẫn được xác nhận dù không chân nào đổi', () => {
    const [first, second] = play([8, 8]);
    assert.deepEqual([first.changed, second.changed, second.n, second.settledCycle], [127, 0, 2, null]);
  });
  test('hai cổng không ghi cùng lúc: có xé, nhưng không quá một chu kỳ', () => {
    const spreads = play([1, 8, 1, 8]).map((r) => r.spreadCycles);
    assert.deepEqual(spreads, [0, 1, 1, 1]);
  });
  test('máy mới ở mỗi lần chạy: không mang hình cũ, chạy lại giống hệt', async () => {
    const run = (digits) => engine.run('chu-so', digits, undefined, { identify: true });
    const first = await run([8]);
    await run([1, 2, 3]);
    assert.deepEqual(await run([8]), first);
    assert.equal(first.records[0].changed, 127, 'từ trạng thái tắt hết');
  });
  test('byte không phải chữ số: firmware báo E, chân giữ nguyên', () => {
    const bench = new DigitBench(WasmSimulator, lab);
    try {
      bench.boot();
      bench.digit(2);
      const real = bench.sim.feed_uart_input.bind(bench.sim);
      bench.sim.feed_uart_input = () => real(new Uint8Array([0x3a]));
      assert.throws(() => bench.digit(3), { code: 'bad-record', message: /"E,2,58"/ });
      assert.equal(bench.levels.reduce((m, v, i) => m | (v << i), 0), ORACLE[2]);
    } finally {
      bench.dispose();
    }
  });
  test('từ chối ngoài giới hạn trước khi chạy', async () => {
    for (const digits of [[], Array(25).fill(1)]) await assert.rejects(captureSegmentTrace(engine, digits), { code: 'too-long' });
    for (const digits of [[10], [-1], [1.5], ['1'], [null]]) await assert.rejects(captureSegmentTrace(engine, digits), { code: 'bad-digit' });
    await assert.rejects(engine.run('bat40-tat60', [1]), { code: 'unknown-program' });
  });
});

describe('phá có chủ ý', () => {
  test('đảo một đoạn trong firmware: tín hiệu ghi đúng cái sai, và khác bảng', () => {
    for (let segment = 0; segment < 7; segment += 1) {
      const elf = patched((bytes, at) => { bytes[at + 5] ^= 1 << segment; });
      const masks = play(VECTOR, { elf }).map((r) => r.mask);
      assert.deepEqual(masks, VECTOR.map((d) => (d === 5 ? ORACLE[5] ^ (1 << segment) : ORACLE[d])));
      assert.notDeepEqual(masks, VECTOR.map((d) => ORACLE[d]));
    }
  });

  /** Engine thật, chỉ sửa điều máy phân tích logic báo ra. */
  const meddle = (edit) => ({
    new_from_config(...args) {
      const sim = WasmSimulator.new_from_config(...args);
      return new Proxy(sim, { get: (t, key) => (typeof t[key] !== 'function' ? t[key] : edit[key] ? (...a) => edit[key](t, ...a) : t[key].bind(t)) });
    },
  });
  const edges = (change) => ({ read_logic_edges(sim, cursor) { const b = sim.read_logic_edges(cursor); change(b.get('edges')); return b; } });
  test('một chân đo được ngược với firmware', () => {
    PINS.forEach((pin, ch) => {
      const Sim = meddle(edges((list) => { for (const e of list) if (e.get('ch') === ch) e.set('value', !e.get('value')); }));
      assert.throws(() => play([8], { Sim }), { code: 'pin-mismatch' }, pin);
    });
  });
  test('một đoạn không đổi', () => {
    const Sim = meddle(edges((list) => { list.splice(list.findIndex((e) => e.get('ch') === 6) >>> 0, 1); }));
    assert.throws(() => play([8], { Sim }), { code: 'pin-mismatch' });
  });
  test('đoạn g tới muộn: báo bị xé', () => {
    const Sim = meddle(edges((list) => { for (const e of list) if (e.get('ch') === 6) e.set('cycle', e.get('cycle') + 100); }));
    assert.throws(() => play([8], { Sim }), { code: 'torn' });
  });
  test('một chân đổi hai lần', () => {
    const Sim = meddle(edges((list) => { if (list.length) list.push(list.at(-1)); }));
    assert.throws(() => play([8], { Sim }), { code: 'glitch' });
  });
  test('chân thả nổi đọc ra 0 không được tính là đoạn tắt', () => {
    const Sim = meddle({ read_logic_states(sim, cursor) { const b = sim.read_logic_states(cursor); b.set('edges', b.get('edges').filter((e) => e.get('ch') !== 6)); return b; } });
    assert.throws(() => play([1], { Sim }), { code: 'not-driven', message: /PB0/ });
  });
  test('engine không có chân thì nói rõ chân nào', () => {
    const Sim = meddle({ watch_logic_signals(sim, refs) { return sim.watch_logic_signals(refs.map((r) => (r.peripheral === 'portb' ? { ...r, peripheral: 'porth' } : r))); } });
    assert.throws(() => play([1], { Sim }), { code: 'no-pad', message: /PB0/ });
  });
  test('không đóng gói lần chạy thiếu mẫu, sai thứ tự, sai chân hoặc sai mã băm', async () => {
    const digits = [1, 2, 3];
    const { run } = await captureSegmentTrace(engine, digits);
    const pack = (change) => () => { const copy = structuredClone(run); change(copy); return packSegmentTrace({ digits, run: copy, release: engine.release }); };
    assert.doesNotThrow(pack(() => {}));
    assert.throws(pack((r) => r.records.pop()), { code: 'incomplete' });
    assert.throws(pack((r) => r.records.reverse()), { code: 'sequence' });
    assert.throws(pack((r) => { r.records[1].mask ^= 1; }), { code: 'pin-mismatch' });
    assert.throws(pack((r) => { r.identity.elfSha256 = 'd'.repeat(64); }), { code: 'wrong-version' });
    assert.throws(pack((r) => { delete r.identity; }), { code: 'unverified' });
  });
});

describe('chạy lại để kiểm tệp', () => {
  test('sửa bất kỳ bit nào ở bất kỳ mẫu nào cũng bị chỉ ra', async () => {
    const { trace } = await captureSegmentTrace(engine, VECTOR);
    assert.deepEqual((await verifySegmentTrace(engine, trace)).status, 'match');
    for (let i = 0; i < 11; i += 1) {
      const bad = { ...trace, masks: trace.masks.with(i, trace.masks[i] ^ (1 << (i % 7))) };
      const result = await verifySegmentTrace(engine, bad);
      assert.deepEqual([result.ok, result.status, result.firstMismatch], [false, 'mismatch', i + 1]);
    }
    assert.equal((await verifySegmentTrace(engine, { ...trace, digits: trace.digits.with(3, 4) })).status, 'mismatch');
  });
  test('nói rõ tệp mẫu, firmware lạ và engine khác', async () => {
    const { trace } = await captureSegmentTrace(engine, [7]);
    const status = async (change) => { const r = await verifySegmentTrace(engine, { ...trace, ...change }); return [r.ok, r.status]; };
    assert.deepEqual(await status({ source: 'fixture' }), [false, 'fixture']);
    assert.deepEqual(await status({ elfSha256: 'd'.repeat(64) }), [false, 'unknown-firmware']);
    assert.deepEqual(await status({ engineSha256: 'd'.repeat(64) }), [true, 'other-engine']);
  });
});

test('dòng lệnh: xuất, kiểm, và đỏ khi tệp bị sửa', () => {
  const out = mkdtempSync(join(tmpdir(), 'chu so '));
  try {
    const cli = (...args) => spawnSync(process.execPath, [join(APP, 'morph-one/cli.mjs'), ...args], { encoding: 'utf8' });
    assert.equal(cli('export', '--out', out).status, 0);
    const paths = Object.keys(DEMOS).map((n) => join(out, n));
    assert.equal(cli('verify', ...paths).status, 0);
    const evidence = JSON.parse(readFileSync(join(out, 'evidence.json'), 'utf8'));
    for (const path of paths) assert.equal(evidence.files[path.slice(out.length + 1)].sha256, sha256(readFileSync(path)));
    writeFileSync(paths[0], readFileSync(paths[0], 'utf8').replace('"masks":[63', '"masks":[62'));
    const bad = cli('verify', ...paths);
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /HỎNG segment-0-9-0\.json: mismatch/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('firmware chữ số không nằm trong danh mục bài học, bản web không mang theo', () => {
  const lesson = readFileSync(join(APP, 'firmware/prebuilt/manifest.json'), 'utf8');
  assert.ok(!lesson.includes(lab.release.elfSha256));
  for (const name of ['main.jsx', 'worker.js']) assert.doesNotMatch(readFileSync(join(APP, 'src', name), 'utf8'), /morph-one|segment-trace/);
  // Bảng chữ số chỉ được nằm trong firmware C.
  for (const name of ['digit-bench.js', 'segment-trace.js', 'worker.mjs', 'files.mjs', 'cli.mjs']) assert.doesNotMatch(readFileSync(join(APP, 'morph-one', name), 'utf8'), /\b(91|79|102|109|125|111)\b|0x(5b|4f|6d|7d|6f)/i, name);
});
