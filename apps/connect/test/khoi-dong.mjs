// SPDX-License-Identifier: MIT
// Từ lúc mở tiến trình tới lúc có danh sách công cụ, từng máy chủ, năm lần.
//
//   node khoi-dong.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Codex chỉ chờ máy chủ tùy chọn một khoảng mặc định 1000 ms khi lập danh sách công cụ của phiên đầu
// (mcp_optional_startup_grace_ms). Chậm hơn thì câu đầu có thể chưa thấy công cụ, nên phải đo và phải nói ra.
// Đạt: cả hai máy chủ luôn lên trong 10 giây, giới hạn khởi động mặc định của Codex. Vượt 1000 ms là CHÚ Ý.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Session } from '../../machlab/mcp/integration/session.mjs';

const [gift, out] = process.argv.slice(2).map((x) => resolve(x));
const app = join(gift, 'ung-dung/app');
const exe = process.platform === 'win32' ? '.exe' : '';
mkdirSync(out, { recursive: true });
const servers = { cad: [join(app, 'cad3d', `cad3d-mcp${exe}`), ['--data-dir', join(out, 'kho')]], lab: [join(app, 'node', `node${exe}`), [join(app, 'lab/apps/machlab/mcp/server.mjs')]] };
const took = { cad: [], lab: [] };
for (let i = 0; i < 5; i += 1) {
  for (const [name, [command, args]] of Object.entries(servers)) {
    const began = performance.now();
    const s = new Session(name, { command, args, cwd: out }, { log: join(out, `${name}.txt`), timeoutMs: 30000 });
    await s.open();
    took[name].push(Math.round(performance.now() - began));
    assert.ok(s.tools.length > 10, name);
    await s.close();
  }
}
writeFileSync(join(out, 'khoi-dong.json'), `${JSON.stringify({ platform: process.platform, unit: 'ms', took }, null, 2)}\n`);
for (const [name, list] of Object.entries(took)) {
  assert.ok(Math.max(...list) < 10000, `${name}: ${list}`);
  console.log(`ĐẠT  ${name}: lần đầu ${list[0]} ms, các lần sau ${list.slice(1).join(', ')} ms${Math.max(...list) > 1000 ? '. CHÚ Ý: có lần vượt 1000 ms' : ''}`);
}
