// SPDX-License-Identifier: MIT
// Bản máy đọc được của hsa.agent-view.v1 cho người kiểm độc lập: bảng quy tắc và mẫu trước/sau.
//   node xuat-agent-view.mjs          viết lại docs/agent-view/{hsa.agent-view.v1.json,samples-after.json}
//   node xuat-agent-view.mjs --so     chỉ so; mã 1 khi tệp đang lưu khác với mã nguồn
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AgentView, CONTRACT } from '../hardware-demo/agent-view.mjs';

const at = (name) => join(import.meta.dirname, 'docs/agent-view', name);
export function make() {
  const { profiles, before } = JSON.parse(readFileSync(at('samples-before.json'), 'utf8'));
  const views = Object.fromEntries(Object.entries(profiles).map(([name, place]) => [name, new AgentView(place)]));
  return {
    'hsa.agent-view.v1.json': `${JSON.stringify(CONTRACT, null, 1)}\n`,
    'samples-after.json': `${JSON.stringify({ contract: CONTRACT.id, after: before.map((s) => ({ id: s.id, line: views[s.profile].line(s.line, s.call) })) }, null, 1)}\n`,
  };
}
if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  for (const [name, text] of Object.entries(make())) {
    if (!process.argv.includes('--so')) writeFileSync(at(name), text);
    else if (readFileSync(at(name), 'utf8').replaceAll('\r\n', '\n') !== text) { console.error(`${name} khác với mã nguồn`); process.exitCode = 1; }
  }
}
