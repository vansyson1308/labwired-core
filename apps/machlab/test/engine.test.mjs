// SPDX-License-Identifier: MIT
// ELF thật → ADC → PB5 trong engine LabWired thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADC_MAX, expectedAdcCode, plain } from '../src/core/bench.js';
import { changesOf } from '../src/core/observe.js';
import { EXPECTED } from './expected.js';
import { WasmSimulator, bench, elfOf, firmware, run } from './engine-node.js';

async function checkTable(id, options) {
  for (const c of EXPECTED[id]) {
    const { outputs } = await run(id, c.in, options);
    assert.deepEqual(outputs, c.out, `${id}, ${c.name}`);
    if (c.changes !== undefined) assert.equal(changesOf(outputs).length, c.changes);
    if (c.at) assert.deepEqual(changesOf(outputs), c.at);
  }
}

test('bảng đáp án của đề bài', async (t) => {
  for (const id of Object.keys(EXPECTED)) await t.test(id, () => checkTable(id));
});

test('đảo logic trong firmware thì bảng đáp án phải báo sai', async () => {
  // Cùng nguồn C, cùng ngưỡng 50/50, chiều quyết định ngược lại.
  const inverted = { elf: elfOf('cao-bat50-tat50'), preset: firmware.presets.find((p) => p.id === 'cao-bat50-tat50') };
  await assert.rejects(checkTable('bat50-tat50', inverted), { name: 'AssertionError' });
});

test('nạp nhầm ELF bị phát hiện qua lời chào của firmware', async () => {
  await assert.rejects(run('bat40-tat60', [80], { elf: elfOf('bat50-tat50') }), { code: 'wrong-firmware' });
});

const mvFor = (code) => Math.ceil((code * 5000) / 1024);

test('quy ước bằng ngưỡng, tính theo mã ADC nguyên, cho cả 50 cấu hình', () => {
  for (const p of firmware.presets) {
    const b = bench(p.id);
    b.boot();
    const at = (code) => {
      const r = b.sampleMillivolts(mvFor(code));
      assert.equal(r.adc, code, `${p.id}: đưa mã ${code}`);
      return r.after;
    };
    if (p.sense === 0) {
      assert.equal(at(p.onCode), 0, `${p.id}: bằng ngưỡng bật thì chưa bật`);
      assert.equal(at(p.onCode - 1), 1, `${p.id}: dưới ngưỡng bật một mã thì bật`);
      if (p.offCode > p.onCode) assert.equal(at(p.offCode - 1), 1, `${p.id}: dưới ngưỡng tắt một mã thì giữ`);
      assert.equal(at(p.offCode), 0, `${p.id}: bằng ngưỡng tắt thì tắt`);
      if (p.offCode > p.onCode) assert.equal(at(p.offCode - 1), 0, `${p.id}: đã tắt thì giữ tắt`);
    } else {
      assert.equal(at(p.onCode - 1), 0, `${p.id}: dưới ngưỡng bật một mã thì chưa bật`);
      assert.equal(at(p.onCode), 1, `${p.id}: bằng ngưỡng bật thì bật`);
      if (p.offCode < p.onCode) assert.equal(at(p.offCode), 1, `${p.id}: bằng ngưỡng tắt thì giữ`);
      assert.equal(at(p.offCode - 1), 0, `${p.id}: dưới ngưỡng tắt một mã thì tắt`);
    }
    b.dispose();
  }
});

test('thang ADC: mọi mức phần trăm, và mọi mã trong 0..1023', () => {
  const b = bench('bat50-tat50');
  b.boot();
  for (let pct = 0; pct <= 100; pct += 1) {
    const r = b.samplePct(pct);
    assert.equal(r.mv, pct * 50);
    assert.equal(r.adc, Math.min(1023, Math.floor(pct * 10.24 + 1e-9)), `mức ${pct}`);
  }
  for (let code = 0; code <= ADC_MAX; code += 1) assert.equal(b.sampleMillivolts(mvFor(code)).adc, code);
  assert.equal(expectedAdcCode(5000), 1023);
  b.dispose();
});

test('ngưỡng phần trăm và ngưỡng mã ADC cho cùng quyết định với mọi mức nguyên', async () => {
  const { records } = await run('bat40-tat60', Array.from({ length: 101 }, (_, i) => i));
  for (const r of records) assert.equal(r.after, r.pct < 60 ? 1 : 0, `mức ${r.pct}, đi lên từ 0`);
});

test('20 lần khởi động lại cho cùng chuỗi quyết định, cùng chu kỳ', async () => {
  const input = EXPECTED['bat40-tat60'][1].in;
  const pick = (r) => r.records.map(({ n, adc, before, after, cycle, edgeCycle }) => [n, adc, before, after, cycle, edgeCycle]);
  const first = pick(await run('bat40-tat60', input));
  for (let i = 0; i < 19; i += 1) assert.deepEqual(pick(await run('bat40-tat60', input)), first);
});

test('lần thử mới không mang trạng thái của lần trước', async () => {
  assert.equal((await run('bat40-tat60', [20])).outputs[0], 1);
  assert.equal((await run('bat40-tat60', [51])).outputs[0], 0);
});

/** Engine thật nhưng một câu trả lời bị sửa, để chứng minh phép đối chiếu có tác dụng. */
function tampered(method, change) {
  return {
    new_from_config: (...args) => {
      const sim = WasmSimulator.new_from_config(...args);
      const real = sim[method].bind(sim);
      let calls = 0;
      sim[method] = (...a) => change(plain(real(...a)), (calls += 1));
      return sim;
    },
  };
}

test('bốn nguồn về PB5 được đối chiếu, sai một nguồn là dừng', async () => {
  const samples = [80, 20, 80];
  await assert.rejects(run('bat50-tat50', samples, { Sim: tampered('get_board_io_states', (v, n) => (n > 2 ? v.map((s) => ({ ...s, active: !s.active })) : v)) }), { code: 'pin-mismatch' });
  await assert.rejects(run('bat50-tat50', samples, { Sim: tampered('read_logic_edges', (v) => ({ ...v, edges: [] })) }), { code: 'pin-mismatch' });
  await assert.rejects(run('bat50-tat50', samples, { Sim: tampered('read_logic_edges', (v, n) => (n > 2 ? { ...v, dropped: 1 } : v)) }), { code: 'edges-dropped' });
  await assert.rejects(run('bat50-tat50', samples, { Sim: tampered('watch_logic_signals', (v) => v.map((r) => ({ ...r, value: null }))) }), { code: 'no-pad' });
});

test('firmware im lặng thì dừng ở trần chu kỳ, không treo', async () => {
  const mute = { new_from_config: (...a) => { const s = WasmSimulator.new_from_config(...a); s.feed_uart_input = () => {}; return s; } };
  await assert.rejects(run('bat50-tat50', [80], { Sim: mute }), { code: 'timeout' });
});
