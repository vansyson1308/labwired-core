// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SERIES, lights, rule } from './luat-den.mjs';

test('quy tắc viết riêng ra đúng đáp án viết tay của ba dãy', () => { for (const [samples, want] of SERIES) assert.deepEqual(rule(samples, 40, 60), want); });
test('thiếu số 0 cuối, thừa một khung, trống hay lệch một mẫu đều bị bắt', () => {
  const [samples, want] = SERIES[0];
  lights(samples, want, want);
  assert.throws(() => lights(samples, want.slice(0, -1), want.slice(0, -1)), /5 mẫu nhưng 4 đầu ra/);
  assert.throws(() => lights(samples, want, want.slice(0, -1)), /5 mẫu nhưng 4 khung đèn/);
  assert.throws(() => lights(samples, want, [...want, 0]), /5 mẫu nhưng 6 khung đèn/);
  assert.throws(() => lights([], [], []), /Không có mẫu/);
  assert.throws(() => lights(samples, want, [0, 1, 1, 1, 0]), /Mẫu 2/);
});
