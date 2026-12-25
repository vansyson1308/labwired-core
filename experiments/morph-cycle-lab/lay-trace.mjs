// SPDX-License-Identifier: MIT
// Lấy mười mặt nạ bằng lab_export_segment_trace thật và giữ nguyên byte tệp trace.
//
//   node lay-trace.mjs [--kiem]     --kiem: chỉ so với tệp đang giữ, không ghi
//
// Cần engine của Mạch Lab đã mở và `npm ci --prefix apps/machlab/mcp`; xem README.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Session } from '../../apps/machlab/mcp/integration/session.mjs';

const FILE = join(import.meta.dirname, 'du-lieu/segment-0-9.json');
const temp = mkdtempSync(join(tmpdir(), 'morph-cycle-'));
const lab = new Session('lab', { command: process.execPath, args: [join(import.meta.dirname, '../../apps/machlab/mcp/server.mjs')], cwd: temp }, { log: join(temp, 'mcp.txt'), timeoutMs: 60000, name: 'morph-cycle-lab' });
try {
  await lab.open();
  const { text, sha256 } = await lab.call('lab_export_segment_trace', { digits: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] });
  if (createHash('sha256').update(text).digest('hex') !== sha256) throw new Error('SHA-256 của trace không khớp nội dung.');
  const check = await lab.call('lab_verify_segment_trace', { trace: JSON.parse(text) });
  if (!check.ok) throw new Error(`Chạy lại firmware không khớp: ${check.message}`);
  if (process.argv.includes('--kiem')) {
    if (readFileSync(FILE, 'utf8') !== text) throw new Error('Trace xuất lại khác tệp đang giữ.');
  } else writeFileSync(FILE, text);
  console.log(`${process.argv.includes('--kiem') ? 'Trùng từng byte' : 'Đã ghi'}: ${sha256}`);
} finally { await lab.close(); rmSync(temp, { recursive: true, force: true, maxRetries: 5 }); }
