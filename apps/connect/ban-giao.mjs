// SPDX-License-Identifier: MIT
// Gom hai phần bàn giao không có thông tin riêng vào một thư mục mới:
//   node ban-giao.mjs --out THƯ_MỤC --bang-chung THƯ_MỤC --report report.json --tom-tat TỆP.md --clip THƯ_MỤC --tien-ich TỆP.mcpb [--b connect-handoff-v2.zip]
//
//   1-Xem-demo.zip      bấm đúp một tệp HTML là xem được, không cần mạng; kèm clip, ảnh, bản mô tả
//   2-Bo-kiem-thu.zip   Thu-Windows.cmd ở ngay gốc, tài liệu, bằng chứng, bộ đọc độc lập
//   README-FIRST.vi.md, report.json, SHA256SUMS   để rời, mở được trước khi giải nén
//
// Phần thứ ba, hồ sơ của chủ dự án, gom ở ngoài git. Không kèm gói cài hay tệp .exe nào. Kết quả nằm ngoài mọi gói đã đo,
// và chỉ lấy từ report.json do cong/doc.mjs viết ra: tệp này không tự kết luận gì.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CLIENTS, KINDS, prompt } from '../hardware-demo/web/loi-nhac.js';
import { zipFolder } from './installer/zip.mjs';
import { all } from './plugins/dung.mjs';
import { render } from './site/dung.mjs';

const { values: v } = parseArgs({ options: Object.fromEntries(['out', 'bang-chung', 'report', 'tom-tat', 'clip', 'tien-ich', 'b'].map((k) => [k, { type: 'string' }])) });
const BASE = 'f3dda0becd2541f7bd7792871393263e00452074';
const BRANCH = 'feature/connect-06-launch';
const HERE = import.meta.dirname;
for (const k of ['out', 'bang-chung', 'report', 'tom-tat', 'clip', 'tien-ich']) if (!v[k]) throw new Error(`Thiếu --${k}`);
const out = resolve(v.out);
if (existsSync(out) && readdirSync(out).length) throw new Error('--out phải là thư mục mới');
const git = (...a) => execFileSync('git', ['-C', HERE, ...a], { encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) throw new Error('Cây mã còn thay đổi chưa commit');
const head = git('rev-parse', 'HEAD');
if (git('rev-parse', BRANCH) !== head) throw new Error(`Phải đứng ở đầu ${BRANCH}`);
const release = JSON.parse(readFileSync(join(HERE, 'release.json'), 'utf8'));
const put = (from, to) => { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to, { recursive: true }); };
const list = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
mkdirSync(out, { recursive: true });

// 1. Demo.
const demo = join(out, '1-Xem-demo');
const web = join(out, '.trang');
render({ out: web, release, kind: 'preview', oneFile: demo });
rmSync(web, { recursive: true, force: true });
for (const [lang, name] of [['vi', 'Clip'], ['en', 'Clip.en']]) for (const [f, to] of [[`demo.${lang}.mp4`, 'mp4'], [`demo.${lang}.srt`, 'srt'], [`poster.${lang}.png`, 'poster.png']]) put(join(resolve(v.clip), lang, f), join(demo, `${name}.${to}`));
put(join(HERE, 'site/anh'), join(demo, 'anh'));
put(join(HERE, 'docs/MO-TA-DEMO.md'), join(demo, 'MO-TA-DEMO.md'));
put(join(HERE, '../../LICENSE'), join(demo, 'LICENSE'));

// 2. Bộ kiểm.
execFileSync(process.execPath, [join(HERE, 'test/dong-runner.mjs'), out], { stdio: 'ignore' });
rmSync(join(out, 'Kiem-thu-Connect.zip'));
const kit = join(out, 'Kiem-thu-Connect');
writeFileSync(join(kit, 'commit.txt'), `${head}\r\n`);
execFileSync('git', ['-C', HERE, 'bundle', 'create', join(kit, 'nguon.bundle'), `${BASE}..${BRANCH}`], { stdio: 'ignore' });
if (v.b) put(resolve(v.b), join(kit, 'dau-vao/connect-handoff-v2.zip'));
const doc = join(kit, 'tai-lieu');
for (const d of ['docs', 'phat-hanh', 'msix']) put(join(HERE, d), join(doc, d));
cpSync(join(HERE, 'submissions'), join(doc, 'submissions'), { recursive: true, filter: (f) => !f.endsWith('.mjs') });
put(join(HERE, 'release.json'), join(doc, 'release.json'));
put(resolve(v['tien-ich']), join(doc, 'Hardware-AI-Studio.mcpb'));
all(join(doc, 'plugin'));
for (const lang of ['vi', 'en']) for (const client of Object.keys(CLIENTS)) for (const kind of KINDS) {
  const text = prompt(kind, { lang, client, release });
  if (text) { mkdirSync(join(doc, 'loi-nhac', lang), { recursive: true }); writeFileSync(join(doc, 'loi-nhac', lang, `${client}-${kind}.txt`), `${text}\n`); }
}
const proof = resolve(v['bang-chung']);
for (const f of list(proof)) {
  if (!/\.(json|md|txt|png|mp4|srt)$/.test(f)) throw new Error(`Bằng chứng có tệp không cho phép: ${f}`);
  put(join(proof, f), join(kit, 'bang-chung', f));
}

// Hai tệp đọc trước, giống nhau ở ngoài và trong bộ kiểm.
const readme = readFileSync(join(HERE, 'README-FIRST.vi.md'), 'utf8').replace('@@KET-QUA@@', () => readFileSync(resolve(v['tom-tat']), 'utf8').trim()).replaceAll('@@COMMIT@@', head);
if (/@@/.test(readme)) throw new Error('README-FIRST còn ô chưa điền');
for (const dir of [out, kit]) { writeFileSync(join(dir, 'README-FIRST.vi.md'), readme); copyFileSync(resolve(v.report), join(dir, 'report.json')); }

const none = [...list(demo), ...list(kit)].filter((f) => /\.(exe|dll|msix|pfx|pem|p12)$/i.test(f));
if (none.length) throw new Error(`Có tệp không được giao: ${none.join(', ')}`);
for (const [dir, name] of [[demo, '1-Xem-demo'], [kit, '2-Bo-kiem-thu']]) {
  writeFileSync(join(dir, 'SHA256SUMS'), list(dir).filter((f) => f !== 'SHA256SUMS').map((f) => `${sha(join(dir, f))}  ${f}\n`).join(''));
  await zipFolder(dir, join(out, `${name}.zip`), { under: name });
  rmSync(dir, { recursive: true, force: true });
}
writeFileSync(join(out, 'SHA256SUMS'), list(out).filter((f) => f !== 'SHA256SUMS').map((f) => `${sha(join(out, f))}  ${f}\n`).join(''));
console.log(out);
