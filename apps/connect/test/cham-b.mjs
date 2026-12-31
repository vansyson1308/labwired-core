// SPDX-License-Identifier: MIT
// Chấm lớp lọc hsa.agent-view.v1 bằng bộ chấm của agent CAD, lấy từ một bản checkout cad3d ở commit cụ thể:
//
//   node cham-b.mjs CHECKOUT_CAD3D [CÂU_TRẢ_LỜI_GỐC.jsonl]
//
// Bộ chấm tự tính câu trả lời phải có từ câu gốc và bảng, không dùng dòng mã nào của lớp lọc. Phép thử này chỉ đưa câu vào và
// đọc kết luận. Sau phần đúng là phần cố ý làm sai: mỗi kiểu sai phải bị bắt ở mọi câu có chỗ để sai.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AgentView } from '../../hardware-demo/agent-view.mjs';

const [root, recorded] = process.argv.slice(2).map((x) => resolve(x));
const from = (f) => import(pathToFileURL(join(root, 'apps/cad3d-mcp/review4', f)));
const { judge, told, addresses } = await from('oracle.mjs');
const { CASES } = await from('agent-view/example/cases.mjs');
const table = readFileSync(join(root, 'apps/cad3d-mcp/review4/agent-view/hsa.agent-view.v1.json'));
const pinned = JSON.parse(readFileSync(join(import.meta.dirname, '../docs/agent-view/NGUON.json'), 'utf8'));
const report = { table: { same: createHash('sha256').update(table).digest('hex') === pinned.sha256, sha256: pinned.sha256 }, right: {}, wrong: {} };
let bad = report.table.same ? 0 : 1;
const samples = JSON.parse(readFileSync(join(import.meta.dirname, '../docs/agent-view/samples-before.json'), 'utf8'));
const both = (places) => ({ workspace: [places.workspace].flat(), exports: [places.exports ?? `${places.workspace}${String(places.workspace).includes('\\') ? '\\' : '/'}exports`].flat(), app: [places.app].flat() });
const rows = [
  ...CASES.filter((c) => c.raw.result || c.raw.error).map((c) => ({ set: 'ví dụ của B', id: c.id, tool: c.tool, args: { typed: c.typed ?? [] }, places: c.places, raw: c.raw, typed: c.typed ?? [] })),
  ...samples.before.filter((s) => s.call).map((s) => ({ set: 'mẫu của A', id: s.id, tool: s.call.name, args: s.call.arguments, places: both(samples.profiles[s.profile]), raw: { result: JSON.parse(s.line).result }, typed: Object.values(s.call.arguments ?? {}).filter((x) => typeof x === 'string') })),
  ...(recorded ? readFileSync(recorded, 'utf8').trim().split('\n').map(JSON.parse).map((x, i) => ({ set: 'câu trả lời thật', id: `${i} ${x.tool}`, tool: x.tool, args: x.args, places: both({ workspace: x.store, app: x.app ?? [] }), raw: { result: x.r }, typed: [] })) : []),
].filter((x) => x.raw.result || x.raw.error);
const seen = (x) => { const { jsonrpc, id, ...got } = JSON.parse(new AgentView(x.places).line(JSON.stringify({ jsonrpc: '2.0', id: 1, ...x.raw }), { name: x.tool, arguments: x.args })); return got; };
for (const x of rows) {
  const got = seen(x);
  const faults = [...judge({ tool: x.tool, raw: x.raw, got, places: x.places }), ...told(got, Object.values(x.places).flat(), x.typed), ...addresses(got)];
  const r = (report.right[x.set] ??= { of: 0, wrong: [] });
  r.of += 1;
  if (faults.length) { bad += 1; r.wrong.push({ id: x.id, faults: faults.slice(0, 3) }); }
}

/** Sửa một chỗ trong JSON của câu trả lời; trả false khi câu này không có chỗ nào như vậy. */
const each = (o, f) => { if (!o || typeof o !== 'object') return false; for (const k of Object.keys(o)) if (f(o, k) || each(o[k], f)) return true; return false; };
const inText = (f) => (got, x) => { const c = got.result?.content?.find((t) => t.type === 'text'); let v; try { v = JSON.parse(c.text); } catch { return false; } if (!f(v, x)) return false; c.text = JSON.stringify(v); if (got.result.structuredContent) got.result.structuredContent = v; return true; };
const field = (name, to) => inText((v) => each(v, (o, k) => { if (k !== name || o[k] === null) return false; const y = to(o[k]); if (y === undefined) delete o[k]; else o[k] = y; return true; }));
const WRONG = {
  'sót một đường dẫn': inText((v, x) => { const n = JSON.parse(x.raw.result.content.find((t) => t.type === 'text').text); const back = (a, b) => Object.keys(a ?? {}).some((k) => (typeof a[k] === 'string' ? a[k] !== b[k] && ((a[k] = b[k]), true) : typeof a[k] === 'object' && back(a[k], b[k]))); return back(v, n); }),
  'thay đổi kích thước': field('width', (n) => (typeof n === 'number' ? n + 0.5 : { ...n, x: 1 })),
  'thiếu trường giới hạn': field('notChecked', () => undefined),
  'sửa trạng thái duyệt': field('approval', (a) => (typeof a === 'string' ? `${a}!` : { ...a, state: 'approved!' })),
  'thay một byte ảnh': (got) => { const c = got.result?.content?.find((t) => t.type === 'image'); if (!c) return false; const i = c.data.length >> 1; c.data = `${c.data.slice(0, i)}${c.data[i] === 'A' ? 'B' : 'A'}${c.data.slice(i + 1)}`; return true; },
  'bỏ số 0 cuối dãy': inText((v) => each(v, (o, k) => Array.isArray(o[k]) && o[k].length > 1 && o[k].at(-1) === 0 && Boolean(o[k].pop() + 1))),
  'thay version': field('version', (n) => (typeof n === 'number' ? n + 1 : `${n}x`)),
  '80.0 thành 80': (got) => { const c = got.result?.content?.find((t) => t.type === 'text'); const t = c?.text.replace(/(\d)\.0(?=[,}\]])/, '$1'); if (!c || t === c.text) return false; c.text = t; return true; },
};
for (const [name, spoil] of Object.entries(WRONG)) {
  const r = { tried: 0, caught: 0, codes: [] };
  for (const x of rows) {
    const got = seen(x);
    if (!spoil(got, x)) continue;
    r.tried += 1;
    const faults = judge({ tool: x.tool, raw: x.raw, got, places: x.places });
    if (faults.length) { r.caught += 1; r.codes = [...new Set([...r.codes, ...faults.map((f) => f.code)])]; }
  }
  report.wrong[name] = r;
  if (!r.tried || r.tried !== r.caught) bad += 1;
}
console.log(JSON.stringify(report, null, 1));
process.exitCode = bad ? 1 : 0;
