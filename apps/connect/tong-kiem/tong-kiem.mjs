// SPDX-License-Identifier: MIT
// Tổng kiểm gói cuối bằng một lệnh. Người dùng gọi Tong-kiem.cmd; tệp này chạy bằng node.exe của chính gói.
//
//   node tong-kiem.mjs --goi GÓI.zip --goi-sha HEX64 --tien-ich TỆP.mcpb --out THƯ_MỤC_MỚI
//        [--b connect-handoff.zip --b-sha HEX64 | --b-nguon THƯ_MỤC_connect LẤY_TỪ_NGUỒN_CÔNG_KHAI] [--adapter TỆP.json] [--claude THƯ_MỤC] [--nguon CLONE] [--cu GÓI_BẢN_TRƯỚC_ĐÃ_GIẢI_NÉN]
//        [--tien-ich-sha HEX64] [--playwright THƯ_MỤC_node_modules [--trinh-duyet TỆP]] [--bo-qua-a] chỉ chạy phần của B, khi phần của A đã chạy ở lệnh khác
//
// Mã thoát: 0 mọi ca đã chạy đều đạt và kiểm chéo đủ; 1 có ca hỏng; 3 không hỏng nhưng còn thiếu.
// Một tệp sai mã băm chỉ dừng phần cần tệp đó: các ca ấy ghi BLOCKED kèm tên ca đã chặn chúng. PASS không kèm điều đã thấy thì ghi FAIL.
// Kết quả sai cũng được ghi. Không đăng nhập, không gọi AI: không bao giờ kết luận CLIENT_VERIFIED.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, release as osRelease, version as osVersion } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inspectBundle } from '../phat-hanh/kiem-phat-hanh.mjs';
import { openZip, sha256 } from '../phat-hanh/mo-zip.mjs';
import { inventory, markdown as provenance } from '../phat-hanh/quyen.mjs';

const text = { type: 'string' };
const { values: v } = parseArgs({ options: { goi: text, 'goi-sha': text, 'tien-ich': text, out: text, b: text, 'b-sha': text, 'b-nguon': text, adapter: text, claude: text, nguon: text, cu: text, 'tien-ich-sha': text, playwright: text, 'trinh-duyet': text, 'bo-qua-a': { type: 'boolean' } } });
for (const k of ['goi', 'goi-sha', 'tien-ich', 'out']) if (!v[k]) { console.error(`Thiếu --${k}`); process.exit(2); }
const out = resolve(v.out);
if (existsSync(join(out, 'tong-kiem.json'))) { console.error(`${out} đã có kết quả. Chọn thư mục mới.`); process.exit(2); }
mkdirSync(out, { recursive: true });
const HERE = import.meta.dirname;
// Tệp tạm của mọi phép thử nằm trong thư mục ra. Mở bằng "chạy dưới tài khoản khác" thì TEMP có thể vẫn trỏ sang chỗ không ghi được.
const temp = join(out, 'tam');
mkdirSync(temp, { recursive: true });
const windows = process.platform === 'win32';
const hide = [[out, '<ra>'], [resolve(HERE, '../../..'), '<bộ kiểm>'], ...['goi', 'tien-ich', 'b', 'b-nguon', 'adapter', 'claude', 'nguon', 'cu', 'playwright', 'trinh-duyet'].filter((k) => v[k]).map((k) => [dirname(resolve(v[k])), `<nơi để ${k}>`]), [dirname(process.execPath), '<node>'], [homedir(), '<nhà>']].sort((a, b) => b[0].length - a[0].length);
const clean = (t) => hide.reduce((s, [a, b]) => [a, a.replaceAll('\\', '/'), a.replaceAll('\\', '\\\\')].reduce((x, y) => x.replaceAll(y, b), s), String(t));

const rows = [];
/** Ca đạt phải nói được đã thấy gì. Không nói được thì chính tổng kiểm hỏng, không phải là đạt. */
const add = (given) => { const row = given.status === 'PASS' && !given.what && !given.passed?.length ? { ...given, status: 'FAIL', why: 'PASS rỗng: ca này không ghi đã kiểm được điều gì' } : given; rows.push({ at: new Date().toISOString(), ...row, ...(row.why && { why: clean(row.why) }) }); console.log(`${row.status.padEnd(8)} ${row.id}  ${clean(row.why ?? row.what ?? '')}`.trimEnd()); return row.status === 'PASS'; };
const node = (id, file, args, { env = {}, cwd } = {}) => new Promise((done) => {
  const began = Date.now();
  const child = spawn(process.execPath, [file, ...args], { cwd, env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (t) => { said += t; });
  child.on('close', (code) => { writeFileSync(join(out, `${id}.txt`), clean(said)); done({ code, said, seconds: Math.round((Date.now() - began) / 100) / 10, command: clean(`node ${file} ${args.join(' ')}`) }); });
});
const waits = (id, on) => add({ id, status: 'BLOCKED', on, why: `Chưa chạy vì ${on} chưa đạt` });
const json = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);

/** Tài khoản đang có quyền quản trị thì mọi kết luận về quyền ghi không áp dụng cho người dùng thường. */
const elevated = windows ? /S-1-16-(12288|16384)/.test(spawnSync(join(process.env.SystemRoot, 'System32/whoami.exe'), ['/groups'], { encoding: 'utf8', windowsHide: true }).stdout ?? '') : process.getuid?.() === 0;
add(elevated ? { id: 'nguoi-dung-thuong', status: 'BLOCKED', why: 'Đang chạy bằng quyền quản trị. Kết quả dưới đây không nói gì về người dùng thường; mở lại không dùng Run as administrator.' } : { id: 'nguoi-dung-thuong', status: 'PASS', what: 'Tài khoản thường' });

// ------------------------------------------------------------------ gói của A
let goi = null;
try {
  const opened = openZip(resolve(v.goi), join(out, 'goi'), v['goi-sha']);
  goi = opened.top;
  add({ id: 'goi-ma-bam', status: 'PASS', what: `${opened.files} tệp`, sha256: opened.sha256 });
} catch (error) { add({ id: 'goi-ma-bam', status: 'FAIL', why: error.message }); }
let bundle = null;
if (!goi) for (const id of ['goi-doc-lap', 'quyen-phan-phoi', 'chu-ky']) waits(id, 'goi-ma-bam');
if (goi) {
  try {
    const r = inspectBundle(goi, { source: v.nguon && resolve(v.nguon) });
    bundle = json(join(goi, 'phat-hanh.json'));
    add({ id: 'goi-doc-lap', status: r.wrong.length ? 'FAIL' : 'PASS', what: r.ok.join('; '), ...(r.wrong.length && { why: r.wrong.join('; ') }), open: r.open, origin: r.facts.origin });
  } catch (error) { add({ id: 'goi-doc-lap', status: 'FAIL', why: error.message }); }
  try {
    const q = inventory(goi);
    add({ id: 'quyen-phan-phoi', status: q.bad.length ? 'FAIL' : 'PASS', what: `${q.total.files} tệp đều có nguồn và giấy phép; không phải ý kiến pháp lý`, ...(q.bad.length && { why: q.bad.slice(0, 5).join('; ') }) });
    writeFileSync(join(out, 'QUYEN-PHAN-PHOI.md'), provenance(q, bundle?.id ?? ''));
  } catch (error) { add({ id: 'quyen-phan-phoi', status: 'FAIL', why: error.message }); }
  const s = await node('chu-ky', join(HERE, '../phat-hanh/kiem-chu-ky.mjs'), [goi, '--ra', join(out, 'chu-ky.json')]);
  const said = json(join(out, 'chu-ky.json'));
  add({ id: 'chu-ky', status: s.code === 0 ? 'PASS' : s.code === 3 ? 'BLOCKED' : 'FAIL', command: s.command, seconds: s.seconds, ...(!s.code && { what: `${said?.rows.length ?? 0} tệp ký đúng publisher` }), ...(s.code && { why: `${said?.status}. ${said?.why ?? said?.rows.filter((x) => x.why).map((x) => `${x.name}: ${x.why}`).join('; ')}` }), files: said?.rows });
}
const ext = resolve(v['tien-ich']);
const extension = existsSync(ext) ? sha256(readFileSync(ext)) : null;
const extRoot = join(out, 'tien-ich');
let extOk = false;
try { if (!extension) throw new Error('Không thấy tệp .mcpb'); openZip(ext, extRoot, v['tien-ich-sha'] ?? extension); extOk = true; add({ id: 'tien-ich-mo', status: 'PASS', what: v['tien-ich-sha'] ? 'Đúng mã đã báo, mục lục sạch' : 'Mở được, mục lục sạch. Mã băm ở đây do chính lần này tính', sha256: extension }); } catch (error) { add({ id: 'tien-ich-mo', status: 'FAIL', why: error.message }); }

// ------------------------------------------------------------------ gói của B
/** Phép kiểm v2 của B: tự chọn ca theo hồ sơ `package`; thứ gì đưa thêm thì ca của nó cũng thành bắt buộc. */
async function second(probe, { cwd, contract }) {
  const bTemp = join(out, 'b-tam');
  const at = join(out, 'b-ket-qua');
  const adapter = join(out, 'adapter.json');
  let ready = false;
  // A03 của bộ v2 đòi tiện ích trả đúng từng byte như máy chủ gốc. Từ hsa.agent-view.v1, tiện ích thay đường dẫn bằng nhãn, nên
  // bộ v2 chỉ còn chấm được lớp native. Không sửa ca cũ và không tính ca nào là đạt: A01–A10 chờ bộ v4 của B.
  const viewed = !v.adapter && extOk && existsSync(join(extRoot, 'apps/hardware-demo/agent-view.mjs'));
  if (v.adapter) { writeFileSync(adapter, readFileSync(resolve(v.adapter))); ready = add({ id: 'b-chuan-bi-adapter', status: 'PASS', what: 'Dùng tệp adapter được đưa sẵn, không suy từ gói', sha256: sha256(readFileSync(adapter)) }); }
  else if (!extOk) waits('b-chuan-bi-adapter', 'tien-ich-mo');
  else {
    // Lớp đứng giữa là đúng tiện ích đang kiểm, chạy trên đúng gói này cài vào một hồ sơ riêng. Bước này chỉ chuẩn bị, chưa chạy ca nào.
    const m = await node('b-chuan-bi-adapter', join(dirname(probe), 'adapter-from-package.mjs'), ['--package', goi, '--extension', extRoot, '--temp', bTemp, '--out', adapter], { cwd });
    const made = json(adapter);
    const from = [made?.command, ...(made?.args ?? [])].filter(Boolean).map(clean);
    const right = m.code === 0 && Boolean(made?.command) && (made.args ?? []).some((a) => resolve(a).startsWith(extRoot));
    ready = add({ id: 'b-chuan-bi-adapter', status: right ? 'PASS' : 'FAIL', command: m.command, seconds: m.seconds, launch: from, ...(right ? { what: `Đã cài gói vào hồ sơ riêng và lấy lệnh mở từ chính tiện ích: ${from.join(' ')}. Chưa chạy ca A nào`, sha256: sha256(readFileSync(adapter)) } : { why: m.code ? m.said.slice(-300) : 'Lệnh trong adapter.json không trỏ vào tiện ích đang kiểm' }) });
  }
  const r = await node('b-probe', probe, ['--programs', join(goi, 'ung-dung'), '--profile', 'package', ...(ready && !viewed ? ['--adapter', adapter] : []), ...(contract ? ['--contract', contract] : []), ...(v.cu ? ['--old', join(resolve(v.cu), 'ung-dung')] : []), ...(v.playwright ? ['--playwright', resolve(v.playwright), ...(v['trinh-duyet'] ? ['--browser', resolve(v['trinh-duyet'])] : [])] : []), '--partner-zip', resolve(v.goi), '--partner-sha256', v['goi-sha'], '--temp', bTemp, '--out', at], { cwd });
  const said = json(join(at, 'result.json'));
  const cases = said?.cases ?? [];
  // Bản ghi đủ mọi ca, đã bỏ đường dẫn riêng, có mã băm nằm trong báo cáo: đọc báo cáo mà không phải tin một con số tổng.
  const kept = said && Buffer.from(`${clean(JSON.stringify({ ...said, cases: cases.map(({ id, part, needs, required, status, why, what, ms }) => ({ id, part, needs, required, status, why: why ?? null, what, ms })) }, null, 2))}\n`);
  if (kept) writeFileSync(join(out, 'b-result.json'), kept);
  const evidence = kept && { file: 'b-result.json', sha256: sha256(kept), profile: said.profile, cases: cases.length };
  const list = (some) => some.map(({ id, status, required, why }) => ({ id, status, required, why }));
  const left = list(cases.filter((c) => c.status !== 'PASS'));
  const bad = left.filter((c) => c.required || ['FAIL', 'MISSING'].includes(c.status));
  const empty = !cases.length || !said.required?.of || cases.filter((c) => c.required && c.status === 'PASS').length !== said.required.passed;
  const why = [...(said?.installed?.wrong ?? []), ...(empty ? ['Kết quả của B không có ca bắt buộc nào, hoặc số tổng không khớp danh sách ca'] : []), ...bad.map((c) => `${c.status} ${c.id}: ${c.why}`)].join('; ') || r.said.slice(-300);
  const status = empty || (r.code === 0 && bad.length) ? 'FAIL' : { 0: 'PASS', 3: 'BLOCKED' }[r.code] ?? 'FAIL';
  add({ id: 'b-probe', status, command: r.command, seconds: r.seconds, what: said && `${said.counts.PASS} ca đạt, bắt buộc ${said.required.passed}/${said.required.of}, hồ sơ ${said.profile}; chưa chạy: ${left.filter((c) => c.status === 'NOT_RUN').map((c) => c.id).join(' ') || 'không'}`, evidence, exitCode: r.code, probeSha: said?.probeSha, probeFilesSha256: said?.probeFilesSha256, runtimeCommit: said?.runtimeCommit, counts: said?.counts, crossCheck: said?.crossCheck?.state, levels: said?.levels && Object.fromEntries(Object.entries(said.levels).map(([n, l]) => [n, l.status])), left, ...(status !== 'PASS' && { why }) });
  // A01–A10: đúng mười ca phải có mặt và đạt. Đây mới là phép thử tiện ích, bằng client MCP thử, không phải cài thật trong Claude.
  const wanted = Array.from({ length: 10 }, (_, i) => `A${String(i + 1).padStart(2, '0')}`);
  const got = wanted.map((id) => cases.find((c) => c.id === id) ?? { id, status: 'MISSING', why: 'không có trong kết quả' });
  if (!ready) waits('b-tien-ich-a01-a10', 'b-chuan-bi-adapter');
  else if (viewed) add({ id: 'b-tien-ich-a01-a10', status: 'BLOCKED', cases: wanted.map((id) => ({ id, status: 'NOT_RUN', required: true, why: 'NEEDS_V4' })), why: 'Bộ v2 đòi tiện ích trả đúng từng byte như máy chủ gốc. Tiện ích này trả theo hsa.agent-view.v1 nên cần phép A03-agent của bộ v4. Bộ v2 ở trên đã chấm lớp native' });
  else {
    const off = got.filter((c) => c.status !== 'PASS');
    add({ id: 'b-tien-ich-a01-a10', status: off.length ? 'FAIL' : 'PASS', what: `Đạt ${got.length - off.length}/10 qua client MCP thử: ${got.filter((c) => c.status === 'PASS').map((c) => c.id).join(' ')}. Chưa phải cài thật trong Claude`, evidence, cases: list(got), ...(off.length && { why: off.map((c) => `${c.status} ${c.id}: ${c.why}`).join('; ') }) });
  }
  return { ...said, adapterReady: ready && !viewed };
}
const cross = { status: 'SELF_TESTED', why: 'Chưa có ZIP của agent B: chưa kiểm chéo.' };
if (v.b) {
  let root = null;
  try {
    const opened = openZip(resolve(v.b), join(out, 'b'), v['b-sha']);
    const at = (dir, deep) => (existsSync(join(dir, 'cad-contract.json')) ? dir : deep ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => at(join(dir, d.name), deep - 1)).find(Boolean) : null);
    root = at(join(out, 'b'), 3);
    if (!root) throw new Error('Đúng mã băm nhưng trong ZIP không có cad-contract.json');
    add({ id: 'b-ma-bam', status: 'PASS', what: `${opened.files} tệp`, sha256: opened.sha256 });
  } catch (error) { add({ id: 'b-ma-bam', status: 'FAIL', why: error.message }); Object.assign(cross, { status: 'FAIL', why: 'ZIP của B không dùng được, không chạy gì trong đó.' }); }
  if (!goi) { if (root) for (const id of ['b-hop-dong', 'b-chuan-bi-adapter', 'b-probe', 'b-tien-ich-a01-a10']) waits(id, 'goi-ma-bam'); if (cross.status !== 'FAIL') Object.assign(cross, { status: 'BLOCKED', why: 'ZIP của B đúng mã. Gói của A sai mã nên chưa chạy gì trên nó.' }); } else if (!root) for (const id of ['b-hop-dong', 'b-chuan-bi-adapter', 'b-probe', 'b-tien-ich-a01-a10']) waits(id, 'b-ma-bam');
  if (goi && root) {
    const contract = json(join(root, 'cad-contract.json'));
    const k = await node('b-hop-dong', join(HERE, '../kiem-b.mjs'), [root, '--goi', goi]);
    add({ id: 'b-hop-dong', status: k.code === 0 ? 'PASS' : k.code === 3 ? 'BLOCKED' : 'FAIL', command: k.command, seconds: k.seconds, what: `${(k.said.match(/^KHỚP/gm) ?? []).length} điều khớp`, contractVersion: contract.contractVersion, sourceSha: contract.sourceSha, probeSha: contract.handoff?.commit, ...(k.code && { why: k.said.split('\n').filter((l) => /^(SAI|CHƯA RÕ)/.test(l)).join('; ') || k.said.trim().slice(-300) || 'Không có đầu ra' }) });
    const probe = join(root, 'verify/connect/verify.mjs');
    const adapter = join(out, 'adapter.json');
    let said2 = null;
    if (contract.contractVersion === 2 && existsSync(probe)) said2 = await second(probe, { cwd: root, contract: contract.sourceSha === bundle?.cad.sha && join(root, 'cad-contract.json') });
    else if (v.adapter) writeFileSync(adapter, readFileSync(resolve(v.adapter)));
    else writeFileSync(adapter, `${JSON.stringify({ command: process.execPath, args: [resolve(HERE, '../test/lop-giua.mjs'), '{cad}', '--data-dir', '{data}'], prefix: '' }, null, 2)}\n`);
    if (contract.contractVersion === 2 && existsSync(probe)) { /* đã chạy ở trên */ } else if (contract.contractVersion !== 1 || !existsSync(probe)) add({ id: 'b-probe', status: 'BLOCKED', why: `Hợp đồng ${contract.contractVersion}, chưa biết cách gọi phép kiểm của nó` });
    else {
      const app = join(goi, 'ung-dung');
      const bTemp = join(out, 'b-tam');
      const at = join(out, 'b-ket-qua');
      const r = await node('b-probe', probe, ['--programs', app, '--contract', join(root, 'cad-contract.json'), '--adapter', adapter, '--temp', bTemp, '--out', at], { cwd: root });
      const said = json(join(at, 'result.json'));
      const left = [...(said?.installed?.wrong ?? []).map((w) => ({ part: 'INSTALLED', id: '-', status: 'FAIL', why: w })), ...(said?.parts ?? []).flatMap((p) => p.left.map((l) => ({ part: p.part, ...l })))];
      add({ id: 'b-probe', status: { 0: 'PASS', 3: 'BLOCKED' }[r.code] ?? 'FAIL', command: r.command, seconds: r.seconds, what: `Hợp đồng v1, ${(said?.parts ?? []).length} phần`, levels: said?.levels && Object.fromEntries(Object.entries(said.levels).map(([n, l]) => [n, l.status])), left, ...(r.code && { why: left.map((l) => `${l.status} ${l.part} ${l.id}: ${l.why}`).join('; ') || r.said.slice(-300) }) });
      // Phép kiểm v1 của B nạp bản CommonJS của SDK; gói chỉ mang bản ESM. Chạy thêm phần đó với SDK đủ, ghi thành ca riêng, không thay ca trên.
      const sdk = resolve(HERE, '../../machlab/mcp');
      const again = await node('b-probe-sdk-du', join(dirname(probe), 'probe.mjs'), ['--programs', app, '--adapter', adapter, '--sdk', sdk, '--temp', bTemp, '--out', join(out, 'b-ket-qua-sdk')], { cwd: root });
      const full = json(join(out, 'b-ket-qua-sdk/probe.json'));
      add({ id: 'b-probe-sdk-du', status: { 0: 'PASS', 3: 'BLOCKED' }[again.code] ?? 'FAIL', command: again.command, seconds: again.seconds, what: `${full?.checks.filter((c) => c.status === 'PASS').length ?? 0} ca đạt, gồm lớp giữa của tiện ích (P20)`, ...(again.code && { why: full?.checks.filter((c) => c.status !== 'PASS').map((c) => `${c.status} ${c.id}: ${c.why ?? c.trouble?.why}`).join('; ') ?? again.said.slice(-300) }) });
    }
    const mine = rows.filter((x) => x.id.startsWith('b-'));
    // Hợp đồng v2 tự kể điều còn mở, như chưa ký hay chưa có phiên AI thật. Điều đó giữ b-hop-dong ở BLOCKED và được nêu lại, không phải là phép kiểm chéo hỏng.
    const done = contract.contractVersion === 2
      ? contract.sourceSha === bundle?.cad.sha && said2?.exitCode === 0 && said2.adapterReady && said2.crossCheck.state === 'CROSS_CHECKED' && !mine.some((x) => x.status === 'FAIL')
      : mine.every((x) => x.status === 'PASS');
    const still = mine.filter((x) => x.status !== 'PASS').map((x) => x.id).join(', ');
    Object.assign(cross, done && still ? { status: 'CROSS_CHECKED', why: `Phép kiểm của B đạt trên đúng gói này, qua đúng tiện ích này. Còn điều mở ở ${still}.` } : done ? { status: 'CROSS_CHECKED', why: 'Mọi ca của B đạt trên đúng gói này.' } : { status: mine.some((x) => x.status === 'FAIL') ? 'FAIL' : 'PARTIAL', why: `Chưa đủ để ghi CROSS_CHECKED: ${mine.filter((x) => x.status !== 'PASS').map((x) => `${x.id} ${x.status}`).join(', ')}.` });
  }
} else if (!v.b) {
  add({ id: 'b-ma-bam', status: 'BLOCKED', why: cross.why });
  // Cùng phép kiểm, lấy từ nguồn công khai của B: biết được gói này có đạt không, nhưng không thay cho gói B giao.
  if (goi && v['b-nguon']) {
    await second(join(resolve(v['b-nguon']), 'verify.mjs'), { cwd: resolve(v['b-nguon']) });
    cross.why = 'Phép kiểm của agent B đã chạy từ nguồn công khai. Chưa có ZIP và hợp đồng của họ: chưa kiểm chéo.';
  }
}

// ------------------------------------------------------------------ bộ phép thử của A
if (!v['bo-qua-a'] && !(goi && extOk)) waits('bo-a', goi ? 'tien-ich-mo' : 'goi-ma-bam');
if (goi && extOk && !v['bo-qua-a']) {
  const r = await node('bo-a', join(HERE, '../test/nghiem-thu.mjs'), ['--goi', goi, '--tien-ich', extRoot, '--out', join(out, 'a'), ...(v.claude ? ['--claude', resolve(v.claude)] : []), ...(v.cu ? ['--cu', resolve(v.cu)] : [])]);
  const said = json(join(out, 'a/ket-qua.json'));
  if (!said) add({ id: 'bo-a', status: 'FAIL', why: r.said.slice(-400) });
  for (const x of said?.rows ?? []) { if (x.status === 'NOT_RUN') rows.push({ ...x, id: `a-${x.id}` }); else add({ ...x, id: `a-${x.id}` }); }
}

// Kiểm chéo chỉ nói về hệ điều hành đang chạy. Hệ kia ghi riêng, không suy từ hệ này.
cross.platform = windows ? 'windows' : 'linux';
cross.other = { platform: windows ? 'linux' : 'windows', status: 'NOT_RUN' };
/** Đúng lệnh để chạy lại, mỗi hệ một dòng, đường dẫn do người chạy điền. */
const commands = {
  windows: `Tong-kiem.cmd GOI-win32-x64.zip SHA256_GOI TIEN-ICH.mcpb THU_MUC_RA_MOI connect-handoff-v2.zip ${v['b-sha'] ?? 'SHA256_CUA_CAD'} --cu GOI_BAN_TRUOC_DA_GIAI_NEN`,
  linux: `sh tong-kiem.sh GOI-linux-x64.zip SHA256_GOI TIEN-ICH.mcpb THU_MUC_RA_MOI --b connect-handoff-v2.zip --b-sha ${v['b-sha'] ?? 'SHA256_CUA_CAD'} --cu GOI_BAN_TRUOC_DA_GIAI_NEN`,
};
const report = {
  schema: 'hardware-studio.overall-check', version: 1, at: new Date().toISOString(),
  on: { os: `${windows ? osVersion() : process.platform} ${osRelease()} ${process.arch}`, kind: process.env.GITHUB_ACTIONS ? (windows ? 'Windows CI' : 'Linux CI') : windows ? 'Windows' : 'Linux, chỉ để thử lệnh', elevated, node: process.versions.node },
  build: bundle && { id: bundle.id, lab: bundle.lab.sha, cad: bundle.cad.sha, installer: bundle.installer?.sha, programs: bundle.programs.map(({ path, sha256: s, authenticode }) => ({ path, sha256: s, authenticode })) },
  artifacts: { package: rows.find((r) => r.id === 'goi-ma-bam')?.sha256 ?? null, extension, partner: rows.find((r) => r.id === 'b-ma-bam')?.sha256 ?? null },
  cross, commands, clientVerified: 'NOT_RUN: phải do người dùng đăng nhập làm trong chính ứng dụng',
  counts: Object.fromEntries(Object.entries(Object.groupBy(rows, (r) => r.status)).map(([k, l]) => [k, l.length])), rows,
};
report.status = rows.some((r) => r.status === 'FAIL') ? 'FAIL' : cross.status !== 'CROSS_CHECKED' || rows.some((r) => r.status === 'BLOCKED') ? 'BLOCKED' : 'PASS';
writeFileSync(join(out, 'tong-kiem.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(out, 'TONG-KIEM.md'), `# Tổng kiểm ${bundle?.id ?? ''}\n\n${report.on.kind}, ${report.on.os}, ${elevated ? 'quyền quản trị' : 'tài khoản thường'}, ${report.at}.\n\nKiểm chéo với CAD trên ${cross.platform}: **${cross.status}**. ${cross.why} Trên ${cross.other.platform}: NOT_RUN trong lần chạy này.\n\n| Ca | Kết quả | Giây | Ghi chú |\n|---|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.status} | ${r.seconds ?? ''} | ${String(r.why ?? r.what ?? `${r.passed?.length ?? 0} bước`).replaceAll('|', '/').replaceAll('\n', ' ').slice(0, 400)} |`).join('\n')}\n${rows.filter((r) => r.evidence && r.id === 'b-probe').map((r) => `\nTừng ca của CAD: \`${r.evidence.file}\`, ${r.evidence.cases} ca, hồ sơ ${r.evidence.profile}, SHA-256 \`${r.evidence.sha256}\`.\n`).join('')}\n## Chạy lại\n\nWindows:\n\n\`\`\`bat\n${commands.windows}\n\`\`\`\n\nLinux:\n\n\`\`\`sh\n${commands.linux}\n\`\`\`\n`);
console.log(`\n${report.status}. Kiểm chéo: ${cross.status}\n${join(out, 'TONG-KIEM.md')}`);
process.exitCode = { PASS: 0, FAIL: 1, BLOCKED: 3 }[report.status];
