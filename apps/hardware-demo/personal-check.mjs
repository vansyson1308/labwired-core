// SPDX-License-Identifier: MIT
// Kiểm một bản đã cài, chạy bằng chính node.exe và chính mã của bản đó.
//
//   node personal-check.mjs lenh                 in hai lệnh MCP của bản này
//   node personal-check.mjs thu THƯ_MỤC_TẠM      thử trọn vẹn trong kho tạm
//   node personal-check.mjs kho CỔNG THƯ_MỤC_TẠM so kho thật với ứng dụng đang mở, chỉ đọc
//
// Kho lấy từ HARDWARE_STUDIO_DATA như ứng dụng. Dòng cuối của đầu ra là một dòng JSON.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Session } from '../machlab/mcp/integration/session.mjs';
import { readContract } from './contract.mjs';
import { dataHome, servers, workspace } from './layout.mjs';
import { selfTest } from './self-test.mjs';
import { saidBy } from './studio.mjs';

const DIGITS = [8, 0, 8, 6, 1, 9];
const MASKS = [127, 63, 127, 125, 6, 111];
const need = (ok, say) => { if (!ok) throw new Error(say); };
const plain = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path));

const steps = [];
async function step(name, work) {
  const from = performance.now();
  let result;
  try { result = { ok: true, say: await work() }; } catch (error) { result = { ok: false, say: saidBy(error) }; }
  steps.push({ name, ...result, ms: Math.round(performance.now() - from) });
  return result.ok;
}

const open = new Set();
async function start(name, server, logs) {
  need(existsSync(server.command), `Thiếu tệp ${server.command}.`);
  const session = new Session(name, { ...server, cwd: logs }, { log: join(logs, `${name}.txt`), timeoutMs: 30000, name: 'hardware-studio-ca-nhan' });
  open.add(session);
  await session.open();
  return session;
}
const stop = async (...list) => { for (const s of list) { open.delete(s); await s?.close(); } };

/** Bốn lời gọi chỉ đọc mà một client phải làm được. */
async function four(cad, lab) {
  const can = await cad.call('cad_capabilities');
  need(plain(can.dataFolder) === plain(workspace().cad), `Nhầm kho: MCP thấy ${can.dataFolder}, ứng dụng dùng ${workspace().cad}.`);
  const { projects } = await cad.call('cad_list_projects');
  const { tools } = await lab.call('lab_capabilities');
  const { presets } = await lab.call('lab_list_presets');
  need(presets.length > 0 && tools.length > 0, 'Mạch Lab không trả bài mẫu nào.');
  return { can, projects, say: `cad_capabilities, cad_list_projects (${projects.length} dự án), lab_capabilities, lab_list_presets (${presets.length} bài mẫu)` };
}

/** Kho tạm: đủ đường 808619, một bit sai, lưu chưa duyệt bị chặn, còn nguyên sau khi mở lại. */
async function trial(logs) {
  const own = servers();
  let cad;
  let lab;
  let seen;
  let plate;
  let digit;
  try {
    const up = await step('Hai MCP mở được và trả lời bốn lời gọi', async () => {
      [cad, lab] = await Promise.all([start('cad', own.cad, logs), start('lab', own.lab, logs)]);
      seen = await four(cad, lab);
      const contract = readContract(seen.can);
      need(contract.ok, `CAD3D thiếu khả năng của hợp đồng duyệt: ${contract.missing.join(', ')}`);
      return seen.say;
    });
    if (!up) return;
    const self = await selfTest({ servers: own, folder: workspace().cad, home: logs, url: seen.can.workbench.url, projects: [] });
    steps.push(...self.steps);
    await step('Mặt nạ 808619 đúng 127 63 127 125 6 111, CAD3D dựng ra ảnh từng mẫu', async () => {
      const file = await lab.call('lab_export_segment_trace', { digits: DIGITS });
      need(isDeepStrictEqual(file.trace.masks, MASKS), `Firmware trả ${file.trace.masks.join(' ')}`);
      digit = await cad.call('cad_create_digit', { name: 'Thử 808619' });
      const kept = await cad.call('cad_import_segment_trace', { json: file.text, sha256: file.sha256 });
      for (const [i, mask] of MASKS.entries()) {
        const f = await cad.call('cad_digit_frame', { project: digit.project, trace: kept.trace, sample: i + 1, stateOnly: false });
        need(f.mask === mask && f.images[0]?.toString('latin1', 1, 4) === 'PNG', `Mẫu ${i + 1}: CAD3D hiện ${f.mask}, ${f.images.length} ảnh`);
      }
      return `${MASKS.length} mẫu, ${MASKS.length} ảnh`;
    });
    await step('Tấm chưa được duyệt thì không lưu được mốc', async () => {
      plate = await cad.call('cad_create_plate', { name: 'Thử chưa duyệt', set: { 'plate.thickness': 7 } });
      const same = { project: plate.project, version: plate.version, contentHash: plate.contentHash };
      const said = await cad.refusal('cad_save_revision', { ...same, name: 'Mốc thử' });
      need(said === 'approval_required', `CAD3D trả ${said ?? 'đồng ý lưu'}`);
      const after = await cad.call('cad_open', { project: plate.project });
      need(after.revisions.length === 0, 'Có mốc trong khi chưa ai duyệt');
      return said;
    });
    await stop(cad, lab);
    await step('Đóng rồi mở lại: dự án còn nguyên, vẫn chưa được duyệt', async () => {
      need(plate && digit, 'Bước trước hỏng nên không có gì để so.');
      [cad, lab] = await Promise.all([start('cad-lan-hai', own.cad, logs), start('lab-lan-hai', own.lab, logs)]);
      const after = await cad.call('cad_open', { project: plate.project });
      need(after.version === plate.version && after.contentHash === plate.contentHash, 'Nội dung tấm đã khác.');
      need((await cad.call('cad_open', { project: digit.project })).contentHash === digit.contentHash, 'Nội dung chữ số đã khác.');
      need(await cad.refusal('cad_save_revision', { project: plate.project, version: after.version, contentHash: after.contentHash, name: 'Mốc thử' }) === 'approval_required', 'Mở lại rồi thì lưu được dù chưa duyệt.');
      return `${plate.project} và ${digit.project}`;
    });
  } finally { await stop(...open); }
}

/** Mã băm của mọi tệp trong kho, trừ hai tệp khóa và cổng của bàn làm việc đang mở. */
export function storeHash(folder = workspace().cad) {
  const hash = createHash('sha256');
  const names = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^app\.(lock|port)$/.test(f.name)).map((f) => join(f.parentPath, f.name)).sort();
  for (const path of names) hash.update(path).update('\0').update(readFileSync(path)).update('\0');
  return { sha256: hash.digest('hex'), count: names.length };
}

async function real(port, logs) {
  const own = servers();
  let cad;
  let lab;
  const before = storeHash();
  const get = (path, signal) => fetch(`http://127.0.0.1:${port}${path}`, { signal });
  const ask = async () => (await get('/api/state', AbortSignal.timeout(10000))).json();
  let app = await ask();
  // Không có trang nào mở thì ứng dụng không đọc lại kho, nên danh sách của nó có thể đã cũ.
  const page = new AbortController();
  try {
    await get('/api/events', page.signal);
    await step('Lệnh MCP của ứng dụng đang mở đúng là lệnh của bản này', async () => {
      need(isDeepStrictEqual(app.connect.servers, own), `Ứng dụng đang mở dùng ${app.connect.servers.cad.command}`);
      return own.cad.command;
    });
    await step('Hai MCP trên kho thật: bốn lời gọi chỉ đọc, cùng kho và cùng dự án với giao diện', async () => {
      [cad, lab] = await Promise.all([start('cad', own.cad, logs), start('lab', own.lab, logs)]);
      const { can, projects, say } = await four(cad, lab);
      need(plain(app.about.storeFolder) === plain(can.dataFolder), `Giao diện dùng ${app.about.storeFolder}`);
      need(can.workbench.url === app.workshop.url, `Hai bàn làm việc khác nhau: ${can.workbench.url} và ${app.workshop.url}`);
      const mine = projects.map((p) => p.project).sort();
      const list = () => app.workshop.projects.map((p) => p.id).sort();
      for (const until = Date.now() + 15000; Date.now() < until && !isDeepStrictEqual(mine, list()); await new Promise((done) => { setTimeout(done, 300); })) app = await ask();
      const theirs = list();
      need(isDeepStrictEqual(mine, theirs), `MCP thấy ${mine.length} dự án, giao diện thấy ${theirs.length}. Có thể vừa có người thêm; kiểm lại.`);
      return `${say}; kho ${can.dataFolder}`;
    });
  } finally { page.abort(); await stop(...open); }
  await step('Kiểm xong, kho thật không đổi tệp nào', () => {
    const after = storeHash();
    need(after.sha256 === before.sha256, 'Tệp trong kho đã đổi trong lúc kiểm. Có thể người dùng vừa sửa; kiểm lại.');
    return `${after.count} tệp`;
  });
}

const [what, ...rest] = process.argv.slice(2);
if (what === 'lenh') console.log(JSON.stringify({ servers: servers(), data: dataHome(), folder: workspace().cad }));
else if (what === 'thu' || what === 'kho') {
  const logs = resolve(rest.at(-1));
  mkdirSync(logs, { recursive: true });
  try {
    if (what === 'thu') await trial(logs); else await real(Number(rest[0]), logs);
  } catch (error) { steps.push({ name: 'Phép kiểm dừng giữa chừng', ok: false, say: error.message, ms: 0 }); }
  console.log(JSON.stringify({ ok: steps.length > 0 && steps.every((s) => s.ok), steps }));
} else { console.error('Cần một trong: lenh, thu, kho'); process.exitCode = 2; }
