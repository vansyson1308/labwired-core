#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Bản kê của một ứng viên đóng băng, viết SAU khi hai commit và mọi lượt CI đã xong, nằm ngoài cả hai commit.
//
//   node dong-bang.mjs ghi  --lab REPO --lab-sha SHA --cad REPO --github CHỦ/TÊN --runs DEMO,PERSONAL --ra THƯ_MỤC
//                           [--zip THƯ_MỤC_ARTIFACT] [--ai-mu TỆP.json]
//   node dong-bang.mjs tai  --github CHỦ/TÊN --runs DEMO,PERSONAL --zip THƯ_MỤC_MỚI    tải các artifact cần, nguyên ZIP
//   node dong-bang.mjs kiem THƯ_MỤC [--lab REPO --cad REPO] [--github CHỦ/TÊN] [--zip THƯ_MỤC_ARTIFACT]
//   node dong-bang.mjs thu-sua THƯ_MỤC --lab REPO --cad REPO --github CHỦ/TÊN   đổi từng mã trên bản chép, phải bị chặn
//
// Mã thoát: 0 đúng và READY_FOR_OWNER; 1 sai; 3 chưa đủ (BLOCKED, hoặc chưa đối đủ nguồn).
//
// Không có gì ở đây tự nói mã băm của chính nó: freeze-manifest.json kể hai commit và bằng chứng,
// SHA256SUMS kể freeze-manifest.json và các tệp nhỏ đi kèm, không kể chính SHA256SUMS. Sửa một số rồi
// tính lại SHA256SUMS vẫn bị bắt, vì `kiem` đọc lại hai repo và GitHub, không tin gói.
//
// Công cụ này không có cách nào ghi OWNER_CONNECTED hay FROZEN. Hai ô đó là của chủ dự án.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { crc32, inflateRawSync } from 'node:zlib';

export const SCHEMA = 'hardware-studio.freeze-manifest/v1';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const FULL = /^[0-9a-f]{40}$/;
const HEX = /^[0-9a-f]{64}$/;

/** Hai lượt CI, và mọi job phải có. Thiếu một tên, hay một tên khác "success", thì chưa đủ. */
const gate = (l) => ['design', 'ket-luan', 'driver', 'duong', 'dau-phu', 'chuyen-dong', 'doi-chu', 'ho-so', 'tham-so', 'clients', 'cold', 'truc'].map((p) => [`thử gói trên máy khác, ${p} (Windows)`, l[p] ?? 'chuong-trinh']);
export const NEED = {
  'hardware-studio-demo': [
    ['bộ chấm hình học và bộ kiểm động học tự thử (Open CASCADE)', 'bo-cham'], ['engine, giấy phép, driver (Linux)', 'dong-goi'], ['đóng gói (Windows)', 'dong-goi'],
    ['đối chiếu và quét, không chạy gói (Windows)', 'dong-goi'],
    ...gate({ duong: 'tich-hop', 'dau-phu': 'tich-hop', truc: 'tich-hop', clients: 'ket-noi', cold: 'mo-nguoi' }),
    ['chấm bài vẽ bằng đường tính lại từ STEP', 'hinh-hoc'], ['kiểm động học bằng công thức riêng và Open CASCADE', 'hinh-hoc'], ['chấm STEP của cụm tham số (Open CASCADE)', 'hinh-hoc'],
    ['chấm lại từ bằng chứng đã tải, đúng lệnh trong hướng dẫn (Windows)', 'cham-lai'], ['chấm lại từ bằng chứng đã tải, đúng lệnh trong hướng dẫn (Linux)', 'cham-lai'],
    ['trạng thái phân phối, không giao gì', 'dong-goi'],
  ],
  'hardware-studio-personal': [
    ...['codex', 'claude', 'desktop'].map((c) => [`cài trên Windows, chỉ có ${c}`, 'cai-dat']),
    ...['7.1', '7.2', '8', '9', '10', '10.1'].map((r) => [`nâng cấp từ cặp vòng ${r} có dữ liệu, trên Windows`, 'nang-cap']),
  ],
};
export const LAYERS = {
  'bo-cham': 'Bộ chấm tự thử: khối đúng qua, từng điều sai bị bắt', 'dong-goi': 'Dựng, đối chiếu tĩnh, giấy phép, quét Defender', 'chuong-trinh': 'Chương trình đã đóng gói, trên máy Windows khác',
  'hinh-hoc': 'Hình học và đường, tính lại từ STEP bằng Open CASCADE', 'tich-hop': 'CAD3D, firmware và báo cáo tích hợp qua hai MCP', 'cham-lai': 'Chấm lại từ bằng chứng đã tải, đúng lệnh trong hướng dẫn',
  'ket-noi': 'Cấu hình đọc được bởi Claude Code và Codex CLI thật, không đăng nhập', 'mo-nguoi': '30 lần mở nguội', 'cai-dat': 'Cài, kiểm, quay lại, gỡ, mỗi lần một client', 'nang-cap': 'Nâng cấp có dữ liệu từ từng cặp đã giao, rồi Rollback và phục hồi',
};
/** Bước được phép bỏ, và vì sao. Bước bỏ nào khác thì chưa đủ. */
export const SKIPS = [
  [/^Claude Code và Codex CLI, đúng bản đã ghi/, 'chỉ phép clients cần hai CLI thật'],
  [/tách khỏi bộ cài$/, 'mỗi phép chỉ gửi loại bằng chứng do chính nó làm ra'],
  [/^Claude Desktop thật, bản \.msix/, 'chỉ job desktop cài Claude Desktop'],
  [/^Bộ test của cad3d/, 'chỉ job codex chạy, vì bộ Rust của ba job là một'],
  [/^Tải bằng chứng, chạy khối lệnh/, 'mỗi hệ điều hành chạy khối lệnh của mình'],
];
/** Artifact phải có, và thứ nhỏ được giữ lại trong gói này để còn đọc được khi artifact hết hạn. */
export const KEEP = {
  'bang-chung-bai-ve': /^(cham-bai-ve\.(json|txt)|phan-vi-du-qc\.txt|HUONG-DAN\.md|SHA256SUMS|ghim\/.+|du-lieu\/phan-vi-du\.json)$/,
  'bang-chung-dong-hoc': /^[^/]+\.(json|txt)$/, 'cham-hinh-cum-tham-so': /^[^/]+\.(json|txt)$/, 'bao-cao-doi-chieu': /^(release-manifest|doi-chieu-tinh|defender|authenticode)\.json$|^SHA256SUMS$/,
  // lenh-mcp.json là cả cuộc trao đổi của phép thử: để lại trong artifact, không chép sang đây.
  ...Object.fromEntries([...['duong', 'dau-phu', 'truc', 'cold', 'ket-luan'].map((p) => `kiem-thu-${p}`), ...['codex', 'claude', 'desktop'].map((c) => `ca-nhan-${c}`), ...['7.1', '7.2', '8', '9', '10', '10.1'].map((r) => `nang-cap-${r}`)].map((n) => [n, /^(?!lenh-mcp)[^/]+\.json$/])),
};
const MOST = 400 * 1024;
const LOCKS = {
  lab: ['Cargo.lock', 'rust-toolchain.toml', 'apps/machlab/package-lock.json', 'apps/machlab/mcp/package-lock.json', 'apps/hardware-demo/cham-hinh/requirements.txt'],
  cad: ['Cargo.lock', 'apps/Cargo.lock', 'rust-toolchain.toml', 'apps/cad3d-mcp/scenario/requirements.txt'],
};
const GUIDES = ['README.md', 'PERSONAL-SETUP.md', 'apps/hardware-demo/README.md', 'apps/hardware-demo/ve-duong/CHAM-LAI.md', 'docs/truc-mo-phong.md', 'docs/tu-duong-ve.md', 'docs/freeze-checklist.md', 'docs/round11-results.md', 'CHANGELOG.md'];
const PIN = 'apps/hardware-demo/package/cad-sha.txt';
/** Hai ô chỉ chủ dự án được đổi, bằng tay, ở chỗ khác. */
const OWNER = { machineReport: 'CHUA_CO', decision: 'CHUA_CO', note: 'OWNER_CONNECTED và đóng băng chỉ do chủ dự án xác nhận trên máy của mình. Không chương trình nào điền hai ô này.' };
const LIMITS = ['Mô phỏng khớp lý tưởng, dựng từ mã nguồn, Windows x64.', 'CI chạy trên Windows Server, không phải máy của chủ dự án.', 'Chỉ chấm một trục và một đích của đầu công tác. Đầu ra phụ và cả máy: chưa chấm.', 'Chưa đo vật thật, chưa kiểm chế tạo, chưa ký số, chưa phát hành.'];

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
/** Byte của một tệp ở đúng commit, không phải ở cây đang mở. */
const at = (repo, sha, path) => git(repo, 'show', `${sha}:${path}`);
const word = (b) => String(b).trim();

/** Mọi thứ đọc được từ hai commit. Dùng cho cả ghi và kiểm, nên hai bên không thể hiểu khác nhau. */
export function fromSource(lab, labSha, cad) {
  if (!FULL.test(labSha)) throw new Error(`Commit của labwired-core phải đủ 40 ký tự: ${labSha}`);
  const cadSha = word(at(lab, labSha, PIN));
  if (!FULL.test(cadSha)) throw new Error(`${PIN} không ghi đủ 40 ký tự: ${cadSha}`);
  const names = word(git(cad, 'ls-tree', '--name-only', cadSha, 'docs/')).split('\n').filter((p) => /^docs\/(round\d+-contract|timed-policy\.v\d+)\.json$/.test(p));
  const hash = (repo, sha, paths) => Object.fromEntries(paths.map((p) => [p, sha256(at(repo, sha, p))]));
  const rust = (repo, sha) => /channel\s*=\s*"([^"]+)"/.exec(at(repo, sha, 'rust-toolchain.toml'))?.[1] ?? null;
  const needs = String(at(lab, labSha, 'apps/hardware-demo/cham-hinh/requirements.txt'));
  const node = /version: '([\d.]+)', zip: '[^']+', sha256: '([0-9a-f]{64})'/.exec(at(lab, labSha, 'apps/hardware-demo/package/build.mjs'));
  const read = names.map((p) => [p, JSON.parse(at(cad, cadSha, p))]);
  return {
    lab: { repo: 'vansyson1308/labwired-core', sha: labSha, tree: word(git(lab, 'rev-parse', `${labSha}^{tree}`)) },
    cad3d: { repo: 'vansyson1308/cad3d', sha: cadSha, tree: word(git(cad, 'rev-parse', `${cadSha}^{tree}`)), chosenBy: PIN },
    contracts: { ...hash(cad, cadSha, names) },
    contractVersions: Object.fromEntries(read.filter(([, d]) => d.contractVersion !== undefined).map(([p, d]) => [p, d.contractVersion])),
    locks: { lab: hash(lab, labSha, LOCKS.lab), cad3d: hash(cad, cadSha, LOCKS.cad) },
    guides: hash(lab, labSha, GUIDES),
    versions: {
      node: node?.[1] ?? null, nodeZipSha256: node?.[2] ?? null, rustLab: rust(lab, labSha), rustCad3d: rust(cad, cadSha),
      ...Object.fromEntries(['cadquery-ocp', 'cadquery-ocp-proxy', 'vtk'].map((n) => [n, new RegExp(`^${n}==(\\S+)`, 'm').exec(needs)?.[1] ?? null])),
    },
  };
}

/** `gh api`, vì token của máy đang chạy do gh giữ. Không ghi token hay địa chỉ có chữ ký vào đâu. */
const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }));
function pages(api, path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const got = api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    all.push(...got[key]);
    if (got[key].length < 100) return all;
  }
}

/** Một lượt CI như GitHub đang ghi: không lấy từ gói, không lấy từ lời kể. */
export function fromCi(api, repo, id) {
  const run = api(`repos/${repo}/actions/runs/${id}`);
  return {
    workflow: run.name, id: run.id, url: run.html_url, event: run.event, branch: run.head_branch, headSha: run.head_sha, attempt: run.run_attempt, status: run.status, conclusion: run.conclusion,
    jobs: pages(api, `repos/${repo}/actions/runs/${id}/jobs`, 'jobs').map((j) => ({ name: j.name, id: j.id, attempt: j.run_attempt, conclusion: j.conclusion, runner: j.labels.join(','), skippedSteps: (j.steps ?? []).filter((s) => s.conclusion === 'skipped').map((s) => s.name) })).sort((a, b) => (a.name < b.name ? -1 : 1)),
    artifacts: pages(api, `repos/${repo}/actions/runs/${id}/artifacts`, 'artifacts').map((a) => ({ name: a.name, id: a.id, bytes: a.size_in_bytes, sha256: String(a.digest ?? '').replace(/^sha256:/, ''), expiresAt: a.expires_at })).sort((a, b) => (a.name < b.name ? -1 : 1)),
  };
}

/** Lượt AI mù: do người làm, sau khi khóa. Ghi con số, không ghi hội thoại. */
export function blindWrong(b, pair) {
  if (!b) return ['chưa có lượt AI độc lập trên đúng gói cuối'];
  const bad = [];
  if (b.schema !== 'hardware-studio.ai-mu/v1') bad.push(`lượt AI: schema ${b.schema}`);
  for (const side of ['lab', 'cad3d']) if (b.pair?.[side] !== pair[side]) bad.push(`lượt AI: pair.${side} là ${b.pair?.[side]}, cặp này là ${pair[side]}`);
  for (const n of ['calls', 'bytes', 'errors', 'selfRepairs']) if (!Number.isInteger(b[n]) || b[n] < 0) bad.push(`lượt AI: ${n} là ${b[n]}`);
  if (b.stoppedAtDraft !== true) bad.push('lượt AI: không dừng ở bản nháp chờ duyệt');
  if (b.saidWhatIsMissing !== true) bad.push('lượt AI: không nói chỗ đề còn thiếu');
  if (b.oracle?.independent !== true || b.oracle?.verdict !== 'PASS') bad.push(`lượt AI: đáp số độc lập là ${b.oracle?.verdict}`);
  return bad;
}

/** Vì sao chưa sẵn sàng. Rỗng thì là READY_FOR_OWNER. Tính lại từ dữ liệu, không đọc `state` hay `blockers`. */
export function blockers(m) {
  const out = [];
  for (const [workflow, jobs] of Object.entries(NEED)) {
    const runs = m.ci.filter((r) => r.workflow === workflow);
    if (runs.length !== 1) { out.push(`${workflow}: cần đúng một lượt, có ${runs.length}`); continue; }
    const [run] = runs;
    if (run.headSha !== m.lab.sha) out.push(`${workflow} ${run.id}: chạy trên ${run.headSha}, không phải ${m.lab.sha}`);
    if (run.status !== 'completed' || run.conclusion !== 'success') out.push(`${workflow} ${run.id}: ${run.status}, ${run.conclusion}`);
    for (const [name] of jobs) {
      const have = run.jobs.filter((j) => j.name === name);
      if (have.length !== 1) out.push(`${workflow}: job "${name}" có ${have.length} lần`);
    }
    for (const j of run.jobs) {
      if (j.conclusion !== 'success') out.push(`${workflow}: job "${j.name}" là ${j.conclusion}`);
      for (const s of j.skippedSteps) if (!SKIPS.some(([like]) => like.test(s))) out.push(`${workflow}: job "${j.name}" bỏ bước "${s}" mà không có lý do đã ghi`);
    }
  }
  const have = new Map(m.ci.flatMap((r) => r.artifacts.map((a) => [a.name, a])));
  for (const name of Object.keys(KEEP)) if (!HEX.test(have.get(name)?.sha256 ?? '')) out.push(`artifact ${name}: ${have.has(name) ? 'không có mã băm' : 'không có'}`);
  out.push(...blindWrong(m.blindAi, { lab: m.lab.sha, cad3d: m.cad3d.sha }));
  return out;
}
const layersOf = (m) => Object.entries(LAYERS).map(([id, title]) => {
  const names = Object.values(NEED).flat().filter(([, l]) => l === id).map(([n]) => n);
  const jobs = m.ci.flatMap((r) => r.jobs).filter((j) => names.includes(j.name));
  return { id, title, jobs: names.length, passed: jobs.filter((j) => j.conclusion === 'success').length, status: jobs.length === names.length && jobs.every((j) => j.conclusion === 'success') ? 'PASS' : 'FAIL' };
});

const SECRET = /\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_|\bsk-[A-Za-z0-9-]{20,}|\bBearer\s+[A-Za-z0-9._-]{16,}|X-Amz-Signature|[?&]sig=|-----BEGIN [A-Z ]*PRIVATE KEY/;
/** Gói này không mang ứng dụng, không mang bí mật. */
export function notAllowed(name, b) {
  if (b.length > MOST) return `${name}: ${b.length} byte, quá ${MOST}`;
  if (['MZ', 'PK', '\x7fE'].includes(b.subarray(0, 2).toString('latin1')) || b.subarray(0, 4).toString('latin1') === '\0asm') return `${name}: là chương trình hoặc gói nén`;
  return SECRET.test(b.toString('utf8')) ? `${name}: có chuỗi giống bí mật` : null;
}

/** Tên và byte của từng tệp trong một ZIP mà `keep` nhận. Tự đọc, vì Windows không có `unzip`. Sai một byte là lỗi. */
export function* unzipped(zip, keep) {
  const no = (say) => { throw new Error(`ZIP hỏng: ${say}`); };
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) no('không có mục lục');
  let [left, at] = [zip.readUInt16LE(end + 10), zip.readUInt32LE(end + 16)];
  if (left === 0xffff || at === 0xffffffff) no('dạng ZIP64 chưa được hỗ trợ');
  for (; left > 0; left -= 1) {
    if (zip.readUInt32LE(at) !== 0x02014b50) no('mục lục đứt giữa chừng');
    const [method, crc, packed, size] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 24)];
    const [name, extra, note, from] = [zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const path = zip.toString('utf8', at + 46, at + 46 + name).replaceAll('\\', '/');
    at += 46 + name + extra + note;
    if (path.endsWith('/') || !keep(path)) continue;
    if (path.startsWith('/') || /^[A-Za-z]:|(^|\/)\.\.(\/|$)/.test(path)) no(`tên ${path} trỏ ra ngoài`);
    if ([packed, size, from].includes(0xffffffff)) no('dạng ZIP64 chưa được hỗ trợ');
    if (size > MOST) continue; // còn nguyên trong artifact, và mã băm của cả artifact đã ghi trong bản kê
    const data = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
    const raw = zip.subarray(data, data + packed);
    const b = method === 8 ? inflateRawSync(raw, { maxOutputLength: MOST + 1 }) : method === 0 ? raw : no(`${path} nén kiểu ${method}`);
    if (b.length !== size || crc32(b) !== crc) no(`${path} không đúng CRC`);
    yield [path, b];
  }
}
/** Tệp nhỏ trong các artifact đã tải, sau khi ZIP khớp mã băm mà GitHub ghi. */
export function evidence(dir, artifacts) {
  const files = {};
  const wrong = [];
  for (const [name, keep] of Object.entries(KEEP)) {
    const zip = join(dir, `${name}.zip`);
    const want = artifacts.find((a) => a.name === name)?.sha256;
    if (!existsSync(zip)) { wrong.push(`${name}.zip: không có trong ${dir}`); continue; }
    const whole = readFileSync(zip);
    const got = sha256(whole);
    if (got !== want) { wrong.push(`${name}.zip: mã ${got}, GitHub ghi ${want}`); continue; }
    for (const [inside, b] of unzipped(whole, (n) => keep.test(n))) {
      const no = notAllowed(`${name}/${inside}`, b);
      if (no) wrong.push(no); else files[`bang-chung/${name}/${inside}`] = b;
    }
  }
  return { files, wrong };
}

/** Viết gói. Trả bản kê. */
export function write({ lab, labSha, cad, api = gh, repo, runs, zip, blind, out, made = new Date().toISOString() }) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp; hãy chọn thư mục mới`);
  const source = fromSource(lab, labSha, cad);
  const ci = runs.map((id) => fromCi(api, repo, id));
  const files = {};
  for (const p of Object.keys(source.contracts)) files[`cad3d/${p}`] = at(cad, source.cad3d.sha, p);
  let zipsChecked = false;
  if (zip) {
    const kept = evidence(zip, ci.flatMap((r) => r.artifacts));
    if (kept.wrong.length) throw new Error(kept.wrong.join('\n'));
    Object.assign(files, kept.files);
    zipsChecked = true;
  }
  const m = {
    schema: SCHEMA, product: 'Hardware Studio AI Personal 1.0', kind: 'ứng viên đóng băng nội bộ, mô phỏng, không phải bản phát hành', madeAt: made, ...source, ci,
    evidenceZipsChecked: zipsChecked, blindAi: blind ?? null, owner: OWNER, physicallyMeasured: false, gates: { TRIAL: 'BLOCKED', PUBLIC: 'BLOCKED' }, limits: LIMITS,
  };
  m.layers = layersOf(m);
  m.blockers = blockers(m);
  m.state = m.blockers.length ? 'BLOCKED' : 'READY_FOR_OWNER';
  files['freeze-manifest.json'] = Buffer.from(`${JSON.stringify(m, null, 1)}\n`);
  for (const [name, b] of Object.entries(files)) { mkdirSync(dirname(join(out, name)), { recursive: true }); writeFileSync(join(out, name), b); }
  writeFileSync(join(out, 'SHA256SUMS'), `${Object.keys(files).sort().map((n) => `${sha256(files[n])}  ${n}`).join('\n')}\n`);
  return m;
}

/** So hai giá trị, trả từng chỗ lệch kèm đường dẫn trường. */
export function differ(want, got, path = '') {
  if (want && got && typeof want === 'object' && typeof got === 'object' && Array.isArray(want) === Array.isArray(got)) {
    return [...new Set([...Object.keys(want), ...Object.keys(got)])].flatMap((k) => differ(want[k], got[k], Array.isArray(want) ? `${path}[${want[k]?.name ?? k}]` : path ? `${path}.${k}` : k));
  }
  return Object.is(want, got) ? [] : [`${path}: gói ghi ${JSON.stringify(got)}, nguồn là ${JSON.stringify(want)}`];
}

/** Kiểm một gói. `wrong` là sai; `unchecked` là chỗ chưa đối vì không được cho nguồn. */
export function check(dir, { lab, cad, api, repo, zip } = {}) {
  const wrong = [];
  const unchecked = [];
  const have = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(join(dir, 'x').length - 1).replaceAll('\\', '/')).filter((n) => n !== 'SHA256SUMS').sort();
  const listed = new Map(readFileSync(join(dir, 'SHA256SUMS'), 'utf8').split('\n').filter(Boolean).map((l) => { const [, h, n] = /^([0-9a-f]{64}) {2}(.+)$/.exec(l) ?? []; return [n, h]; }));
  for (const n of have) {
    const b = readFileSync(join(dir, n));
    if (listed.get(n) !== sha256(b)) wrong.push(`${n}: ${listed.has(n) ? `mã ${sha256(b)}, SHA256SUMS ghi ${listed.get(n)}` : 'không có trong SHA256SUMS'}`);
    const no = notAllowed(n, b);
    if (no) wrong.push(no);
  }
  for (const n of listed.keys()) if (!have.includes(n)) wrong.push(`${n}: có trong SHA256SUMS, không có tệp`);
  const m = JSON.parse(readFileSync(join(dir, 'freeze-manifest.json'), 'utf8'));
  if (m.schema !== SCHEMA) return { m, wrong: [...wrong, `schema: ${m.schema}`], unchecked };
  wrong.push(...differ(OWNER, m.owner, 'owner'), ...differ({ TRIAL: 'BLOCKED', PUBLIC: 'BLOCKED' }, m.gates, 'gates'), ...differ(false, m.physicallyMeasured, 'physicallyMeasured'), ...differ(LIMITS, m.limits, 'limits'));
  wrong.push(...differ(layersOf(m), m.layers, 'layers'), ...differ(blockers(m), m.blockers, 'blockers'), ...differ(blockers(m).length ? 'BLOCKED' : 'READY_FOR_OWNER', m.state, 'state'));
  for (const [p, h] of Object.entries(m.contracts)) if (!have.includes(`cad3d/${p}`) || sha256(readFileSync(join(dir, 'cad3d', p))) !== h) wrong.push(`contracts.${p}: byte đi kèm không khớp`);
  if (lab && cad) {
    const { lab: l, cad3d, contracts, contractVersions, locks, guides, versions } = m;
    try { wrong.push(...differ(fromSource(lab, l.sha, cad), { lab: l, cad3d, contracts, contractVersions, locks, guides, versions })); } catch (e) { wrong.push(`nguồn: ${String(e.stderr || e.message).trim()}`); }
  } else unchecked.push('hai repo: chưa đọc lại commit, hợp đồng, chính sách, tệp khóa');
  if (api) {
    for (const run of m.ci) wrong.push(...differ(fromCi(api, repo, run.id), run, `ci.${run.workflow}`));
  } else unchecked.push('GitHub: chưa đọc lại lượt chạy, job, artifact');
  if (zip) {
    const again = evidence(zip, m.ci.flatMap((r) => r.artifacts));
    wrong.push(...again.wrong);
    for (const [n, b] of Object.entries(again.files)) if (!have.includes(n) || !readFileSync(join(dir, n)).equals(b)) wrong.push(`${n}: khác tệp trong artifact`);
    for (const n of have.filter((x) => x.startsWith('bang-chung/'))) if (!again.files[n]) wrong.push(`${n}: không có trong artifact nào`);
  } else unchecked.push('artifact: chưa băm lại từng ZIP');
  if (!m.evidenceZipsChecked) unchecked.push('người viết gói này chưa băm lại từng ZIP');
  return { m, wrong, unchecked };
}

/** Từng cách đổi một giá trị trong bản kê, và trường mà `kiem` phải nêu. */
export const SWAPS = {
  'lab.sha': (m, h) => { m.lab.sha = h.slice(24); }, 'cad3d.sha': (m, h) => { m.cad3d.sha = h.slice(24); }, 'lab.tree': (m, h) => { m.lab.tree = h.slice(24); },
  'contracts.docs/round11-contract.json': (m, h) => { m.contracts['docs/round11-contract.json'] = h; }, 'contracts.docs/timed-policy.v2.json': (m, h) => { m.contracts['docs/timed-policy.v2.json'] = h; },
  'locks.lab.Cargo.lock': (m, h) => { m.locks.lab['Cargo.lock'] = h; }, 'guides.README.md': (m, h) => { m.guides['README.md'] = h; }, 'versions.vtk': (m) => { m.versions.vtk = '1'; },
  'ci.hardware-studio-demo.artifacts': (m, h) => { m.ci[0].artifacts[0].sha256 = h; }, 'ci.hardware-studio-demo.attempt': (m) => { m.ci[0].attempt += 1; }, 'ci.hardware-studio-demo.jobs': (m) => { m.ci[0].jobs.pop(); },
  'owner.decision': (m) => { m.owner.decision = 'FROZEN'; }, 'owner.machineReport': (m) => { m.owner.machineReport = 'OWNER_CONNECTED'; }, 'gates.PUBLIC': (m) => { m.gates.PUBLIC = 'PASS'; },
  physicallyMeasured: (m) => { m.physicallyMeasured = true; }, limits: (m) => { m.limits.pop(); },
};
/** Đổi từng giá trị trên một bản chép rồi tính lại SHA256SUMS, như người cố sửa cho khớp. Trả từng cách và lời của `kiem`. */
export function swapEach(dir, sources) {
  const seen = new Map();
  const { api } = sources;
  const once = api && ((path) => { if (!seen.has(path)) seen.set(path, api(path)); return structuredClone(seen.get(path)); });
  return Object.entries(SWAPS).map(([where, change]) => {
    const top = mkdtempSync(join(tmpdir(), 'dong-bang-'));
    try {
      const copy = join(top, 'goi');
      for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((x) => x.isFile())) {
        const to = join(copy, relative(dir, join(f.parentPath, f.name)));
        mkdirSync(dirname(to), { recursive: true });
        writeFileSync(to, readFileSync(join(f.parentPath, f.name)));
      }
      const m = JSON.parse(readFileSync(join(copy, 'freeze-manifest.json'), 'utf8'));
      change(m, '0'.repeat(64));
      const b = `${JSON.stringify(m, null, 1)}\n`;
      writeFileSync(join(copy, 'freeze-manifest.json'), b);
      writeFileSync(join(copy, 'SHA256SUMS'), readFileSync(join(copy, 'SHA256SUMS'), 'utf8').replace(/^[0-9a-f]{64}(?= {2}freeze-manifest\.json$)/m, sha256(b)));
      const { wrong } = check(copy, { ...sources, api: once });
      // Commit không có thật thì git không đọc được gì từ nó: lời báo là của git, không phải của một trường.
      const said = wrong.find((x) => x.startsWith(where)) ?? (where.endsWith('.sha') ? wrong.find((x) => x.startsWith('nguồn: ')) : undefined);
      return { where, said, sumsAgree: !wrong.some((x) => x.includes('SHA256SUMS')) };
    } finally { rmSync(top, { recursive: true, force: true }); }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { values: o, positionals: [what, dir] } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['lab', 'lab-sha', 'cad', 'github', 'runs', 'zip', 'ai-mu', 'ra'].map((k) => [k, { type: 'string' }])) });
  let code = 0;
  if (what === 'ghi') {
    for (const k of ['lab', 'lab-sha', 'cad', 'github', 'runs', 'ra']) if (!o[k]) throw new Error(`Thiếu --${k}`);
    const m = write({ lab: o.lab, labSha: o['lab-sha'], cad: o.cad, repo: o.github, runs: o.runs.split(','), zip: o.zip, blind: o['ai-mu'] && JSON.parse(readFileSync(o['ai-mu'], 'utf8')), out: o.ra });
    for (const l of m.layers) console.log(`${l.status.padEnd(8)}${l.title}: ${l.passed}/${l.jobs}`);
    for (const b of m.blockers) console.log(`CHƯA ĐỦ ${b}`);
    console.log(`${m.state}. ${basename(o.ra)}/freeze-manifest.json. Máy của chủ dự án: chưa xác nhận. Đóng băng: chưa ai quyết.`);
    code = m.state === 'READY_FOR_OWNER' ? 0 : 3;
  } else if (what === 'kiem' && dir) {
    const r = check(dir, { lab: o.lab, cad: o.cad, api: o.github && gh, repo: o.github, zip: o.zip });
    for (const w of r.wrong) console.log(`SAI      ${w}`);
    for (const w of r.unchecked) console.log(`CHƯA ĐỐI ${w}`);
    for (const b of r.m.blockers ?? []) console.log(`CHƯA ĐỦ  ${b}`);
    console.log(r.wrong.length ? 'SAI: không dùng gói này.' : `Gói đúng. labwired-core ${r.m.lab.sha}, cad3d ${r.m.cad3d.sha}: ${r.m.state}.`);
    code = r.wrong.length ? 1 : r.unchecked.length || r.m.state !== 'READY_FOR_OWNER' ? 3 : 0;
  } else if (what === 'tai') {
    if (existsSync(o.zip) && readdirSync(o.zip).length) throw new Error(`${o.zip} đã có tệp`);
    mkdirSync(o.zip, { recursive: true });
    for (const a of o.runs.split(',').flatMap((id) => fromCi(gh, o.github, id).artifacts).filter((x) => KEEP[x.name])) {
      const file = openSync(join(o.zip, `${a.name}.zip`), 'w');
      try { execFileSync('gh', ['api', `repos/${o.github}/actions/artifacts/${a.id}/zip`], { stdio: ['ignore', file, 'pipe'] }); } finally { closeSync(file); }
      const got = sha256(readFileSync(join(o.zip, `${a.name}.zip`)));
      console.log(`${got === a.sha256 ? 'khớp' : 'LỆCH'}  ${a.name}`);
      if (got !== a.sha256) code = 1;
    }
  } else if (what === 'thu-sua' && dir) {
    for (const s of swapEach(dir, { lab: o.lab, cad: o.cad, api: gh, repo: o.github })) {
      const ok = s.said && s.sumsAgree;
      console.log(`${ok ? 'BỊ CHẶN' : 'LỌT    '} ${s.where}${ok ? `: ${s.said.slice(0, 160)}` : ''}`);
      if (!ok) code = 1;
    }
  } else { console.error('Cách dùng: xem đầu tệp.'); code = 1; }
  process.exitCode = code;
}
