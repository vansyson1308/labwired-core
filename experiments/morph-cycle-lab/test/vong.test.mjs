// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compute, tradeoffs } from '../chay.mjs';
import { check } from '../dinh-dang.mjs';
import { COUNTING, bruteForce, changed, dynamic, move, reversed, ride, score } from '../vong.mjs';

const here = join(import.meta.dirname, '..');
const made = compute();
const fixture = () => JSON.parse(readFileSync(join(here, 'ket-qua/morph-ring-lab-v1.json'), 'utf8'));

test('mặt nạ lấy từ trace firmware, đúng mã băm đã ghi', () => {
  assert.equal(made.sha256, 'c04a79779781132bc896707431c065c65053b41ed21d2936918913f10d4fe6d3');
  // Bảng bảy đoạn viết tay, không lấy từ engine.
  assert.deepEqual(made.masks, [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]);
});

test('số tham chiếu: đếm (5, 30), tối ưu (2, 16), hai chiều khi neo số 0', () => {
  const counting = score(COUNTING, made.masks);
  assert.deepEqual([counting.peak, counting.total], [5, 30]);
  assert.deepEqual([made.all.seen, made.all.peak, made.all.total, made.all.orders.length], [362880, 2, 16, 2]);
  assert.deepEqual(made.again, { peak: 2, total: 16, count: 2 });
  assert.deepEqual(made.all.orders[1], reversed(made.all.orders[0]));
  assert.deepEqual([made.optimal[0], [...made.optimal].sort((a, b) => a - b)], [0, COUNTING]);
});

test('hai cách tìm khớp nhau trên mặt nạ bất kỳ, kể cả khi có mặt nạ trùng', () => {
  let seed = 7;
  const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let turn = 0; turn < 60; turn += 1) {
    const masks = Array.from({ length: 4 + next(4) }, () => 1 + next(127));
    const [a, b] = [bruteForce(masks), dynamic(masks)];
    assert.deepEqual([b.peak, b.total, b.count], [a.peak, a.total, a.orders.length], masks.join());
  }
});

test('cạnh từ vị trí cuối về đầu được tính', () => {
  assert.deepEqual(score([0, 1, 2], [1, 3, 7]), { peak: 2, total: 4, edges: [1, 1, 2] });
  assert.equal(changed(63, 63), 0);
});

test('trục đi chiều ngắn hơn; bằng nhau thì đi chiều tăng; đứng yên thì không bước', () => {
  assert.deepEqual(move(COUNTING, 9, 1), { from: 9, to: 1, direction: 1, steps: 2, tie: false, positions: [0, 1] });
  assert.deepEqual(move(COUNTING, 1, 8), { from: 1, to: 8, direction: -1, steps: 3, tie: false, positions: [0, 9, 8] });
  assert.deepEqual([move(COUNTING, 2, 7).direction, move(COUNTING, 7, 2).direction, move(COUNTING, 7, 2).tie], [1, 1, true]);
  assert.deepEqual(move(COUNTING, 4, 4).positions, []);
});

test('chuỗi lệnh: đổi chiều chỉ tính giữa hai lần có đi, bit đổi tính từng bước', () => {
  const r = ride(COUNTING, made.masks, [0, 1, 1, 0]);
  assert.deepEqual([r.steps, r.turns, r.passed, r.bits, r.stop], [2, 1, 0, 8, 0]);
  for (const l of made.loads) for (const one of l.rides) assert.equal(l.order[one.stop], one.digits.at(-1), 'Không dừng ở chữ số được yêu cầu');
});

test('một vòng hơn ở tải này mà thua ở tải khác', () => {
  const by = Object.fromEntries(tradeoffs(made.loads).map((t) => [t.metric, t]));
  assert.ok(by.steps.mixed && by.bits.mixed);
  // Trên đủ 100 cặp, tổng số bước không phụ thuộc thứ tự: mọi vòng mười vị trí đều như nhau.
  assert.equal(by.steps.difference.find((d) => d.load === '100 cặp lệnh').value, 0);
});

test('fixture đọc lại được; số bước sai, thiếu trạng thái hay quan sát không nguồn đều bị từ chối', () => {
  assert.deepEqual(check(fixture()), { sessions: 4, commands: 30, observed: false });
  const refuse = (change, say) => { const f = fixture(); change(f.sessions[0], f); assert.throws(() => check(f), say); };
  refuse((s) => { s.commands[0].simulated.steps += 1; }, /số bước sai/);
  refuse((s) => { s.commands.find((c) => c.simulated.passed.length).simulated.passed.pop(); }, /trạng thái trung gian/);
  refuse((s) => { s.commands[0].simulated.stop.mask ^= 1; }, /vị trí dừng sai/);
  refuse((s) => { s.commands[0].observed = { digit: 0 }; }, /không nêu nguồn đo độc lập/);
  refuse((s) => { s.commands[0].observed = { digit: 0, source: { kind: 'stepCounter', with: 'bộ đếm bước', part: 'vòng', at: '2026-12-25' } }; }, /không nêu nguồn đo độc lập/);
  const seen = fixture();
  seen.sessions[0].commands[0].observed = { digit: 3, source: { kind: 'camera', with: 'điện thoại', part: 'vòng', at: '2026-12-25' } };
  assert.equal(check(seen).observed, true); // khác chữ số được yêu cầu vẫn là một quan sát hợp lệ
  refuse((s, f) => { f.trace.sha256 = ''; }, /trace gốc/);
  refuse((s, f) => { f.production = true; }, /production/);
});

test('ket-qua/ đúng là kết quả chạy lại', () => {
  const out = mkdtempSync(join(tmpdir(), 'morph-cycle-'));
  execFileSync(process.execPath, [join(here, 'chay.mjs'), out], { stdio: 'ignore' });
  const files = readdirSync(out).sort();
  assert.deepEqual(files, readdirSync(join(here, 'ket-qua')).sort());
  for (const f of files) assert.equal(readFileSync(join(out, f), 'utf8'), readFileSync(join(here, 'ket-qua', f), 'utf8'), f);
});
