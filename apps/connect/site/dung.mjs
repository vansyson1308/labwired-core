// SPDX-License-Identifier: MIT
// Dựng trang /connect thành tệp tĩnh.
//
//   node dung.mjs --out THƯ_MỤC                        bản xem thử, dữ liệu thật, ghi rõ chưa công khai
//   node dung.mjs --out THƯ_MỤC --mau                  bản xem thử với gói mẫu có nhãn, để xem đường cài từ gói
//   node dung.mjs --out THƯ_MỤC --cong-khai --goc https://…   bản công khai; từ chối nếu còn thiếu bằng chứng
//
// --ban TỆP dùng một release.json khác.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { TEXT } from './chu.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '../../hardware-demo/web');
const hex = (v, n) => new RegExp(`^[0-9a-f]{${n}}$`).test(v ?? '');
const FAKE = /example\.|\.test\b|\.invalid|\.local\b|localhost|127\.0\.0\.1|placeholder|todo|your-|xxx/i;
const realUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.search && !u.hash && u.hostname.includes('.') && !FAKE.test(v); } catch { return false; } };

/** Mọi lý do khiến một bản phát hành chưa được dựng thành trang công khai. Rỗng mới được dựng. */
export function publicProblems(r, origin) {
  const no = [];
  const need = (ok, text) => { if (!ok) no.push(text); };
  need(realUrl(origin), 'Chưa có địa chỉ HTTPS thật của trang (--goc)');
  need(r.channel === 'public', `Kênh phát hành đang là ${r.channel}, không phải public`);
  for (const k of ['lab', 'cad']) need(hex(r[k]?.sha, 40) && realUrl(r[k]?.repo), `${k}: thiếu kho hoặc SHA đủ 40 ký tự`);
  need(r.id === `${r.id?.split('-')[0]}-${r.lab?.sha?.slice(0, 8)}-${r.cad?.sha?.slice(0, 8)}`, 'Mã bản không khớp hai SHA');
  need(realUrl(r.guide) && /\/[0-9a-f]{40}\//.test(r.guide), 'Hướng dẫn chưa ghim vào một commit');
  need(realUrl(r.sourceGuide) && r.sourceGuide.includes(r.lab?.sha), 'Hướng dẫn dựng từ nguồn chưa ghim đúng SHA');
  for (const k of ['installer', 'extension']) {
    const f = r[k] ?? {};
    need(realUrl(f.url) && !/latest|\/main\/|\/master\//.test(f.url ?? ''), `${k}: chưa có liên kết tải cố định`);
    need(hex(f.sha256, 64) && !/^(.)\1+$/.test(f.sha256), `${k}: chưa có SHA-256 thật`);
    need(Number.isInteger(f.bytes) && f.bytes > 0, `${k}: chưa có dung lượng`);
    need(f.signature?.verified === true && f.signature.subject, `${k}: chưa có chữ ký đã kiểm`);
  }
  for (const [k, v] of Object.entries(r.official ?? {})) need(v.read && realUrl(v.url), `Trang chính thức của ${k} chưa đọc trực tiếp được`);
  for (const [k, v] of Object.entries(r.clients ?? {})) need(v.status === 'PASS' && v.evidence && v.version, `${k}: chưa có bằng chứng CLIENT_VERIFIED trên Windows (đang ${v.status})`);
  need(r.gate?.public === 'PASS' && r.gate.approvedBy, 'Cổng PUBLIC chưa đạt hoặc chưa có người duyệt');
  return no;
}

const FIXTURE = { installer: { bytes: 98_000_000, sha256: '0123456789abcdef'.repeat(4), url: 'https://goi-mau.example.invalid/Hardware-AI-Studio.zip' }, extension: { bytes: 22_675, sha256: 'fedcba9876543210'.repeat(4), url: 'https://goi-mau.example.invalid/Hardware-AI-Studio.mcpb' } };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function render({ out, release, kind, origin }) {
  const r = kind === 'fixture' ? { ...release, installer: { ...release.installer, ...FIXTURE.installer }, extension: { ...release.extension, ...FIXTURE.extension } } : release;
  if (kind === 'public') {
    const no = publicProblems(r, origin);
    if (no.length) throw Object.assign(new Error(`Chưa dựng được bản công khai:\n- ${no.join('\n- ')}`), { problems: no });
  }
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
  const root = join(out, 'connect');
  mkdirSync(join(root, 'en'), { recursive: true });
  mkdirSync(join(root, 'anh'), { recursive: true });
  const light = JSON.parse(readFileSync(join(HERE, 'anh/lightdock.json'), 'utf8'));
  const page = readFileSync(join(HERE, 'index.html'), 'utf8');
  for (const lang of ['vi', 'en']) {
    const t = TEXT[lang];
    const values = {
      ...Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, esc(v)])),
      lang, root: lang === 'vi' ? './' : '../', otherCode: lang === 'vi' ? 'en' : 'vi', id: r.id,
      robots: kind === 'public' ? '' : '<meta name="robots" content="noindex">\n',
      banner: kind === 'public' ? '' : `<p class="banner wide" id="banner">${esc(kind === 'fixture' ? t.fixture : t.preview)}</p>\n`,
      levels: light.samples.map((v, i) => `<button type="button" class="${light.outputs[i] ? 'on' : ''}" aria-pressed="${i === 3}" aria-label="${esc(`${t.level} ${v}, ${light.outputs[i] ? t.on : t.off}`)}"><b>${v}</b><span>${light.outputs[i] ? t.on : t.off}</span></button>`).join(''),
      data: t.data.map((p) => `<p>${esc(p)}</p>`).join(''),
      faq: t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''),
      labLink: `${r.lab.repo}/tree/${r.lab.sha}`, cadLink: `${r.cad.repo}/tree/${r.cad.sha}`, labShort: r.lab.sha.slice(0, 8), cadShort: r.cad.sha.slice(0, 8), sourceGuide: r.sourceGuide,
    };
    const html = page.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in values)) throw new Error(`Thiếu chữ ${k}`); return values[k]; });
    writeFileSync(join(root, lang === 'vi' ? '' : 'en', 'index.html'), html);
  }
  const shown = Object.fromEntries(['id', 'channel', 'lab', 'cad', 'guide', 'sourceGuide', 'installer', 'extension', 'official', 'clients'].map((k) => [k, r[k]]));
  writeFileSync(join(root, 'ban.js'), `export const KIND = ${JSON.stringify(kind)};\nexport const RELEASE = ${JSON.stringify(shown, null, 1)};\n`);
  for (const f of ['trang.js', 'trang.css', 'chu.js']) copyFileSync(join(HERE, f), join(root, f));
  copyFileSync(join(WEB, 'loi-nhac.js'), join(root, 'loi-nhac.js'));
  copyFileSync(join(WEB, 'icon.svg'), join(root, 'icon.svg'));
  for (const f of ['tat.webp', 'sang.webp', 'lightdock.json']) copyFileSync(join(HERE, 'anh', f), join(root, 'anh', f));
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v } = parseArgs({ options: { out: { type: 'string' }, mau: { type: 'boolean' }, 'cong-khai': { type: 'boolean' }, goc: { type: 'string' }, ban: { type: 'string' } } });
  try {
    if (!v.out) throw new Error('Thiếu --out');
    if (v.mau && v['cong-khai']) throw new Error('Dữ liệu mẫu không bao giờ thành bản công khai');
    const release = JSON.parse(readFileSync(v.ban ? resolve(v.ban) : join(HERE, '../release.json'), 'utf8'));
    console.log(render({ out: resolve(v.out), release, kind: v['cong-khai'] ? 'public' : v.mau ? 'fixture' : 'preview', origin: v.goc }));
  } catch (error) { console.error(error.message); process.exitCode = error.problems ? 3 : 1; }
}
