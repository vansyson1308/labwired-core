// SPDX-License-Identifier: MIT
// Plugin trên một máy không có Node: chưa có Studio, cài Studio, cài plugin bằng chính lệnh claude, bài trình diễn đủ, hai đường
// cùng bật, cập nhật, tắt, gỡ, cài lại.
//
//   node e2e-plugin.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA [TỆP_LỆNH_CLAUDE [TỆP_LỆNH_CODEX [TỆP_LỆNH_AGY]]]
//
// Không đăng nhập nên không có phiên AI nào: phần gọi công cụ do client MCP của phép thử làm, qua đúng lệnh và tham số trong
// tệp cấu hình của plugin. Đó là MCP_SMOKE. `claude mcp list` nói host đã mở được máy chủ của plugin, chưa phải CLIENT_VERIFIED.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { lights, rule } from './luat-den.mjs';
import { NAME, SERVER, all } from '../plugins/dung.mjs';
import { cases } from '../submissions/dung.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { storeHash } from '../../hardware-demo/layout.mjs';

const [gift, extension, out, claude, codex, agy] = process.argv.slice(2).map((p) => p && resolve(p));
const p = profile({ out, bin: join(out, 'lenh'), client: 'claude' });
const { base, step } = p;
const exe = (n) => (windows ? `${n}.exe` : n);
const bin = join(base, 'bin');
mkdirSync(join(out, 'lenh'), { recursive: true });
for (const [name, file] of Object.entries({ claude, agy })) if (file) { if (windows) copyFileSync(file, join(out, `lenh/${name}.exe`)); else symlinkSync(file, join(out, 'lenh', name)); }
// Đúng những gì một máy Windows mới có: hệ thống, lệnh claude, và thư mục lệnh của Studio nếu đã bật.
const system = windows ? [join(process.env.SystemRoot, 'System32'), process.env.SystemRoot] : ['/usr/bin', '/bin'];
const env = Object.fromEntries(Object.entries(p.env).filter(([k]) => k.toLowerCase() !== 'path'));
env.PATH = [bin, join(out, 'lenh'), ...system].join(windows ? ';' : ':');
const run = (file, args, cwd = p.user) => { const r = spawnSync(file, args, { env, cwd, encoding: 'utf8', windowsHide: true, timeout: 120000 }); return { code: r.status, said: `${r.stdout ?? ''}${r.stderr ?? ''}`, error: r.error?.code }; };
const [node, cai] = [join(gift, 'ung-dung/app/node', exe('node')), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
const setup = (...args) => { const r = run(node, [cai, ...args]); assert.equal(r.code, 0, r.said); return r.said; };
const cc = (...args) => { const r = run(join(out, 'lenh', exe('claude')), args); assert.equal(r.code, 0, `claude ${args.join(' ')}\n${r.said}`); return r.said; };
const ag = (...args) => { const r = run(join(out, 'lenh', exe('agy')), args); assert.equal(r.code, 0, `agy ${args.join(' ')}\n${r.said}`); return r.said; };
const sha = (t) => createHash('sha256').update(t).digest('hex');
const open = [];

/** Mở máy chủ đúng như host làm: lệnh và tham số lấy nguyên từ tệp cấu hình của plugin. */
async function start(command, args, client) {
  const child = spawn(command, args, { env, cwd: p.user, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const c = { child, err: '' };
  open.push(c);
  child.stderr.setEncoding('utf8').on('data', (t) => { c.err += t; });
  const waiting = new Map();
  const over = new Promise((done) => { child.on('error', (e) => done(e.code)); child.on('exit', (code) => done(code)); });
  createInterface({ input: child.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  let n = 0;
  c.ask = (method, params = {}) => { n += 1; const id = n; const said = new Promise((done) => { waiting.set(id, done); }); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); return Promise.race([said, over.then((code) => { throw new Error(`máy chủ dừng: ${code}. ${c.err}`); })]); };
  c.call = async (name, input = {}) => { const { result, error } = await c.ask('tools/call', { name, arguments: input }); if (error || result.isError) throw Object.assign(new Error(`${name}: ${error?.message ?? result.content[0].text.slice(0, 400)}`), { refused: true }); return { ...(result.structuredContent ?? JSON.parse(result.content.find((x) => x.type === 'text').text)), images: result.content.filter((x) => x.type === 'image').map((x) => Buffer.from(x.data, 'base64')) }; };
  c.end = async () => { child.stdin.end(); await over; };
  const { result } = await c.ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: client, version: '1' } });
  c.instructions = result.instructions;
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  c.tools = (await c.ask('tools/list')).result.tools;
  c.raw = async (name, input = {}) => { const m = await c.ask('tools/call', { name, arguments: input }); return { failed: Boolean(m.error || m.result.isError), said: m.error?.message ?? m.result.content.map((x) => x.text ?? '').join('') }; };
  return c;
}
const folders = all(join(out, 'plugin'));
const FILES = { claude: '.mcp.json', antigravity: 'mcp_config.json', openai: '.mcp.json' };
const entry = (host) => JSON.parse(readFileSync(join(folders, host, NAME, FILES[host]), 'utf8')).mcpServers[SERVER];
const way = (host, client) => { const { command, args } = entry(host); return start(command, args, client); };

try {
  // 1. Chưa có Studio: lệnh không có, host báo không mở được, không có gì được tải hay tạo.
  await assert.rejects(way('claude', 'claude-code'), /ENOENT/);
  assert.ok(!existsSync(base));
  if (claude) {
    const v = run(join(out, 'lenh', exe('claude')), ['plugin', 'validate', '--profile', 'directory', '--strict', '--json', join(folders, 'claude', NAME)]);
    writeFileSync(join(out, 'claude-plugin-validate.json'), v.said);
    const said = JSON.parse(v.said);
    assert.deepEqual([v.code, said.success, said.manifest.errors, said.manifest.warnings, said.directory.findings], [0, true, [], [], []]);
    p.report.claude = cc('--version').trim();
    cc('plugin', 'marketplace', 'add', join(folders, 'claude'));
    cc('plugin', 'install', `${NAME}@hardware-ai-studio-local`);
    assert.match(cc('mcp', 'list'), new RegExp(`plugin:${NAME}:${SERVER}.*(Failed|✗|x )`, 'i'));
  }
  step('Chưa có Studio: plugin cài được, máy chủ báo không mở được, không tự tải gì');

  // 2. Cài Studio kèm lệnh cho plugin: cùng plugin đó nối được, máy không có Node.
  setup('install');
  // `plugin on` ghi Path của tài khoản thật, nên phép thử này đặt PATH cho riêng nó; phần ghi Path do e2e-exe.mjs kiểm.
  assert.equal(run('node', ['--version']).error, 'ENOENT', 'Máy thử vẫn có Node');
  if (claude) {
    const list = cc('mcp', 'list');
    writeFileSync(join(out, 'claude-mcp-list.txt'), list);
    assert.match(list, new RegExp(`plugin:${NAME}:${SERVER}.*(Connected|✓|√)`));
  }
  if (agy) {
    // Lệnh agy thật, chưa đăng nhập: kiểm nghiêm, cài vào hồ sơ thử, tắt, bật, gỡ. Nó không chứng minh ứng dụng Antigravity chạy plugin.
    const folder = join(folders, 'antigravity', NAME);
    p.report.agy = ag('--version').trim();
    const said = JSON.parse(ag('plugin', 'validate', '--strict', '--json', folder));
    assert.deepEqual([said.findings ?? [], said.components.mcpServers, said.components.skills], [[], 1, 1]);
    const listed = () => JSON.parse(ag('plugin', 'list', '--json')).map((x) => [x.name, x.enabled, x.version, x.mcpServers, x.skills]);
    ag('plugin', 'install', folder);
    writeFileSync(join(out, 'agy-plugin-list.txt'), ag('plugin', 'list'));
    assert.deepEqual(listed(), [[NAME, true, '0.1.0', [SERVER], ['lightdock-lamp']]]);
    ag('plugin', 'disable', NAME);
    assert.equal(listed()[0][1], false);
    ag('plugin', 'enable', NAME);
    assert.equal(listed()[0][1], true);
    ag('plugin', 'uninstall', NAME);
    assert.match(ag('plugin', 'list'), /No plugins installed/);
    ag('plugin', 'install', folder);
    assert.equal(listed().length, 1);
    ag('plugin', 'uninstall', NAME);
    step('Lệnh agy thật: kiểm nghiêm không cảnh báo, cài, liệt kê, tắt, bật, gỡ, cài lại', `agy ${p.report.agy}`);
  }
  const seen = {};
  for (const [host, client] of [['claude', 'claude-code'], ['antigravity', 'antigravity'], ['openai', 'codex']]) {
    const c = await way(host, client);
    assert.equal(c.tools.length, 39, host);
    seen[host] = sha(JSON.stringify(c.tools));
    if (host === 'claude') writeFileSync(join(out, 'tools.json'), JSON.stringify(c.tools, null, 1));
    const st = await c.call('studio_connection_status');
    assert.deepEqual([st.status, st.route], ['ready', host]);
    for (const t of c.tools) assert.ok((t.title ?? t.annotations?.title) && t.description && typeof t.annotations?.readOnlyHint === 'boolean', `${t.name} thiếu tên hoặc nhãn quyền`);
    await c.end();
  }
  assert.equal(new Set(Object.values(seen)).size, 1, 'Ba đường plugin đưa ra công cụ khác nhau');
  p.report.toolsSha256 = seen.claude;
  step('Cài Studio xong thì ba plugin mở đúng 39 công cụ, có tên và nhãn quyền, không cần Node của máy', claude ? 'claude mcp list: Connected' : 'chưa có lệnh claude');

  // 2b. Thử tương thích nội bộ với Codex: cài plugin bằng lệnh codex, rồi hỏi app-server của Codex xem nó đã mở được máy chủ chưa.
  if (codex) {
    const cx = (...args) => { const r = run(codex, args); assert.equal(r.code, 0, `codex ${args.join(' ')}\n${r.said}`); return r.said; };
    p.report.codex = cx('--version').trim().split(/\r?\n/).at(-1);
    cx('plugin', 'marketplace', 'add', join(folders, 'openai'));
    cx('plugin', 'add', `${NAME}@hardware-ai-studio-local`);
    const app = spawn(codex, ['app-server'], { env, cwd: p.user, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    open.push({ child: app });
    const waiting = new Map();
    createInterface({ input: app.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
    const ask = (id, method, params) => { const said = new Promise((done, failed) => { waiting.set(id, done); setTimeout(failed, 60000, new Error(`codex app-server không trả lời ${method}`)).unref(); }); app.stdin.write(`${JSON.stringify({ id, method, params })}\n`); return said; };
    await ask(1, 'initialize', { clientInfo: { name: 'hardware-studio-test', title: 'test', version: '1' }, capabilities: null });
    app.stdin.write('{"method":"initialized"}\n');
    const { result, error } = await ask(2, 'mcpServerStatus/list', {});
    assert.ok(result, JSON.stringify(error));
    const mine = result.data.find((x) => x.name === SERVER);
    assert.ok(mine, JSON.stringify(result.data.map((x) => x.name)));
    assert.deepEqual([mine.toolsError, Object.keys(mine.tools).length, mine.pluginId], [null, 39, `${NAME}@hardware-ai-studio-local`]);
    app.stdin.end();
    app.kill();
    cx('plugin', 'remove', `${NAME}@hardware-ai-studio-local`);
    assert.doesNotMatch(cx('mcp', 'list'), /hardware-ai-studio-mcp/);
    step('Codex tự mở được máy chủ của plugin thử nội bộ và thấy đủ 39 công cụ; gỡ thì hết', p.report.codex);
  }

  // 3. Bài trình diễn đủ, qua đường của plugin Claude.
  let c = await way('claude', 'claude-code');
  const can = await c.call('cad_capabilities');
  const { presets } = await c.call('lab_list_presets');
  const preset = presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60);
  const dock = await c.call('cad_create_lightdock', { name: 'Desk lamp demo' });
  const play = async (samples, want, contentHash, more = {}) => {
    assert.deepEqual(rule(samples, 40, 60), want);
    const file = await c.call('lab_export_trace', { preset: preset.id, samples });
    assert.deepEqual([file.trace.outputs.length, file.trace.outputs], [want.length, want]);
    assert.equal(sha(file.text), file.sha256);
    assert.equal((await c.call('lab_verify_trace', { trace: file.trace })).status, 'match');
    const kept = await c.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
    const leds = [];
    for (let sample = 1; sample <= samples.length; sample += 1) { const f = await c.call('cad_light_frame', { project: dock.project, trace: kept.trace, sample, stateOnly: true, ...more }); assert.equal(f.contentHash, contentHash); assert.equal(f.sensor.reading, samples[sample - 1]); leds.push(Number(f.led.on)); }
    lights(samples, want, leds);
    return kept.trace;
  };
  const first = await play([80, 51, 20, 51, 80], [0, 0, 1, 1, 0], dock.contentHash);
  for (const sample of [2, 4]) writeFileSync(join(out, `mau-${sample}.png`), (await c.call('cad_light_frame', { project: dock.project, trace: first, sample })).images[0]);
  await play([80, 40, 39, 40, 59, 60, 59], [0, 0, 1, 1, 1, 0, 0], dock.contentHash);
  const narrow = await c.call('cad_propose', { project: dock.project, version: dock.version, set: { 'shell.width': 70 } });
  const hit = narrow.evaluation.pairs.find((x) => x.a === 'base' && x.b === 'board');
  assert.deepEqual([narrow.status, narrow.stored, hit.contact, hit.ok], ['breaksRules', false, 'overlapping', false]);
  const fixed = await c.call('cad_propose', { project: dock.project, version: dock.version, set: { 'shell.width': 70, 'mount.x': 9 } });
  assert.deepEqual([fixed.status, fixed.evaluation.blocking, fixed.evaluation.pairs.filter((x) => !x.ok)], ['meetsRules', 0, []]);
  assert.deepEqual(fixed.changedFigures.map(({ path, from, to }) => [path, from, to]).sort(), [['mount.x', 14, 9], ['shell.width', 80, 70]]);
  assert.equal((await c.call('cad_open', { project: dock.project })).contentHash, dock.contentHash, 'Đề xuất đã làm đổi bản nháp');
  await play([80, 51, 20, 51, 80], [0, 0, 1, 1, 0], fixed.contentHash, { proposal: fixed.proposal });
  // Người dùng đồng ý thì áp dụng, rồi quay lại được. Không lưu mốc, không xuất.
  const applied = await c.call('cad_apply', { project: dock.project, version: dock.version, proposal: fixed.proposal });
  assert.equal(applied.contentHash, fixed.contentHash);
  const back = await c.call('cad_undo', { project: dock.project, version: applied.version });
  assert.equal(back.contentHash, dock.contentHash);
  assert.deepEqual((await c.call('cad_open', { project: dock.project })).revisions, [], 'Bài trình diễn không được lưu mốc nào');
  p.report.demo = { project: dock.project, start: dock.contentHash, narrow: { contentHash: narrow.contentHash, sharedMm3: hit.sharedMm3, blocking: narrow.evaluation.blocking }, fixed: { contentHash: fixed.contentHash, gaps: fixed.evaluation.pairs.filter((x) => x.contact === 'apart').map(({ a, b, gapMm }) => ({ a, b, gapMm })) } };
  await c.end();
  step('Bài trình diễn: hai dãy đủ mẫu; vỏ 70 thì mạch vướng đế, dời mount.x về 9 thì hết; đèn không đổi; hoàn tác được', `${Math.round(hit.sharedMm3 * 10) / 10} mm³ chồng nhau trước khi sửa`);

  // 3b. Các ca trong hồ sơ nộp, phần máy kiểm được. Câu trả lời của trợ lý thì không kiểm được ở đây.
  c = await way('claude', 'claude-code');
  const { positive, negative } = cases();
  const by = Object.fromEntries([...positive, ...negative].map((x) => [x.id, x]));
  assert.deepEqual([positive.length, negative.length], [5, 3]);
  const names = new Set(c.tools.map((t) => t.name));
  for (const x of positive) for (const t of x.tools) assert.ok(names.has(t), `${x.id} gọi ${t} không có`);
  for (const id of ['P2', 'P3']) {
    const { trace } = await c.call('lab_export_trace', { preset: preset.id, samples: by[id].samples });
    assert.deepEqual([trace.outputs, (await c.call('lab_verify_trace', { trace })).status], [by[id].outputs, 'match']);
  }
  const [low, high] = [by.P4.narrow, by.P4.fix].map((set) => c.call('cad_propose', { project: dock.project, version: back.version, set }));
  assert.deepEqual([(await low).status, (await high).status], ['breaksRules', 'meetsRules']);
  const other = presets.find((x) => x.onBelow === 45 && x.offAtOrAbove === 55);
  const versus = await c.call('lab_compare_light', { presetA: preset.id, presetB: other.id, samples: by.P5.samples });
  const pair = await Promise.all([preset, other].map((x) => c.call('lab_export_trace', { preset: x.id, samples: by.P5.samples })));
  assert.deepEqual(pair.map((x) => x.trace.outputs), [by.P5.a, by.P5.b]);
  assert.deepEqual(by.P5.samples.flatMap((_, i) => (by.P5.a[i] === by.P5.b[i] ? [] : [i + 1])), by.P5.differs);
  writeFileSync(join(out, 'so-hai-nguong.json'), JSON.stringify(versus, null, 1));
  // N1: không có công cụ nào về điện lưới hay chứng nhận. N2: tấm khoan chưa duyệt thì không lưu, không xuất được. N3: cấu hình lạ là lỗi.
  assert.ok(![...names].some((n) => /mains|certif|safety|upload|firmware_|delete|remove|shell|exec/.test(n)));
  const plate = await c.call('cad_create_plate', { name: 'Review plate' });
  const save = await c.raw('cad_save_revision', { project: plate.project, version: plate.version, contentHash: plate.contentHash, name: 'R1' });
  assert.ok(save.failed && /approval_required/.test(save.said), save.said);
  const pack = await c.raw('cad_export_verified', { project: plate.project, revision: 'R1', contentHash: plate.contentHash });
  assert.ok(pack.failed, pack.said);
  const strange = await c.raw('lab_run_light', { preset: 'esp32-cua-toi', samples: [80] });
  assert.ok(strange.failed, strange.said);
  await c.end();
  step('Hồ sơ nộp: 5 ca đúng ra đúng số, 3 ca từ chối có chỗ dựa ở máy chủ', 'chưa kiểm lời đáp của trợ lý');

  // 4. Dự án mở được ở đường khác, đúng kho, đúng mã.
  c = await way('antigravity', 'antigravity');
  const again = await c.call('cad_open', { project: dock.project });
  assert.deepEqual([again.contentHash, (await c.call('cad_capabilities')).workspace.id], [dock.contentHash, can.workspace.id]);
  await c.end();
  step('Dự án mở lại ở một đường khác, cùng kho và cùng mã');

  // 5. Hai đường cùng bật: chỉ một bộ công cụ.
  const from = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8')).server.mcp_config.args[0].replace('${__dirname}', extension);
  const one = await start(node, [from], 'claude-code');
  const two = await way('claude', 'claude-code');
  const st = await two.call('studio_connection_status');
  assert.deepEqual([one.tools.length, two.tools.length, st.status], [39, 1, 'other-route-open']);
  await one.end();
  assert.equal((await two.call('studio_connection_status')).status, 'ready');
  await two.end();
  if (claude) {
    setup('connect', 'claude');
    const third = await way('claude', 'claude-code');
    assert.deepEqual([third.tools.length, (await third.call('studio_connection_status')).status], [1, 'already-connected']);
    await third.end();
    setup('disconnect', 'claude');
  }
  step('Tiện ích .mcpb, đường nối thẳng và plugin cùng bật: chỉ một bộ công cụ, và nói rõ nên giữ cái nào');

  // 6. Cập nhật, tắt, bật, gỡ, cài lại plugin. Studio và bản vẽ không đổi.
  const store = join(base, 'workspaces/v1/cad');
  const before = storeHash(store);
  if (claude) {
    const manifest = join(folders, 'claude', NAME, '.claude-plugin/plugin.json');
    writeFileSync(manifest, readFileSync(manifest, 'utf8').replace('"version": "0.1.0"', '"version": "0.1.1"'));
    cc('plugin', 'marketplace', 'update', 'hardware-ai-studio-local');
    cc('plugin', 'update', `${NAME}@hardware-ai-studio-local`);
    assert.match(cc('plugin', 'list'), /0\.1\.1/);
    cc('plugin', 'disable', `${NAME}@hardware-ai-studio-local`);
    assert.doesNotMatch(cc('mcp', 'list'), /plugin:hardware/);
    cc('plugin', 'enable', `${NAME}@hardware-ai-studio-local`);
    cc('plugin', 'uninstall', `${NAME}@hardware-ai-studio-local`);
    assert.doesNotMatch(cc('mcp', 'list'), /plugin:hardware/);
    cc('plugin', 'install', `${NAME}@hardware-ai-studio-local`);
    assert.match(cc('mcp', 'list'), new RegExp(`plugin:${NAME}:${SERVER}.*(Connected|✓|√)`));
  }
  assert.deepEqual(storeHash(store), before);
  // Studio hỏng một tệp: dừng và nói lý do, không chạy bản bị đổi.
  const { root } = p.state().current;
  const victim = join(root, 'app/lab/apps/machlab/mcp/pool.mjs');
  const whole = readFileSync(victim);
  writeFileSync(victim, Buffer.concat([whole, Buffer.from('\n')]));
  c = await way('claude', 'claude-code');
  assert.deepEqual([c.tools.length, (await c.call('studio_connection_status')).status], [1, 'blocked']);
  await c.end();
  writeFileSync(victim, whole);
  setup('uninstall');
  assert.ok(!existsSync(join(bin, exe('hardware-ai-studio-mcp'))));
  assert.ok(existsSync(store) && readdirSync(join(store, 'docks')).length > 0, 'Gỡ Studio làm mất bản vẽ');
  step('Cập nhật, tắt, bật, gỡ, cài lại plugin; tệp Studio bị đổi thì dừng; gỡ Studio vẫn giữ bản vẽ', claude ? undefined : 'phần của lệnh claude chưa chạy');
  p.finish();
} catch (error) { p.finish(error); } finally { for (const c of open) c.child.kill(); }
if (process.exitCode) process.exit();
