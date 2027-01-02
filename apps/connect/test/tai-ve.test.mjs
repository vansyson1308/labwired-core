// SPDX-License-Identifier: MIT
// Tải công cụ dựng: mạng chập chờn thì thử lại, sai mã thì không bao giờ.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { download } from '../../hardware-demo/personal/source.mjs';

const GOOD = Buffer.from('tệp đúng');
const SHA = createHash('sha256').update(GOOD).digest('hex');

test('đứt kết nối hoặc lỗi 503 thì thử lại, hết lượt thì dừng; 404 và sai mã dừng ngay', async (t) => {
  let plan = []; let asked = 0;
  const server = createServer((q, a) => {
    asked++;
    const now = plan.length > 1 ? plan.shift() : plan[0];
    if (now === 'đứt') q.socket.destroy();
    else if (typeof now === 'number') a.writeHead(now).end();
    else a.end(now);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const folder = mkdtempSync(join(tmpdir(), 'tải về '));
  t.after(() => { server.closeAllConnections(); server.close(); rmSync(folder, { recursive: true, force: true }); });
  const file = join(folder, 'tệp');
  const get = async (...steps) => { plan = steps; asked = 0; rmSync(file, { force: true }); await download(`http://127.0.0.1:${server.address().port}/`, file, SHA, [0, 0, 0]); };

  await get('đứt', 503, GOOD);
  assert.deepEqual(readFileSync(file), GOOD);
  assert.equal(asked, 3);
  for (const [steps, said, times] of [[['đứt'], /Không tải được/, 4], [[503], /máy chủ trả 503/, 4], [[404], /máy chủ trả 404/, 1], [[Buffer.from('tệp khác'), GOOD], /Không chạy tệp này/, 1]]) {
    await assert.rejects(get(...steps), said);
    assert.equal(asked, times, String(said));
    assert.ok(!existsSync(file));
  }
});
