// SPDX-License-Identifier: MIT
// Bộ cài cá nhân. personal.ps1 tìm hoặc tải Node đã khóa mã băm rồi gọi tệp này:
//
//   node main.mjs --action Doctor|Setup|Verify|Start|Connect|Disconnect|Rollback --client codex|claude|desktop [--app-root THƯ_MỤC] [--scope user|THƯ_MỤC]
//
// Bộ cài bằng gói (apps/connect/installer) gọi cùng tệp này, thêm:
//   --action Install --bundle THƯ_MỤC_GÓI [--doi-ban] [--khoa MÃ]   cài bản đã dựng sẵn, không cần Git hay Rust, chưa nối client nào
//   --action Uninstall                                  gỡ ứng dụng, giữ kho và bản sao lưu
//   --tep [--dong-y]                                    Codex không có dòng lệnh: xem trước, đồng ý rồi mới ghi config.toml
//
// Mã thoát: 0 đạt, 1 hỏng, 3 thiếu điều kiện (BLOCKED). Hướng dẫn: PERSONAL-SETUP.md.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { atWork } from '../at-work.mjs';
import { bare, NAMES, ownerPrompt } from '../clients.mjs';
import { Notes, configOf, installed, lastError, reportText, traceCheck } from '../diagnose.mjs';
import { storeHash, workspace } from '../layout.mjs';
import { cadOf, check, inspect, LAUNCHER, needWritable, open, runsFrom, running, quit, smoke } from './app.mjs';
import { clientOf as makeClient, conflicts } from './client.mjs';
import { CodexFile } from './codex-file.mjs';
import { swapStore, undo } from './kho.mjs';
import { Place, Stop, copyTree, programs, sameTree, windows } from './place.mjs';
import { readBundle } from './release.mjs';
import { defender } from './scan.mjs';
import { REPO, build, hasGit, pair } from './source.mjs';

const ACTIONS = ['Doctor', 'Setup', 'Verify', 'Start', 'Connect', 'Disconnect', 'Rollback', 'Install', 'Uninstall'];
const CLIENTS = ['codex', 'claude', 'desktop'];
const LABEL = { codex: 'Codex CLI', claude: 'Claude Code', desktop: 'Claude Desktop' };
const pick = (list, value) => list.find((a) => a.toLowerCase() === String(value).toLowerCase());

let log;
/** Lời đồng ý và cách ghi của lần chạy này. Chỉ bộ cài bằng gói đặt chúng; personal.ps1 thì không. */
const consent = { file: false, yes: false, key: undefined };
let at = null; // tầng đang làm dở; dừng ở đâu thì chính tầng đó mang kết quả
const say = (text = '') => { console.log(text); if (log) appendFileSync(log, `${text}\n`); };
const seconds = (ms) => `${(ms / 1000).toFixed(1)} giây`;
const times = {};
async function stage(name, work) {
  say(`… ${name}`);
  const from = performance.now();
  const out = await work();
  times[name] = Math.round(performance.now() - from);
  say(`  xong sau ${seconds(times[name])}`);
  return out;
}
/** Từng tầng một, không gộp. Tầng không chạy trong lệnh này thì không nói đạt. */
const layers = {
  PERSONAL_BUILD: 'không kiểm trong lệnh này', MCP_SMOKE: 'không kiểm trong lệnh này', CLIENT_CONFIG: 'không kiểm trong lệnh này',
  OWNER_CONNECTED: 'CHƯA THỬ. Chỉ đạt khi chính phiên Claude Code, Claude Desktop hoặc Codex của chủ máy gọi được công cụ',
  TRIAL: 'BLOCKED, không cần cho máy cá nhân', PUBLIC: 'BLOCKED, không cần cho máy cá nhân',
};
const showSteps = (steps) => { for (const s of steps) say(`  ${s.ok ? 'PASS' : 'FAIL'}  ${s.name}: ${s.say}`); };

const place = new Place();
/** Gói cài không phải bản clone, nên không có thư mục mã nguồn để mở client trong đó. */
const hasRepo = existsSync(join(REPO, '.git'));
const outside = () => (existsSync(place.home) ? place.home : tmpdir()); // ngoài mọi dự án
/** Client ở đúng phạm vi chủ máy đã chọn. Không chọn gì thì là mọi thư mục của tài khoản này. */
const clientOf = (name, folder = place.state.scopes?.[name] ?? null) => {
  if (name === 'codex' && (consent.file || place.state.codexFile)) return new CodexFile();
  if (folder && !existsSync(folder)) throw new Stop(`${LABEL[name]} đang được đặt chỉ cho thư mục ${folder}, nhưng thư mục đó không còn. Chọn lại bằng Connect -Scope user, hoặc -Scope kèm một thư mục khác.`);
  return makeClient({ name, cwd: outside(), folder });
};
const notesOf = (data) => new Notes(workspace({ HARDWARE_STUDIO_DATA: data }));
/** Những gì đã biết là của ứng dụng: thư mục versions, các bản đã ghi nhận, và mục bộ cài đã thêm. */
const owned = (state, name) => ({ roots: [place.versions, ...[state.current, state.previous].filter(Boolean).map((v) => v.root)], entries: state.clients[name] });
const serversOf = async (root, data) => (await check(root, ['lenh'], data)).servers;

/** Đổi phạm vi khi, và chỉ khi, chủ máy ghi -Scope. Thêm ở phạm vi mới xong mới gỡ ở phạm vi cũ. */
function scopeOf(name, asked) {
  if (asked === undefined) return place.state.scopes?.[name] ?? null;
  if (name !== 'claude') throw new Stop(`${LABEL[name]} chỉ có một phạm vi: mọi nơi của tài khoản này. -Scope chỉ dùng được với claude.`);
  if (asked.toLowerCase() === 'user') return null;
  const folder = resolve(asked);
  if (!existsSync(folder)) throw new Stop(`Không có thư mục ${folder}. -Scope nhận chữ user hoặc một thư mục có sẵn.`);
  return folder;
}

function describe(v, title = 'Bản đang dùng') {
  say(`${title}: ${v.id}`);
  say(`  Trình khởi động: ${join(v.root, LAUNCHER)}`);
  say(`  labwired-core ${v.lab}`);
  say(`  cad3d         ${v.cad}`);
  say(`  Loại: ${place.state.receipts[v.sums]?.kind ?? 'PERSONAL_BUILD'}, ${v.signed ? 'đã ký' : 'UNSIGNED'}`);
}

// ------------------------------------------------------------------ cấu hình client

async function needClient(name, folder) {
  const client = clientOf(name, folder);
  if (name === 'desktop') {
    if (!client.program) throw new Stop(client.missing);
    for (const f of client.files) say(`${LABEL[name]}, cấu hình: ${f}`);
    return client;
  }
  if (client.byFile) {
    if (!client.program) throw new Stop(client.missing);
    say(`Codex, cấu hình: ${client.file}`);
    return client;
  }
  const version = await client.version();
  if (!version) throw new Stop(client.program ? `${client.program} có đó nhưng không trả phiên bản.` : `Không thấy lệnh ${name} trong PATH. Cần chính ${LABEL[name]} dạng dòng lệnh; các client khác không cần.`);
  say(`${LABEL[name]} ${version}${version === client.tried ? '' : `, bộ cài đã thử với ${client.tried}`}: ${client.program}`);
  if (client.folder) say(`  Phạm vi chủ máy đã chọn: chỉ khi mở ${LABEL[name]} trong ${client.folder}`);
  return client;
}

/** Claude Desktop không có lệnh để hỏi nó đọc được gì, nên với nó chỉ nói được về tệp. */
const rightConfig = (name) => (name === 'desktop' || clientOf(name).byFile ? `Tệp cấu hình của ${LABEL[name]} có đúng hai mục ${NAMES.cad}, ${NAMES.lab}. Chưa chứng minh nó đã nạp` : `${LABEL[name]} đọc đúng hai mục ${NAMES.cad}, ${NAMES.lab}`);

/** Đặt hai mục trỏ đúng `root`. Đúng rồi thì không ghi. Trả true nếu có ghi. */
async function connect(name, root, data, client) {
  at = 'CLIENT_CONFIG';
  const chosen = client ? name : place.state.chosen;
  client ??= await needClient(name);
  const state = place.state;
  const servers = await serversOf(root, data);
  const seen = await client.look(servers, owned(state, name));
  const bad = conflicts(name, seen);
  if (bad.length) throw new Stop(`Không ghi đè cấu hình có sẵn:\n- ${bad.join('\n- ')}\nChủ máy xem mục đó ${name === 'desktop' ? 'trong Claude Desktop, Settings, Developer' : `bằng: ${name} mcp get ${NAMES.cad}`}. Nếu không cần nữa thì tự gỡ, rồi chạy lại.`);
  const todo = ['cad', 'lab'].filter((k) => seen[k].status !== 'same');
  if (client.byFile) client.allowed();
  if (todo.length && client.byFile && !consent.yes && !state.codexFile) {
    say(client.preview(servers));
    throw new Stop('Mới xem trước, chưa ghi gì. Chủ máy đồng ý thì chạy lại lệnh này kèm --dong-y.');
  }
  if (todo.length) {
    const before = await client.others();
    const folder = place.backup();
    const kept = client.backup(folder);
    if (kept) say(`  Đã sao lưu cấu hình ${LABEL[name]}: ${kept}`);
    for (const k of todo) {
      if (seen[k].status === 'ours') await client.remove(k);
      try { await client.add(k, servers[k]); } catch (error) {
        const was = state.clients[name]?.[k];
        if (seen[k].status === 'ours' && was) await client.add(k, was).catch(() => {});
        throw error;
      }
    }
    const now = await client.look(servers, owned(state, name));
    if (Object.values(now).some((s) => s.status !== 'same')) throw new Stop(`${LABEL[name]} đọc lại cấu hình khác với điều vừa ghi.${kept ? ` Bản cũ ở ${kept}.` : ''}`, 'FAIL');
    if (before && await client.others() !== before) throw new Stop(`Các mục MCP khác của ${LABEL[name]} đã đổi trong lúc ghi.${kept ? ` So với bản cũ ở ${kept}.` : ''}`, 'FAIL');
  }
  if (Object.values(servers).some(bare)) say(`  CHÚ Ý: bản này có từ trước lớp che đường dẫn. Câu trả lời nó gửi cho ${LABEL[name]} còn mang đường dẫn thư mục của máy này.`);
  const old = place.state.scopes?.[name] ?? null;
  if (name === 'claude' && old !== client.folder && (!old || existsSync(old))) {
    const wide = clientOf(name, old);
    const there = await wide.look(servers, owned(state, name));
    for (const k of ['cad', 'lab']) if (['same', 'ours'].includes(there[k].status)) await wide.remove(k);
    say(`  Đã gỡ hai mục khỏi phạm vi cũ: ${old ?? 'mọi thư mục'}`);
  }
  place.save({ clients: { ...place.state.clients, [name]: servers }, scopes: { ...place.state.scopes, [name]: client.folder ?? undefined }, chosen, ...(name === 'codex' && { codexFile: client.byFile ? true : undefined }) });
  layers.CLIENT_CONFIG = `PASS. ${rightConfig(name)}${todo.length ? '' : ', không cần ghi lại'}`;
  at = null;
  return todo.length > 0;
}

function next(name) {
  say('');
  say('BƯỚC CUỐI, cần một phiên mới để nạp MCP:');
  if (name === 'desktop') {
    say('  Thoát hẳn Claude Desktop: bấm chuột phải vào biểu tượng của nó cạnh đồng hồ, chọn Quit. Đóng cửa sổ thì nó vẫn chạy ngầm và không nạp cấu hình mới.');
    say('  Mở lại, tạo cuộc trò chuyện mới. Nếu không thấy hai máy chủ, chạy Verify: nó nói mục còn hay đã mất.');
  } else if (clientOf(name).byFile) say('  Thoát hẳn Codex rồi mở lại, tạo phiên mới ở môi trường Local trên chính máy này.');
  else say(`  Mở lại ${LABEL[name]} tại: ${place.state.scopes?.[name] ?? (hasRepo ? REPO : 'một thư mục bất kỳ')}`);
  say(`  Rồi dán: ${ownerPrompt(storeId)}`);
  if (!storeId) say('  Rồi so mã trợ lý đọc ra với mã kho ở trang Kết nối trong Studio.');
}

// ------------------------------------------------------------------ đổi bản đang dùng

/**
 * Thử trong kho tạm, rồi mới chuyển. Hỏng sau khi chuyển thì trả mọi thứ về bản trước.
 * `snapshot` là kho đã sao lưu lúc rời bản `v`. Quay lại bản cũ thì dùng đúng kho đó: phần mềm
 * cũ không bao giờ mở kho mà bản mới đã ghi vào.
 */
async function switchTo(v, data, snapshot) {
  const before = place.state;
  const was = before.current;
  if (!snapshot && was && v.contract < was.contract) throw new Stop(`Bản ${v.id} hiểu hợp đồng dữ liệu ${v.contract}, kho đang ở ${was.contract}. Không mở kho mới bằng bản cũ.`);
  let store = null;
  if (was?.root !== v.root) {
    at = 'MCP_SMOKE';
    const tried = await stage('Thử trong kho tạm', () => smoke(v.root));
    showSteps(tried.steps);
    if (!tried.ok) throw new Stop(`Phép thử không đạt nên chưa chuyển sang bản này. Nhật ký: ${tried.folder}`, 'FAIL');
    layers.MCP_SMOKE = 'PASS, trong kho tạm';
    at = null;
    const now = await running(data);
    if (now && !runsFrom(now, v.root)) await stage('Tắt bản cũ đang mở', () => quit(now, data));
    if (existsSync(join(data, 'workspaces'))) {
      const to = join(place.backup(), 'workspaces');
      if (snapshot) {
        store = await stage(`Đưa kho sao lưu của ${v.id} vào dùng`, () => swapStore(data, snapshot));
        say(`  Kho của bản vừa rời được giữ nguyên ở ${store}. Việc làm sau lần nâng cấp nằm ở đó; chạy Rollback lần nữa là quay về nó.`);
      } else {
        const files = await stage('Sao lưu kho thiết kế', () => copyTree(join(data, 'workspaces'), to));
        say(`  ${files} tệp ở ${to}`);
        store = to;
      }
    }
    place.save({ current: v, previous: was ? { ...was, store } : before.previous, data });
  }
  // Từng việc một: hỏng ở một client không được bỏ dở các client còn lại, và không được che lỗi ban đầu.
  return async (added) => {
    if (!was || was.root === v.root) return [];
    say(`Trả về bản trước: ${was.id}`);
    const left = [];
    const now = await running(data);
    if (now) await quit(now, data);
    // Bản vừa thử đã ghi vào kho thì bản trước không mở kho đó, mà mở bản sao lưu lúc chuyển.
    if (store && (snapshot || !sameTree(join(store, 'v1', 'cad'), join(data, 'workspaces', 'v1', 'cad')))) {
      try { say(`  Kho đã trả về như trước. Kho của lần thử được giữ ở ${swapStore(data, store)}`); } catch (error) {
        // Kho chưa về thì bản cũ không được mở nó: ở lại bản mới, cả ứng dụng lẫn các client đã trỏ sang.
        return [`${error.message}\nĐang dùng: ${v.id}. Kho lúc trước khi chạy còn đủ ở ${store}.`];
      }
    }
    place.save({ current: was, previous: before.previous });
    // Client vừa được nối trong chính lần hỏng này thì trước đó chưa nối: ngắt nó, không để nó trỏ vào bản bị bỏ.
    if (added && !before.clients[added.name]) try { await disconnect(added.name, added.client); } catch (error) { left.push(`${LABEL[added.name]} có thể còn trỏ vào ${v.id}: ${error.message}`); }
    for (const name of Object.keys(before.clients)) try { await connect(name, was.root, data); } catch (error) { left.push(`${LABEL[name]} chưa trỏ lại ${was.id}: ${error.message}`); }
    try { await open(was.root, data); } catch (error) { left.push(`Chưa mở lại được ứng dụng: ${error.message}`); }
    return left;
  };
}

async function openApp(v, data) {
  at = 'MCP_SMOKE';
  const app = await stage('Mở ứng dụng', () => open(v.root, data));
  say(`  ${app.already ? 'Đang mở sẵn, không mở thêm' : `Mở xong sau ${seconds(app.ms)}`}: ${app.url}/`);
  at = null;
  return app;
}

let storeId = null; // có sau khi so kho; trước đó câu nhắc bảo trợ lý đọc mã ra
async function verify(v, data, app) {
  const notes = notesOf(data);
  const dir = mkdtempSync(join(tmpdir(), 'hardware-studio-kiem-'));
  const said = await stage('So kho thật với giao diện, chỉ đọc', () => check(v.root, ['kho', String(app.port), dir], data));
  showSteps(said.steps);
  storeId = said.store ?? null;
  notes.put({ test: { ok: said.ok, at: new Date().toISOString(), build: v.sums } });
  if (!said.ok) lastError(notes, 'setup', 'test');
  layers.MCP_SMOKE = said.ok ? 'PASS. SDK gọi được bốn công cụ, cùng kho với giao diện, kho không đổi' : 'FAIL';
  if (!said.ok) throw new Stop(`Phép kiểm không đạt. Nhật ký: ${dir}`, 'FAIL');
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/** Bản đang dùng, còn nguyên từng byte. */
async function current(asked) {
  const state = place.state;
  at = 'PERSONAL_BUILD';
  if (!state.current) throw new Stop('Chưa cài bản nào. Chạy Setup trước.');
  if (asked && resolve(asked) !== resolve(state.current.root)) throw new Stop(`Bản đang dùng là ${state.current.root}. Muốn dùng ${asked} thì chạy Setup -AppRoot với thư mục đó.`);
  const v = { ...(await inspect(state.current.root, state.receipts)), at: state.current.at };
  layers.PERSONAL_BUILD = `PASS. ${v.id}, UNSIGNED`;
  at = null;
  return v;
}

// ------------------------------------------------------------------ dựng từ mã nguồn

/** Bản của đúng cặp commit: đã có và còn nguyên thì dùng lại, không thì dựng. */
async function fromSource() {
  if (!hasGit()) throw new Stop('Thiếu Git. Cài Git for Windows từ git-scm.com cho riêng tài khoản này, rồi chạy lại.');
  const { lab, cad, origin, known, dirty } = pair();
  if (!known) throw new Stop(`Repo này có origin là ${origin ?? 'không rõ'}, không phải github.com/vansyson1308/labwired-core.`);
  say(`Cặp commit: labwired-core ${lab}, cad3d ${cad}`);
  if (dirty) say(`  ${dirty} tệp sửa chưa commit ở ${REPO} được giữ nguyên và không vào bản dựng.`);
  const base = `0.1.0-${lab.slice(0, 8)}-${cad.slice(0, 8)}`;
  let id = base;
  for (let turn = 2; existsSync(join(place.versions, id)); turn += 1) {
    try { return { ...(await inspect(join(place.versions, id), place.state.receipts)), reused: true }; } catch (error) {
      say(`  ${id} không dùng lại được: ${error.message}`);
      id = `${base}-${turn}`; // bản hỏng để yên: client có thể còn đang chạy tệp của nó
    }
  }
  const home = place.buildHome();
  say(`Chỗ dựng: ${home}`);
  const made = await build({ home, lab, cad, stage, log });
  say(`  Tự dựng trên máy này: cad3d-mcp, plate-studio. Tái sử dụng: engine Mạch Lab (dịch từ ${made.engine.commit}, đã so mã băm), firmware ELF trong repo, Node chính thức, gói npm theo lockfile.`);
  const scan = await stage('Quét bằng Microsoft Defender', () => defender(made.root));
  if (scan) say(`  ${scan.say}`);
  const root = await stage('Đặt vào thư mục phiên bản', async () => {
    place.folder('versions');
    const to = join(place.versions, id);
    const half = `${to}.dang-chep`;
    rmSync(half, { recursive: true, force: true, maxRetries: 5 });
    copyTree(made.root, half);
    renameSync(half, to);
    return to;
  });
  const sums = createHash('sha256').update(readFileSync(join(made.root, 'SHA256SUMS'))).digest('hex');
  place.save({ receipts: { ...place.state.receipts, [sums]: { id, lab, cad, at: new Date().toISOString() } } });
  const v = await inspect(root, place.state.receipts);
  made.clean();
  return { ...v, unscanned: scan?.scanned === false };
}

// ------------------------------------------------------------------ các lệnh

async function setup(name, asked, scope) {
  const free = place.lock();
  try {
    const data = place.data();
    needWritable(data);
    const client = await needClient(name, scopeOf(name, scope));
    at = 'PERSONAL_BUILD';
    const v = asked ? await stage('Kiểm thư mục ứng dụng được đưa', () => inspect(resolve(asked), place.state.receipts)) : await fromSource();
    v.at = new Date().toISOString();
    layers.PERSONAL_BUILD = `PASS. ${v.id}, ${v.reused || asked ? 'dùng lại bản đã dựng trên máy này' : 'vừa dựng trên máy này'}, UNSIGNED${v.unscanned ? ', CHƯA QUÉT bằng Defender' : ''}`;
    at = null;
    delete v.reused;
    delete v.unscanned;
    const back = await switchTo(v, data);
    try {
      const wrote = await connect(name, v.root, data, client);
      for (const other of Object.keys(place.state.clients)) if (other !== name && clientOf(other).program) await connect(other, v.root, data);
      const app = await openApp(v, data);
      await verify(v, data, app);
      describe(v);
      say(`  Dữ liệu: ${data}`);
      next(name);
      if (!wrote) say('  Cấu hình không đổi: phiên đang có sẵn hai MCP này thì dùng tiếp được.');
    } catch (error) { await undo(() => back({ name, client }), error); }
  } finally { free(); }
}

/**
 * Cài bản đã dựng sẵn trong một gói. Cùng giao dịch với Setup: thử trong kho tạm, sao lưu, chuyển, hỏng thì
 * trả lại. Không nối client nào ở đây; client đã nối từ trước thì được trỏ sang bản mới. Đang có đúng cặp
 * commit này, dù tự dựng hay cài bằng gói, thì dùng luôn.
 */
async function install(folder, replace) {
  const free = place.lock();
  try {
    const data = place.data();
    needWritable(data);
    at = 'PERSONAL_BUILD';
    const gift = readBundle(resolve(folder), consent.key);
    say(`Gói: ${gift.id}, kênh ${gift.channel}. ${gift.trust}`);
    say(`  labwired-core ${gift.lab}\n  cad3d         ${gift.cad}`);
    const { current: now, receipts } = place.state;
    if (now && now.lab === gift.lab && now.cad === gift.cad) {
      const same = await inspect(now.root, receipts).catch((error) => { say(`  Bản đang có không dùng lại được: ${error.message}`); });
      if (same) {
        layers.PERSONAL_BUILD = `PASS. ${same.id}, đã có sẵn đúng cặp commit này, không cài lại`;
        at = null;
        await verify(now, data, await openApp(now, data));
        return;
      }
    } else if (now && !replace) throw new Stop(`Máy đang dùng bản khác: labwired-core ${now.lab}, cad3d ${now.cad}. Chưa đổi gì. Chỉ muốn nối thêm client thì dùng Connect. Muốn đổi sang bản trong gói này thì chạy lại kèm --doi-ban; kho được sao lưu, Rollback quay lại được${Object.keys(place.state.clients).length ? `, và hai mục của ứng dụng trong ${Object.keys(place.state.clients).map((c) => LABEL[c]).join(', ')} được đổi theo bản mới sau khi sao lưu cấu hình` : ''}.`);
    let id = gift.id;
    for (let turn = 2; existsSync(join(place.versions, id)); turn += 1) {
      if (await inspect(join(place.versions, id), receipts).catch(() => null)) break;
      id = `${gift.id}-${turn}`;
    }
    const root = join(place.versions, id);
    if (!existsSync(root)) {
      const scan = await stage('Quét bằng Microsoft Defender', () => defender(gift.root));
      if (scan) say(`  ${scan.say}`);
      await stage('Chép vào thư mục phiên bản', async () => {
        place.folder('versions');
        const half = `${root}.dang-chep`;
        rmSync(half, { recursive: true, force: true, maxRetries: 5 });
        copyTree(gift.root, half);
        renameSync(half, root);
      });
      place.save({ receipts: { ...place.state.receipts, [gift.sums]: { id, lab: gift.lab, cad: gift.cad, at: new Date().toISOString(), kind: gift.kind, channel: gift.channel } } });
    }
    const v = { ...await stage('So từng tệp với danh mục', () => inspect(root, place.state.receipts)), at: new Date().toISOString() };
    layers.PERSONAL_BUILD = `PASS. ${v.id}, từ gói, ${gift.trust}`;
    at = null;
    const back = await switchTo(v, data);
    try {
      for (const other of Object.keys(place.state.clients)) if (clientOf(other).program) await connect(other, v.root, data);
      await verify(v, data, await openApp(v, data));
      describe(v);
      say(`  Dữ liệu: ${data}`);
    } catch (error) { await undo(back, error); }
  } finally { free(); }
}

/** Gỡ những bản do gói cài đặt vào. Bản tự dựng, mục của người khác, kho và bản sao lưu đều để lại. */
async function uninstall() {
  const free = place.lock();
  try {
    const { current: now, receipts, clients } = place.state;
    const data = place.data();
    const gifts = Object.entries(receipts).filter(([, r]) => r.kind);
    if (!gifts.length) throw new Stop('Máy này không có bản nào do gói cài đặt vào, nên không có gì để gỡ. Bản tự dựng từ mã nguồn thì dùng Disconnect.');
    if (now && !receipts[now.sums]?.kind) throw new Stop(`Bản đang dùng (${now.id}) là bản tự dựng từ mã nguồn, không phải do gói cài. Không gỡ gì.`);
    // Ngắt client trước. Một client hỏng thì dừng khi ứng dụng còn đủ, không để mục trỏ vào chỗ trống.
    for (const name of Object.keys(clients)) {
      if (clientOf(name).program) await disconnect(name);
      else { say(`  ${LABEL[name]} không còn trên máy, nên không có gì để ngắt.`); place.save({ clients: Object.fromEntries(Object.entries(place.state.clients).filter(([k]) => k !== name)) }); }
    }
    const app = await running(data);
    if (app) await stage('Tắt ứng dụng', () => quit(app, data));
    const cad = join(data, 'workspaces', 'v1', 'cad');
    const before = existsSync(cad) ? storeHash(cad) : null;
    const busy = await atWork({ own: [], ports: [] });
    if (busy) throw new Stop(`Các client đã được ngắt nhưng chưa gỡ ứng dụng: ${busy}. Đóng hẳn Claude, Codex rồi chạy lại. Ứng dụng và kho còn nguyên.`);
    await stage('Gỡ các bản đã cài', () => { for (const [, { id }] of gifts) rmSync(join(place.versions, id), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
    const { previous } = place.state;
    place.save({ current: null, previous: receipts[previous?.sums]?.kind ? null : previous, receipts: Object.fromEntries(Object.entries(receipts).filter(([, r]) => !r.kind)) });
    if (before && storeHash(cad).sha256 !== before.sha256) throw new Stop('Kho đổi trong lúc gỡ. Xem bản sao lưu trong sao-luu.', 'FAIL');
    say(before ? `  Kho còn nguyên ${before.count} tệp ở ${join(data, 'workspaces')}. Bộ cài không xóa bản vẽ; muốn xóa thì chủ máy tự xóa thư mục đó.` : '  Chưa có kho thiết kế nào.');
    layers.PERSONAL_BUILD = 'Đã gỡ';
  } finally { free(); }
}

async function rollback() {
  const free = place.lock();
  try {
    const state = place.state;
    if (!state.previous) throw new Stop('Không có bản trước để quay lại.');
    const data = place.data();
    needWritable(data);
    at = 'PERSONAL_BUILD';
    const { store } = state.previous;
    if (!store || !existsSync(store)) throw new Stop(`Không có bản sao kho lúc rời ${state.previous.id}. Quay lại lúc này là để phần mềm cũ mở kho mà bản mới đã ghi, nên dừng. Kho và bản đang dùng còn nguyên.`);
    if (await atWork({ own: [], ports: [] }) && !(await running(data))) throw new Stop('Còn một chương trình đang mở kho qua cad3d-mcp. Đóng hẳn Claude, Codex rồi chạy lại. Chưa đổi gì.');
    const v = { ...(await inspect(state.previous.root, state.receipts)), at: state.previous.at };
    layers.PERSONAL_BUILD = `PASS. ${v.id}, UNSIGNED`;
    at = null;
    const back = await switchTo(v, data, store);
    try {
      for (const name of Object.keys(place.state.clients)) await connect(name, v.root, data);
      await verify(v, data, await openApp(v, data));
      describe(v);
      for (const name of Object.keys(place.state.clients)) next(name);
    } catch (error) { await undo(back, error); }
  } finally { free(); }
}

async function disconnect(name, client) {
  const state = place.state;
  client ??= await needClient(name);
  const servers = state.clients[name] ?? (state.current ? await serversOf(state.current.root, place.data()) : null);
  const seen = await client.look(servers ?? { cad: { command: '', args: [] }, lab: { command: '', args: [] } }, owned(state, name));
  const mine = ['cad', 'lab'].filter((k) => ['same', 'ours'].includes(seen[k].status));
  if (mine.length) { const kept = client.backup(place.backup()); if (kept) say(`  Đã sao lưu cấu hình: ${kept}`); }
  const before = await client.others();
  for (const k of mine) await client.remove(k);
  if (mine.length && before && await client.others() !== before) throw new Stop(`Các mục MCP khác của ${LABEL[name]} đã đổi trong lúc gỡ.`, 'FAIL');
  const { [name]: gone, ...rest } = state.clients;
  if (gone) place.save({ clients: rest, ...(name === 'codex' && { codexFile: undefined }) });
  for (const [k, s] of Object.entries(seen)) say(`  ${NAMES[k]}: ${mine.includes(k) ? 'đã gỡ' : s.status === 'none' ? 'không có sẵn' : 'để yên, không phải của bộ cài'}`);
  layers.CLIENT_CONFIG = `Đã ngắt ${LABEL[name]}. Ứng dụng đang mở thì vẫn mở; dự án còn nguyên`;
}

/** Chỉ đọc: không tải, không ghi, không mở ứng dụng. */
async function doctor(name, asked) {
  const state = place.state;
  const data = place.data();
  let level = 'PASS';
  const row = (mark, text) => { say(`  ${mark.padEnd(7)} ${text}`); if (mark === 'THIẾU') level = 'BLOCKED'; };
  say('Doctor chỉ đọc, không đổi gì.\n');
  say('Máy');
  row(windows && process.arch === 'x64' ? 'OK' : 'CHÚ Ý', `${process.platform} ${process.arch}${windows ? '' : ', bộ cài này dành cho Windows x64'}`);
  if (windows) {
    let app = '';
    try { app = execFileSync(join(process.env.SystemRoot, 'System32/reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* máy không có mục này */ }
    if (/0x1\b/.test(app)) row('CHÚ Ý', 'Smart App Control đang bật. Nó có thể chặn tệp chưa ký, kể cả tệp vừa dựng. Nếu bị chặn thì dừng và báo, không tắt nó.');
  }
  say('Client');
  const client = clientOf(name);
  let found;
  if (name === 'desktop' || client.byFile) {
    found = Boolean(client.program);
    for (const f of client.files) row('OK', `${LABEL[name]}, cấu hình: ${f}`);
    if (!found) row('THIẾU', client.missing);
  } else {
    const version = await client.version();
    found = Boolean(version);
    if (version) row(version === client.tried ? 'OK' : 'CHÚ Ý', `${LABEL[name]} ${version}${version === client.tried ? '' : `; đã thử với ${client.tried}`}: ${client.program}`);
    else row('THIẾU', `Không chạy được lệnh ${name}. Các client khác không cần.`);
  }
  say(asked ? 'Ứng dụng được đưa' : 'Ứng dụng đã cài');
  let v = null;
  const root = asked ? resolve(asked) : state.current?.root;
  if (!root) row('CHƯA CÓ', 'Chưa cài bản nào.');
  else {
    try { v = await inspect(root, state.receipts); row('OK', `${v.id}, còn nguyên mọi tệp, UNSIGNED: ${root}`); row('OK', `labwired-core ${v.lab}, cad3d ${v.cad}`); } catch (error) { row(asked ? 'THIẾU' : 'CHÚ Ý', error.message); }
  }
  if (state.previous) row('OK', `Bản trước, dùng được cho Rollback: ${state.previous.id}`);
  if (!asked) {
    say('Dựng từ mã nguồn');
    const has = hasGit();
    row(has ? 'OK' : 'THIẾU', has ?? 'Git. Cài Git for Windows cho riêng tài khoản này.');
    if (has) {
      try {
        const p = pair();
        row(p.known ? 'OK' : 'THIẾU', `Repo: ${p.origin ?? 'không có origin'}`);
        row('OK', `labwired-core ${p.lab}`);
        row('OK', `cad3d ${p.cad}, lấy từ package/cad-sha.txt của commit này`);
        row(p.dirty ? 'CHÚ Ý' : 'OK', p.dirty ? `${p.dirty} tệp chưa commit: giữ nguyên, không vào bản dựng` : 'Không có sửa đổi chưa commit');
        if (v && (v.lab !== p.lab || v.cad !== p.cad)) row('CHÚ Ý', 'Bản đã cài thuộc cặp commit khác; Setup sẽ dựng bản mới và giữ bản cũ.');
      } catch (error) { row('THIẾU', error.message); }
    }
    say('  Setup tự tải, chỉ vào thư mục riêng, có so mã SHA-256: Node, rustup và Rust. Tái sử dụng từ repo: engine và firmware. Không cần Visual Studio, WSL, npm hay Rust có sẵn.');
  }
  say('Dữ liệu và cổng');
  row('OK', `${data}${existsSync(join(data, 'workspaces')) ? ', đã có kho thiết kế, sẽ được giữ' : ', chưa có gì'}`);
  const app = await running(data);
  row('OK', app ? `Ứng dụng đang mở tại ${app.url}, từ ${cadOf(app)}` : 'Ứng dụng chưa mở. Cổng do Windows cấp mỗi lần mở, chỉ ở 127.0.0.1, nên không giành cổng với chương trình khác');
  if (found) {
    say(`Cấu hình MCP của ${LABEL[name]}, sẽ làm khi Setup hoặc Connect`);
    const servers = v ? await serversOf(v.root, data) : { cad: { command: '', args: [] }, lab: { command: '', args: [] } };
    const seen = await client.look(servers, owned(state, name));
    for (const [k, s] of Object.entries(seen)) {
      const will = { none: 'chưa có, sẽ thêm', same: 'đã đúng, không ghi lại', ours: s.bare ? 'của bản cũ, câu trả lời còn mang đường dẫn máy này; sẽ thay khi bạn đồng ý Setup hoặc Connect' : 'của ứng dụng nhưng trỏ bản khác, sẽ thay' }[s.status];
      if (will) row('OK', `${NAMES[k]}: ${will}`); else for (const c of conflicts(name, { [k]: s })) row('THIẾU', `${c}. Sẽ không ghi đè`);
    }
  }
  await report(name, data, { root, v, app });
  return level;
}

/** Cùng báo cáo với màn "Bản đang chạy". Chỉ đọc: đọc biên nhận, sổ cạnh kho và ứng dụng đang mở. */
async function report(name, data, { root, v, app = null }) {
  const notes = notesOf(data);
  const kept = notes.all;
  const install = installed(root ?? null, place.home);
  const live = app && root && runsFrom(app, root);
  const who = await atWork({ own: [], ports: [] });
  const dir = v ? mkdtempSync(join(tmpdir(), 'hardware-studio-trace-')) : null;
  const trace = v ? await traceCheck(programs(v.root).studio, dir) : 'unknown';
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  const write = app?.state.connect.writes ? Object.entries(app.state.connect.writes).map(([client, w]) => ({ client, at: w.at })).sort((a, b) => (a.at < b.at ? 1 : -1))[0] : null;
  let config = null;
  try {
    const client = clientOf(name);
    const there = v ? await client.look(await serversOf(v.root, data), owned(place.state, name)) : null;
    if (there) config = configOf({ installed: Boolean(client.program), at: new Date().toISOString(), servers: there });
  } catch { /* đã nói ở trên */ }
  say('\nBáo cáo để gửi, không có đường dẫn, tên người dùng hay tên dự án:\n');
  say(reportText({
    ...install, at: new Date().toISOString(), way: name, app: !app ? 'closed' : live ? 'open' : 'other', parts: app ? { lab: app.state.parts.lab.status, store: app.state.parts.store.status } : null,
    intact: root ? (v ? 'yes' : 'no') : null, config, test: kept.test, write, loaded: app ? undefined : who === null ? 'no' : who.startsWith('không kiểm được') ? undefined : 'yes', trace, store: kept.store, error: kept.error,
  }).trimEnd().replace(/^/gm, '  '));
}

/** Dọn nhật ký cũ, giữ 20 tệp gần nhất. Chỉ đụng tệp do chính nó đặt tên. */
function keepLogs(folder) {
  for (const f of readdirSync(folder).filter((n) => /^\d{17}-[A-Za-z]+\.txt$/.test(n)).sort().slice(0, -20)) rmSync(join(folder, f), { force: true });
}

async function main() {
  const text = { type: 'string' };
  const { values } = parseArgs({ options: { action: text, client: text, 'app-root': text, scope: text, bundle: text, 'doi-ban': { type: 'boolean' }, tep: { type: 'boolean' }, 'dong-y': { type: 'boolean' }, khoa: text } });
  Object.assign(consent, { file: values.tep === true, yes: values['dong-y'] === true, key: values.khoa });
  const action = pick(ACTIONS, values.action);
  const client = values.client === undefined ? undefined : pick(CLIENTS, values.client);
  if (!action) throw new Stop(`-Action phải là một trong ${ACTIONS.join(', ')}.`);
  if (values.client !== undefined && !client) throw new Stop('-Client phải là codex, claude hoặc desktop.');
  if (!client && !['Start', 'Rollback', 'Install', 'Uninstall'].includes(action)) throw new Stop('Cần -Client claude, desktop hoặc codex: đúng client đang dùng.');
  if (client === 'codex' && clientOf(client).byFile) LABEL.codex = 'Codex';
  const root = values['app-root'];
  const { scope } = values;
  if (scope !== undefined && !['Setup', 'Connect'].includes(action)) throw new Stop('-Scope chỉ dùng với Setup hoặc Connect.');
  if (action === 'Doctor') return doctor(client, root);
  if (action === 'Install' && !values.bundle) throw new Stop('Install cần --bundle.');
  const folder = place.folder('nhat-ky-cai');
  keepLogs(folder);
  log = join(folder, `${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}-${action}.txt`);
  say(`${action}${client ? `, ${LABEL[client]}` : ''}. Nhật ký: ${log}`);
  const from = performance.now();
  if (action === 'Setup') await setup(client, root, scope);
  else if (action === 'Install') {
    layers.OWNER_CONNECTED = 'CHƯA THỬ. Cài xong chưa phải là đã nối: còn Connect, rồi thử trong phiên mới của client';
    layers.TRIAL = layers.PUBLIC = 'BLOCKED. Gói này là bản kiểm thử nội bộ';
    await install(values.bundle, values['doi-ban'] === true);
  } else if (action === 'Uninstall') await uninstall();
  else if (action === 'Rollback') await rollback();
  else if (action === 'Disconnect') await disconnect(client);
  else {
    const v = await stage('Kiểm bản đang dùng', () => current(root));
    const data = place.data();
    if (action === 'Start') { await openApp(v, data); describe(v); }
    if (action === 'Connect') { if (await connect(client, v.root, data, await needClient(client, scopeOf(client, scope)))) next(client); }
    if (action === 'Verify') {
      const app = await openApp(v, data);
      await verify(v, data, app);
      const c = await needClient(client);
      const seen = await c.look(await serversOf(v.root, data), owned(place.state, client));
      if (Object.values(seen).some((s) => s.status !== 'same')) { layers.CLIENT_CONFIG = 'FAIL'; throw new Stop(`${LABEL[client]} chưa có đủ hai mục đúng (${Object.entries(seen).map(([k, s]) => `${NAMES[k]}: ${s.status}`).join(', ')}).${Object.values(seen).some((s) => s.bare) ? ' Có mục do bản cũ thêm: câu trả lời gửi cho trợ lý còn mang đường dẫn thư mục của máy này. Chưa đổi gì; bạn đồng ý đổi thì chạy Connect, cấu hình cũ được sao lưu trước.' : ' Chạy Connect.'}`, 'FAIL'); }
      layers.CLIENT_CONFIG = `PASS. ${rightConfig(client)}`;
      describe(v);
      await report(client, data, { root: v.root, v, app });
      next(client);
    }
  }
  say(`\nTổng thời gian: ${seconds(performance.now() - from)}`);
  return 'PASS';
}

let result;
try { result = await main(); } catch (error) {
  result = error instanceof Stop ? error.level : 'FAIL';
  if (at) layers[at] = `${result}. Xem lý do ở trên`;
  say(`\n${result}: ${error instanceof Stop ? error.message : error.stack}`);
}
say('');
for (const [k, v] of Object.entries(layers)) say(`${k}: ${v}`);
say(`KẾT QUẢ: ${result}`);
process.exitCode = { PASS: 0, FAIL: 1, BLOCKED: 3 }[result];
