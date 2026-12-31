// SPDX-License-Identifier: MIT
// Bộ đọc độc lập. Đọc lại mọi kết quả thô của MỘT ứng viên trên MỘT hệ và nói nó đạt gì. Không tin con số tổng nào có sẵn.
//
//   node doc.mjs --kq THƯ_MỤC_KẾT_QUẢ --bang thanh-phan.json --bang-sha HEX64 [--duyet KẾT_LUẬN_CỦA_B.json --danh-muc can-duyet.json]
//                [--b-xac-nhan TỆP_CỦA_B.json] --ra report.json [--doc BAO-CAO.md] [--ci URL]
//
// Danh sách ca lấy từ ca.json cạnh tệp này. Khóa của một dòng là hệ | mã gói | bộ | cột | ca; hai dòng cùng khóa là hỏng.
// Kết quả của gói khác, nguồn khác, bộ kiểm khác hay hệ khác thì bị từ chối, không cộng.
// Mã thoát: 0 mọi thứ phải có đều đạt; 1 có ca hỏng hoặc bằng chứng không dùng được; 3 không hỏng nhưng còn thiếu; 2 gọi sai.
// Tệp này chỉ cần Node, không đọc mã nào khác của kho.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const CASES = JSON.parse(readFileSync(new URL('./ca.json', import.meta.url), 'utf8'));
const STATES = ['PASS', 'FAIL', 'BLOCKED', 'NOT_RUN'];
const HEX = /^[0-9a-f]{64}$/;
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
/** Đọc JSON. Tệp thiếu, rỗng hay dở dang đều có tên riêng, không có cái nào thành "không có gì để nói". */
function read(path) {
  if (!existsSync(path)) return { wrong: 'thiếu tệp' };
  const raw = readFileSync(path, 'utf8');
  if (!raw.trim()) return { wrong: 'tệp rỗng' };
  try { return { value: JSON.parse(raw), sha256: sha256(raw) }; } catch { return { wrong: 'tệp dở dang, không phải JSON' }; }
}

/** Những phép thử của bên A mà mỗi hệ phải có. Thiếu một cái thì báo cáo không đạt. */
const BOTH = ['thanh-phan-b', 'huy', 'firmware-trang', 'cau-hinh-cu', 'buoi-thu', 'launcher', 'to-hop', 'plugin', 'nang-cap-04', 'phat-hanh', 'v4', 'v5', 'v6', 'tong-kiem'];
export const OWN = { linux: [...BOTH, 'mau'], win32: [...BOTH, 'cai-exe', 'msix'] };
/** Dòng của tổng kiểm phải đạt. Trang và demo có thêm tên trình duyệt ở đuôi, mỗi hệ ít nhất một. */
export const OVERALL = ['goi-ma-bam', 'goi-doc-lap', 'quyen-phan-phoi', 'tien-ich-mo', 'nguoi-dung-thuong', 'a-trang-*', 'a-demo-*', 'a-goi-hong', 'a-tien-ich', 'a-lightdock', 'a-noi-trong-studio', 'a-man-studio', 'a-chua-ro', 'a-tro-ngai', 'a-bo-cai', 'a-nang-cap'];
/**
 * Những dòng được phép BLOCKED mà bên A vẫn là đã tự kiểm: chỉ những thứ cần chữ ký, gói hay lời xác nhận của người khác. Mọi dòng khác
 * mà BLOCKED là máy chưa kiểm được, và A_SELF_TESTED không được đạt.
 */
export const MAY_BLOCK = new Set(['phat-hanh', 'tong-kiem chu-ky', 'tong-kiem b-ma-bam', 'tong-kiem b-tien-ich-a01-a10', 'bon-thanh-phan']);
/** Năm phiên thật và các ca riêng. Máy không bao giờ tự đóng được, nên luôn được kể ra kèm lý do. */
export const HUMAN = {
  'a-claude-chat-that': 'Claude Desktop, tab Chat, đã đăng nhập', 'a-codex-that': 'Codex trên máy tính, đã đăng nhập', 'a-claude-code-that': 'Claude, tab Code, đã đăng nhập',
  'a-claude-cli-that': 'Claude Code trong cửa sổ lệnh, đã đăng nhập', 'a-codex-cli-that': 'Codex trong cửa sổ lệnh, đã đăng nhập',
  'hai-host': 'Hai trợ lý thật cùng mở', msix: 'Claude Desktop bản MSIX', cowork: 'Claude Cowork', 'hai-tai-khoan': 'Hai tài khoản Windows', antigravity: 'Antigravity đã đăng nhập',
};

const SUITES = ['v4', 'v5', 'v6'];
const SCHEMA = { v4: 'hsa.cad-connect-review-summary/v4', v5: 'hsa.cad-connect-review-summary/v5', v6: 'hsa.cad-proof-summary/v6' };
/**
 * Mã của bộ kiểm. Máy CI của GitHub đặt tên tài khoản là `runner`, nên bộ che của v5 và v6 che luôn khóa `runner` thành một khóa dạng
 * <…>. Chỉ khi không có khóa `runner` và có đúng một khóa như vậy mang 64 ký tự hex thì đọc nó; giá trị vẫn phải trùng mã đã ghim.
 */
export const runnerOf = (s) => {
  if (s.runner !== undefined) return s.runner;
  const hidden = Object.entries(s).filter(([k, v]) => /^<[^<>]+>$/.test(k) && /^[0-9a-f]{64}$/.test(v));
  return hidden.length === 1 ? hidden[0][1] : undefined;
};
/** Một lượt v4, v5 hoặc v6. `rows` là mọi ca đã đọc; `wrong` là mọi lý do không dùng được lượt này. */
export function review(folder, suite, candidate, cases = CASES) {
  const plan = cases[suite];
  const wrong = [];
  const rows = [];
  const { value: s, wrong: none } = read(join(folder, 'summary.json'));
  if (none) wrong.push(`summary.json: ${none}`);
  else {
    if (s.schema !== SCHEMA[suite]) wrong.push(`summary.json là ${s.schema}`);
    if (s.stopped) wrong.push(`lượt chạy dừng ngang: ${s.stopped.code ?? JSON.stringify(s.stopped)}`);
    if (!plan.runner || runnerOf(s) !== plan.runner) wrong.push(`bộ kiểm có mã ${runnerOf(s) ?? 'không rõ'}, đã ghim ${plan.runner}`);
    if (s.package?.zipSha256 !== candidate.package) wrong.push(`chạy trên gói ${s.package?.zipSha256 ?? 'không rõ'}, ứng viên là ${candidate.package}`);
    if (s.package?.lab !== candidate.lab || s.package?.cad !== candidate.cad) wrong.push('nguồn Lab hoặc CAD của gói khác ứng viên');
    if (s.on?.platform !== candidate.platform.replace(/-x64$/, '')) wrong.push(`chạy trên ${s.on?.platform}, ứng viên là ${candidate.platform}`);
    if (s.on?.wine) wrong.push('chạy trên Wine, không phải Windows');
  }
  const extra = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory() && !plan.columns[d.name]).map((d) => d.name) : [];
  for (const x of extra) wrong.push(`có cột lạ ${x}`);
  for (const [column, c] of Object.entries(plan.columns)) {
    const x08 = suite === 'v4' && plan.x08.includes(column);
    const must = new Set([...c.required, ...(x08 ? ['X08'] : [])]);
    const allowed = new Set([...must, ...Object.keys(c.optional)]);
    const put = (id, status, why = null) => rows.push({ suite, column, id, need: id === 'X08' && x08 ? 'x08' : must.has(id) ? 'required' : 'optional', status, why });
    const there = existsSync(join(folder, column));
    const { value: r, wrong: bad } = read(join(folder, column, column === 'trang' ? 'drawing.json' : 'result.json'));
    if (bad) {
      if (there) wrong.push(`${column}: ${bad}, như khi phép thử chết giữa chừng`);
      for (const id of must) put(id, there ? 'FAIL' : 'NOT_RUN', there ? bad : 'cột này chưa chạy');
      continue;
    }
    const list = r.cases ?? r.checks ?? [];
    if (!list.length) wrong.push(`${column}: không có ca nào`);
    if (r.package && r.package.listSha256 !== s?.package?.listSha256) wrong.push(`${column}: chạy trên gói khác với summary.json`);
    if (r.clientVerified && r.clientVerified.status !== 'NOT_RUN') wrong.push(`${column}: tự nhận đã xác nhận trong ứng dụng thật`);
    const seen = new Set();
    for (const x of list) {
      if (seen.has(x.id)) { wrong.push(`${column}: ca ${x.id} có hai lần`); continue; }
      seen.add(x.id);
      if (!allowed.has(x.id) && column !== 'v2') wrong.push(`${column}: ca lạ ${x.id}`);
      if (!STATES.includes(x.status)) { wrong.push(`${column}: ${x.id} có trạng thái lạ ${x.status}`); put(x.id, 'FAIL', `trạng thái ${x.status}`); continue; }
      put(x.id, x.status, x.status === 'PASS' ? null : x.why ?? 'không ghi lý do');
    }
    for (const id of must) if (!seen.has(id)) { put(id, 'NOT_RUN', 'không có trong kết quả'); wrong.push(`${column}: thiếu ca ${id}`); }
    if (r.counts) for (const k of STATES) { const n = list.filter((x) => x.status === k).length; if ((r.counts[k] ?? 0) !== n) wrong.push(`${column}: tự đếm ${r.counts[k]} ${k}, trong danh sách có ${n}`); }
  }
  return { suite, rows, wrong, at: s?.begun ?? null, seconds: s?.seconds ?? null, runner: (s && runnerOf(s)) ?? null, ci: s?.on?.ci ?? null, launch: s?.package?.signed ?? null };
}

const count = (rows) => ({ of: rows.length, ...Object.fromEntries(STATES.map((k) => [k, rows.filter((r) => r.status === k).length])) });
/** Tổng của v4 chỉ có nghĩa trên một mã gói. Đưa lượt của hai gói vào đây là lỗi của người gọi, không phải một tổng khác. */
export function total(parts) {
  const packages = new Set(parts.map((p) => p.package));
  if (packages.size !== 1 || !HEX.test([...packages][0] ?? '')) throw new Error(`Không cộng kết quả của ${packages.size} gói khác nhau: ${parts.map((p) => `${p.passed} trên ${String(p.package).slice(0, 12)}`).join(', ')}`);
  const systems = new Set(parts.map((p) => p.platform));
  if (systems.size !== 1) throw new Error(`Không cộng kết quả của ${[...systems].join(' và ')}`);
  return parts.reduce((n, p) => n + p.passed, 0);
}

/** @returns báo cáo đầy đủ. Mọi điều sai nằm trong `errors`; mọi điều thiếu nằm trong `open`. */
export function judge({ kq, table, tableSha, approvals = null, bSays = null, ci = null, cases = CASES }) {
  const candidate = { build: table.build, platform: table.platform, package: table.package.sha256, lab: table.sources.lab, cad: table.sources.cad };
  const system = table.platform.replace(/-x64$/, '');
  const errors = [];
  const open = [];
  const files = existsSync(kq) ? readdirSync(kq).filter((f) => /^[a-z0-9-]+\.json$/.test(f)) : [];
  const own = [];
  for (const f of files) {
    const { value: r, wrong } = read(join(kq, f));
    const id = f.slice(0, -5);
    if (wrong) { errors.push(`${f}: ${wrong}`); own.push({ id, status: 'FAIL', why: wrong }); continue; }
    if (r.schema !== 'hardware-studio.gate-run') { errors.push(`${f}: không phải kết quả của chay.mjs`); continue; }
    const bad = [];
    if (r.id !== id) bad.push(`ghi là ${r.id}`);
    if (r.candidate?.package !== candidate.package) bad.push(`chạy trên gói ${r.candidate?.package}, ứng viên là ${candidate.package}`);
    if (r.candidate?.table !== tableSha) bad.push('chạy với bảng thành phần khác');
    if (r.on?.platform !== system) bad.push(`chạy trên ${r.on?.platform}`);
    const log = join(kq, `${id}.txt`);
    if (!existsSync(log) || !readFileSync(log, 'utf8').trim()) bad.push('nhật ký rỗng hoặc thiếu');
    if (!STATES.includes(r.status)) bad.push(`trạng thái lạ ${r.status}`);
    if (r.status === 'PASS' && r.exitCode !== undefined && r.exitCode !== 0) bad.push(`ghi PASS nhưng lệnh thoát với mã ${r.exitCode}`);
    errors.push(...bad.map((b) => `${id}: ${b}`));
    own.push({ id, status: bad.length ? 'FAIL' : r.status, why: bad.join('; ') || r.why || null, seconds: r.seconds, exitCode: r.exitCode, kind: r.on.kind });
  }
  for (const id of OWN[system] ?? []) if (!own.some((r) => r.id === id)) own.push({ id, status: 'NOT_RUN', why: 'không có kết quả' });
  const suites = {};
  const rows = [];
  const keys = new Set();
  for (const suite of SUITES) {
    if (!existsSync(join(kq, suite))) {
      for (const [column, c] of Object.entries(cases[suite].columns)) for (const id of [...c.required, ...(cases[suite].x08?.includes(column) ? ['X08'] : [])]) rows.push({ suite, column, id, need: id === 'X08' ? 'x08' : 'required', status: 'NOT_RUN', why: `chưa có lượt ${suite}` });
      suites[suite] = { at: null, wrong: [] };
      continue;
    }
    const r = review(join(kq, suite), suite, candidate, cases);
    errors.push(...r.wrong.map((w) => `${suite}: ${w}`));
    rows.push(...r.rows);
    suites[suite] = { at: r.at, seconds: r.seconds, runner: r.runner, testSha: cases[suite].testSha, wrong: r.wrong };
  }
  for (const r of rows) { const key = [system, candidate.package, r.suite, r.column, r.id].join('|'); if (keys.has(key)) errors.push(`trùng khóa ${r.suite} ${r.column} ${r.id}`); keys.add(key); }
  const of = (suite, need) => rows.filter((r) => r.suite === suite && r.need === need);
  for (const suite of SUITES) suites[suite].columns = Object.fromEntries(Object.keys(cases[suite].columns).map((c) => [c, { required: count(of(suite, 'required').filter((r) => r.column === c)), ...(cases[suite].x08?.includes(c) && { x08: of(suite, 'x08').find((r) => r.column === c)?.status ?? 'NOT_RUN' }), optional: count(of(suite, 'optional').filter((r) => r.column === c)) }]));
  const [fixed, x08] = [count(of('v4', 'required')), count(of('v4', 'x08'))];
  if (!suites.v4.wrong.length) Object.assign(suites.v4, { fixed, x08, all: { of: fixed.of + x08.of, PASS: total([{ package: candidate.package, platform: system, passed: fixed.PASS }, { package: candidate.package, platform: system, passed: x08.PASS }]) } });
  for (const suite of ['v5', 'v6']) if (!suites[suite].wrong.length) suites[suite].fixed = count(of(suite, 'required')); // mỗi bộ báo riêng, không cộng vào 408

  // tổng kiểm: đọc lại từng dòng, không lấy câu kết luận của nó.
  const tk = read(join(kq, 'tong-kiem/tong-kiem.json'));
  let overall = null;
  if (tk.wrong) { if (own.some((r) => r.id === 'tong-kiem' && r.status !== 'NOT_RUN')) errors.push(`tổng kiểm: ${tk.wrong}`); } else {
    const t = tk.value;
    if (t.artifacts?.package !== candidate.package) errors.push('tổng kiểm: chạy trên gói khác');
    const list = (t.cases ?? t.rows ?? []);
    if (!list.length) errors.push('tổng kiểm: không có dòng nào');
    const ids = list.map((x) => x.id);
    for (const id of ids.filter((x, k) => ids.indexOf(x) !== k)) errors.push(`tổng kiểm: ${id} có hai lần`);
    overall = Object.fromEntries(STATES.map((k) => [k, list.filter((x) => x.status === k).map((x) => ({ id: x.id, ...(k !== 'PASS' && { why: x.why ?? null }) }))]));
    for (const x of overall.FAIL) errors.push(`tổng kiểm: ${x.id} hỏng`);
    for (const x of list) if (!STATES.includes(x.status)) errors.push(`tổng kiểm: ${x.id} có trạng thái lạ ${x.status}`);
    for (const id of cases.overall ?? OVERALL) {
      const mine = (x) => (id.endsWith('*') ? x.id.startsWith(id.slice(0, -1)) : x.id === id);
      if (!overall.PASS.some(mine) && !overall.FAIL.some(mine) && !overall.BLOCKED.some(mine)) open.push({ id: `tong-kiem ${id}`, status: 'NOT_RUN', why: overall.NOT_RUN.find(mine)?.why ?? 'không có trong tổng kiểm' });
    }
  }

  const need = rows.filter((r) => r.need !== 'optional');
  // Ca không bắt buộc thì được bỏ qua, nhưng đã chạy mà hỏng thì vẫn là hỏng.
  for (const r of rows.filter((x) => x.status === 'FAIL')) errors.push(`${r.suite} ${r.column} ${r.id}: ${r.why}`);
  for (const r of need.filter((x) => ['BLOCKED', 'NOT_RUN'].includes(x.status))) open.push({ id: `${r.suite} ${r.column} ${r.id}`, status: r.status, why: r.why });
  for (const r of own.filter((x) => x.status === 'FAIL')) if (!errors.some((e) => e.startsWith(`${r.id}: `))) errors.push(`${r.id}: ${r.why ?? 'hỏng'}`);
  // Tổng kiểm có dòng BLOCKED đúng luật thì bản thân nó là BLOCKED; các dòng ấy được kể từng cái ở trên, không kể hai lần.
  for (const r of own.filter((x) => ['BLOCKED', 'NOT_RUN'].includes(x.status) && !(x.id === 'tong-kiem' && overall))) open.push({ id: r.id, status: r.status, why: r.why });
  for (const x of overall?.BLOCKED ?? []) open.push({ id: `tong-kiem ${x.id}`, status: 'BLOCKED', why: x.why });
  const reviewed = approvals ? (approvals.no.length ? { status: 'BLOCKED', why: approvals.no.join('; ') } : { status: 'PASS', sha256: approvals.yes, from: approvals.from }) : { status: 'BLOCKED', why: 'Bên CAD chưa công bố kết luận cho bốn thành phần. Bên A không tự duyệt.' };
  if (reviewed.status !== 'PASS') open.push({ id: 'bon-thanh-phan', status: 'BLOCKED', why: reviewed.why });

  // Bảng thay A01–A10. Đo được chưa đủ: chưa có xác nhận riêng của bên CAD cho đúng gói này thì dòng vẫn BLOCKED.
  const seen = bSays?.packages?.find((p) => p.sha256 === candidate.package)?.replacements === true;
  const replaced = Object.entries(cases.replaces?.ids ?? {}).map(([old, ids]) => {
    const mine = rows.filter((r) => r.suite === cases.replaces.suite && cases.replaces.columns.includes(r.column) && ids.includes(r.id));
    const want = ids.length * cases.replaces.columns.length;
    const measured = mine.length === want && mine.every((r) => r.status === 'PASS') ? 'PASS' : mine.some((r) => r.status === 'FAIL') ? 'FAIL' : 'NOT_RUN';
    return { old, now: ids, measured: `${mine.filter((r) => r.status === 'PASS').length}/${want}`, status: measured !== 'PASS' ? measured : seen ? 'PASS' : 'BLOCKED', why: measured !== 'PASS' ? 'chưa đủ mọi đường nối' : seen ? null : 'đã đo đủ, chờ bên CAD xác nhận trên đúng gói này' };
  });
  const machine = own.length > 0 && !errors.length && !open.some((o) => o.status === 'NOT_RUN' || !MAY_BLOCK.has(o.id)) && need.every((r) => r.status === 'PASS');
  const said = bSays?.packages?.find((p) => p.sha256 === candidate.package) ?? null;
  const levels = {
    A_SELF_TESTED: machine ? 'PASS' : errors.length ? 'FAIL' : open.some((o) => o.status === 'BLOCKED' && !MAY_BLOCK.has(o.id)) ? 'BLOCKED' : 'NOT_RUN',
    B_PROBE_ON_A_CI: machine && ci ? 'PASS' : 'NOT_RUN',
    B_REVIEWED_REPORT: said?.reviewedReport === true ? 'PASS' : 'NOT_RUN',
    B_RERAN_SAME_BYTES: said?.reranSameBytes === true ? 'PASS' : 'NOT_RUN',
  };
  return {
    schema: 'hardware-studio.gate-report', version: 1, at: new Date().toISOString(), status: errors.length ? 'FAIL' : open.length ? 'OPEN' : 'PASS', stage: 'RC_INTERNAL', trial: 'CLOSED', public: 'CLOSED', ci,
    candidate: { ...candidate, signing: table.signing.state, recipe: table.sources.recipe, table: tableSha, payload: table.payload.sums, extension: table.extension.sha256, plugins: table.plugins && Object.fromEntries(Object.entries(table.plugins).map(([k, p]) => [k, p.sha256])), setup: table.setup?.sha256 ?? null, bytes: { package: table.package.bytes, setup: table.setup?.bytes ?? null, extension: table.extension.bytes } },
    pins: { v4: cases.v4.testSha, v5: cases.v5.testSha, v6: cases.v6.testSha, verdict: cases.verdict?.commit ?? null, note: 'SHA của bộ kiểm, không phải của runtime. Runtime CAD là candidate.cad.' },
    levels, reviewed, suites, replaced, own: own.sort((a, b) => (a.id < b.id ? -1 : 1)), overall, errors, open,
    human: Object.entries(HUMAN).map(([id, what]) => ({ id, what, status: 'NOT_RUN', why: 'Cần người và tài khoản thật; máy chạy tự động không thay được' })),
    rows, note: 'Chỉ nói về đúng gói và đúng hệ ở candidate. Windows Server CI không thay cho Windows 11. Không dòng nào là CLIENT_VERIFIED, là chữ ký hay là duyệt phát hành.',
  };
}

const NAME = { linux: 'Linux', win32: 'Windows Server CI' };
export function markdown(r) {
  const c = (x) => `${x.PASS}/${x.of}`;
  const say = (t) => String(t ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 300);
  return `${[
    `# Kết quả ${r.candidate.build}, ${NAME[r.candidate.platform.replace(/-x64$/, '')]}: ${r.status}`, '', r.note, '',
    '| Thứ | Mã đầy đủ |', '|---|---|', ...[['Gói ZIP', r.candidate.package], ['Danh mục ứng dụng', r.candidate.payload], ['Tệp cài .exe', r.candidate.setup], ['Tiện ích .mcpb', r.candidate.extension], ...Object.entries(r.candidate.plugins ?? {}).map(([k, x]) => [`Plugin ${k}`, x]), ['Bảng thành phần', r.candidate.table], ['Nguồn Lab', r.candidate.lab], ['Runtime CAD', r.candidate.cad], ['Công thức đóng gói', r.candidate.recipe], ['Bộ kiểm v4', r.pins.v4], ['Bộ kiểm v5', r.pins.v5], ['Bộ kiểm v6', r.pins.v6], ['Kết luận bốn thành phần, bên CAD', r.pins.verdict]].map(([a, b]) => `| ${a} | ${b ? `\`${b}\`` : 'không có trên hệ này'} |`), '',
    `Chữ ký: **${r.candidate.signing}**. Giai đoạn ${r.stage}, TRIAL và PUBLIC đóng.${r.ci ? ` CI: ${r.ci}` : ''}`, '',
    `Bốn thành phần: **${r.reviewed.status}**. ${r.reviewed.status === 'PASS' ? `Bên CAD đọc nguồn, tự dựng lại và nhận đúng bốn mã. Không phải duyệt phát hành. Mã tệp kết luận \`${r.reviewed.from}\`.` : r.reviewed.why}`, '',
    '| Mức bằng chứng | |', '|---|---|', ...Object.entries(r.levels).map(([k, x]) => `| ${k} | ${x} |`), '',
    '## Bộ v4', '', r.suites.v4.fixed ? `Bảng cố định ${c(r.suites.v4.fixed)}, X08 ${c(r.suites.v4.x08)}, cộng ${c(r.suites.v4.all)}. Đây là số phép kiểm, không phải số tính năng hay số người dùng.` : 'Không có tổng: lượt này không dùng được.', '',
    '| Cột | Bắt buộc | X08 | Không bắt buộc, chưa chạy |', '|---|---|---|---|', ...Object.entries(r.suites.v4.columns).map(([k, x]) => `| ${k} | ${c(x.required)} | ${x.x08 ?? ''} | ${x.optional.NOT_RUN} |`), '',
    ...[['v5', 'hủy lệnh và firmware'], ['v6', 'mất câu trả lời và bằng chứng nhìn thấy được']].flatMap(([id, title]) => [`## Bộ ${id}: ${title}`, '', r.suites[id].fixed ? `Bắt buộc ${c(r.suites[id].fixed)} theo bảng của bộ này.` : 'Không có tổng: lượt này không dùng được.', '', '| Cột | Bắt buộc |', '|---|---|', ...Object.entries(r.suites[id].columns).map(([k, x]) => `| ${k} | ${c(x.required)} |`), '']),
    '## Thay mười ca A01–A10 của bộ v2', '', 'Báo cáo v2 cũ giữ nguyên trạng. Bảng đầy đủ: `apps/connect/docs/THAY-CONG-A01-A10.md`.', '', '| Mã cũ | Mã thay | Đo trên sáu đường nối | Trạng thái |', '|---|---|---|---|', ...r.replaced.map((x) => `| ${x.old} | ${x.now.join(', ')} | ${x.measured} | ${x.status}${x.why ? `: ${x.why}` : ''} |`), '',
    '## Phép thử của bên A', '', '| Mã | Kết quả | Giây | Lý do |', '|---|---|---|---|', ...r.own.map((x) => `| ${x.id} | ${x.status} | ${x.seconds ?? ''} | ${say(x.why)} |`), '',
    ...(r.overall ? [`Tổng kiểm: ${STATES.map((k) => `${r.overall[k].length} ${k}`).join(', ')}.`, ''] : []),
    ...(r.errors.length ? ['## Hỏng', '', ...r.errors.map((e) => `- ${say(e)}`), ''] : []),
    '## Còn mở', '', ...(r.open.length ? r.open.map((o) => `- **${o.status}** ${o.id}: ${say(o.why)}`) : ['Không còn gì trong phần máy tự kiểm.']), '',
    '## Cần người và tài khoản thật', '', ...r.human.map((x) => `- **${x.status}** \`${x.id}\`: ${x.what}`), '',
    '## Không bắt buộc và chưa đạt', '', ...r.rows.filter((x) => x.need === 'optional' && x.status !== 'PASS').map((x) => `- ${x.status} ${x.suite} ${x.column} ${x.id}: ${say(x.why)}`),
  ].join('\n').trimEnd()}\n`;
}

/** Bốn mã mà tệp của bên CAD nhận, so với danh mục đã gửi. Cùng luật với `can-duyet.mjs nhan`. */
export function approved(list, verdict, from) {
  const said = verdict.plugins ?? verdict.components ?? [];
  const no = [];
  const yes = [];
  for (const w of list.components) {
    const hit = said.filter((r) => (r.host ?? r.id) === w.id && [w.contentSha256, w.archiveSha256].includes(r.sha256 ?? r.contentSha256) && (!('verdict' in r) || /^(accepted|approved)$/i.test(r.verdict)));
    if (hit.length === 1) yes.push(hit[0].sha256 ?? hit[0].contentSha256); else no.push(`${w.id}: bên CAD ${said.some((r) => (r.host ?? r.id) === w.id) ? 'nhận một mã khác hoặc chưa nhận' : 'chưa ghi gì'}`);
  }
  return { yes, no, from };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = { type: 'string' };
  const { values: v } = parseArgs({ options: { kq: text, bang: text, 'bang-sha': text, duyet: text, 'danh-muc': text, 'b-xac-nhan': text, ra: text, doc: text, ci: text } });
  if (!v.kq || !v.bang || !HEX.test(v['bang-sha'] ?? '') || !v.ra) { console.error('Cần --kq, --bang, --bang-sha đủ 64 ký tự và --ra'); process.exit(2); }
  const raw = readFileSync(resolve(v.bang));
  if (sha256(raw) !== v['bang-sha']) { console.error('Bảng thành phần không đúng mã đã báo'); process.exit(1); }
  if (v.duyet && sha256(readFileSync(resolve(v.duyet))) !== CASES.verdict.sha256) { console.error(`Kết luận của bên CAD không phải tệp đã ghim ở ${CASES.verdict.commit}`); process.exit(1); }
  const load = (f) => JSON.parse(readFileSync(resolve(f), 'utf8'));
  const r = judge({ kq: resolve(v.kq), table: JSON.parse(raw), tableSha: v['bang-sha'], ci: v.ci ?? null, approvals: v.duyet && v['danh-muc'] ? approved(load(v['danh-muc']), load(v.duyet), sha256(readFileSync(resolve(v.duyet)))) : null, bSays: v['b-xac-nhan'] ? load(v['b-xac-nhan']) : null });
  writeFileSync(resolve(v.ra), `${JSON.stringify(r, null, 1)}\n`);
  if (v.doc) writeFileSync(resolve(v.doc), markdown(r));
  console.log(`${r.status}. v4 ${r.suites.v4.fixed ? `${r.suites.v4.fixed.PASS}/${r.suites.v4.fixed.of} + X08 ${r.suites.v4.x08.PASS}/${r.suites.v4.x08.of}` : 'không dùng được'}; v5 ${r.suites.v5.fixed ? `${r.suites.v5.fixed.PASS}/${r.suites.v5.fixed.of}` : 'không dùng được'}; v6 ${r.suites.v6.fixed ? `${r.suites.v6.fixed.PASS}/${r.suites.v6.fixed.of}` : 'không dùng được'}`);
  for (const e of r.errors.slice(0, 40)) console.log(`HỎNG  ${e}`);
  for (const o of r.open.slice(0, 40)) console.log(`${o.status}  ${o.id}: ${String(o.why).slice(0, 200)}`);
  process.exitCode = { PASS: 0, FAIL: 1 }[r.status] ?? 3;
}
