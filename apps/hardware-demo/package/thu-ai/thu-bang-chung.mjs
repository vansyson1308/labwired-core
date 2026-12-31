// SPDX-License-Identifier: MIT
// Gom bằng chứng của một lượt thử AI, đã lọc. Chỉ đọc kho thiết kế qua MCP, và chỉ mở nhật
// ký Claude Code hay Codex khi bạn tự đưa đường dẫn. Từ nhật ký chỉ lấy giờ, tên công cụ và
// các tham số trong danh sách KEEP: không lấy lời thoại, ảnh, khóa hay tệp nào khác.
// Không gửi gì đi đâu.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const text = { type: 'string' };
const { values, positionals } = parseArgs({ allowPositionals: true, options: { claude: text, codex: text, out: text, app: text } });
if (!positionals.length || positionals.some((p) => !/^p-[0-9a-f]+$/.test(p))) { console.error('Cần ID dự án, ví dụ p-0123456789ab. Xem ID ở màn Dự án.'); process.exit(2); }
const app = resolve(values.app ?? join(import.meta.dirname, '../Hardware-Studio-AI'));
const code = join(app, 'app/lab/apps');
const { readApproval, readContract, readOrigins } = await import(pathToFileURL(join(code, 'hardware-demo/contract.mjs')));
const { FIGURES } = await import(pathToFileURL(join(code, 'hardware-demo/workshop.mjs')));
const { servers, studioProgram, workspace } = await import(pathToFileURL(join(code, 'hardware-demo/layout.mjs')));
const { Session } = await import(pathToFileURL(join(code, 'machlab/mcp/integration/session.mjs')));
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

const KEEP = ['project', 'proposal', 'version', 'revision', 'contentHash', 'from', 'to', 'fromRevision', 'set', 'unlock', 'trace', 'sample', 'digits', 'sha256'];
/** Lời gọi tới hai máy chủ của ứng dụng, ở bất kỳ tầng nào của một dòng nhật ký. */
export function toolCalls(jsonl) {
  const calls = [];
  const walk = (value, at) => {
    if (!value || typeof value !== 'object') return;
    const name = typeof value.name === 'string' && /hardware-studio-(?:cad|lab)/.test(value.name) ? value.name
      : typeof value.server === 'string' && /^hardware-studio-(?:cad|lab)$/.test(value.server) && typeof value.tool === 'string' ? `${value.server}.${value.tool}` : null;
    if (name) {
      let args = value.input ?? value.arguments ?? {};
      if (typeof args === 'string') try { args = JSON.parse(args); } catch { args = {}; }
      calls.push({ at, tool: name, args: Object.fromEntries(Object.entries(args ?? {}).filter(([k]) => KEEP.includes(k))) });
      return;
    }
    for (const inner of Object.values(value)) walk(inner, at);
  };
  for (const line of jsonl.split('\n')) if (line.trim()) try { const row = JSON.parse(line); walk(row, row.timestamp ?? null); } catch { /* dòng viết dở */ }
  return calls;
}

const { cad } = servers();
const place = workspace();
const temp = mkdtempSync(join(tmpdir(), 'bang-chung-'));
const session = new Session('bang-chung', { ...cad, cwd: temp }, { log: join(temp, 'mcp.txt'), timeoutMs: 30000, name: 'thu-bang-chung' });
const evidence = { schema: 'hardware-studio.ai-trial-evidence', at: new Date().toISOString(), package: {}, projects: [], clients: {} };
try {
  const manifest = JSON.parse(readFileSync(join(app, 'release-manifest.json'), 'utf8'));
  evidence.package = { version: manifest.version, labwired: manifest.labwired.sha, cad3d: manifest.cad3d.sha, build: manifest.build.id, sums: sha256(readFileSync(join(app, 'SHA256SUMS'))) };
  await session.open();
  const can = await session.call('cad_capabilities');
  evidence.dataFolder = can.dataFolder;
  evidence.contract = readContract(can);
  const drawings = existsSync(place.links) ? JSON.parse(readFileSync(place.links, 'utf8')).drawings : [];
  for (const id of positionals) {
    const o = await session.call('cad_open', { project: id });
    const drawing = drawings.find((d) => d.project === id);
    const approval = readApproval(o);
    evidence.projects.push({
      project: id, version: o.version, contentHash: o.contentHash, spec: o.draft.spec, origins: readOrigins(o, Object.keys(FIGURES)), approval: approval.draft, volumeMm3: o.evaluation.expectedVolumeMm3,
      holes: o.evaluation.holes.map(({ id: hole, x, y, d }) => ({ hole, x, y, d })),
      revisions: o.revisions.map(({ id: revision, contentHash, createdAt, passes }) => ({ revision, contentHash, createdAt, passes, approval: approval.revisions[revision] })),
      exports: o.exports.map(({ revision, fileName, packageSha256 }) => {
        const file = join(can.exportsFolder, fileName);
        if (!existsSync(file)) return { revision, packageSha256, onDisk: false };
        let verify = 'đạt';
        try { execFileSync(studioProgram(cad.command), ['verify', file], { stdio: 'pipe', windowsHide: true }); } catch (error) { verify = `hỏng, mã ${error.status}`; }
        return { revision, packageSha256, onDisk: sha256(readFileSync(file)) === packageSha256, verify };
      }),
      drawing: drawing ? { sha256: drawing.sha256, linkedBy: drawing.linkedBy } : null,
      changes: o.recentChanges.map(({ at, by, version }) => ({ at, by, version })),
    });
  }
} finally { await session.close(); }
for (const client of ['claude', 'codex']) {
  if (!values[client]) continue;
  const calls = toolCalls(readFileSync(resolve(values[client]), 'utf8'));
  evidence.clients[client] = { log: basename(values[client]), calls };
}

const out = resolve(values.out ?? join(import.meta.dirname, `bang-chung-${evidence.at.replace(/\D/g, '').slice(0, 14)}`));
mkdirSync(out, { recursive: true });
// Đường dẫn trong thư mục nhà có tên người dùng Windows.
const home = homedir();
const hidden = [JSON.stringify(home).slice(1, -1), home].reduce((s, h) => s.replaceAll(h, '%USERPROFILE%'), JSON.stringify(evidence, null, 2));
writeFileSync(join(out, 'bang-chung.json'), `${hidden}\n`);
rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`Đã ghi ${join(out, 'bang-chung.json')}. Mở ra đọc trước khi gửi cho ai.`);
for (const p of evidence.projects) console.log(`${p.project}: phiên bản ${p.version}, ${p.revisions.map((r) => `${r.revision} ${r.contentHash.slice(0, 12)}`).join(', ') || 'chưa có mốc'}; ${p.exports.map((e) => `${e.revision} verify ${e.verify ?? 'thiếu tệp'}`).join(', ') || 'chưa xuất'}`);
if (!evidence.contract.ok) console.log(`CAD3D của gói chưa đủ hợp đồng duyệt: thiếu ${evidence.contract.missing.join(', ')}. Lượt này không dùng để nghiệm thu việc duyệt.`);
if (!Object.keys(evidence.clients).length) console.log('Không kèm nhật ký client nào: chỉ có trạng thái kho. Thêm --claude hoặc --codex, một cái là đủ.');
for (const [client, { calls }] of Object.entries(evidence.clients)) console.log(`${client}: ${calls.length} lời gọi tới máy chủ của ứng dụng${calls.length ? '' : ' (không thấy; kiểm lại tệp nhật ký)'}`);
