// SPDX-License-Identifier: MIT
// Dựng trang /connect thành tệp tĩnh.
//
//   node dung.mjs --out THƯ_MỤC                        bản xem thử, dữ liệu thật, ghi rõ chưa công khai
//   node dung.mjs --out THƯ_MỤC --mau                  bản xem thử với gói mẫu có nhãn, để xem đường cài từ gói
//   node dung.mjs --out THƯ_MỤC --thu-kin --goc https://… --tep THƯ_MỤC_CÓ_BỘ_CÀI   bản thử kín kèm tệp tải, ghi rõ chưa ký và chưa phát hành
//   node dung.mjs --out THƯ_MỤC --cong-khai --goc https://…   bản công khai; từ chối nếu còn thiếu bằng chứng
//
// --ban TỆP dùng một release.json khác. --mot-tep THƯ_MỤC ghi thêm hai tệp HTML tự đủ, bấm đúp là mở, không cần mạng hay máy chủ.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { TEXT } from './chu.js';
import { single } from './mot-tep.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '../../hardware-demo/web');
const hex = (v, n) => new RegExp(`^[0-9a-f]{${n}}$`).test(v ?? '');
const FAKE = /example\.|\.test\b|\.invalid|\.local\b|localhost|127\.0\.0\.1|placeholder|todo|your-|xxx/i;
const realUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.search && !u.hash && u.hostname.includes('.') && !FAKE.test(v); } catch { return false; } };

/** Commit chưa có trên GitHub thì chỉ dẫn tới kho, không dẫn tới một trang 404. */
const tree = (x) => (x.public === false ? x.repo : `${x.repo}/tree/${x.sha}`);

/** Mọi lý do khiến một bản phát hành chưa được dựng thành trang công khai. Rỗng mới được dựng. */
export function publicProblems(r, origin) {
  const no = [];
  const need = (ok, text) => { if (!ok) no.push(text); };
  need(realUrl(origin), 'Chưa có địa chỉ HTTPS thật của trang (--goc)');
  need(r.channel === 'public', `Kênh phát hành đang là ${r.channel}, không phải public`);
  for (const k of ['lab', 'cad']) {
    need(hex(r[k]?.sha, 40) && realUrl(r[k]?.repo), `${k}: thiếu kho hoặc SHA đủ 40 ký tự`);
    need(r[k]?.public !== false, `${k}: commit chưa có trên GitHub`);
  }
  need(r.id === `${r.id?.split('-')[0]}-${r.lab?.sha?.slice(0, 8)}-${r.cad?.sha?.slice(0, 8)}`, 'Mã bản không khớp hai SHA');
  need(realUrl(r.guide) && /\/[0-9a-f]{40}\//.test(r.guide), 'Hướng dẫn chưa ghim vào một commit');
  need(realUrl(r.sourceGuide) && r.sourceGuide.includes(r.lab?.sha), 'Hướng dẫn dựng từ nguồn chưa ghim đúng SHA');
  need(r.setup?.url?.includes(r.id), 'setup: liên kết tải không mang mã bản nên không phải địa chỉ cố định');
  for (const k of ['setup', 'installer', 'extension']) {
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

/** Đường dẫn của máy dựng hay địa chỉ thử còn sót trong trang thì dừng. */
const LEAK = /\/(?:home|root|tmp|Users)\/[\w.-]+|[A-Za-z]:\\Users\\[^%\\]+|localhost|127\.0\.0\.1|file:\/\//;
export function leaks(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(html|js|css|json|svg|txt)$/.test(f.name)).map((f) => join(f.parentPath, f.name)).filter((f) => LEAK.test(readFileSync(f, 'utf8')));
}

/** Bản thử kín: đo từng tệp trong thư mục đưa vào, đặt dưới địa chỉ mang mã bản, không dùng lại địa chỉ cũ cho tệp khác. */
export function staged(release, folder, origin) {
  if (!realUrl(origin)) throw Object.assign(new Error('Bản thử kín cần địa chỉ HTTPS thật của nơi đặt trang (--goc). Chưa có thì chỉ dựng được bản xem thử.'), { problems: ['--goc'] });
  const names = readdirSync(folder);
  const one = (test, what) => { const found = names.filter((n) => test.test(n)); if (found.length !== 1) throw new Error(`Cần đúng một ${what} trong --tep, đang có ${found.length}`); return found[0]; };
  const exe = one(/^Hardware-AI-Studio-Setup-.+\.exe$/, 'bộ cài .exe');
  const build = /^Hardware-AI-Studio-Setup-(.+?)(?:-UNSIGNED)?\.exe$/.exec(exe)[1];
  if (build.includes('NHANH') || !build.startsWith(`${release.id}-`)) throw new Error(`${exe} không phải bộ cài để giao của bản ${release.id}`);
  const files = { setup: exe, installer: one(/-win32-x64\.zip$/, 'gói ZIP Windows'), extension: one(/\.mcpb$/, 'tiện ích .mcpb') };
  const r = structuredClone(release);
  for (const [k, name] of Object.entries(files)) {
    const path = join(folder, name);
    r[k] = { ...r[k], name, url: `${origin.replace(/\/$/, '')}/tai/${build}/${name}`, bytes: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex'), signature: null };
  }
  return { release: r, build, files };
}

const FIXTURE = { installer: { bytes: 98_000_000, sha256: '0123456789abcdef'.repeat(4), url: 'https://goi-mau.example.invalid/Hardware-AI-Studio.zip' }, extension: { bytes: 22_675, sha256: 'fedcba9876543210'.repeat(4), url: 'https://goi-mau.example.invalid/Hardware-AI-Studio.mcpb' } };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";
/** Ảnh chụp từ chính khung 3D của trang (chup-anh.mjs), dùng khi trình duyệt không vẽ được 3D. */
export const PICTURES = ['tat-80', 'tat-51', 'sang-20', 'sang-51', 'vo-80', 'vo-70-vuong', 'vo-70-sua'];
/** Mọi chữ trong bảng chữ, khóa lồng nhau nối bằng dấu chấm. */
const words = (o, at = '') => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, esc(v)]] : v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(words(v, `${at}${k}.`)) : [])));
/** Bóng đèn: sáng có tia và đặc ruột, tắt chỉ có viền và gạch chéo. Không chỉ khác màu. */
const bulb = (on) => `<svg class="bulb ${on ? 'lit' : ''}" viewBox="-16 -16 32 32" width="32" height="32" aria-hidden="true"><circle r="7"/>${on ? '<path d="M0-15v4M0 11v4M-15 0h4M11 0h4M-10.6-10.6l2.8 2.8M7.8 7.8l2.8 2.8M-10.6 10.6l2.8-2.8M7.8-7.8l2.8-2.8"/>' : '<path d="M-9 9L9-9"/>'}</svg>`;
/** Biểu đồ mức sáng. Tọa độ theo phần trăm nên chữ giữ cỡ ở mọi bề rộng; số và trạng thái lấy từ bản ghi. */
function chart(frames, t) {
  const y = (v) => `${Math.round((94 - v * 0.9) * 10) / 10}%`;
  const x = (i) => `${10 + i * 20}%`;
  return `<svg id="bieu-do" width="100%" height="216" aria-hidden="true"><rect class="band" x="0" width="100%" y="${y(60)}" height="18%"/>`
    + [60, 40].map((v) => `<line class="limit" x1="0" x2="100%" y1="${y(v)}" y2="${y(v)}"/>`).join('')
    // Mỗi chữ nằm ở chỗ đường nối không đi qua, kể cả trên màn hẹp.
    + `<text class="edge mid" x="50%" y="${y(60)}" dy="-8">${esc(t.upper)}</text><text class="edge mid" x="50%" y="${y(50)}" dy="5">${esc(t.band)}</text><text class="edge" x="0" dx="4" y="${y(40)}" dy="18">${esc(t.lower)}</text>`
    + frames.slice(1).map((f, i) => `<line class="path" x1="${x(i)}" y1="${y(frames[i].level)}" x2="${x(i + 1)}" y2="${y(f.level)}"/>`).join('')
    + frames.map((f, i) => `<svg x="${x(i)}" y="${y(f.level)}" overflow="visible"><g class="dot ${f.lamp ? 'lit' : ''}" data-sample="${f.sample}"><circle class="ring" r="19"/>${bulb(f.lamp).replace(/<svg[^>]*>|<\/svg>/g, '')}</g></svg>`).join('') + '</svg>';
}

export function render({ out, release, kind, origin, folder, data, oneFile }) {
  const stage = kind === 'staging' ? staged(release, folder, origin) : null;
  const r = stage ? stage.release : kind === 'fixture' ? { ...release, installer: { ...release.installer, ...FIXTURE.installer }, extension: { ...release.extension, ...FIXTURE.extension } } : release;
  if (kind === 'public') {
    const no = publicProblems(r, origin);
    if (no.length) throw Object.assign(new Error(`Chưa dựng được bản công khai:\n- ${no.join('\n- ')}`), { problems: no });
  }
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
  const root = join(out, 'connect');
  mkdirSync(join(root, 'en'), { recursive: true });
  mkdirSync(join(root, 'anh'), { recursive: true });
  const demo = JSON.parse(readFileSync(data ?? join(HERE, 'mau/lightdock.json'), 'utf8'));
  const { frames } = demo;
  const page = readFileSync(join(HERE, 'index.html'), 'utf8');
  for (const lang of ['vi', 'en']) {
    const t = TEXT[lang];
    const values = {
      ...words(t),
      lang, root: lang === 'vi' ? './' : '../', otherCode: lang === 'vi' ? 'en' : 'vi', id: r.id, csp: CSP,
      robots: kind === 'public' ? '' : '<meta name="robots" content="noindex">\n',
      banner: kind === 'public' ? '' : `<p class="banner wide" id="banner">${esc(kind === 'fixture' ? t.fixture : kind === 'staging' ? t.staging : t.preview)}</p>\n`,
      why2: esc(t.demo.why[1]), bulbOn: bulb(1), bulbOff: bulb(0), chart: chart(frames, t.demo),
      tools: Object.entries({ left: '⟲', right: '⟳', reset: '⌂' }).map(([k, mark]) => `<button type="button" class="icon" data-act="${k}" aria-label="${esc(t.demo[k])}" title="${esc(t.demo[k])}" disabled>${mark}</button>`).join(''),
      hostTabs: Object.entries(t.hosts.list).map(([k, x], i) => `<button type="button" data-host="${k}" aria-pressed="${i === 0}">${esc(x.short)}</button>`).join(''),
      pictures: PICTURES.map((n) => `<img data-name="${n}" src="${lang === 'vi' ? './' : '../'}anh/${n}.webp" alt="" loading="lazy">`).join(''),
      levels: frames.map((f) => `<button type="button" class="${f.lamp ? 'on' : ''}" data-sample="${f.sample}" aria-pressed="${f.sample === 2}" aria-label="${esc(`${t.level} ${f.level}, ${f.lamp ? t.on : t.off}`)}" disabled><b>${f.level}</b><span>${f.lamp ? t.on : t.off}</span></button>`).join(''),
      data: t.data.map((p) => `<p>${esc(p)}</p>`).join(''),
      faq: t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''),
      labLink: tree(r.lab), cadLink: tree(r.cad), labShort: r.lab.sha.slice(0, 8), cadShort: r.cad.sha.slice(0, 8), sourceGuide: r.sourceGuide,
    };
    const html = page.replace(/\{\{([\w.]+)\}\}/g, (_, k) => { if (!(k in values)) throw new Error(`Thiếu chữ ${k}`); return values[k]; });
    writeFileSync(join(root, lang === 'vi' ? '' : 'en', 'index.html'), html);
  }
  const shown = Object.fromEntries(['id', 'channel', 'lab', 'cad', 'guide', 'sourceGuide', 'setup', 'installer', 'extension', 'official', 'clients'].map((k) => [k, r[k]]));
  writeFileSync(join(root, 'ban.js'), `export const KIND = ${JSON.stringify(kind)};\nexport const RELEASE = ${JSON.stringify(shown, null, 1)};\n`);
  writeFileSync(join(root, 'mau.js'), `export const DEMO = ${JSON.stringify(demo)};\n`);
  for (const f of ['trang.js', 'trang.css', 'chu.js', 'khoi-3d.js', 'trinh-dien.js']) copyFileSync(join(HERE, f), join(root, f));
  copyFileSync(join(WEB, 'loi-nhac.js'), join(root, 'loi-nhac.js'));
  copyFileSync(join(WEB, 'icon.svg'), join(root, 'icon.svg'));
  for (const n of PICTURES) copyFileSync(join(HERE, 'anh', `${n}.webp`), join(root, 'anh', `${n}.webp`));
  // Bản mở thẳng từ ổ đĩa: mỗi ngôn ngữ một tệp HTML, đủ dữ liệu và ảnh bên trong.
  if (oneFile) single(root, oneFile);
  const bad = [...leaks(root), ...(oneFile ? leaks(oneFile) : [])];
  if (bad.length) throw Object.assign(new Error(`Trang còn đường dẫn máy hoặc địa chỉ thử: ${bad.join(', ')}`), { problems: bad });
  if (stage) {
    const to = join(root, 'tai', stage.build);
    mkdirSync(to, { recursive: true });
    for (const name of Object.values(stage.files)) copyFileSync(join(folder, name), join(to, name));
    writeFileSync(join(to, 'SHA256SUMS.txt'), Object.keys(stage.files).map((k) => `${r[k].sha256}  ${r[k].name}\n`).join(''));
  }
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v } = parseArgs({ options: { out: { type: 'string' }, mau: { type: 'boolean' }, 'cong-khai': { type: 'boolean' }, 'thu-kin': { type: 'boolean' }, tep: { type: 'string' }, goc: { type: 'string' }, ban: { type: 'string' }, 'mot-tep': { type: 'string' } } });
  try {
    if (!v.out) throw new Error('Thiếu --out');
    if (v['thu-kin'] && !v.tep) throw new Error('--thu-kin cần --tep THƯ_MỤC_CÓ_BỘ_CÀI');
    if (v.mau && (v['cong-khai'] || v['thu-kin'])) throw new Error('Dữ liệu mẫu không bao giờ thành bản công khai');
    const release = JSON.parse(readFileSync(v.ban ? resolve(v.ban) : join(HERE, '../release.json'), 'utf8'));
    console.log(render({ out: resolve(v.out), release, folder: v.tep && resolve(v.tep), kind: v['cong-khai'] ? 'public' : v['thu-kin'] ? 'staging' : v.mau ? 'fixture' : 'preview', origin: v.goc, oneFile: v['mot-tep'] && resolve(v['mot-tep']) }));
  } catch (error) { console.error(error.message); process.exitCode = error.problems ? 3 : 1; }
}
