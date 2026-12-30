// SPDX-License-Identifier: MIT
// hsa.agent-view.v1 cho người kiểm độc lập. docs/agent-view/hsa.agent-view.v1.json là bảng chung, do agent CAD giữ: chép
// nguyên byte từ cad3d, commit và mã băm ghi trong docs/agent-view/NGUON.json. Từ bảng đó tệp này viết ra:
//   ../hardware-demo/agent-view-v1.mjs     cùng bảng, để lớp lọc nạp như mã nguồn
//   docs/agent-view/samples-after.json     mẫu sau khi lọc, từ samples-before.json
//
//   node xuat-agent-view.mjs          viết lại
//   node xuat-agent-view.mjs --so     chỉ so; mã 1 khi tệp đang lưu khác
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AgentView } from '../hardware-demo/agent-view.mjs';

const at = (name) => join(import.meta.dirname, name);
const text = (name) => readFileSync(at(name), 'utf8').replaceAll('\r\n', '\n');
const TABLE = 'docs/agent-view/hsa.agent-view.v1.json';

export function make() {
  const sha = createHash('sha256').update(text(TABLE)).digest('hex');
  if (sha !== JSON.parse(text('docs/agent-view/NGUON.json')).sha256) throw new Error('Bảng khác mã băm trong NGUON.json: không tự sửa bảng ở đây');
  const table = JSON.parse(text(TABLE));
  const { profiles, before } = JSON.parse(text('docs/agent-view/samples-before.json'));
  const views = Object.fromEntries(Object.entries(profiles).map(([name, place]) => [name, new AgentView(place)]));
  return {
    '../hardware-demo/agent-view-v1.mjs': `// SPDX-License-Identifier: MIT\n// Chép từ apps/connect/${TABLE} bằng apps/connect/xuat-agent-view.mjs. Không sửa tay.\n// SHA-256 của bảng: ${sha}\nexport const CONTRACT = ${JSON.stringify(table, null, 2)};\n`,
    'docs/agent-view/samples-after.json': `${JSON.stringify({ profile: table.profile, after: before.map((s) => ({ id: s.id, line: views[s.profile].line(s.line, s.call) })) }, null, 1)}\n`,
  };
}
if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  // Lớp lọc nạp bảng lúc khởi động, nên sau khi đổi bảng phải chạy hai lần: lần đầu đổi bảng, lần sau đổi mẫu.
  for (const [name, now] of Object.entries(make())) {
    if (text(name) === now) continue;
    if (process.argv.includes('--so')) { console.error(`${name} khác với bảng`); process.exitCode = 1; } else { writeFileSync(at(name), now); console.log(`đã viết ${name}`); }
  }
}
