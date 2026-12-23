// SPDX-License-Identifier: MIT
// ELF → ADC → PB5 trong Web Worker của trình duyệt, không qua giao diện.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPECTED } from '../test/expected.js';
import { lab } from './helpers.js';

/** Nói chuyện thẳng với worker.js mà bản web dùng. */
async function talk(page) {
  await page.evaluate(async () => {
    const [labData, wasm] = await Promise.all([fetch('lab.json').then((r) => r.json()), fetch('labwired.wasm').then((r) => r.arrayBuffer())]);
    const bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    const w = new Worker('worker.js');
    let next = 1;
    const wait = new Map();
    w.onmessage = ({ data }) => { wait.get(data.id)(data); wait.delete(data.id); };
    window.send = (msg, onId) => new Promise((resolve) => { const id = next++; wait.set(id, resolve); w.postMessage({ id, ...msg }); onId?.(id); });
    window.cancel = (target) => w.postMessage({ op: 'cancel', target });
    window.elfs = Object.fromEntries(Object.entries(labData.elfs).map(([k, v]) => [k, bytes(v)]));
    window.assets = { release: labData.release, systemYaml: labData.systemYaml, chipYaml: labData.chipYaml, elfs: window.elfs, wasm };
    await window.send({ op: 'init', ...window.assets });
  });
  return (presetId, samples) => page.evaluate((m) => window.send({ op: 'run', ...m }), { presetId, samples });
}

test('ELF chạy trong worker cho đúng bảng đáp án, hủy được, chặn ELF bị sửa', async (t) => {
  const l = await lab(t);
  const page = await l.session();
  await page.goto(l.url);
  const run = await talk(page);

  for (const [id, cases] of Object.entries(EXPECTED)) {
    for (const c of cases) {
      const r = await run(id, c.in);
      assert.ok(r.ok, r.message);
      assert.deepEqual(r.result.outputs, c.out, `${id}, ${c.name}`);
      assert.deepEqual(r.result.adc, c.in.map((p) => Math.floor((p * 1024) / 100)));
      assert.deepEqual(r.result.records.map((x) => x.n), c.in.map((_, i) => i + 1), 'mỗi mẫu đúng một lần');
    }
  }
  // Đối chứng: firmware chiều ngược cho kết quả ngược.
  assert.deepEqual((await run('cao-bat50-tat50', [80, 20, 80])).result.outputs, [1, 0, 1]);

  const cancelled = await page.evaluate(() => window.send({ op: 'run', presetId: 'bat50-tat50', samples: Array(24).fill(50) }, (id) => window.cancel(id)));
  assert.deepEqual([cancelled.ok, cancelled.code], [false, 'cancelled']);
  assert.deepEqual((await run('bat40-tat60', [51])).result.outputs, [0], 'sau khi hủy, máy mới sạch');
  assert.equal((await run('bat50-tat50', Array(25).fill(1))).code, 'too-long');

  const bad = await page.evaluate(async () => {
    window.elfs['bat45-tat55'][200] ^= 1;
    await window.send({ op: 'init', ...window.assets, elfs: window.elfs });
    return window.send({ op: 'run', presetId: 'bat45-tat55', samples: [80] });
  });
  assert.equal(bad.code, 'bad-elf');
  assert.deepEqual(l.problems, []);
});
