// SPDX-License-Identifier: MIT
// Hồi quy: 155 câu trả lời của máy chủ MCP, chạy firmware thật trong engine thật, phải giữ
// nguyên từng byte khi engine được dịch lại hay đổi phụ thuộc. Mã băm vàng nằm ở
// hoi-quy.json. Hai mã nhận dạng engine và mã của tệp chứa chúng được che trước khi băm.
//
//   HOI_QUY_GHI=1 node --test test/hoi-quy.test.mjs    ghi lại mã vàng
//
// Chỉ ghi lại khi câu trả lời đổi có chủ đích, và nêu lý do trong commit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { RawClient } from './raw-client.mjs';

const GOLDEN = join(import.meta.dirname, 'hoi-quy.json');
const SAMPLES = {
  dusk: [80, 72, 64, 58, 53, 49, 51, 48, 52, 51, 60],
  ramp: Array.from({ length: 24 }, (_, i) => Math.round(100 - (i * 100) / 23)),
  saw: [100, 0, 100, 0, 50, 40, 60, 39, 61, 41, 59, 15, 85, 30, 70, 45, 55, 50, 49, 51, 0, 1, 99, 100],
};
const DIGITS = [[0, 9, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], [8, 8, 1]];

/** Bỏ đúng những gì phải khác giữa hai engine; mọi thứ còn lại đi vào mã băm. */
function digest(said, engine) {
  const { sha256, ...rest } = said; // mã của tệp tín hiệu, mà tệp có ghi mã engine
  assert.ok(said.text === undefined || createHash('sha256').update(said.text).digest('hex') === sha256, 'sha256 phải là mã của text');
  const plain = JSON.stringify(rest).replaceAll(engine.sha256, 'ENGINE').replaceAll(engine.commit, 'COMMIT');
  return createHash('sha256').update(plain).digest('hex');
}

test('155 câu trả lời của firmware không đổi', async () => {
  const client = new RawClient(process.execPath, [join(import.meta.dirname, '../server.mjs')]);
  await client.start();
  const now = {};
  try {
    const call = async (tool, args) => {
      const said = await client.call(tool, args);
      assert.ok(!said.isError, `${tool} ${JSON.stringify(args)}: ${said.content[0].text}`);
      return said.structuredContent;
    };
    const can = await call('lab_capabilities');
    const { engine } = can;
    assert.match(engine.sha256, /^[0-9a-f]{64}$/);
    now.capabilities = digest(can, engine);
    const { presets } = await call('lab_list_presets');
    for (const { id: preset } of presets) {
      for (const [name, samples] of Object.entries(SAMPLES)) {
        now[`light-${preset}-${name}`] = digest(await call('lab_export_trace', { preset, samples }), engine);
        now[`run-${preset}-${name}`] = digest(await call('lab_run_light', { preset, samples }), engine);
      }
    }
    for (const digits of DIGITS) now[`segment-${digits.join('')}`] = digest(await call('lab_export_segment_trace', { digits }), engine);
  } finally { await client.stop(); }
  assert.equal(Object.keys(now).length, 155);
  if (process.env.HOI_QUY_GHI === '1') writeFileSync(GOLDEN, `${JSON.stringify(now, null, 1)}\n`);
  assert.deepEqual(now, JSON.parse(readFileSync(GOLDEN, 'utf8')));
});
