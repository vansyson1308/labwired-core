// SPDX-License-Identifier: MIT
// Danh mục bốn thành phần mà bên CAD phải đọc nguồn rồi mới được chạy tự động: ba plugin và tiện ích .mcpb.
//
//   node can-duyet.mjs ghi  --out can-duyet.json     dựng lại từ checkout này, ghi mã nội dung và mã từng tệp nguồn
//   node can-duyet.mjs kiem --danh-muc can-duyet.json dựng lại rồi so; khác một byte thì hỏng
//   node can-duyet.mjs nhan --danh-muc can-duyet.json --ket-luan TỆP_CỦA_B   in bốn mã B đã nhận; thiếu hoặc lệch thì hỏng
//
// Danh mục là đầu vào của việc duyệt. Nó không có ô kết luận: kết luận nằm ở kho của bên CAD và được ghim bằng mã nội dung.
// Mã nội dung tính từ đường dẫn tương đối và mã từng tệp, nên không phụ thuộc giờ dựng hay cách nén.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { graph } from '../installer/phu-thuoc.mjs';
import { NAME, all } from '../plugins/dung.mjs';

const HERE = import.meta.dirname;
const REPO = resolve(HERE, '../../..');
export const SCHEMA = 'hardware-studio.components-to-review';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const HEX = /^[0-9a-f]{64}$/;

const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))
  .map((f) => { const b = readFileSync(f); return { path: relative(root, f).replaceAll('\\', '/'), bytes: b.length, sha256: sha256(b) }; }).sort((a, b) => (a.path < b.path ? -1 : 1));
/** Cùng cách tính với `storeCode` ở bộ kiểm của bên CAD. */
export const contentCode = (list) => sha256(list.map((f) => `${f.path}\0${f.sha256}\n`).join(''));

const KINDS = [
  { id: 'claude-plugin', route: 'claude', servers: '.mcp.json', recipe: ['apps/connect/plugins/dung.mjs', 'apps/connect/plugins/nguon/SKILL.md', 'apps/connect/plugins/nguon/README.en.md', 'apps/connect/plugins/nguon/README.vi.md', 'apps/connect/installer/lenh.mjs'] },
  { id: 'antigravity', route: 'antigravity', servers: 'mcp_config.json' },
  { id: 'codex-plugin', route: 'openai', servers: '.mcp.json' },
];

/** Dựng lại cả bốn vào thư mục tạm rồi đọc. */
export function build() {
  const base = mkdtempSync(join(tmpdir(), 'can-duyet-'));
  try {
    const plugins = all(join(base, 'plugin'));
    const rows = KINDS.map((k) => {
      const root = join(plugins, k.route, NAME);
      const list = files(root);
      const { mcpServers } = JSON.parse(readFileSync(join(root, k.servers), 'utf8'));
      return {
        id: k.id, kind: 'plugin', contentSha256: contentCode(list), files: list, launch: { file: k.servers, servers: mcpServers },
        code: 'không có tệp chạy trong plugin; chỉ gọi lệnh mà bộ cài Studio đã đặt sẵn', source: KINDS[0].recipe,
        rebuild: `node apps/connect/plugins/dung.mjs --out THƯ_MỤC_MỚI, rồi xem THƯ_MỤC_MỚI/${k.route}/${NAME}`,
      };
    });
    execFileSync(process.execPath, [join(HERE, '../mcpb/dong-goi.mjs'), join(base, 'mcpb')], { stdio: 'ignore' });
    const list = files(join(base, 'mcpb/mcpb'));
    const manifest = JSON.parse(readFileSync(join(base, 'mcpb/mcpb/manifest.json'), 'utf8'));
    rows.push({
      id: 'mcpb', kind: 'extension', contentSha256: contentCode(list), archiveSha256: sha256(readFileSync(join(base, 'mcpb/Hardware-AI-Studio.mcpb'))), files: list,
      launch: { file: 'manifest.json', servers: { [manifest.name]: manifest.server.mcp_config } }, code: 'JavaScript đọc được, chạy bằng Node của Claude Desktop; không có phụ thuộc ngoài và không tải thêm gì',
      source: ['apps/connect/mcpb/manifest.json', 'apps/connect/mcpb/dong-goi.mjs', ...graph(join(HERE, '../mcpb/index.mjs')).map((f) => relative(REPO, f).replaceAll('\\', '/'))].sort(),
      rebuild: 'node apps/connect/mcpb/dong-goi.mjs THƯ_MỤC_MỚI, rồi xem THƯ_MỤC_MỚI/mcpb',
    });
    return rows.map((r) => ({ ...r, source: r.source.map((path) => ({ path, sha256: sha256(readFileSync(join(REPO, path))) })) }));
  } finally { rmSync(base, { recursive: true, force: true }); }
}

const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
const say = (c) => c.map(({ id, contentSha256 }) => `${id.padEnd(14)} ${contentSha256}`).join('\n');

/** So hai lần dựng. Chỉ so nội dung và nguồn, không so commit: commit sau không đụng tới bốn thứ này vẫn cho cùng mã. */
export function differs(want, now) {
  const no = [];
  for (const w of want) {
    const n = now.find((x) => x.id === w.id);
    if (!n) { no.push(`${w.id}: không dựng được`); continue; }
    if (n.contentSha256 !== w.contentSha256) {
      const was = new Map(w.files.map((f) => [f.path, f.sha256]));
      no.push(`${w.id}: nội dung khác (${n.files.filter((f) => was.get(f.path) !== f.sha256).map((f) => f.path).concat([...was.keys()].filter((p) => !n.files.some((f) => f.path === p))).join(', ')})`);
    }
  }
  if (now.length !== want.length) no.push(`có ${now.length} thành phần, danh mục ghi ${want.length}`);
  return no;
}

/** Bốn mã mà tệp kết luận của bên CAD nhận. Mã lấy từ tệp đó và phải trùng danh mục; không tự thêm mã nào. */
export function accepted(want, verdict) {
  const said = verdict.plugins ?? verdict.components ?? [];
  const no = [];
  const yes = [];
  for (const w of want) {
    const rows = said.filter((r) => (r.host ?? r.id) === w.id);
    const now = rows.filter((r) => [w.contentSha256, w.archiveSha256].includes(r.sha256 ?? r.contentSha256)); // .mcpb: mã của tệp nén hoặc của các tệp bên trong, đúng như bộ kiểm v4 nhận
    const refused = now.find((r) => 'verdict' in r && !/^(accepted|approved|ACCEPTED|APPROVED)$/.test(r.verdict));
    if (refused) no.push(`${w.id}: bên CAD ghi ${refused.verdict}`);
    else if (now.length !== 1) no.push(`${w.id}: ${rows.length ? 'bên CAD duyệt một mã khác' : 'bên CAD chưa ghi gì'}`);
    else if (!HEX.test(now[0].sha256 ?? now[0].contentSha256)) no.push(`${w.id}: mã không đủ 64 ký tự`);
    else yes.push(now[0].sha256 ?? now[0].contentSha256);
  }
  return { yes, no };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v, positionals: [what] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, 'danh-muc': { type: 'string' }, 'ket-luan': { type: 'string' } } });
  const read = (f) => JSON.parse(readFileSync(resolve(f), 'utf8'));
  const stop = (no) => { console.error(no.join('\n')); process.exitCode = 1; };
  if (what === 'ghi' && v.out) {
    const paths = [...new Set(build().flatMap((c) => c.source.map((s) => s.path)))];
    if (git('status', '--porcelain', '--', ...paths)) stop(['Nguồn của bốn thành phần chưa commit']);
    else {
      const components = build();
      writeFileSync(resolve(v.out), `${JSON.stringify({
        schema: SCHEMA, version: 1, repo: 'https://github.com/vansyson1308/labwired-core', source: git('log', '-1', '--format=%H', '--', ...paths),
        note: 'Đầu vào để bên CAD đọc và kết luận. source là commit cuối cùng đụng tới nguồn của bốn thành phần. Tệp này không tự duyệt điều gì.',
        code: 'sha256 của các dòng "đường dẫn NUL sha256 LF", xếp theo đường dẫn', components,
      }, null, 2)}\n`);
      console.log(say(components));
    }
  } else if (what === 'kiem' && v['danh-muc']) {
    const no = differs(read(v['danh-muc']).components, build());
    if (no.length) stop(no); else console.log('Bốn thành phần dựng lại đúng như danh mục');
  } else if (what === 'nhan' && v['danh-muc'] && v['ket-luan']) {
    const r = accepted(read(v['danh-muc']).components, read(v['ket-luan']));
    if (r.no.length) stop(r.no); else console.log(r.yes.join('\n'));
  } else { console.error('can-duyet.mjs ghi|kiem|nhan'); process.exitCode = 2; }
}
