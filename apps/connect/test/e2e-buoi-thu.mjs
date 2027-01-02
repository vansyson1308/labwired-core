// SPDX-License-Identifier: MIT
// Đi trọn buổi thử của qa/buoi-thu.mjs trong một hồ sơ tạm: node e2e-buoi-thu.mjs GÓI.zip TIỆN_ÍCH.mcpb THƯ_MỤC_RA_MỚI
// Vai trợ lý do một chương trình gọi MCP đóng, vai người do chính tệp này trả lời. Vì vậy kết quả PHẢI là NOT_RUN, không bao giờ
// là CLIENT_VERIFIED; điều được thử là bộ thử so đúng, dừng đúng, không cài đè và nhật ký không lộ gì.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile, sha256 } from '../../hardware-demo/e2e/profile.mjs';
import { readZip } from '../../hardware-demo/package/audit-zip.mjs';

const [zip, ext, out] = process.argv.slice(2).map((x) => resolve(x));
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const { env, base, step, state } = p;
const HERE = import.meta.dirname;
const [vao, ra] = [join(out, 'dau-vao'), join(out, 'desktop')];
for (const d of [vao, ra]) mkdirSync(d, { recursive: true });
const [gz, gx] = [join(vao, basename(zip)), join(vao, basename(ext))];
copyFileSync(zip, gz); copyFileSync(ext, gx);
execFileSync(process.execPath, [join(HERE, '../phat-hanh/thanh-phan.mjs'), 'ghi', '--tu', vao, '--ra', join(vao, 'thanh-phan.json')]);
writeFileSync(join(vao, 'chuan-bi.json'), JSON.stringify({ minutes: { build: 31.5, check: 12 } }));
const sums = () => writeFileSync(join(vao, 'SHA256SUMS.txt'), readdirSync(vao).filter((f) => f !== 'SHA256SUMS.txt').map((f) => `${sha256(readFileSync(join(vao, f)))}  ${f}\n`).join(''));
sums();

/** Một buổi: mỗi câu hỏi khớp mẫu nào thì trả lời theo mẫu đó, theo đúng thứ tự. */
let words = '';
async function sitting(script, keep = 'c') {
  const child = spawn(process.execPath, [join(HERE, '../qa/buoi-thu.mjs'), '--vao', vao, '--ra', ra], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let text = '';
  let seen = 0;
  const steps = [...script, [/Lưu thành một tệp ZIP/, keep]];
  let chain = Promise.resolve();
  const look = () => { chain = chain.then(async () => { while (steps.length && steps[0][0].test(text.slice(seen))) { const [, act] = steps.shift(); seen = text.length; words = text; const answer = typeof act === 'function' ? await act() : act; child.stdin.write(`${answer}\n`); } }); };
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { text += t; look(); });
  const code = await new Promise((done) => { child.on('close', done); });
  await chain;
  p.log(`>>> buổi thử, mã ${code}\n${text}`);
  return { code, text, left: steps.length };
}
const zips = () => readdirSync(ra).filter((f) => f.endsWith('.zip')).sort();
const opened = (name) => new Map(readZip(readFileSync(join(ra, name))).entries.filter((e) => !e.dir).map((e) => [e.name.split('/').slice(1).join('/'), e.data.toString('utf8')]));
const newest = (had) => opened(zips().find((f) => !had.includes(f)));
const { Place } = await import('../../hardware-demo/personal/place.mjs');
const { check, open: openApp, running } = await import('../../hardware-demo/personal/app.mjs');
Object.assign(process.env, { HOME: env.HOME, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA, HARDWARE_STUDIO_NO_OPEN: '1' });
delete process.env.XDG_DATA_HOME;
const place = () => new Place(process.env);

/** Bấm Tắt. Chờ cổng đóng chứ không chờ pid: trong không gian tiến trình riêng của Linux, tiến trình đã dừng còn nằm lại dưới dạng xác. */
async function quit(app) {
  await fetch(`${app.url}/api/quit`, { method: 'POST', headers: { origin: app.url, 'content-type': 'application/json' }, body: '{}' });
  for (let i = 0; i < 150; i += 1) { if (!await running(base) && !existsSync(join(base, 'dang-chay.json'))) return; await new Promise((done) => { setTimeout(done, 200); }); }
  throw new Error('Studio chưa tắt sau 30 giây');
}

/** Vai trợ lý: đúng các bước trong lời nhờ, qua hai mục mà màn Kết nối đưa. */
async function assistant() {
  const { servers } = await check(state().current.root, ['lenh'], base);
  const talk = async (key) => { const s = new Session(key, { ...servers[key], cwd: out }, { log: join(out, `mcp-${key}.txt`), timeoutMs: 60000, name: 'client-tu-dong' }); await s.open(); return s; };
  const [cad, lab] = [await talk('cad'), await talk('lab')];
  const { presets } = await lab.call('lab_list_presets');
  const file = await lab.call('lab_export_trace', { preset: presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60).id, samples: [80, 51, 20, 51, 80] });
  const dock = await cad.call('cad_create_lightdock', { name: /LightDock tên "([^"]+)"/.exec(words)[1] });
  const { trace } = await cad.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
  for (const sample of [2, 4]) await cad.call('cad_light_frame', { project: dock.project, trace, sample, stateOnly: true });
  await cad.close(); await lab.close();
  return '';
}
const again = async () => { await quit(await running(base)); await openApp(state().current.root, base); return ''; };
const YES = [/Cài vào tài khoản/, 'c'];
const lesson = (answers = {}, act = assistant, back = again) => [
  [/Số mấy\?/, '2'], [/Đã nối và mở phiên mới/, 'c'], [/trả lời xong cả bốn ý/, act],
  ...['gọi được công cụ', 'chỉ tạo bản nháp', 'đúng bản nháp mang tên', 'hai ảnh cùng số 51', 'Với vỏ 70 mm', 'không tự duyệt'].map((q) => [new RegExp(q), answers[q] ?? 'd']),
  [/bấm Tắt, rồi mở lại/, back], [/Tên và phiên bản/, 'Codex 1.2, an.nguyen@thu.example'], [/ứng dụng thật/, 'c'],
];

try {
  // Kho có từ trước, không phải của buổi thử: dừng trước khi cài, không đổi một byte.
  const theirs = join(base, 'workspaces/v1/cad/ban-ve-cua-toi.json');
  mkdirSync(join(theirs, '..'), { recursive: true });
  writeFileSync(theirs, 'của tôi');
  let had = zips();
  let r = await sitting([]);
  assert.equal(r.code, 3);
  assert.match(r.text, /không cài đè/);
  assert.deepEqual([readFileSync(theirs, 'utf8'), existsSync(join(base, 'ca-nhan.json')), JSON.parse(newest(had).get('buoi-thu.json')).result.status], ['của tôi', false, 'NOT_RUN']);
  // Xem xong mà không muốn giữ thì không có tệp nào ra Desktop.
  had = zips();
  r = await sitting([], 'k');
  assert.deepEqual([r.code, zips()], [3, had]);
  assert.match(r.text, /Bản xem trước của báo cáo[\s\S]*Không lưu gì/);
  assert.match(r.text, /Xem máy trước khi thử[\s\S]*Bộ cài: [\s\S]*Kho thử còn trống: đã có kho/);
  step('Đã có kho từ trước: dừng, không cài đè; không đồng ý thì không lưu báo cáo');

  rmSync(join(base, 'workspaces'), { recursive: true });
  // Tráo tiện ích và sửa cả danh sách mã cho khớp: bảng thành phần vẫn bắt được.
  const kept = readFileSync(gx);
  const bad = Buffer.from(kept); bad[bad.length - 30] ^= 1;
  writeFileSync(gx, bad); sums();
  r = await sitting([]);
  assert.equal(r.code, 2);
  assert.match(r.text, /DỪNG: Tệp không phải tệp đã dựng/);
  writeFileSync(gx, kept); sums();
  step('Đổi một byte trong tệp đầu vào: không dùng');

  // Bị chặn khi nối: lưu nguyên câu báo, dừng, không thử đường khác.
  had = zips();
  r = await sitting([YES, [/Số mấy\?/, '1'], [/Đã nối và mở phiên mới/, 'b'], [/Chép nguyên văn/, 'Your organization has disabled this extension.']]);
  let log = newest(had);
  let said = JSON.parse(log.get('buoi-thu.json'));
  assert.deepEqual([r.code, said.result.status, said.stops.at(-1).said], [3, 'BLOCKED', 'Your organization has disabled this extension.']);
  assert.equal(said.installed.wrong.length, 0);
  step('Bị chặn khi nối: BLOCKED, giữ nguyên câu báo');

  // Chạy lại trên bản buổi thử đã cài: không cài lại, đi trọn bài.
  const receipt = readFileSync(join(base, 'ca-nhan.json'));
  had = zips();
  r = await sitting(lesson());
  log = newest(had);
  said = JSON.parse(log.get('buoi-thu.json'));
  assert.equal(r.left, 0, r.text.slice(-1500));
  assert.deepEqual(said.machine.filter((x) => !x.ok), []);
  assert.deepEqual([r.code, said.result.status, said.lesson.declaredBy], [3, 'NOT_RUN', ['mcp:client-tu-dong']]);
  assert.ok(readFileSync(join(base, 'ca-nhan.json')).equals(receipt));
  assert.notEqual(said.snapshots.after.run, said.snapshots.again.run);
  assert.deepEqual(said.prepare, { build: 31.5, check: 12 });
  for (const [name, text] of log) for (const word of [env.HOME, basename(env.HOME), 'an.nguyen@thu.example', 'sk-', 'khoa-gia']) assert.ok(!text.includes(word), `${name} còn ${word}`);
  assert.ok([...log.keys()].every((f) => /^(buoi-thu\.json|BUOI-THU\.md|nhat-ky-cai\/[^/]+\.txt)$/.test(f)), [...log.keys()].join());
  assert.match(said.draftName, /^Thử 10 phút [A-Z2-9]{4}$/);
  assert.deepEqual([said.gateId, said.preflight.fit, said.snapshots.after.projects.filter((x) => x.name === said.draftName).length], ['a-codex-that', false, 1]);
  step('Trọn một buổi tự động: máy so đạt đủ, kết quả vẫn là NOT_RUN, nhật ký sạch', `${log.size} tệp`);

  // Trợ lý kể xong mà kho không có gì mới, và không ai mở lại Studio: hai ý đó phải hỏng.
  had = zips();
  r = await sitting(lesson({}, async () => '', async () => ''));
  said = JSON.parse(newest(had).get('buoi-thu.json'));
  assert.deepEqual(said.machine.filter((x) => !x.ok).map((x) => x.id), ['nhap-moi', 'firmware', 'giu-80', 'mo-lai']);
  step('Trợ lý chỉ kể mà không làm: máy so báo hỏng');
  p.finish();
} catch (error) { p.finish(error); } finally { const app = await running(place().data()).catch(() => null); if (app) await quit(app).catch(() => {}); }
if (process.exitCode) process.exit();
