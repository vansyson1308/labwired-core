// SPDX-License-Identifier: MIT
// Hủy một lệnh ghi dài, sớm và muộn, qua cửa nối thật với cad3d-mcp thật: node e2e-huy.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA_MỚI [--runtime-da-sua]
//
// Hai câu hỏi tách riêng:
//   cửa nối: có bao giờ để người dùng hiểu là "không có gì đổi" trong khi bản nháp đã nằm trong kho không? Luôn phải đạt.
//   runtime: có bản nháp nào ra đời dù lệnh hủy tới TRƯỚC lúc ghi không? Bản nháp ghi xong trước lệnh hủy được phép ở lại,
//            và nhận ra bằng một trong hai dấu: máy chủ ghi ra stderr rằng thay đổi ở lại, hoặc tệp dự án có tên trước lúc lệnh hủy được
//            gửi. Dấu thứ hai cần cho lúc câu trả lời đã rời máy chủ mà chưa tới client: khi đó máy chủ không còn biết lệnh nào để
//            hủy nên không ghi dòng nào, và đó không phải lỗi. Thiếu cả hai dấu mới là lỗi. Chỉ bắt buộc
//            bằng 0 khi gọi với --runtime-da-sua, vì bản de5f00f5 có lỗi đã biết ở đây và không ghi dòng nào.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Gateway, STATUS } from '../mcpb/index.mjs';

const fixed = process.argv.includes('--runtime-da-sua');
/** --quanh-luc-ghi: thêm 24 lần hủy sát lúc ghi, nơi hai dấu trên khác nhau. */
const sweep = process.argv.includes('--quanh-luc-ghi');
const [goi, out] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((x) => resolve(x));
const exe = process.platform === 'win32' ? '.exe' : '';
const store = join(out, 'kho', 'cad');
mkdirSync(store, { recursive: true });
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** Mỗi lần một đề khác: đề đã giải rồi thì bàn làm việc trả lời ngay, không còn gì để hủy. */
const target = (by) => {
  const at = (x, y, z) => [Math.round((x + by) * 1000) / 1000, y, z];
  return {
    schema: 'hsa.path-target/v1', title: 'Hai nét để thử hủy', frame: 'khung', tool: 'dau', units: { length: 'mm', angle: 'deg' }, turn: 'ccw_seen_from_plus_z', law: 'poly345',
    start: { angle: 0, at: at(-5, -2, 2.5) },
    segments: [[40, [-5, -2, 0], 'lower'], [110, [0, 0, 0], 'draw'], [140, [0, 0, 2.5], 'lift'], [200, [2, -1, 2.5], 'travel'], [230, [2, -1, 0], 'lower'], [290, [4, 2, 0], 'draw'], [320, [4, 2, 2.5], 'lift'], [360, [-5, -2, 2.5], 'travel']]
      .map(([to, p, kind], k) => ({ id: `doan_${k + 1}`, kind, to, at: at(...p) })),
    levels: { drawing: 0, clear: 2.5 },
  };
};
const heard = [];
const notes = [];
const toStderr = process.stderr.write.bind(process.stderr);
process.stderr.write = (text, ...rest) => { notes.push(String(text)); return toStderr(text, ...rest); };
/** Lúc tệp dự án mang tên này xuất hiện trong kho; ctime đổi khi tệp tạm được đổi tên thành tệp thật. */
const landed = (name) => {
  for (const f of readdirSync(store, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || !f.name.endsWith('.json')) continue;
    const path = join(f.parentPath, f.name);
    if (JSON.parse(readFileSync(path, 'utf8')).name === name) return statSync(path).ctimeMs;
  }
  return null;
};
const STAYS = /a call was canceled (once its change was written|when it was already done)/;
const gate = new Gateway((text) => heard.push(JSON.parse(text)), { version: 'thử', given: { v: { id: 'thử', lab: null, cad: null, root: goi }, folder: store, data: join(out, 'kho'), servers: { cad: { command: join(goi, 'ung-dung/app/cad3d', `cad3d-mcp${exe}`), args: ['--data-dir', store] } } } });
gate.hello = { protocolVersion: '2025-06-18', clientInfo: { name: 'thu-huy', version: '1' } };
await gate.connect();
let n = 0;
const ask = (name, args) => { const id = n += 1; return { id, done: gate.read({ id, method: 'tools/call', params: { name, arguments: args } }) }; };
const call = async (name, args = {}) => { const { id, done } = ask(name, args); await done; const m = heard.find((x) => x.id === id); assert.ok(m.result && !m.result.isError, JSON.stringify(m.error ?? m.result?.content).slice(0, 600)); return m.result.structuredContent ?? JSON.parse(m.result.content[0].text); };

const from = performance.now();
await call('cad_path_synthesize', { name: 'Đo thời gian', target: target(0.41) });
const takes = performance.now() - from;
const rows = [];
let shift = 0.5;
for (const after of [0, 0, 2, 5, 10, 15, 24, 40, 60, takes / 2, takes * 0.95, ...(sweep ? Array.from({ length: 24 }, (_, k) => takes * (0.8 + k * 0.02)) : []), takes * 1.5].map(Math.round)) {
  shift += 0.011;
  const name = `Hủy sau ${after} ms, lượt ${rows.length + 1}`;
  const from = notes.length;
  const { id, done } = ask('cad_path_synthesize', { name, target: target(shift) });
  if (after) await pause(after);
  const answered = heard.some((m) => m.id === id);
  const sent = Date.now();
  await gate.read({ method: 'notifications/cancelled', params: { requestId: id, reason: 'người dùng bấm dừng' } });
  await Promise.race([done, pause(4 * takes + 2000)]);
  await pause(takes);
  const there = (await call('cad_list_projects')).projects.filter((p) => p.name === name).length;
  const at = there ? landed(name) : null;
  assert.ok(!there || at, `Không thấy tệp của ${name} trong kho`);
  const told = (await call(STATUS)).unsettledWrites?.at(-1);
  rows.push({ after, answeredFirst: answered, drafts: there, told: answered ? 'answered' : told?.outcome ?? 'nothing', serverSaidItStays: STAYS.test(notes.slice(from).join('')), landedAfterCancelMs: at && Math.round(at - sent) });
}
await gate.close();
const early = rows.filter((r) => !r.answeredFirst);
const lied = early.filter((r) => r.told === 'nothing' || (r.told === 'completed' && r.drafts !== 1));
const left = early.filter((r) => r.drafts > 0 && r.told === 'unknown');
const late = left.filter((r) => !r.serverSaidItStays && r.landedAfterCancelMs > 0);
const twice = rows.filter((r) => r.drafts > 1);
const said = { takesMs: Math.round(takes), rows, gateway: lied.length || twice.length ? 'FAIL' : 'PASS', runtime: { draftsAfterCancelReportedAsCancelled: late.length, draftsWrittenBeforeCancel: left.length - late.length, status: late.length ? (fixed ? 'FAIL' : 'KNOWN_DEFECT') : 'NONE_SEEN' } };
writeFileSync(join(out, 'huy.json'), `${JSON.stringify(said, null, 2)}\n`);
console.log(rows.map((r) => `hủy sau ${r.after} ms: ${r.drafts} nháp, người dùng được báo: ${r.told}`).join('\n'));
console.log(`cửa nối ${said.gateway}; runtime ${said.runtime.status}, ${late.length} nháp ra đời dù đã hủy, ${left.length - late.length} nháp ghi xong trước lệnh hủy`);
assert.ok(early.length >= 6, 'Quá ít lần hủy kịp trước khi có trả lời: phép thử không nói được gì');
process.exitCode = said.gateway === 'PASS' && said.runtime.status !== 'FAIL' ? 0 : 1;
