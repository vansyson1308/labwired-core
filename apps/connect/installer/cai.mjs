// SPDX-License-Identifier: MIT
// Cửa vào của bộ cài người dùng. Bấm đúp thì hiện bảng chọn; trợ lý thì gọi thẳng một việc:
//
//   Cai-dat.cmd install [--doi-ban] [--khoa MÃ_KHÓA]
//   Cai-dat.cmd connect desktop|claude|codex [--dong-y]
//   Cai-dat.cmd verify|disconnect desktop|claude|codex
//   Cai-dat.cmd start | rollback | uninstall
//   Cai-dat.cmd plugin on|off|status         thêm hay bỏ thư mục lệnh của Studio trong Path của riêng tài khoản này
//   Cai-dat.cmd mo                           như start, cho lối tắt Start Menu: hỏng thì cửa sổ đứng lại
//   Cai-dat.cmd truoc                        chỉ đọc, cho bộ cài .exe: mã 0 cài thẳng được, 10 đang có bản khác
//   Cai-dat.cmd xem desktop|claude|codex     chỉ đọc, trả một dòng JSON cho màn Kết nối
//
// Ba việc cài, nối, kiểm tách rời và chạy lại được. Mọi thay đổi do personal/main.mjs làm, cùng giao dịch và
// cùng sao lưu với bản cá nhân. Tệp này chỉ chọn việc, xem Codex có dòng lệnh không, và chép chính bộ cài vào
// thư mục ứng dụng để sau này còn ngắt hoặc gỡ được khi gói tải về đã bị xóa.
//
// Thêm --ghi TỆP thì mọi lời ra tệp đó thay cho màn hình, và một câu ngắn ra TỆP.ngan.txt (UTF-16LE) để bộ cài .exe
// hiện cho người dùng: ống của nó không đọc được UTF-8.
//
// Mã thoát: 0 đạt, 1 hỏng, 3 thiếu điều kiện hoặc còn chờ chủ máy đồng ý.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, openSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { installHome } from '../../hardware-demo/layout.mjs';
import { check, running } from '../../hardware-demo/personal/app.mjs';
import { clientOf } from '../../hardware-demo/personal/client.mjs';
import { CodexFile } from '../../hardware-demo/personal/codex-file.mjs';
import { Place, copyTree, windows } from '../../hardware-demo/personal/place.mjs';
import { COMMAND, launcherFile, onPath, putLauncher, takeLauncher } from './lenh.mjs';
import { putShortcut, takeShortcut } from './loi-tat.mjs';

const KIT = resolve(import.meta.dirname, '../../..');
const ROOT = resolve(KIT, '..');
const MAIN = join(KIT, 'apps/hardware-demo/personal/main.mjs');
const isBundle = existsSync(join(ROOT, 'phat-hanh.json')) && existsSync(join(ROOT, 'ung-dung'));
const CLIENTS = { desktop: 'Claude Desktop', codex: 'Codex', claude: 'Claude Code' };
const JOBS = ['install', 'connect', 'verify', 'disconnect', 'start', 'rollback', 'uninstall', 'xem', 'mo', 'plugin', 'truoc'];
const OF_CLIENT = ['connect', 'verify', 'disconnect', 'xem'];
let quiet = null; // tay nắm tệp của --ghi
const say = (text = '') => { if (quiet === null) console.log(text); else writeSync(quiet, `${text}\n`); };

/**
 * Claude Desktop bản .msix chạy trong một gói. Lệnh chạy bên trong gói mà tạo thư mục gốc mới trong AppData
 * thì Windows giấu thư mục đó trong gói, và chỉ mình Claude Desktop thấy. Đã đo trên Windows, xem
 * round7.1-results.md. Tạo thử thư mục gốc; hiện ra trong gói thì dọn đúng thư mục rỗng vừa tạo rồi dừng.
 */
export function hiddenHome(home, local = process.env.LOCALAPPDATA) {
  if (!local || resolve(home) !== resolve(join(local, 'HardwareStudioAI'))) return null;
  const packages = join(local, 'Packages');
  const find = () => (existsSync(packages) ? readdirSync(packages).filter((n) => /^Claude_/i.test(n)).map((n) => join(packages, n, 'LocalCache/Local/HardwareStudioAI')).find((p) => existsSync(p)) : undefined);
  const fresh = !existsSync(home);
  const old = find();
  if (old) { try { rmdirSync(old); } catch { return `Có tệp ở ${old}, do một lần cài chạy bên trong Claude Desktop để lại. Bộ cài không xóa tệp của bạn. Hãy xem và đổi tên thư mục đó, rồi bấm đúp Cai-dat.cmd từ File Explorer.`; } }
  mkdirSync(home, { recursive: true });
  const now = fresh || old ? find() : undefined;
  if (!now) return null;
  try { rmdirSync(now); } catch { /* không rỗng thì để yên */ }
  return 'Lệnh này đang chạy bên trong gói của Claude Desktop, nên Windows sẽ giấu thư mục cài khỏi các chương trình khác. Chưa cài gì. Hãy mở thư mục đã giải nén bằng File Explorer rồi bấm đúp Cai-dat.cmd, chọn 1.';
}

/** Để sau này còn ngắt, quay lại hoặc gỡ được khi gói tải về đã bị xóa. */
function keepKit(home) {
  if (!isBundle) return true;
  const { id, build } = JSON.parse(readFileSync(join(ROOT, 'phat-hanh.json'), 'utf8'));
  // Màn Kết nối của ứng dụng tìm đúng tên này. Cùng ứng dụng mà bộ công cụ dựng từ commit khác thì thay cả bộ.
  const to = join(home, 'cong-cu', id);
  let kept = null;
  try { kept = readFileSync(join(to, 'ban-dung.txt'), 'utf8').trim(); } catch { /* chưa có, hoặc của bản chưa ghi điều này */ }
  if (kept !== build) {
    const half = `${to}.dang-chep`;
    rmSync(half, { recursive: true, force: true, maxRetries: 5 });
    mkdirSync(half, { recursive: true });
    copyTree(KIT, join(half, 'bo-cai'));
    copyFileSync(process.execPath, join(half, basename(process.execPath)));
    copyFileSync(join(ROOT, 'Cai-dat.cmd'), join(half, 'Cai-dat.cmd'));
    writeFileSync(join(half, 'ban-dung.txt'), `${build}\n`);
    const old = `${to}.cu`;
    rmSync(old, { recursive: true, force: true, maxRetries: 5 });
    if (existsSync(to)) {
      try { renameSync(to, old); } catch (error) {
        rmSync(half, { recursive: true, force: true, maxRetries: 5 });
        say(`Ứng dụng đã cài, nhưng bộ công cụ nối cũ đang được dùng nên chưa thay được (${error.code}). Đóng hẳn các trợ lý rồi chạy lại bộ cài.`);
        return false;
      }
    }
    try { renameSync(half, to); } catch (error) { if (existsSync(old)) renameSync(old, to); throw error; }
    rmSync(old, { recursive: true, force: true, maxRetries: 5 });
  }
  say(`Công cụ nối, kiểm, ngắt và gỡ được giữ ở: ${join(to, windows ? 'Cai-dat.cmd' : 'bo-cai/apps/connect/installer/cai.mjs')}`);
  if (windows) say(`  ${putShortcut({ home, target: join(to, 'Cai-dat.cmd') })}`);
  say(`  ${putLauncher({ home, kit: id })}`);
  return true;
}

/** Client đang giữ gì, cho màn Kết nối trong ứng dụng. Không ghi, không in cấu hình của mục khác. */
async function look(name) {
  const { TRIED } = await import('../../hardware-demo/clients.mjs');
  const place = new Place();
  const { current, previous, clients, scopes, codexFile } = place.state;
  if (!current) return { installed: false, say: 'Chưa cài ứng dụng.' };
  const folder = scopes?.[name] ?? null;
  let client = clientOf({ name, cwd: tmpdir(), folder: folder && existsSync(folder) ? folder : null });
  let version = name === 'desktop' ? null : client.program && await client.version();
  if (name === 'codex' && (codexFile || !version)) { client = new CodexFile(); version = null; }
  if (!client.program || (name === 'claude' && !version)) return { installed: false, say: client.missing ?? `Không chạy được lệnh ${name} trên máy này.` };
  const { servers } = await check(current.root, ['lenh'], place.data());
  const seen = await client.look(servers, { roots: [place.versions, ...[current, previous].filter(Boolean).map((v) => v.root)], entries: clients[name] });
  // `ours` là mục của chính ứng dụng nhưng trỏ bản khác: bấm Nối sẽ sửa. `foreign` là của người khác: không đụng.
  return { installed: true, ...(version && { version, tried: TRIED[name] }), ...(client.byFile && { byFile: true }), servers: Object.fromEntries(Object.entries(seen).map(([k, s]) => [k, { status: { foreign: 'other' }[s.status] ?? s.status, ...(s.bare && { bare: true }), ...(s.status === 'foreign' && { command: s.command, args: '', enabled: s.enabled }) }])) };
}

/** Bật cho plugin: chỉ khi người dùng chọn. Ứng dụng đang mở chỉ thấy Path mới sau khi mở lại. */
function plugin(what) {
  const file = launcherFile(installHome());
  if (!existsSync(file)) { say('Chưa có lệnh cho plugin. Cài Hardware AI Studio trước.'); return 3; }
  const r = spawnSync(file, ['--path', { on: 'add', off: 'remove', status: 'status' }[what]], { encoding: 'utf8', windowsHide: true });
  // Path của phiên này có thể cũ hơn sổ đăng ký, nên chỉ nói khi thật sự thấy một tệp khác đứng trước.
  const { first, ours } = onPath({ home: installHome() });
  if (first && !ours) say(`Chú ý: một chương trình khác cùng tên đứng trước trong Path: ${first}. Plugin sẽ mở nhầm nó. Gỡ hoặc đổi tên tệp đó; Studio không tự đụng tới nó. Nối thẳng trong màn Kết nối không bị ảnh hưởng.`);
  const on = /^on/.test(r.stdout ?? '');
  if (r.status !== 0) { say(`Không đổi được Path của tài khoản: ${(r.stderr || r.error?.message || '').trim()}`); return 1; }
  say(on ? `Lệnh ${COMMAND} đã dùng được từ plugin của trợ lý. Thư mục ${dirname(file)} nằm trong Path của riêng tài khoản này. Đóng hẳn rồi mở lại trợ lý để nó thấy.` : `Thư mục lệnh của Studio không nằm trong Path. Plugin sẽ không tìm thấy ${COMMAND}; các cách nối khác không bị ảnh hưởng.`);
  return 0;
}

const main = (args) => spawnSync(process.execPath, [MAIN, ...args], { stdio: quiet === null ? 'inherit' : ['ignore', quiet, quiet], windowsHide: true }).status ?? 1;

/** Có dòng lệnh Codex chạy được thì dùng chính nó; không thì ghi config.toml của ứng dụng, sau khi xem trước. */
async function codexFlags() {
  if (new Place().state.codexFile) return ['--tep'];
  const cli = clientOf({ name: 'codex', cwd: ROOT });
  return cli.program && await cli.version() ? [] : ['--tep'];
}

async function run(job, { client, flags = [], ask }) {
  if (job === 'plugin') return plugin(client);
  if (job === 'truoc') {
    const { current } = new Place().state;
    const { lab, cad } = JSON.parse(readFileSync(join(ROOT, 'phat-hanh.json'), 'utf8'));
    return current && (current.lab !== lab.sha || current.cad !== cad.sha) ? 10 : 0;
  }
  if (job === 'mo') {
    const now = await running(new Place().data());
    const code = main(['--action', 'Start']);
    // Đang chạy sẵn thì Start không mở thêm trang; người bấm lối tắt vẫn cần thấy trang.
    if (now && code === 0 && process.env.HARDWARE_STUDIO_NO_OPEN !== '1') spawn(...(windows ? [join(process.env.SystemRoot, 'System32/rundll32.exe'), ['url.dll,FileProtocolHandler', `${now.url}/`]] : ['xdg-open', [`${now.url}/`]]), { detached: true, stdio: 'ignore' }).on('error', () => say(`Mở trình duyệt tại ${now.url}/`)).unref();
    return code;
  }
  const name = `${job[0].toUpperCase()}${job.slice(1)}`;
  if (job === 'install') {
    if (!isBundle) { say('Đây là bộ công cụ đã cài, không có ứng dụng bên trong. Muốn cài bản khác thì tải gói mới.'); return 3; }
    const home = installHome();
    const hidden = windows ? hiddenHome(home) : null;
    if (hidden) { say(hidden); say('KẾT QUẢ: BLOCKED'); return 3; }
    let code = main(['--action', name, '--bundle', ROOT, ...flags]);
    if (code === 3 && ask && !flags.includes('--doi-ban') && new Place().state.current && await ask('Đổi sang bản trong gói này? Kho được sao lưu trước. (c = có, Enter = không) ')) code = main(['--action', name, '--bundle', ROOT, ...flags, '--doi-ban']);
    return code === 0 && !keepKit(home) ? 3 : code;
  }
  if (job === 'xem') {
    try { say(JSON.stringify(await look(client))); return 0; } catch (error) { say(JSON.stringify({ installed: true, say: String(error.message).split('\n')[0], servers: { cad: { status: 'unknown' }, lab: { status: 'unknown' } } })); return 0; }
  }
  if (['start', 'rollback', 'uninstall'].includes(job)) {
    const code = main(['--action', name]);
    if (job === 'uninstall' && code === 0) {
      if (windows) say(takeShortcut({ home: installHome() }));
      say(takeLauncher({ home: installHome() }));
      // Bộ công cụ không tự xóa được khi chính nó đang chạy: khi đó nói rõ chỗ còn lại. Bộ cài .exe tự dọn phần này.
      const kits = join(installHome(), 'cong-cu');
      if (isBundle) rmSync(kits, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      if (existsSync(kits)) say(`Còn lại bộ công cụ đang chạy lệnh này: ${kits}. Đóng cửa sổ rồi tự xóa thư mục đó. Đừng xóa thư mục workspaces: bản vẽ của bạn ở đó.`);
    }
    return code;
  }
  const args = ['--action', name, '--client', client, ...(client === 'codex' ? await codexFlags() : [])];
  let code = main([...args, ...flags]);
  const waits = code === 3 && job === 'connect' && args.includes('--tep') && !flags.includes('--dong-y') && !new Place().state.codexFile;
  if (waits && ask && await ask('Đồng ý thêm đúng hai mục trên vào config.toml của Codex? (c = có, Enter = không) ')) code = main([...args, '--dong-y']);
  return code;
}

async function menu() {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (text) => /^\s*(c|có|co|y)\s*$/i.test(await lines.question(text));
  const which = async () => {
    say('  1  Claude Desktop, tab Chat hoặc tab Code trên máy này');
    say('  2  Codex, ứng dụng hoặc dòng lệnh');
    say('  3  Claude Code, dòng lệnh');
    return Object.keys(CLIENTS)[Number(await lines.question('Chọn: ')) - 1];
  };
  try {
    for (;;) {
      say('');
      say('Hardware AI Studio');
      say('  1  Cài đặt rồi mở ứng dụng');
      say('  2  Nối với trợ lý');
      say('  3  Kiểm tra kết nối');
      say('  4  Mở ứng dụng');
      say('  5  Ngắt một trợ lý, giữ ứng dụng và bản vẽ');
      say('  6  Quay lại bản trước');
      say('  7  Gỡ ứng dụng, giữ bản vẽ');
      if (windows) say('  8  Bật hoặc tắt lệnh cho plugin của trợ lý');
      say('  0  Thoát');
      const pick = (await lines.question('Chọn: ')).trim();
      const job = { 1: 'install', 2: 'connect', 3: 'verify', 4: 'mo', 5: 'disconnect', 6: 'rollback', 7: 'uninstall', 8: 'plugin' }[pick];
      if (pick === '0') return 0;
      if (!job) continue;
      if (job === 'plugin') {
        say('Plugin của trợ lý gọi Studio bằng tên lệnh. Muốn vậy, bộ cài thêm thư mục lệnh của Studio vào Path của riêng tài khoản này. Không đổi Path của máy.');
        await run(job, { client: await ask('Thêm vào Path? (c = có, Enter = không thêm, và bỏ ra nếu đang có) ') ? 'on' : 'off' });
        continue;
      }
      const client = ['connect', 'verify', 'disconnect'].includes(job) ? await which() : undefined;
      if (['connect', 'verify', 'disconnect'].includes(job) && !client) continue;
      if (job === 'uninstall' && !await ask('Gỡ ứng dụng và hai mục MCP của nó? Bản vẽ được giữ. (c = có, Enter = không) ')) continue;
      const code = await run(job, { client, ask });
      if (job === 'install' && code === 0) {
        say('Studio đã mở trong trình duyệt. Vào màn Kết nối, bấm Nối cạnh trợ lý bạn dùng. Không thấy trang thì chọn 4.');
      }
    }
  } finally { lines.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [first, ...rest] = process.argv.slice(2);
  const at = rest.indexOf('--ghi');
  const file = at >= 0 ? rest.splice(at, 2)[1] : null;
  if (file) quiet = openSync(file, 'w+');
  const job = first?.toLowerCase();
  const client = rest[0]?.startsWith('--') ? undefined : rest.shift()?.toLowerCase();
  if (!job) process.exitCode = process.stdin.isTTY ? await menu() : 3;
  else if (!JOBS.includes(job) || (job === 'plugin' ? !['on', 'off', 'status'].includes(client) : OF_CLIENT.includes(job) ? !Object.hasOwn(CLIENTS, client ?? '') : client !== undefined)) {
    say('Dùng: Cai-dat.cmd install | connect desktop|codex|claude | verify desktop|codex|claude | disconnect desktop|codex|claude | start | rollback | uninstall | plugin on|off|status');
    process.exitCode = 3;
  } else {
    try { process.exitCode = await run(job, { client, flags: rest }); } catch (error) { if (!file) throw error; say(`FAIL: ${error.stack}`); process.exitCode = 1; }
  }
  if (file) {
    const all = readFileSync(file, 'utf8').replaceAll('\r', '').trim();
    // Lý do dừng, tới dòng trống đầu tiên; không có thì dòng cuối.
    const why = /^(?:BLOCKED|FAIL): ([\s\S]*?)(?:\n\n|\n[A-Z_]+: |$)/m.exec(all)?.[1] ?? all.split('\n').at(-1);
    writeFileSync(`${file}.ngan.txt`, Buffer.from(`\ufeff${why.trim().slice(0, 700).replaceAll('\n', '\r\n')}`, 'utf16le'));
  }
}
