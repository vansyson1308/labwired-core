// SPDX-License-Identifier: MIT
// Bảng tools/list của từng đường nối, trong từng tổ hợp mà một người có thể rơi vào. Đếm ở từng ứng dụng, không cộng gộp.
//
//   node e2e-to-hop.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA [THƯ_MỤC_CÓ_LỆNH_CLAUDE]
//
// Mỗi máy chủ được mở bằng đúng lệnh trong cấu hình của ứng dụng đó, đọc hết các trang, rồi gọi thử từng tool một lần để
// biết tool nào thật sự có người trả lời. Client là phép thử, nên đây là MCP_SMOKE, chưa phải CLIENT_VERIFIED.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { phien } from './phien.mjs';
import { NAME, SERVER, all } from '../plugins/dung.mjs';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';

const [gift, extension, out, claudeBin] = process.argv.slice(2).map((x) => x && resolve(x));
const p = profile({ out, bin: claudeBin ?? join(out, 'khong-co'), client: 'claude' });
const { base, step } = p;
const exe = (n) => (windows ? `${n}.exe` : n);
const node = join(gift, 'ung-dung/app/node', exe('node'));
const env = { ...p.env, PATH: [join(base, 'bin'), ...p.env.PATH.split(windows ? ';' : ':')].join(windows ? ';' : ':') };
const setup = (...args) => { const r = spawnSync(node, [join(gift, 'bo-cai/apps/connect/installer/cai.mjs'), ...args], { env: p.env, cwd: p.user, encoding: 'utf8', windowsHide: true, timeout: 240000 }); assert.equal(r.status, 0, r.stdout + r.stderr); };
const plugins = all(join(out, 'plugin'));
const plugin = (host, file) => { const { command, args } = JSON.parse(readFileSync(join(plugins, host, NAME, file), 'utf8')).mcpServers[SERVER]; return { command, args }; };
const NAMES = ['hardware-studio-cad', 'hardware-studio-lab'];
/** Hai mục nối thẳng, đọc từ chính tệp cấu hình mà ứng dụng đọc. */
function direct(client) {
  const { configFile } = p.handsOf(client);
  if (!existsSync(configFile)) return {};
  const all = client === 'codex' ? toml(readFileSync(configFile, 'utf8')) : JSON.parse(readFileSync(configFile, 'utf8')).mcpServers ?? {};
  return Object.fromEntries(NAMES.filter((n) => all[n]).map((n) => [n, { command: all[n].command, args: all[n].args }]));
}
const toml = (text) => Object.fromEntries([...text.matchAll(/^\[mcp_servers\.([\w-]+)\]\r?\n((?:(?!\[).*\r?\n?)*)/gm)].map(([, name, body]) => {
  const value = (k) => new RegExp(`^${k} = (.+)$`, 'm').exec(body)?.[1];
  const list = (t) => [...t.matchAll(/'([^']*)'|"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1] ?? JSON.parse(`"${m[2]}"`));
  return [name, { command: list(value('command'))[0], args: list(value('args')) }];
}));
const ROUTES = {
  'plugin Claude': { client: 'claude-code', of: () => ({ [SERVER]: plugin('claude', '.mcp.json') }) },
  'plugin Antigravity': { client: 'antigravity', of: () => ({ [SERVER]: plugin('antigravity', 'mcp_config.json') }) },
  'plugin Codex': { client: 'codex', of: () => ({ [SERVER]: plugin('openai', '.mcp.json') }) },
  'tiện ích .mcpb': { client: 'claude-ai', of: () => ({ 'hardware-ai-studio': { command: node, args: [JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8')).server.mcp_config.args[0].replace('${__dirname}', extension)] } }) },
  'nối thẳng Claude Code': { client: 'claude-code', of: () => direct('claude') },
  'nối thẳng Claude Desktop': { client: 'claude-ai', of: () => direct('desktop') },
  'nối thẳng Codex': { client: 'codex', of: () => direct('codex') },
};
const named = (tools, of, has) => tools.filter((t) => t.name.startsWith(of) && has(t)).length;
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const table = [];
/** Một ứng dụng với những đường đang bật của nó, mở cùng lúc như ứng dụng làm khi khởi động. */
async function host(app, routes) {
  const open = [];
  for (const route of routes) for (const [name, way] of Object.entries(ROUTES[route].of())) open.push({ route, name, s: await phien({ ...way, env, cwd: p.user, client: ROUTES[route].client }) });
  return { app, routes, open };
}
async function look(state, hosts, want) {
  for (const h of hosts) {
    const servers = [];
    for (const { route, name, s } of h.open) {
      if (s.failed) { servers.push({ route, name, opened: false, by: s.failed }); continue; }
      const asked = await Promise.all(s.tools.map(async (t) => { const r = await s.call(t.name); return !/không có công cụ|unknown tool|tool .* not found|method not found/i.test(r.text ?? ''); }));
      const status = s.tools.some((t) => t.name === 'studio_connection_status') ? (await s.call('studio_connection_status')).value?.status : null;
      servers.push({ route, name, opened: true, pages: s.pages, tools: s.tools.length, cad: s.tools.filter((t) => t.name.startsWith('cad_')).length, lab: s.tools.filter((t) => t.name.startsWith('lab_')).length, status, answered: asked.filter(Boolean).length, title: named(s.tools, 'cad_', (t) => t.title), annotationsTitle: named(s.tools, 'cad_', (t) => t.annotations?.title), labTitle: named(s.tools, 'lab_', (t) => t.title), labAnnotationsTitle: named(s.tools, 'lab_', (t) => t.annotations?.title), schemaSha256: digest(s.tools.map(({ name: n, inputSchema, outputSchema }) => [n, inputSchema, outputSchema ?? null]).sort()), sources: [...new Set(s.tools.map((t) => t._meta?.['hardware-studio/server']).filter(Boolean))] });
    }
    const names = h.open.flatMap(({ s }) => (s.failed ? [] : s.tools.map((t) => t.name)));
    const row = { state, app: h.app, servers, distinct: new Set(names).size, twice: [...new Set(names.filter((n, i) => names.indexOf(n) !== i))], cad: new Set(names.filter((n) => n.startsWith('cad_'))).size, lab: new Set(names.filter((n) => n.startsWith('lab_'))).size, statusTool: names.includes('studio_connection_status') };
    table.push(row);
    const [cad, lab, status, twice] = want[h.app];
    assert.deepEqual([row.cad, row.lab, row.statusTool, row.twice], [cad, lab, status, twice ?? []], `${state}, ${h.app}: ${JSON.stringify(row)}`);
    for (const x of servers) if (x.opened) assert.equal(x.answered, x.tools, `${state}, ${x.route}: có tool không ai trả lời`);
  }
  for (const h of hosts) for (const { s } of h.open) if (!s.failed) await s.end();
}
const [FULL, NONE] = [[25, 13, true], [0, 0, false]];
const DIRECT = [25, 13, false];
const plug = { 'Claude Code': ['plugin Claude'], Antigravity: ['plugin Antigravity'], Codex: ['plugin Codex'], 'Claude Desktop': ['tiện ích .mcpb'] };
const opened = async (routes) => { const got = []; for (const [app, r] of Object.entries(routes)) got.push(await host(app, r)); return got; };

try {
  mkdirSync(join(p.env.APPDATA ?? out), { recursive: true });
  // Từng ứng dụng một: ở mỗi dòng dưới đây chỉ có ứng dụng đó đang mở.
  const each = async (state, routes, want) => { for (const [app, r] of Object.entries(routes)) await look(state, [await host(app, r)], { [app]: want[app] ?? want.all }); };
  await each('Chưa cài Studio', plug, { all: NONE, 'Claude Desktop': [0, 0, true] });
  setup('install');
  await each('Đã cài, chỉ dùng plugin hoặc tiện ích', plug, { all: FULL });
  step('Chưa cài thì 0 CAD, 0 Lab; đã cài thì mỗi ứng dụng có 25 CAD, 13 Lab và 1 tool tình trạng, tool nào cũng có trả lời');

  setup('connect', 'codex', '--dong-y');
  const desk = p.handsOf('desktop').configFile;
  mkdirSync(resolve(desk, '..'), { recursive: true });
  if (!existsSync(desk)) writeFileSync(desk, '{}');
  setup('connect', 'desktop');
  if (claudeBin) setup('connect', 'claude');
  const straight = { Codex: ['nối thẳng Codex'], 'Claude Desktop': ['nối thẳng Claude Desktop'], ...(claudeBin && { 'Claude Code': ['nối thẳng Claude Code'] }) };
  await each('Đã cài, chỉ nối thẳng', straight, { all: DIRECT });
  const both = { Codex: ['nối thẳng Codex', 'plugin Codex'], 'Claude Desktop': ['nối thẳng Claude Desktop', 'tiện ích .mcpb'], ...(claudeBin && { 'Claude Code': ['nối thẳng Claude Code', 'plugin Claude'] }) };
  await each('Nối thẳng và plugin cùng bật trong một ứng dụng', both, { all: FULL });
  for (const r of table.slice(-Object.keys(both).length)) { const x = r.servers.at(-1); assert.deepEqual([x.tools, x.status], [1, 'already-connected'], r.app); }
  step('Nối thẳng và plugin cùng bật: hai mục nối thẳng giữ 25 và 13 tool, plugin chỉ còn tool tình trạng và nói vì sao');

  setup('disconnect', 'codex'); setup('disconnect', 'desktop'); if (claudeBin) setup('disconnect', 'claude');
  await each('Tắt nối thẳng rồi mở lại ứng dụng', Object.fromEntries(Object.keys(both).map((k) => [k, plug[k]])), { all: FULL });
  setup('connect', 'codex', '--dong-y');
  await each('Tắt plugin rồi mở lại ứng dụng', { Codex: ['nối thẳng Codex'] }, { all: DIRECT });
  step('Tắt một đường rồi mở lại: đường còn lại có đủ tool');

  await look('Ba ứng dụng khác nhau mở cùng lúc', await opened({ 'Claude Code': plug['Claude Code'], Antigravity: plug.Antigravity, Codex: ['nối thẳng Codex'] }), { 'Claude Code': FULL, Antigravity: FULL, Codex: DIRECT });
  // Cùng một ứng dụng có hai cửa của Studio mà không cửa nào do bộ cài ghi: cửa mở sau nhường. Chỉ tool tình trạng có ở cả
  // hai, để cửa nhường nói được lý do; ứng dụng gọi nó bằng hai tên máy chủ khác nhau.
  ROUTES['tiện ích .mcpb trong Claude Code'] = { client: 'claude-code', of: ROUTES['tiện ích .mcpb'].of };
  await look('Tiện ích .mcpb và plugin cùng một ứng dụng', [await host('Claude Code', ['tiện ích .mcpb trong Claude Code', 'plugin Claude'])], { 'Claude Code': [...FULL, ['studio_connection_status']] });
  step('Ứng dụng khác nhau thì mỗi ứng dụng một bộ đủ');
  p.finish();
} catch (error) { p.finish(error); }
writeFileSync(join(out, 'bang-tool.json'), `${JSON.stringify({ platform: process.platform, table }, null, 1)}\n`);
const cell = (x) => (x.opened ? `${x.route}: ${x.cad} CAD, ${x.lab} Lab${x.status ? `, tình trạng ${x.status}` : ''}; trả lời ${x.answered}/${x.tools}; Lab có \`title\` ${x.labTitle}, \`annotations.title\` ${x.labAnnotationsTitle}; CAD ${x.title} và ${x.annotationsTitle}` : `${x.route}: không mở (${x.by})`);
writeFileSync(join(out, 'BANG-TOOL.md'), `| Tổ hợp | Ứng dụng | Từng máy chủ | Tool khác nhau | Trùng tên |\n|---|---|---|---|---|\n${table.map((r) => `| ${r.state} | ${r.app} | ${r.servers.map(cell).join('<br>')} | ${r.distinct} | ${r.twice.length || 'không'} |`).join('\n')}\n`);
if (process.exitCode) process.exit();
