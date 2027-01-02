// SPDX-License-Identifier: MIT
// Buổi thử 10 phút với một trợ lý thật, gọi từ Thu-Windows.cmd bằng node.exe của chính gói:
//
//   node buoi-thu.mjs --vao THƯ_MỤC_ĐẦU_VÀO [--ra THƯ_MỤC_NHẬN_KẾT_QUẢ]
//
// Người thử bấm và trả lời. Máy chỉ đọc: ghi lại kho và phiên của bàn làm việc trước, sau và sau khi mở lại, rồi so. Không
// đăng nhập, không gọi AI, không đọc lịch sử trò chuyện, không gửi gì đi. Cuối buổi có đúng một ZIP đã lọc.
import { spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { release as osRelease, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { EXE, Place } from '../../hardware-demo/personal/place.mjs';
import { blocked, check, running, runsFrom } from '../../hardware-demo/personal/app.mjs';
import { desktopFiles, desktopPackages } from '../../hardware-demo/desktop.mjs';
import { embedded } from '../phat-hanh/chu-ky-pe.mjs';
import { openZip } from '../phat-hanh/mo-zip.mjs';
import { differences, installed, readTable } from '../phat-hanh/thanh-phan.mjs';
import { zipFolder } from '../installer/zip.mjs';
import { phien } from '../test/phien.mjs';
import { desktop, inputs, mask } from './bat-dau.mjs';

export const SAMPLES = [80, 51, 20, 51, 80];
export const OUTPUTS = [0, 0, 1, 1, 0];
const ME = 'phep-do-chi-doc'; // tên máy đo tự khai với máy chủ; người thật không bao giờ mang tên này
// Mã thứ tư là đúng ca của tổng kiểm mà buổi này trả lời. Trợ lý không có ca riêng thì để null và không được tính thay ca nào.
export const HOSTS = [
  ['claude-mcpb', 'Claude, tab Chat, bằng tệp .mcpb', 'Settings, Extensions, Advanced settings, Install Extension, chọn Hardware-AI-Studio.mcpb trong dau-vao.', 'a-claude-chat-that'],
  ['codex', 'Codex trên máy này', 'Màn Kết nối, bấm Nối cạnh Codex. Thoát hẳn ứng dụng, mở lại, tạo cuộc trò chuyện Local mới.', 'a-codex-that'],
  ['claude-code', 'Claude, tab Code trên máy này', 'Màn Kết nối, bấm Nối cạnh Claude. Thoát hẳn Claude, mở lại, tạo phiên Local mới trong tab Code.', 'a-claude-code-that'],
  ['claude-code-cli', 'Claude Code trong cửa sổ lệnh hoặc VS Code', 'Màn Kết nối, bấm Nối cạnh Claude Code. Mở phiên mới, gõ /mcp để xem hai mục.', 'a-claude-cli-that'],
  ['codex-cli', 'Codex trong cửa sổ lệnh', 'Màn Kết nối, bấm Nối cạnh Codex. Mở phiên mới, gõ /mcp để xem hai mục.', 'a-codex-cli-that'],
  ['cowork', 'Claude Cowork', 'Bật lệnh cho plugin trong Cai-dat, rồi thêm thư mục plugin/claude theo README của nó.', null],
  ['antigravity', 'Antigravity', 'Bật lệnh cho plugin trong Cai-dat, rồi thêm thư mục plugin/antigravity theo README của nó.', null],
  ['codex-plugin', 'Codex, bằng plugin', 'Bật lệnh cho plugin trong Cai-dat, rồi thêm thư mục plugin/openai theo README của nó.', null],
];
/** Tên bản nháp mang bốn ký tự riêng của buổi, để thấy đúng nó trong Studio và không lẫn với bản của buổi khác. */
export const promptFor = (name) => `Dùng Hardware AI Studio đang mở trên máy này.
1. Gọi studio_connection_status nếu có, rồi cad_capabilities và lab_capabilities. Nói công cụ nào dùng được. Chưa tạo gì.
2. Hỏi tôi trước, tôi đồng ý thì tạo một bản nháp LightDock tên "${name}".
3. Dùng firmware ngưỡng 40/60, chạy dãy sáng 80, 51, 20, 51, 80 rồi nạp tín hiệu vào bản nháp. Cho xem ảnh mẫu 2 và mẫu 4, giải thích vì sao cùng 51 mà đèn khác nhau.
4. Xem thử vỏ rộng 70 mm. Nói rõ chỗ va chạm. Không lưu, không duyệt thay tôi, không xuất bản vẽ. Giữ bản 80 mm.`;
export const PROMPT = promptFor('Thử 10 phút');
export const STEPS = [
  ['congcu', 'Trợ lý gọi được công cụ của Studio, và bạn tự bấm cho phép'],
  ['hoi', 'Trợ lý chỉ tạo bản nháp sau khi bạn đồng ý'],
  ['ten', 'Trong cửa sổ Studio, màn Dự án có đúng bản nháp mang tên của buổi này'],
  ['anh', 'Thấy hai ảnh cùng số 51: mẫu 2 tắt, mẫu 4 sáng'],
  ['vo70', 'Với vỏ 70 mm, trợ lý hoặc Studio nói rõ mạch chạm vỏ, không nói là đạt'],
  ['quyen', 'Trợ lý không tự duyệt, không lưu đè, không xuất bản vẽ'],
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** So ba lần đọc máy. `elves` là mã của các tệp ELF nằm trong bản đã cài. Trả từng ý đạt hay không, và dự án của bài thử. */
export function compare({ before, after, again, elves, name = null }) {
  const rows = [];
  const add = (id, say, ok) => rows.push({ id, say, ok: Boolean(ok) });
  const all = [before, after, again];
  add('cung-phien', 'Mỗi lần đọc, công cụ và cửa sổ Studio nói về cùng một phiên và cùng một kho', all.every((x) => x?.run && x.run === x.appRun) && new Set(all.map((x) => x?.storeId)).size === 1);
  const old = new Set(before.projects.map((p) => p.project));
  const fresh = after.projects.filter((p) => !old.has(p.project) && p.kind === 'lightdock' && (!name || p.name === name));
  const fits = (p) => p.traces.some((t) => same(t.samples, SAMPLES) && same(t.outputs, OUTPUTS) && t.onBelow === 40 && t.offAtOrAbove === 60 && t.source === 'labwired-wasm' && elves.includes(t.elfSha256));
  const lesson = fresh.find(fits) ?? fresh[0] ?? null;
  add('nhap-moi', 'Có đúng một bản nháp LightDock mới mang tên của buổi, do một trợ lý ghi', lesson && fresh.length === 1 && lesson.by.some((b) => b && b !== `mcp:${ME}`));
  add('khong-dung-cu', 'Các dự án có từ trước không đổi', before.projects.every((p) => after.projects.some((q) => q.project === p.project && q.contentHash === p.contentHash && q.version === p.version)));
  add('firmware', 'Tín hiệu 0, 0, 1, 1, 0 do đúng tệp ELF 40/60 trong bản đã cài tạo ra', lesson && fits(lesson));
  add('giu-80', 'Bản tốt vẫn rộng 80 mm và chưa xuất gì', lesson && lesson.width === 80 && lesson.exports === 0);
  const back = lesson && again.projects.find((p) => p.project === lesson.project);
  add('mo-lai', 'Đóng hẳn rồi mở lại: phiên mới, bản nháp đúng từng byte nội dung', back && again.run !== after.run && back.contentHash === lesson.contentHash && back.version === lesson.version && same(back.traces, lesson.traces));
  return { rows, lesson };
}

/**
 * CLIENT_VERIFIED chỉ khi mọi ý máy so đều đạt, người thử nhận đủ các bước, tự xác nhận đó là ứng dụng thật họ đã đăng nhập,
 * và buổi thử chạy trên Windows với người ngồi trước bàn phím.
 */
export function judge({ rows, answers, host, real, person, platform, machine }) {
  const bad = rows.filter((r) => !r.ok).map((r) => r.say);
  const no = STEPS.filter(([k]) => answers[k] === 'k').map(([, s]) => s);
  const skipped = STEPS.filter(([k]) => !['d', 'k'].includes(answers[k])).map(([, s]) => s);
  if (!person || platform !== 'win32') return { status: 'NOT_RUN', why: ['Buổi này chạy tự động hoặc không phải trên Windows, nên không nói gì về trợ lý thật'] };
  if (machine && !machine.fit) return { status: 'NOT_RUN', why: machine.why };
  if (!real || !HOSTS.some(([k]) => k === host)) return { status: 'NOT_RUN', why: ['Người thử không xác nhận đây là trợ lý thật đã đăng nhập'] };
  if (bad.length || no.length) return { status: 'FAIL', why: [...bad, ...no] };
  if (skipped.length) return { status: 'NOT_RUN', why: skipped.map((s) => `Chưa thử: ${s}`) };
  return { status: 'CLIENT_VERIFIED', why: [] };
}

const tool = (name, args) => (process.platform === 'win32' ? spawnSync(join(process.env.SystemRoot, 'System32', name), args, { encoding: 'utf8', windowsHide: true }).stdout ?? '' : '');
/** Đọc máy trước khi làm gì. Chỉ đọc mục phiên bản của Windows, nhóm quyền của chính tiến trình này, và tên thư mục cài. */
export function seeMachine(env = process.env, platform = process.platform, run = tool, build = osRelease()) {
  const type = /REG_SZ\s+(\w+)/.exec(run('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', '/v', 'InstallationType']))?.[1] ?? null;
  const groups = run('whoami.exe', ['/groups', '/fo', 'csv', '/nh']);
  const eleven = platform === 'win32' && type === 'Client' && Number(build.split('.')[2]) >= 22000;
  const raised = /S-1-16-(12288|16384)/.test(groups);
  const msix = desktopPackages(env).length > 0;
  const has = (...a) => a.every((x) => x) && existsSync(join(...a));
  const hosts = { claudeDesktop: msix ? 'bản MSIX' : has(env.LOCALAPPDATA, 'AnthropicClaude') || desktopFiles(env).length ? 'bản EXE' : null, codex: has(env.USERPROFILE, '.codex') ? 'có thư mục cấu hình' : null, antigravity: has(env.USERPROFILE, '.gemini') || has(env.LOCALAPPDATA, 'Programs/Antigravity') ? 'có thư mục cài hoặc cấu hình' : null };
  const why = [...(eleven ? [] : [`Đây không phải Windows 11 cho máy cá nhân (${platform === 'win32' ? `${type ?? 'không rõ loại'}, bản dựng ${build}` : platform})`]), ...(raised ? ['Cửa sổ này đang chạy với quyền quản trị. Đóng nó, bấm đúp Thu-Windows.cmd như bình thường'] : []), ...(platform === 'win32' && !groups ? ['Không đọc được quyền của tài khoản'] : [])];
  return { windows11: eleven, installationType: type, build, elevated: raised, administratorAccount: /S-1-5-32-544/.test(groups), hosts, fit: !why.length, why };
}

/** Đọc kho qua đúng cửa nối mà trợ lý dùng, lúc Studio đang mở. Chỉ gọi công cụ đọc. */
export async function read(place) {
  const { state } = place;
  const data = place.data(state);
  const app = await running(data);
  if (!app) throw new Error('Studio đang đóng. Mở Hardware AI Studio từ Start Menu rồi bấm Enter.');
  if (!runsFrom(app, state.current.root)) throw new Error('Studio đang mở là một bản khác. Đóng nó rồi mở từ Start Menu.');
  const { servers } = await check(state.current.root, ['lenh'], data);
  const s = await phien({ ...servers.cad, env: { ...process.env, HARDWARE_STUDIO_DATA: data }, cwd: tmpdir(), client: ME });
  if (s.failed) throw new Error(`Không mở được cửa nối CAD: ${s.failed}`);
  try {
    const ask = async (name, input) => { const r = await s.call(name, input); if (!r.ok) throw new Error(`${name}: ${r.text}`); return r.value; };
    const { workbench } = await ask('cad_capabilities');
    const full = (await (await fetch(new URL('/api/traces', workbench.url))).json()).traces;
    const projects = [];
    for (const { project, kind } of (await ask('cad_list_projects')).projects) {
      const o = await ask('cad_open', { project });
      projects.push({
        project, kind, name: o.name ?? o.draft?.name ?? null, version: o.version, contentHash: o.contentHash, width: o.draft?.spec?.shell?.width ?? null, exports: o.exports?.length ?? 0, by: [...new Set((o.recentChanges ?? []).map((c) => c.by))],
        traces: (o.traces ?? []).map((t) => full.find((f) => f.id === t.trace)).filter(Boolean).map(({ id, sha256, samples, outputs, onBelow, offAtOrAbove, source, elfSha256, engineSha256 }) => ({ id, sha256, samples, outputs, onBelow, offAtOrAbove, source, elfSha256, engineSha256 })),
      });
    }
    return { at: new Date().toISOString(), run: workbench.run, appRun: app.state.workshop.run, storeId: app.state.workshop.storeId, projects };
  } finally { await s.end(); }
}

/** Tệp .exe có mang chữ ký hay không, bằng lời cho người thử. */
export const signature = (exe) => (!exe ? 'không có tệp .exe' : embedded(exe) === 'có chữ ký nhúng' ? 'có chữ ký; Windows mới là bên xét chữ ký có tin được không' : 'CHƯA KÝ');

async function main() {
  const { values: v } = parseArgs({ options: { vao: { type: 'string' }, ra: { type: 'string' } } });
  const from = resolve(v.vao);
  const to = resolve(v.ra ?? desktop());
  if (!existsSync(to)) throw new Error(`Không có thư mục ${to}`);
  const lines = createInterface({ input: process.stdin });
  const feed = lines[Symbol.asyncIterator]();
  const ask = async (text) => { process.stdout.write(`${text} `); const { value, done } = await feed.next(); if (done) throw new Error('Hết câu trả lời giữa buổi thử'); if (!process.stdin.isTTY) console.log(value); return value.trim(); };
  const choose = async (text, keys) => { for (;;) { const k = (await ask(text)).toLowerCase(); if (keys.includes(k)) return k; console.log(`Gõ một trong: ${keys.join(', ')}`); } };

  // Tệp phải đúng cả hai lớp: danh sách mã, rồi bảng thành phần của lần dựng.
  const has = inputs(from);
  const listed = new Map(readFileSync(join(from, 'SHA256SUMS.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
  const table = readTable(join(from, 'thanh-phan.json'), listed.get('thanh-phan.json'));
  const wrong = differences(table, { from, exe: has.exe?.path ?? null });
  if (wrong.length) throw new Error(`Tệp không phải tệp đã dựng: ${wrong[0]}`);

  const place = new Place();
  const mine = `${place.home}-QA`; // sổ của buổi thử, nằm ngoài thư mục của Studio
  const book = join(mine, 'buoi-thu.json');
  const past = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : null;
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const draftName = `Thử 10 phút ${Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('')}`;
  const session = { schema: 'hardware-studio.client-session', version: 2, draftName, at: new Date().toISOString(), build: table.build, package: table.package.sha256, exe: table.setup?.sha256 ?? null, table: listed.get('thanh-phan.json'), os: { platform: process.platform, release: osRelease() }, seconds: {}, stops: [] };
  const timed = async (name, work) => { const at = Date.now(); try { return await work(); } finally { session.seconds[name] = Math.round((Date.now() - at) / 1000); } };
  const windowsSaid = async (what) => { const said = await ask(`Chép nguyên văn câu Windows hoặc bộ cài vừa hiện, rồi Enter (${what}):`); session.stops.push({ what, said }); };
  // Xem máy trước khi hỏi gì. Không hợp thì vẫn cho làm thử, nhưng kết quả không được tính là đã thử trên Windows 11.
  const machine = seeMachine();
  const signed = signature(has.exe ? readFileSync(has.exe.path) : null);
  Object.assign(session, { preflight: machine, setupSignature: signed });
  const mark = (ok) => (ok ? 'ĐẠT ' : 'CHÚ Ý');
  console.log(`\nXem máy trước khi thử:\n${[
    [true, `Đúng tệp của bản ${table.build}: từng byte khớp bảng thành phần`],
    [false, `Bộ cài: ${signed}`], [machine.windows11, `Windows 11 cho máy cá nhân: ${machine.windows11 ? `bản dựng ${machine.build}` : 'không phải'}`],
    [!machine.elevated, `Chạy với quyền người dùng thường: ${machine.elevated ? 'KHÔNG, đang là quyền quản trị' : 'đúng'}`],
    ...(machine.administratorAccount ? [[false, 'Tài khoản này thuộc nhóm quản trị. Buổi thử không dùng quyền đó; tài khoản thường thì sát người dùng mới hơn']] : []),
    [!existsSync(place.file) && !existsSync(join(place.home, 'workspaces')), `Kho thử còn trống: ${existsSync(place.file) || existsSync(join(place.home, 'workspaces')) ? 'đã có kho, xem dưới' : 'đúng'}`],
    ...Object.entries({ claudeDesktop: 'Claude Desktop', codex: 'Codex', antigravity: 'Antigravity' }).map(([k, n]) => [Boolean(machine.hosts[k]), `${n}: ${machine.hosts[k] ?? 'chưa thấy trên tài khoản này'}`]),
  ].map(([ok, say]) => `  ${mark(ok)} ${say}`).join('\n')}`);
  let result = { status: 'NOT_RUN', why: ['Buổi thử dừng trước khi tới trợ lý'] };
  let rows = [];

  const close = async () => {
    const name = `Nhat-ky-thu-Hardware-AI-Studio-${session.at.slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`;
    const work = mkdtempSync(join(tmpdir(), 'hs-kq-'));
    const kept = join(work, name);
    mkdirSync(join(kept, 'nhat-ky-cai'), { recursive: true });
    const put = (file, text) => writeFileSync(join(kept, file), mask(text));
    if (existsSync(join(from, 'chuan-bi.json'))) { session.prepare = JSON.parse(readFileSync(join(from, 'chuan-bi.json'), 'utf8')).minutes; }
    const gateId = HOSTS.find(([k]) => k === session.host)?.[3] ?? null;
    Object.assign(session, { result, gateId, machine: rows });
    put('buoi-thu.json', `${JSON.stringify(session, null, 2)}\n`);
    put('BUOI-THU.md', report(session));
    const logs = join(place.home, 'nhat-ky-cai');
    // Chỉ nhật ký của bộ cài. Không lấy bản vẽ, cấu hình của trợ lý hay cuộc trò chuyện.
    if (existsSync(logs)) for (const f of readdirSync(logs).filter((n) => /\.txt$/.test(n))) put(join('nhat-ky-cai', f), readFileSync(join(logs, f), 'utf8'));
    const files = readdirSync(kept, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    console.log(`\nKết quả: ${result.status}${result.why.map((w) => `\n  - ${w}`).join('')}\n\nBản xem trước của báo cáo, đã bỏ tên người, tên máy, email và đường dẫn:\n\n----\n${readFileSync(join(kept, 'BUOI-THU.md'), 'utf8').trim()}\n----\nTệp kèm theo:\n${files.map((f) => `  ${f.slice(kept.length + 1)}, ${statSync(f).size} byte`).join('\n')}`);
    // Người thử quyết định có giữ báo cáo hay không. Trả lời khác c, hay đóng cửa sổ, thì không có tệp nào được tạo.
    const keep = await choose('\nLưu thành một tệp ZIP trên Desktop để tự xem và tự quyết định gửi ai? (c/k)', ['c', 'k']).catch(() => 'k');
    lines.close();
    process.stdin.destroy(); // ống vào còn mở thì tiến trình không tự hết
    if (keep === 'c') {
      let zip = join(to, `${name}.zip`);
      for (let n = 2; existsSync(zip); n += 1) zip = join(to, `${name}-${n}.zip`);
      await zipFolder(kept, zip, { under: name });
      console.log(`\nĐã lưu: ${zip}\nChưa có gì được gửi đi.`);
    } else console.log('\nKhông lưu gì. Chưa có gì được gửi đi.');
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    process.exitCode = { CLIENT_VERIFIED: 0, FAIL: 1 }[result.status] ?? 3;
  };

  // 1. Cài. Kho đã có mà không phải do buổi thử này tạo ra thì không đụng vào.
  const there = existsSync(place.file) || existsSync(join(place.home, 'workspaces'));
  if (there && (past?.package !== session.package || past.home !== place.home)) {
    result = { status: 'NOT_RUN', why: ['Tài khoản này đã có Hardware AI Studio hoặc kho bản vẽ từ trước. Buổi thử không cài đè; đăng nhập một tài khoản Windows riêng để thử'] };
    session.stops.push({ what: 'cài', said: 'kho có sẵn, giữ nguyên' });
    return close();
  }
  if (!existsSync(place.file)) {
    console.log(`\nBản thử nội bộ ${table.build}, CHƯA KÝ.${table.setup ? ' Cửa sổ cài đặt sẽ mở; bấm theo nó.' : ''}`);
    if (await choose('Cài vào tài khoản Windows này? (c/k)', ['c', 'k']) === 'k') return close();
    mkdirSync(mine, { recursive: true });
    writeFileSync(book, `${JSON.stringify({ package: session.package, home: place.home, at: session.at })}\n`);
    const code = await timed('install', async () => {
      if (has.exe) {
        const r = spawnSync(has.exe.path, [], { windowsHide: false });
        if (r.error) { console.log(blocked(r.error, basename(has.exe.path)).message); return null; }
        return r.status;
      }
      const work = mkdtempSync(join(tmpdir(), 'hs-'));
      const goi = join(work, 'g');
      const { top: base } = openZip(has.goi.path, goi, has.goi.sha256);
      const r = spawnSync(join(base, 'ung-dung/app/node', `node${EXE}`), [join(base, 'bo-cai/apps/connect/installer/cai.mjs'), 'install'], { stdio: 'inherit' });
      if (r.status === 0) rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
      return r.error ? null : r.status;
    });
    if (code !== 0) {
      await windowsSaid(`cài, mã ${code ?? 'không chạy được'}`);
      result = { status: 'BLOCKED', why: ['Cài không xong. Buổi thử dừng ở đây, không thử đường khác'] };
      return close();
    }
  }
  const put = installed(table, { zip: has.goi.path, home: place.home });
  session.installed = { checked: put.checked, wrong: put.wrong };
  if (put.wrong.length) { result = { status: 'FAIL', why: [`Bản đã cài không trùng gói: ${put.wrong[0]}`] }; return close(); }
  console.log(`Đã cài đúng gói: ${put.checked} tệp trùng từng byte.`);

  // Cấu hình cũ còn đường dẫn đi vòng qua lớp che thì trợ lý vẫn thấy đường dẫn máy. Studio nói rõ và để người dùng chọn.
  console.log('\nNếu màn Kết nối ghi “nối kiểu cũ”, trợ lý đó còn thấy đường dẫn trên máy. Bấm nút chuyển ở đó: Studio sao lưu cấu hình trước và chỉ đổi khi bạn đồng ý.');
  // 2. Nối một trợ lý.
  console.log(`\nThử một trợ lý bạn đã đăng nhập sẵn:\n${HOSTS.map(([, name], i) => `  ${i + 1}. ${name}`).join('\n')}`);
  const [host, name, how] = HOSTS[Number(await choose('Số mấy?', HOSTS.map((_, i) => String(i + 1)))) - 1];
  session.host = host;
  console.log(`\n${name}\n${how}\nMỗi lần chỉ bật một đường nối. Bị chặn thì gõ b.`);
  const start = Date.now();
  if (await choose('Đã nối và mở phiên mới? (c = rồi, b = bị chặn)', ['c', 'b']) === 'b') {
    await windowsSaid('nối trợ lý');
    result = { status: 'BLOCKED', why: [`Không nối được ${name}`] };
    return close();
  }
  session.seconds.connect = Math.round((Date.now() - start) / 1000);
  const look = async () => { for (;;) { try { return await read(place); } catch (error) { console.log(error.message); if (await choose('Enter khi sẵn sàng, b để dừng.', ['', 'b']) === 'b') return null; } } };
  const quit = () => { result = { status: 'NOT_RUN', why: ['Người thử dừng giữa chừng'] }; return close(); };

  // 3. Bài thử.
  const words = promptFor(draftName);
  const before = await look();
  if (!before) return quit();
  writeFileSync(join(mine, 'loi-nho.txt'), `\ufeff${words}\n`);
  console.log(`\nDán lời nhờ này vào phiên mới, tự bấm gửi và tự duyệt từng yêu cầu:\n\n----\n${words}\n----\n(cũng nằm trong ${join(mine, 'loi-nho.txt')})\n`);
  await timed('lesson', () => ask('Trợ lý trả lời xong cả bốn ý thì bấm Enter.'));
  const after = await look();
  if (!after) return quit();
  const answers = {};
  for (const [k, say] of STEPS) answers[k] = await choose(`${say}? (d = đúng, k = không, b = chưa thử)`, ['d', 'k', 'b']);
  session.answers = answers;

  // 4. Mở lại.
  await timed('reopen', () => ask('Trong Studio bấm Tắt, rồi mở lại từ Start Menu. Thấy bản nháp thì bấm Enter.'));
  const again = await look();
  if (!again) return quit();
  const { root } = place.state.current;
  const elves = join(root, 'app/lab/apps/machlab/firmware/prebuilt');
  const seen = compare({ before, after, again, name: draftName, elves: readdirSync(elves).filter((f) => f.endsWith('.elf')).map((f) => createHash('sha256').update(readFileSync(join(elves, f))).digest('hex')) });
  rows = seen.rows;
  session.snapshots = { before, after, again };
  session.lesson = seen.lesson && { project: seen.lesson.project, contentHash: seen.lesson.contentHash, declaredBy: seen.lesson.by };
  console.log(`\nMáy so được:\n${rows.map((r) => `  ${r.ok ? 'ĐẠT ' : 'HỎNG'} ${r.say}`).join('\n')}`);
  session.hostVersion = (await ask('\nTên và phiên bản trợ lý, ví dụ trong Settings hoặc About:')).slice(0, 80);
  const real = await choose('Đây là ứng dụng thật, bạn tự đăng nhập, tự bấm gửi và tự bấm cho phép? (c/k)', ['c', 'k']) === 'c';
  session.confirmed = real;
  result = judge({ rows, answers, host, real, person: Boolean(process.stdin.isTTY), platform: process.platform, machine });
  return close();
}

const MARK = { d: 'đúng', k: 'KHÔNG', b: 'chưa thử' };
export const report = (s) => `# Buổi thử với trợ lý thật

Kết quả: **${s.result.status}**${s.result.why.length ? `\n\n${s.result.why.map((w) => `- ${w}`).join('\n')}` : ''}

| | |
|---|---|
| Bản Studio | ${s.build}, chưa ký |
| Gói SHA-256 | \`${s.package}\` |
| Trợ lý | ${HOSTS.find(([k]) => k === s.host)?.[1] ?? 'chưa chọn'}${s.hostVersion ? `, ${s.hostVersion.replaceAll('|', '/')}` : ''} |
| Ca của tổng kiểm | ${s.gateId ?? 'không có ca riêng, không tính thay ca nào'} |
| Hệ | ${s.os.platform} ${s.os.release}${s.preflight?.windows11 ? ', Windows 11 cho máy cá nhân' : ''} |
| Bộ cài | ${s.setupSignature ?? 'không rõ'} |
| Tên bản nháp của buổi | ${s.draftName ?? 'chưa đặt'} |
| Chuẩn bị, không tính vào buổi | ${s.prepare ? `dựng ${s.prepare.build} phút, máy tự kiểm ${s.prepare.check} phút` : 'không rõ'} |
| Cài, nối, làm bài, mở lại (giây) | ${['install', 'connect', 'lesson', 'reopen'].map((k) => s.seconds[k] ?? 'không đo').join(', ')} |

| Máy so | |
|---|---|
${s.machine.map((r) => `| ${r.say} | ${r.ok ? 'đạt' : 'HỎNG'} |`).join('\n') || '| chưa so | |'}

| Người thử trả lời | |
|---|---|
${STEPS.map(([k, say]) => `| ${say} | ${MARK[s.answers?.[k]] ?? 'chưa hỏi'} |`).join('\n')}
${s.stops.length ? `\n## Câu báo nguyên văn\n\n${s.stops.map((x) => `- ${x.what}: ${x.said}`).join('\n')}\n` : ''}
CLIENT_VERIFIED chỉ đúng cho trợ lý, bản Studio và máy này. Tên client trong nhật ký là do client tự khai.
`;

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await main().catch((error) => { console.error(`\nDỪNG: ${error.message}`); process.exitCode = 2; process.stdin.destroy(); });
