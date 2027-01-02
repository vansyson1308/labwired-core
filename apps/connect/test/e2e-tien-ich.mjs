// SPDX-License-Identifier: MIT
// Tiện ích .mcpb với hai máy chủ thật của một bản đã cài, qua STDIO, bằng client MCP của SDK.
//
//   node e2e-tien-ich.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
//
// Không có Claude Desktop ở đây: đây là MCP_SMOKE, không phải CLIENT_VERIFIED.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, truncateSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, extension, out] = process.argv.slice(2).map((p) => resolve(p));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, step, base, state } = p;
const { args: [entry] } = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8')).server.mcp_config;
const program = entry.replace('${__dirname}', extension);
const secret = 'khoa-gia-khong-duoc-chuyen-cho-may-chu';

const mine = [];
/** Client JSON-RPC thô: thấy đúng từng dòng trên stdout, kể cả dòng không phải giao thức. */
class Raw {
  #next = 0;
  #waiting = new Map();
  heard = [];
  stray = [];
  constructor(command, args, more = {}) {
    this.child = spawn(command, args, { cwd: p.user, env: { ...env, ANTHROPIC_API_KEY: secret, ...more }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.err = '';
    mine.push(this);
    this.child.stderr.setEncoding('utf8').on('data', (t) => { this.err += t; });
    this.gone = new Promise((done) => { this.child.on('exit', done); });
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      let m;
      try { m = JSON.parse(line); } catch { this.stray.push(line); return; }
      if (m.method) this.heard.push(m); else { this.#waiting.get(m.id)?.(m); this.#waiting.delete(m.id); }
    });
  }
  send(m) { this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`); }
  ask(method, params = {}) { const id = `c-${this.#next += 1}`; const said = new Promise((done) => { this.#waiting.set(id, done); }); this.send({ id, method, params }); return Object.assign(said, { id }); }
  /** Gọi rồi hủy ngay, trong một lần ghi. */
  cancelled(method, params) {
    const { stdin } = this.child;
    stdin.cork();
    const said = this.ask(method, params);
    this.send({ method: 'notifications/cancelled', params: { requestId: said.id, reason: 'người dùng dừng' } });
    stdin.uncork();
    return said;
  }
  async hello() {
    const { result } = await this.ask('initialize', { protocolVersion: '2025-06-18', capabilities: { roots: {}, sampling: {} }, clientInfo: { name: 'claude-ai', version: '0.1.0' } });
    this.send({ method: 'notifications/initialized' });
    this.tools = (await this.ask('tools/list')).result.tools;
    return result;
  }
  async call(name, args = {}, meta) {
    const m = await this.ask('tools/call', { name, arguments: args, ...(meta && { _meta: meta }) });
    return m.result ? { ...m.result, value: m.result.structuredContent ?? JSON.parse(m.result.content.find((c) => c.type === 'text')?.text ?? 'null') } : m;
  }
  async end() { this.child.stdin.end(); const code = await this.gone; assert.deepEqual(this.stray, [], 'stdout có dòng không phải giao thức'); return code; }
}
const open = async (more) => { const c = new Raw(process.execPath, [program], more); c.said = await c.hello(); return c; };
const status = async (c) => (await c.call('studio_connection_status')).value;
/** PID các tiến trình con đang sống của một tiến trình. */
const childrenOf = (pid) => (windows
  ? [...spawnSync(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | Where-Object Name -ne 'conhost.exe' | Select-Object -ExpandProperty ProcessId`], { encoding: 'utf8', windowsHide: true }).stdout.matchAll(/\d+/g)].map(Number)
  : readdirSync('/proc').filter((n) => /^\d+$/.test(n)).filter((n) => { try { return Number(/\) \S (\d+)/.exec(readFileSync(`/proc/${n}/stat`, 'utf8'))[1]) === pid; } catch { return false; } }).map(Number));

try {
  // 1. Chưa cài: vẫn mở được, nói rõ phải làm gì, không tự tải.
  let c = await open();
  assert.deepEqual(c.tools.map((t) => t.name), ['studio_connection_status']);
  const none = await status(c);
  assert.equal(none.status, 'not-installed');
  assert.match(none.say, /Chạy bộ cài Hardware AI Studio/);
  assert.equal((await c.ask('tools/call', { name: 'cad_open', arguments: {} })).error.code, -32602);
  assert.equal((await c.ask('resources/list')).error.code, -32601);
  // Cài xong trong lúc client còn mở thì hỏi lại là nối được, không phải khởi động lại.
  const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
  const installed = spawnSync(node, [cai, 'install'], { env, encoding: 'utf8' });
  assert.equal(installed.status, 0, installed.stdout);
  assert.equal((await status(c)).status, 'ready');
  assert.ok(c.heard.some((m) => m.method === 'notifications/tools/list_changed'));
  assert.equal((await c.ask('tools/list')).result.tools.length, 39);
  await c.end();
  step('Chưa cài thì chỉ có công cụ tình trạng; cài xong hỏi lại là nối được');

  // 2. Công cụ giống hệt khi nối thẳng, chỉ thêm nhãn nguồn.
  const { root } = state().current;
  const bin = (...f) => join(root, 'app', ...f);
  const direct = { cad: new Raw(bin('cad3d', windows ? 'cad3d-mcp.exe' : 'cad3d-mcp'), ['--data-dir', join(base, 'workspaces/v1/cad')]), lab: new Raw(bin('node', windows ? 'node.exe' : 'node'), [bin('lab/apps/machlab/mcp/server.mjs')]) };
  c = await open();
  assert.equal(c.said.serverInfo.name, 'hardware-ai-studio');
  for (const k of ['cad', 'lab']) {
    await direct[k].hello();
    const mine = c.tools.filter((t) => t._meta?.['hardware-studio/server'] === `hardware-studio-${k}`).map(({ _meta, ...t }) => { const { 'hardware-studio/server': _, ...rest } = _meta; return Object.keys(rest).length ? { ...t, _meta: rest } : t; });
    assert.ok(isDeepStrictEqual(mine, direct[k].tools), `Công cụ ${k} khác với khi nối thẳng`);
    p.report[k] = mine.length;
  }
  const can = await c.call('cad_capabilities');
  const store = await direct.cad.call('cad_capabilities');
  assert.equal(resolve(store.value.dataFolder), resolve(base, 'workspaces/v1/cad'));
  assert.deepEqual([can.value.dataFolder, can.value.exportsFolder, can.value.workspace], ['<workspace>', '<exports>', { ...store.value.workspace, folder: '<workspace>' }]);
  assert.deepEqual([can.value.workbench.url, can.value.workbench.run], [store.value.workbench.url, store.value.workbench.run]);
  assert.equal(can._meta['hardware-studio/server'], 'hardware-studio-cad');
  const plain = await direct.lab.call('lab_list_presets');
  assert.deepEqual((await c.call('lab_list_presets')).value, plain.value);
  const wrong = [await c.ask('tools/call', { name: 'lab_run_light', arguments: { preset: 'khong-co', samples: [1] } }), await direct.lab.ask('tools/call', { name: 'lab_run_light', arguments: { preset: 'khong-co', samples: [1] } })];
  assert.deepEqual([wrong[0].result?.content, wrong[0].error], [wrong[1].result?.content, wrong[1].error], 'Lỗi phải y như khi nối thẳng');
  assert.ok(wrong[0].result?.isError || wrong[0].error);
  await direct.cad.end(); await direct.lab.end();
  step('Tên, mô tả, khuôn và lỗi giống hệt khi nối thẳng', `CAD ${p.report.cad}, Mạch Lab ${p.report.lab}`);

  // 3. Nhiều lời gọi cùng lúc, trả đúng lời gọi; hủy một lời gọi thì các lời gọi khác vẫn xong.
  const series = [[80, 51, 20], [20, 51, 80], [10, 90, 10], [90, 10, 90]];
  const alone = [];
  for (const samples of series) alone.push((await c.call('lab_run_light', { preset: plain.value.presets[0].id, samples })).value);
  const together = await Promise.all([...series.map((samples) => c.call('lab_run_light', { preset: plain.value.presets[0].id, samples })), c.call('cad_list_projects'), c.call('cad_capabilities')]);
  assert.deepEqual(together.slice(0, 4).map((r) => r.value), alone);
  // Lời gọi bị hủy phải là một lần chạy hợp lệ: gọi đủ thì có kết quả thật. Lệnh bị từ chối trả lời ngay, nên không thử được việc hủy.
  const run = { name: 'lab_run_light', arguments: { preset: plain.value.presets[0].id, samples: Array.from({ length: 24 }, (_, i) => (i % 2 ? 90 : 10)) } };
  assert.equal((await c.call(run.name, run.arguments)).value.outputs?.length, 24, 'Lời gọi đem hủy phải chạy được khi không hủy');
  // Hai dòng đi trong một lần ghi: lệnh hủy luôn tới khi lời gọi còn đang chạy, máy chậm hay nhanh cũng vậy.
  const late = await Promise.race([c.cancelled('tools/call', run), new Promise((done) => { setTimeout(done, 1500, 'im lặng'); })]);
  assert.equal(late, 'im lặng', `Đã hủy mà vẫn trả lời: ${JSON.stringify(late).slice(0, 300)}`);
  assert.deepEqual((await c.call('lab_run_light', { preset: plain.value.presets[0].id, samples: series[0] })).value, alone[0]);
  step('Gọi cùng lúc trả đúng chỗ; hủy một lời gọi không làm hỏng lời gọi khác');

  // 4. Một máy chủ chết: chỉ công cụ của nó hỏng, gọi lại thì mở mới. Biến lạ của client không tới máy chủ.
  const kids = childrenOf(c.child.pid);
  assert.equal(kids.length, 2);
  if (!windows) for (const pid of kids) assert.ok(!readFileSync(`/proc/${pid}/environ`, 'utf8').includes(secret), 'Khóa của client bị chuyển cho máy chủ');
  const lab = windows ? null : kids.find((pid) => readlinkSync(`/proc/${pid}/exe`).endsWith('/node'));
  if (lab) {
    process.kill(lab, 'SIGKILL');
    assert.ok((await c.call('cad_list_projects')).value.projects);
    await new Promise((done) => { setTimeout(done, 200); });
    assert.deepEqual((await c.call('lab_run_light', { preset: plain.value.presets[0].id, samples: series[0] })).value, alone[0]);
  }
  const last = childrenOf(c.child.pid);
  assert.equal(await c.end(), 0);
  for (const pid of [...kids, ...last]) assert.ok(!p.alive(pid), 'Còn sót tiến trình con sau khi đóng');
  step('Máy chủ này chết thì máy chủ kia vẫn chạy, gọi lại thì mở mới; đóng client là hết tiến trình con');

  // 5. Đã nối bằng Personal Connect: không hiện công cụ hai lần. Ngắt thì tiện ích nhận việc.
  const { configFile } = p.handsOf('desktop');
  mkdirSync(dirname(configFile), { recursive: true });
  writeFileSync(configFile, '{}');
  assert.equal(spawnSync(node, [cai, 'connect', 'desktop'], { env, encoding: 'utf8' }).status, 0);
  c = await open();
  assert.deepEqual([c.tools.length, (await status(c)).status, childrenOf(c.child.pid)], [1, 'already-connected', []]);
  await c.end();
  assert.equal(spawnSync(node, [cai, 'disconnect', 'desktop'], { env, encoding: 'utf8' }).status, 0);
  c = await open();
  assert.equal(c.tools.length, 39);
  await c.end();
  step('Đã có hai mục trong Claude Desktop thì không mở lần hai; ngắt rồi thì tiện ích nhận việc');

  // 6. Bản đã cài bị sửa một byte: không chạy gì của nó.
  const touched = bin('lab/apps/machlab/mcp/server.mjs');
  const { length } = readFileSync(touched);
  appendFileSync(touched, '\n');
  c = await open();
  assert.deepEqual([c.tools.length, (await status(c)).status, childrenOf(c.child.pid)], [1, 'blocked', []]);
  await c.end();
  truncateSync(touched, length);
  c = await open();
  assert.equal((await status(c)).status, 'ready');
  await c.end();
  step('Bản đã cài khác một byte thì không mở');
  p.sameMachine();
  p.finish();
} catch (error) {
  p.finish(error);
  // Hỏng giữa chừng thì đóng nốt những gì phép thử đã mở; để sót một tiến trình con là lệnh này không bao giờ kết thúc.
  for (const { child } of mine) { child.stdin.end(); setTimeout(() => child.exitCode ?? child.kill(), 4000).unref(); child.unref(); for (const s of [child.stdout, child.stderr]) s.unref?.(); }
}
