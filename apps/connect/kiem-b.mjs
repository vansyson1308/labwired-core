// SPDX-License-Identifier: MIT
// Kiểm gói bàn giao connect-handoff v1 hoặc v2 của CAD (agent B) bằng chính binary mà A đã dựng.
//
//   node kiem-b.mjs THƯ_MỤC_connect-handoff --goi GÓI_ĐÃ_GIẢI_NÉN [--cad CLONE_CAD3D]
//
// Mã thoát: 0 khớp, 1 sai, 3 còn điều chưa kết luận được. Lời khai trong gói không bao giờ được dùng thay cho phép kiểm:
// công cụ và khả năng được hỏi lại từ binary thật; --cad để kiểm commit và dây tổ tiên trong git.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Session } from '../machlab/mcp/integration/session.mjs';

const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { goi: { type: 'string' }, cad: { type: 'string' } } });
const [root, goi] = [positionals[0], v.goi].map((p) => p && resolve(p));
if (!root || !goi) throw new Error('Cần thư mục bàn giao và --goi');
const release = JSON.parse(readFileSync(new URL('release.json', import.meta.url), 'utf8'));
const FIELDS = ['contractVersion', 'repo', 'sourceSha', 'os', 'arch', 'buildCommand', 'artifactPaths', 'artifactHashes', 'launch', 'dataDirPolicy', 'requiredTools', 'capabilitiesSample', 'workspaceChecks', 'reviewGates', 'compatibility', 'testResults', 'blockers'];
const FIELDS2 = ['previousSourceSha', 'handoff', 'pages', 'session', 'cases', 'profiles', 'mappingFromV1'];
let worst = 0;
const say = (kind, text) => { console.log(`${kind.padEnd(8)} ${text}`); worst = kind === 'SAI' ? 1 : worst === 0 && kind === 'CHƯA RÕ' ? 3 : worst; };
const check = (ok, text, detail = '') => say(ok ? 'KHỚP' : 'SAI', ok || !detail ? text : `${text}: ${detail}`);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

if (!existsSync(join(root, 'cad-contract.json'))) { say('CHƯA RÕ', 'Chưa có cad-contract.json: B chưa xác nhận. Cặp R11 do A tự kiểm vẫn dùng được, xem docs/KET-QUA.md'); process.exit(3); }
const contract = JSON.parse(readFileSync(join(root, 'cad-contract.json'), 'utf8'));

const listed = existsSync(join(root, 'SHA256SUMS')) ? readFileSync(join(root, 'SHA256SUMS'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => /^([0-9a-f]{64}) [ *](.+)$/.exec(l)) : [];
check(listed.length > 0 && listed.every(Boolean), 'SHA256SUMS đọc được');
const inside = (p) => { const r = relative(root, resolve(root, p)); return r && !r.startsWith('..') && !/^([a-z]:|\/)/i.test(r); };
const wrong = listed.filter(Boolean).filter(([, h, p]) => !inside(p) || !existsSync(join(root, p)) || sha(join(root, p)) !== h).map((m) => m[2]);
check(!wrong.length, 'Mọi tệp đúng mã băm', wrong.join(', '));
const names = new Set(listed.filter(Boolean).map((m) => m[2].replace(/^\.\//, '')));
const loose = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).filter((f) => f !== 'SHA256SUMS' && !names.has(f));
check(!loose.length, 'Không có tệp nằm ngoài SHA256SUMS', loose.join(', '));

const two = contract.contractVersion === 2;
const must = two ? [...FIELDS, ...FIELDS2] : FIELDS;
const lacks = must.filter((f) => !(f in contract));
check(!lacks.length, `Đủ ${must.length} trường bắt buộc`, lacks.join(', '));
check([1, 2].includes(contract.contractVersion), 'contractVersion là 1 hoặc 2');
const schema = join(root, 'cad-contract.schema.json');
if (existsSync(schema)) {
  const need = createRequire(new URL('../machlab/mcp/package.json', import.meta.url));
  const [Ajv, text] = [need('ajv/dist/2020').default, JSON.parse(readFileSync(schema, 'utf8'))];
  delete text.$schema; // không tải gì từ mạng; dùng bản 2020-12 có sẵn
  const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
  check(ajv.validate(text, contract), 'Hợp đồng đúng schema đi kèm', ajv.errorsText());
} else check(false, 'Có cad-contract.schema.json');

const same = contract.sourceSha === release.cad.sha;
if (same) check(true, `Nguồn đúng commit đã ghim ${release.cad.sha}`);
else if (!/^[0-9a-f]{40}$/.test(contract.sourceSha ?? '')) check(false, 'sourceSha đủ 40 ký tự');
else if (!v.cad) say('CHƯA RÕ', `Nguồn là ${contract.sourceSha}, khác bản ghim. Thêm --cad CLONE để xem nó có phải commit con không; muốn dùng thì phải ghim lại và chạy lại toàn bộ`);
else {
  let child = false;
  try { execFileSync('git', ['-C', v.cad, 'merge-base', '--is-ancestor', release.cad.sha, contract.sourceSha], { stdio: 'ignore' }); child = true; } catch { /* không phải commit con, hoặc chưa có trong clone */ }
  check(child, 'Commit của B là con của commit đã ghim');
  if (child) say('CHƯA RÕ', 'A phải dựng lại từ commit đó và chạy lại toàn bộ trước khi ghim');
}

const bundle = JSON.parse(readFileSync(join(goi, 'phat-hanh.json'), 'utf8'));
check(bundle.cad.sha === release.cad.sha, 'Gói của A dựng từ commit CAD đã ghim');
const hashes = JSON.stringify(contract.artifactHashes ?? {});
const mine = bundle.programs.find((p) => /cad3d-mcp(\.exe)?$/.test(p.path));
if (same) say(hashes.includes(mine.sha256) ? 'KHỚP' : 'CHƯA RÕ', hashes.includes(mine.sha256) ? 'Binary của A trùng byte với binary của B' : 'Binary của A và B khác byte. Hợp đồng cho phép khi dựng ở hai máy; phần dưới hỏi trực tiếp binary của A');

const temp = mkdtempSync(join(tmpdir(), 'kiem-b-'));
const cad = new Session('cad', { command: join(goi, mine.path), args: ['--data-dir', join(temp, 'kho')], cwd: temp }, { log: join(temp, 'cad.txt'), timeoutMs: 60000 });
try {
  await cad.open();
  const real = new Set((await cad.client.listTools()).tools.map((t) => t.name));
  const need = (contract.requiredTools ?? []).map((t) => t.name ?? t);
  check(need.length > 0 && need.every((n) => real.has(n)), `Binary có đủ ${need.length} công cụ B yêu cầu`, need.filter((n) => !real.has(n)).join(', '));
  const { images: _i, ...can } = await cad.call('cad_capabilities');
  const keys = Object.keys(contract.capabilitiesSample?.capabilities ?? contract.capabilitiesSample ?? {}).filter((k) => !(k in can));
  check(!keys.length, 'Khả năng B khai đều có trong câu trả lời thật', keys.join(', '));
  check(Boolean(can.workspace?.id), 'Binary trả workspace.id');
  if (two) {
    // Mã phiên phải là của chính bàn làm việc đang trả lời ở địa chỉ mà binary nêu.
    const { run, url } = can.workbench ?? {};
    const meta = url && new URL(url).hostname === '127.0.0.1' ? await (await fetch(new URL('api/meta', url), { signal: AbortSignal.timeout(10000) })).json() : null;
    check(typeof run === 'string' && run.length > 0 && new RegExp(contract.session?.pattern ?? '^$').test(run), 'workbench.run đúng mẫu đã hẹn');
    check(typeof run === 'string' && run === meta?.run, 'workbench.run bằng run của /api/meta');
  }
} catch (error) { check(false, 'Hỏi được binary thật', error.message); } finally { await cad.close(); rmSync(temp, { recursive: true, force: true }); }
const open = [contract.blockers ?? []].flat();
if (open.length) say('CHƯA RÕ', `B còn ${open.length} điều chặn: ${open.map((b) => b.what ?? b.title ?? b.id ?? b).join('; ').slice(0, 400)}`);
console.log(['Kết luận: khớp.', 'Kết luận: sai, không dùng gói bàn giao này.', '', 'Kết luận: chưa đủ để nói khớp.'][worst]);
process.exitCode = worst;
