#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Chuẩn bị một lượt đo: kho thử trống của riêng lượt, thư mục chỉ có một ảnh cho AI, và các
// lệnh để dán. Không đụng kho thiết kế thật, không sửa cấu hình của client nào, không gửi gì.
//
//   chuan-bi.mjs --client claude|codex --anh HS-06|HS-07|HS-08 [--lan 1] [--kieu nguoi|nong]
//   chuan-bi.mjs --ke-hoach 3        in thứ tự xen kẽ cho ba lượt
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { cpus, release, totalmem } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CLIENTS, HERE, appCode, fail, plan, readJson, sha256, writeJson } from './chung.mjs';

const text = { type: 'string' };
const { values } = parseArgs({ options: { client: text, anh: text, lan: { ...text, default: '1' }, kieu: { ...text, default: 'nguoi' }, 'ke-hoach': text, app: text, cad: text, out: text } });
if (values['ke-hoach']) {
  const times = Number(values['ke-hoach']);
  if (!Number.isInteger(times) || times < 1 || times > 20) fail('--ke-hoach nhận số nguyên từ 1 tới 20.');
  for (const [i, r] of plan(times).entries()) console.log(`${String(i + 1).padStart(2)}. lượt ${r.lan}, ${r.anh}, ${CLIENTS[r.client]}`);
  console.log('\nHai AI chạy trên cùng máy, cùng gói. Chạy nhiều lượt tốn hạn mức tài khoản: hỏi chủ tài khoản trước.');
  process.exit(0);
}
const keys = readJson(join(HERE, 'dap-an.json'));
const drawing = /^HS-0\d$/.test(values.anh ?? '') && keys[values.anh];
if (!Object.hasOwn(CLIENTS, values.client ?? '') || !drawing) fail('Cần --client claude hoặc codex, và --anh HS-06, HS-07 hoặc HS-08.');
if (!/^\d{1,2}$/.test(values.lan) || !['nguoi', 'nong'].includes(values.kieu)) fail('--lan là số, --kieu là nguoi hoặc nong.');

const { root, layout } = await appCode(values.app);
const image = [join(HERE, '..', drawing.tep), join(HERE, drawing.tep), join(root, 'Ban-ve-mau', drawing.tep), join(root, 'apps/hardware-demo/package/Ban-ve-mau', drawing.tep)].find(existsSync);
if (!image) fail(`Không thấy ${drawing.tep}.`);
if (sha256(readFileSync(image)) !== drawing.sha256) fail(`${drawing.tep} không phải ảnh gốc: sai mã SHA-256.`);

const id = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${values.client}-${values.anh}-${values.lan}`;
const main = resolve(layout.dataHome());
const run = join(resolve(values.out ?? `${main}-luot-thu`), id);
if (!relative(main, run).startsWith('..')) fail(`Lượt thử phải nằm ngoài kho thật ${main}. Đổi --out.`);
if (existsSync(run)) fail(`${run} đã có.`);
const forAi = join(run, 'cho-ai');
const store = join(run, 'kho');
mkdirSync(forAi, { recursive: true });
mkdirSync(store);
copyFileSync(image, join(forAi, drawing.tep));

const env = { ...process.env, HARDWARE_STUDIO_DATA: store };
const servers = layout.servers({ cad: values.cad, env });
const native = layout.natives({ cad: values.cad, env });
if (!native.cad.command || !existsSync(native.cad.command)) fail('Không thấy cad3d-mcp trong gói. Chạy từ mã nguồn thì thêm --cad.');
mkdirSync(layout.workspace(env).cad, { recursive: true });
const manifest = existsSync(join(root, 'release-manifest.json')) ? readJson(join(root, 'release-manifest.json')) : null;
const file = join(run, 'luot.json');
writeJson(file, {
  schema: 'hardware-studio.ai-run', version: 1, id, loai: values.client === 'sdk' ? 'sdk' : 'ai', client: values.client, anh: values.anh, anhSha256: drawing.sha256, lan: Number(values.lan), kieu: values.kieu, tao: new Date().toISOString(),
  build: manifest ? { labwired: manifest.labwired.sha, cad3d: manifest.cad3d.sha, id: manifest.build.id, sums: sha256(readFileSync(join(root, 'SHA256SUMS'))) } : { labwired: 'ma-nguon', cad3d: 'khong-ro', id: 'ma-nguon', sums: null },
  may: { he: process.platform, ban: release(), cpu: cpus()[0]?.model.trim() ?? '', loi: cpus().length, ramGb: Math.round(totalmem() / 2 ** 30) },
  servers, native, cad: native.cad.command,
});
writeJson(join(run, 'nguoi-ghi.json'), { model: null, suyLuan: null, token: null, nguonToken: null, chiPhi: null, nguonChiPhi: null, neuDungCap: null, hoiDungSo: null, ghiChu: '' });

const NAMES = { cad: 'hardware-studio-cad', lab: 'hardware-studio-lab' };
const bridge = (part) => ({ command: process.execPath, args: [join(HERE, 'do-tre.mjs'), file, part] });
writeJson(join(run, 'mcp.json'), { mcpServers: Object.fromEntries(['cad', 'lab'].map((k) => [NAMES[k], { type: 'stdio', ...bridge(k) }])) });

const windows = process.platform === 'win32';
/** Cả bốn dấu nháy cong cũng là nháy đơn với PowerShell. */
const q = (t) => (windows ? `'${t.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'` : `'${t.replaceAll("'", "'\\''")}'`);
// Chuỗi TOML ba nháy đơn: giữ nguyên \ và ' mà không cần nháy kép, thứ PowerShell 5.1 làm rơi.
const toml = (t) => `'''${t}'''`;
const over = (k, v) => `-c ${q(`mcp_servers.${k}=${v}`)}`;
const codex = ['cad', 'lab'].flatMap((k) => {
  const { command, args } = bridge(k);
  return [over(`${NAMES[k]}.command`, toml(command)), over(`${NAMES[k]}.args`, `[${args.map(toml).join(',')}]`), over(`${NAMES[k]}.tool_timeout_sec`, '180'), over(`${NAMES[k]}.default_tools_approval_mode`, "'approve'")];
});
const OFF = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'browser_use', 'computer_use', 'image_generation', 'multi_agent'];
const open = {
  claude: `claude --restricted --strict-mcp-config --mcp-config ${q(join(run, 'mcp.json'))} --tools Read --allowedTools ${q(`Read,mcp__${NAMES.cad},mcp__${NAMES.lab}`)}`,
  codex: ['codex', ...OFF.map((f) => `--disable ${f}`), '-s read-only', '-a on-request', `-c ${q("web_search='disabled'")}`, ...codex, `-i ${q(drawing.tep)}`].join(' '),
  sdk: '(client SDK do phép thử tự mở)',
};
const node = `${windows ? '& ' : ''}${q(process.execPath)}`;
const app = windows ? `$env:HARDWARE_STUDIO_DATA = ${q(store)}; & ${q(join(root, 'Start-Hardware-Studio.cmd'))}` : `HARDWARE_STUDIO_DATA=${q(store)} ${node} ${q(join(layout.LAB_SERVER, '../../../hardware-demo/start.mjs'))}`;
const own = (what) => `${node} ${q(join(HERE, what))} ${q(run)}`;
const cd = `${windows ? 'Set-Location' : 'cd'} ${q(forAi)}`;
console.log(`Lượt ${id}. Kho thử trống của riêng lượt, tách khỏi kho thật.

1. Mở ứng dụng vào kho thử, ở một cửa sổ dòng lệnh riêng. Tắt ứng dụng đang mở với kho thật trước.
   ${app}
2. Trong ứng dụng, màn Từ bản vẽ, chọn ảnh:
   ${join(forAi, drawing.tep)}
3. Mở ${CLIENTS[values.client]} ở cửa sổ thứ hai. Lệnh này chỉ dùng cho phiên đó, không đổi cấu hình:
   ${cd}
   ${open[values.client]}
4. Ở cửa sổ thứ ba, lấy lời nhờ và bấm giờ từng bước:
   ${own('ghi.mjs')} gui 1

Từ lúc bạn gửi lời nhờ, ảnh và câu hỏi đi tới ${{ claude: 'Anthropic', codex: 'OpenAI' }[values.client] ?? 'không đâu cả'}. Chỉ làm khi chủ tài khoản đồng ý.
Sau bước cuối, đóng client và ứng dụng rồi chấm:
   ${own('cham.mjs')}
`);
if (values.client === 'codex') console.log('Codex vẫn nạp máy chủ MCP khác trong cấu hình của bạn, nếu có. Xem bằng "codex mcp list" và ghi lại.');
