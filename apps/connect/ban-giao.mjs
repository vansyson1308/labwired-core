// SPDX-License-Identifier: MIT
// Gom bộ bàn giao CONNECT-03 vào một thư mục mới:
//   node ban-giao.mjs --out THƯ_MỤC --bang-chung THƯ_MỤC [--tien-ich TỆP.mcpb] [--b connect-handoff-v2.zip] [--kiem-cheo CÂU]
// Bằng chứng nằm ngoài mọi gói đã đo. THƯ_MỤC bằng chứng được chép nguyên, chỉ nhận tệp chữ, ảnh và clip.
// Chỉ gom thứ dựng được từ commit đang đứng. Không kèm gói cài nào: gói Windows phải dựng bằng installer/dung.mjs trên Windows.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CLIENTS, KINDS, openLink, prompt } from '../hardware-demo/web/loi-nhac.js';
import { graph } from './installer/phu-thuoc.mjs';
import { zipFolder } from './installer/zip.mjs';
import { all } from './plugins/dung.mjs';
import { render } from './site/dung.mjs';

const { values: v } = parseArgs({ options: { out: { type: 'string' }, 'bang-chung': { type: 'string' }, 'tien-ich': { type: 'string' }, b: { type: 'string' }, 'kiem-cheo': { type: 'string' } } });
const BASE = '9cd777cf728e2f63e26b4f1800b09289ab349e66'; // đã có trên GitHub, nhánh feature/connect-02-windows-pilot
const BRANCH = 'feature/connect-03-directory';
const HERE = import.meta.dirname;
const out = resolve(v.out ?? '');
if (!v.out || (existsSync(out) && readdirSync(out).length)) throw new Error('--out phải là thư mục mới');
const git = (...a) => execFileSync('git', ['-C', HERE, ...a], { encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) throw new Error('Cây mã còn thay đổi chưa commit');
const node = (file, ...a) => execFileSync(process.execPath, [join(HERE, file), ...a], { encoding: 'utf8' });
const release = JSON.parse(readFileSync(join(HERE, 'release.json'), 'utf8'));
mkdirSync(out, { recursive: true });

render({ out: join(out, 'trang-xem-thu'), release, kind: 'preview' });
render({ out: join(out, 'trang-du-lieu-mau'), release, kind: 'fixture' });
copyFileSync(join(HERE, 'site/xem-thu.mjs'), join(out, 'xem-thu.mjs'));

for (const lang of ['vi', 'en']) {
  const dir = join(out, 'loi-nhac', lang);
  mkdirSync(dir, { recursive: true });
  for (const client of Object.keys(CLIENTS)) for (const kind of KINDS) {
    const text = prompt(kind, { lang, client, release });
    writeFileSync(join(dir, `${client}-${kind}.txt`), text ? `${text}\n` : 'Chưa có gói cài đã kiểm, nên chưa sinh lời nhắc này.\n');
    const link = openLink(client, text);
    if (link) writeFileSync(join(dir, `${client}-${kind}.url.txt`), `${link}\n`);
  }
}
node('mcpb/dong-goi.mjs', out);
rmSync(join(out, 'mcpb'), { recursive: true, force: true });
// Bộ kiểm cho máy Windows: phép thử, lệnh dựng từ nguồn, đúng các commit chưa có trên GitHub, và ZIP của agent CAD.
node('test/dong-runner.mjs', out);
rmSync(join(out, 'Kiem-thu-Connect.zip'));
const kit = join(out, 'Kiem-thu-Connect');
writeFileSync(join(kit, 'Dung-tu-nguon.cmd'), readFileSync(join(HERE, 'qa/Dung-tu-nguon.cmd'), 'utf8').replace(/\r?\n/g, '\r\n'));
writeFileSync(join(kit, 'commit.txt'), `${git('rev-parse', 'HEAD')}\r\n`);
execFileSync('git', ['-C', HERE, 'bundle', 'create', join(kit, 'nguon.bundle'), `${BASE}..${BRANCH}`], { stdio: 'ignore' });
if (v.b) copyFileSync(resolve(v.b), join(kit, 'dau-vao/connect-handoff-v2.zip'));
await zipFolder(kit, `${kit}.zip`, { under: 'Kiem-thu-Connect' });
rmSync(kit, { recursive: true, force: true });
all(join(out, 'plugin'));
cpSync(join(HERE, 'submissions'), join(out, 'submissions'), { recursive: true, filter: (f) => !f.endsWith('.mjs') });
mkdirSync(join(out, 'docs'));
for (const f of readdirSync(join(HERE, 'docs'))) copyFileSync(join(HERE, 'docs', f), join(out, 'docs', f));
copyFileSync(join(HERE, 'README-FIRST.md'), join(out, 'README-FIRST.md'));
mkdirSync(join(out, 'phat-hanh'));
copyFileSync(join(HERE, 'phat-hanh/KY-SO.md'), join(out, 'phat-hanh/KY-SO.md'));
copyFileSync(join(HERE, 'release.json'), join(out, 'release.json'));
// Tiện ích đã đi qua phép thử thì đưa đúng tệp đó, không dựng lại.
if (v['tien-ich']) copyFileSync(resolve(v['tien-ich']), join(out, 'Hardware-AI-Studio.mcpb'));
if (v['bang-chung']) {
  const from = resolve(v['bang-chung']);
  for (const f of readdirSync(from, { recursive: true, withFileTypes: true }).filter((x) => x.isFile())) {
    const at = relative(from, join(f.parentPath, f.name));
    if (!/\.(json|md|txt|png|mp4|srt)$/.test(f.name)) throw new Error(`Bằng chứng có tệp không cho phép: ${at}`);
    mkdirSync(join(out, 'bang-chung', dirname(at)), { recursive: true });
    copyFileSync(join(from, at), join(out, 'bang-chung', at));
  }
}
// Adapter cho phép kiểm của agent CAD: lớp giữa và đúng những tệp nó cần, đứng riêng được.
const REPO = resolve(HERE, '../..');
for (const f of graph(join(HERE, 'test/lop-giua.mjs'))) { const to = join(out, 'adapter', relative(REPO, f)); mkdirSync(dirname(to), { recursive: true }); copyFileSync(f, to); }
writeFileSync(join(out, 'adapter/adapter.json'), `${JSON.stringify({ command: 'node', args: ['<thư mục này>/apps/connect/test/lop-giua.mjs', '{cad}', '--data-dir', '{data}'], prefix: '' }, null, 2)}\n`);
execFileSync('git', ['-C', HERE, 'bundle', 'create', join(out, 'connect-03.bundle'), `${BASE}..${BRANCH}`], { stdio: 'ignore' });

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const sha = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex');
writeFileSync(join(out, 'BAN-GIAO.json'), `${JSON.stringify({ schema: 'hardware-studio.connect-handoff', version: 1, source: git('rev-parse', 'HEAD'), branch: BRANCH, base: BASE, lab: release.lab.sha, cad: release.cad.sha, id: release.id, channel: release.channel, status: 'RC_INTERNAL', blocked: ['SIGNING_BLOCKED', 'CLIENT_VERIFIED: NOT_RUN', 'PORTAL_VALIDATION_NOT_RUN', 'ELIGIBILITY_BLOCKED: OpenAI'], crossChecked: v['kiem-cheo'] ?? null, files: files.length }, null, 2)}\n`);
writeFileSync(join(out, 'SHA256SUMS'), [...files, 'BAN-GIAO.json'].map((f) => `${sha(f)}  ${f}\n`).join(''));
console.log(out);
