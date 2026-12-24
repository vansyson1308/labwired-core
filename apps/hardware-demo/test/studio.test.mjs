// SPDX-License-Identifier: MIT
// Lớp điều phối, với máy chủ Mạch Lab THẬT và máy chủ CAD GIẢ. Bằng chứng với CAD3D thật
// đến từ e2e/driver.mjs trên gói đã đóng, không phải từ đây.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { LAB_SERVER } from '../layout.mjs';
import { Studio, compareMask, percentile, readInput } from '../studio.mjs';

const dir = mkdtempSync(join(tmpdir(), 'điều phối '));
const open = [];
after(async () => { await Promise.all(open.map((s) => s.close())); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
const fixture = join(import.meta.dirname, '../../machlab/mcp/test/fixture-cad.mjs');

async function studio(mode, lab = { command: process.execPath, args: [LAB_SERVER] }) {
  const s = new Studio({ home: mkdtempSync(join(dir, 'phien ')), servers: { lab, cad: { command: process.execPath, args: [fixture, mode] } }, timeoutMs: 20000 });
  open.push(s);
  await s.open();
  return s;
}
async function finished(s, run) {
  while (run.status === 'running') await once(s, 'change');
  return run;
}

/** Vòng de Bruijn: mỗi cặp chữ số có thứ tự xuất hiện đúng một lần. */
const RING = (() => {
  const out = [];
  for (let a = 0; a < 10; a += 1) { out.push(a); for (let b = a + 1; b < 10; b += 1) out.push(a, b); }
  return [...out, out[0]];
})();
const CHUNKS = Array.from({ length: Math.ceil(100 / 23) }, (_, i) => RING.slice(i * 23, i * 23 + 24));

describe('mọi cặp chữ số, firmware thật', () => {
  const pairs = new Map();
  test('100 cặp chạy qua lớp điều phối, mặt nạ không bị xé', async () => {
    const s = await studio('digit');
    assert.deepEqual([s.parts.lab.status, s.parts.cad.status, s.parts.files.status], ['ready', 'ready', 'source']);
    for (const digits of CHUNKS) {
      const run = await finished(s, s.run({ kind: 'digit', digits: digits.join('') }));
      assert.equal(run.status, 'done', run.say);
      const [{ frames, verify }] = run.series;
      assert.deepEqual([frames.map((f) => f.digit), verify.status], [digits, 'match']);
      frames.slice(1).forEach((f, i) => pairs.set(`${frames[i].digit}${f.digit}`, [frames[i].mask, f.mask]));
    }
    assert.equal(pairs.size, 100);
    // Mỗi chữ số một mặt nạ, không phụ thuộc chữ số đứng trước.
    const masks = new Map();
    for (const [pair, [, mask]] of pairs) { masks.has(pair[1]) ? assert.equal(masks.get(pair[1]), mask, pair) : masks.set(pair[1], mask); }
    assert.equal(new Set(masks.values()).size, 10);
  });
  test('ghép cổng này của mẫu trước với cổng kia của mẫu sau: luôn bị phát hiện khi khác', () => {
    let torn = 0;
    for (const [pair, [before, want]] of pairs) {
      for (const got of [(want & 63) | (before & 64), (before & 63) | (want & 64)]) {
        if (got === want) continue; // hai mẫu giống nhau ở cổng đó: không có gì để thấy
        assert.equal(compareMask(got, want, before), 'torn', pair);
        torn += 1;
      }
      assert.equal(compareMask(want, want, before), 'same');
    }
    assert.ok(torn > 100, `${torn}`);
    assert.equal(compareMask(8, 127, 6), 'different');
  });
});

describe('kết quả lệch thì dừng, không hiện như đạt', { concurrency: 3 }, () => {
  for (const [mode, digits, say, frames] of [
    ['digit-torn', '18', /^Mẫu 2 bị xé/, 1],
    ['digit-one-segment', '01234567', /^Mẫu 7: CAD3D hiện/, 6],
    ['digit-reversed', '1', /^Mẫu 1: CAD3D hiện/, 0],
    ['digit-far-page', '1', /địa chỉ trang không nằm trên máy này/, 0],
  ]) {
    test(mode, async () => {
      const s = await studio(mode);
      const run = await finished(s, s.run({ kind: 'digit', digits }));
      assert.equal(run.status, 'failed');
      assert.match(run.say, say);
      assert.equal(run.series[0].frames.length, frames);
      assert.match(readFileSync(join(run.folder, 'bao-cao.html'), 'utf8'), /Không đạt/);
    });
  }
});

describe('phiên làm việc', () => {
  test('số 0 đứng đầu, chạy lại, đèn, tệp bị sửa, đổi dự án giữa chừng, mất CAD', async () => {
    const s = await studio('digit');
    const first = await finished(s, s.run({ kind: 'digit', digits: '007' }));
    assert.deepEqual([first.status, first.digits, first.again], ['done', [0, 0, 7], null]);
    assert.deepEqual(first.series[0].frames.map((f) => f.changed), [null, 0, 63 ^ 7]);
    const second = await finished(s, s.run({ kind: 'digit', digits: '007' }));
    assert.deepEqual(second.again, { run: first.id, sameTrace: true, sameProject: true });

    const light = await finished(s, s.run({ kind: 'light', samples: [80, 20, 51] }));
    assert.equal(light.status, 'done', light.say);
    assert.deepEqual(light.series.map((x) => x.frames.map((f) => f.on)), [[false, true, false], [false, true, true]]);

    // Một bit của mẫu 7 bị sửa, SHA tính lại: hiện đúng tệp, và firmware nói sai ở đâu.
    const seven = await finished(s, s.run({ kind: 'digit', digits: '0123456' }));
    const file = readFileSync(join(seven.folder, seven.series[0].file), 'utf8');
    const trace = JSON.parse(file);
    const forged = JSON.stringify({ ...trace, masks: trace.masks.with(6, trace.masks[6] ^ 64) });
    const checked = await finished(s, s.run({ kind: 'file', text: forged }));
    assert.deepEqual([checked.status, checked.series[0].verify.status, checked.series[0].verify.firstMismatch, checked.series[0].frames[6].mask], ['done', 'mismatch', 7, 61]);
    const wrongSha = await finished(s, s.run({ kind: 'file', text: file, sha256: '0'.repeat(64) }));
    assert.deepEqual([wrongSha.status, wrongSha.series], ['failed', []]);

    // Lần chạy bị bỏ không nhận thêm khung nào, dù câu trả lời của nó còn tới.
    const left = s.run({ kind: 'digit', digits: '0'.repeat(24) });
    while (!left.series[0]?.frames.length) await once(s, 'change');
    const next = s.run({ kind: 'light', samples: [10] });
    const had = left.series[0].frames.length;
    assert.equal(left.status, 'stopped');
    await finished(s, next);
    assert.deepEqual([next.status, left.series[0].frames.length, s.state.run.id], ['done', had, next.id]);

    // CAD chết giữa chừng.
    const cut = s.run({ kind: 'digit', digits: '1'.repeat(24) });
    while (!cut.series[0]?.frames.length) await once(s, 'change');
    process.kill(s.pidOf('cad'));
    await finished(s, cut);
    assert.deepEqual([cut.status, s.parts.cad.status, s.parts.lab.status], ['failed', 'lost', 'ready']);
    assert.match(cut.say, /Mất tiến trình CAD3D/);
    assert.throws(() => s.run({ kind: 'digit', digits: '1' }), { code: 'not-ready' });
    await s.start('cad');
    const back = await finished(s, s.run({ kind: 'digit', digits: '1' }));
    assert.equal(back.status, 'done', back.say);
    const pids = [s.pidOf('lab'), s.pidOf('cad')];
    await s.close();
    for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  });
  test('gói thiếu tệp hoặc có tệp bị đổi: không mở tiến trình nào', async () => {
    const s = new Studio({ home: mkdtempSync(join(dir, 'phien ')), servers: {}, check: async () => ({ total: 3, missing: ['a/chu-so.elf'], changed: ['b.js'] }) });
    await s.open();
    assert.match(s.parts.files.say, /thiếu a\/chu-so\.elf; đã bị đổi: b\.js/);
    assert.deepEqual([s.parts.lab.status, s.parts.cad.status], ['blocked', 'blocked']);
    await s.start('lab');
    assert.equal(s.parts.lab.status, 'blocked');
  });
  test('thiếu chương trình CAD thì nói thiếu', async () => {
    const s = new Studio({ home: mkdtempSync(join(dir, 'phien ')), servers: { lab: {}, cad: { command: join(dir, 'khong-co.exe') } }, check: null });
    await s.open();
    assert.deepEqual([s.parts.lab.status, s.parts.cad.status], ['missing', 'missing']);
  });
});

describe('dữ liệu nhập', () => {
  test('nhận', () => {
    assert.deepEqual(readInput({ kind: 'digit', digits: '0'.repeat(24) }).digits.length, 24);
    assert.deepEqual(readInput({ kind: 'light', samples: [0, 100] }).samples, [0, 100]);
  });
  for (const bad of [
    {}, { kind: 'shell', digits: '1' }, { kind: 'digit' }, { kind: 'digit', digits: '' }, { kind: 'digit', digits: '1'.repeat(25) }, { kind: 'digit', digits: '1 2' }, { kind: 'digit', digits: '-1' }, { kind: 'digit', digits: '１' }, { kind: 'digit', digits: [1] },
    { kind: 'light', samples: [] }, { kind: 'light', samples: [101] }, { kind: 'light', samples: [1.5] }, { kind: 'light', samples: [null] }, { kind: 'light', samples: '80' }, { kind: 'light', samples: Array(25).fill(1) },
    { kind: 'file', text: 'x'.repeat(65537) }, { kind: 'file', text: '{}', sha256: 'abc' }, { kind: 'file' },
  ]) test(`từ chối ${JSON.stringify(bad).slice(0, 60)}`, () => assert.throws(() => readInput(bad), { code: 'input' }));
  test('phân vị', () => assert.deepEqual([percentile([], 50), percentile([3, 1, 2], 50), percentile([1, 2, 3, 4], 95)], [null, 2, 4]));
});
