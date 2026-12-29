// SPDX-License-Identifier: MIT
// Gom bộ bàn giao CONNECT-01 vào một thư mục mới: node ban-giao.mjs --out THƯ_MỤC [--da-dung da-dung.json] [--ket-qua THƯ_MỤC_KẾT_QUẢ] [--quay THƯ_MỤC_VIDEO]
// Chỉ gom thứ dựng được từ commit đang đứng. Không kèm gói cài nào: gói Windows phải dựng bằng installer/dung.mjs trên Windows.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CLIENTS, KINDS, openLink, prompt } from '../hardware-demo/web/loi-nhac.js';
import { render } from './site/dung.mjs';

const { values: v } = parseArgs({ options: { out: { type: 'string' }, 'da-dung': { type: 'string' }, 'ket-qua': { type: 'string' }, quay: { type: 'string' } } });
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
node('test/dong-runner.mjs', out);
rmSync(join(out, 'Kiem-thu-Connect-02'), { recursive: true, force: true });
mkdirSync(join(out, 'docs'));
for (const f of readdirSync(join(HERE, 'docs'))) copyFileSync(join(HERE, 'docs', f), join(out, 'docs', f));
copyFileSync(join(HERE, 'README-FIRST.md'), join(out, 'README-FIRST.md'));
copyFileSync(join(HERE, 'release.json'), join(out, 'release.json'));
const copy = (from, name, only) => { if (!from) return; mkdirSync(join(out, name), { recursive: true }); for (const f of readdirSync(resolve(from), { withFileTypes: true })) if (f.isFile() && only.test(f.name)) copyFileSync(join(resolve(from), f.name), join(out, name, f.name)); };
copy(v['ket-qua'], 'ket-qua', /\.(json|md|txt|png)$/);
copy(v.quay, 'quay', /\.mp4$/);
if (v['da-dung']) copyFileSync(resolve(v['da-dung']), join(out, 'ket-qua', 'da-dung-linux.json'));
execFileSync('git', ['-C', HERE, 'bundle', 'create', join(out, 'connect-01.bundle'), `${release.lab.sha}..HEAD`, 'feature/connect-01'], { stdio: 'ignore' });

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const sha = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex');
writeFileSync(join(out, 'BAN-GIAO.json'), `${JSON.stringify({ schema: 'hardware-studio.connect-handoff', version: 1, source: git('rev-parse', 'HEAD'), base: release.lab.sha, lab: release.lab.sha, cad: release.cad.sha, channel: release.channel, files: files.length }, null, 2)}\n`);
writeFileSync(join(out, 'SHA256SUMS'), [...files, 'BAN-GIAO.json'].map((f) => `${sha(f)}  ${f}\n`).join(''));
console.log(out);
