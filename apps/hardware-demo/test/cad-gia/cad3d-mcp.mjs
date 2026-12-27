#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// TEST ONLY. Máy chủ giả đứng chỗ cad3d-mcp để thử màn "Thiết kế tham số" và "Chuyển động" trước khi có CAD3D thật.
// Không nằm trong gói, không dựng hình, không kiểm gì. Đạt với nó KHÔNG nói gì về CAD3D: hình học,
// duyệt và xuất thật chỉ được thử trong e2e với đúng commit của cad3d.
//
// Trạng thái nằm trong tệp gia.json của --data-dir; phép thử sửa tệp đó để đóng vai client ngoài
// hay người duyệt. Dạng câu trả lời là ví dụ thật trong hợp đồng của CAD3D, chép ở hop-dong-r8.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const mcp = createRequire(new URL('../../../machlab/mcp/package.json', import.meta.url));
const load = (name) => import(pathToFileURL(mcp.resolve(`@modelcontextprotocol/sdk/${name}`)).href);
const [{ Server }, { StdioServerTransport }, { CallToolRequestSchema, ListToolsRequestSchema }] = await Promise.all(['server/index.js', 'server/stdio.js', 'types.js'].map(load));

const dir = process.argv[process.argv.indexOf('--data-dir') + 1];
mkdirSync(dir, { recursive: true });
const file = join(dir, 'gia.json');
const KIND = { kind: 'parametric', schema: 'hsa.parametric-model/v1', parameterKinds: [{ kind: 'length', unit: 'mm' }, { kind: 'angle', unit: 'deg' }, { kind: 'count', unit: '1' }, { kind: 'number', unit: '1' }], notChecked: ['Độ bền, tải trọng và vật liệu'] };
const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { projects: [], kinds: [KIND] });
const place = createHash('sha256').update(dir).digest('hex').slice(0, 16);
const run = `gia-${process.pid}`;
const PNG = readFileSync(new URL('../../package/Ban-ve-mau/HS-06.png', import.meta.url));

const web = createServer((req, res) => res.setHeader('content-type', 'application/json').end(JSON.stringify(req.url === '/api/meta' ? { place, run } : { project: { sample: false } })));
await new Promise((done) => { web.listen(0, '127.0.0.1', done); });
const url = `http://127.0.0.1:${web.address().port}/`;

const TOOLS = ['cad_apply', 'cad_capabilities', 'cad_compare', 'cad_create_digit', 'cad_create_lightdock', 'cad_create_model', 'cad_create_plate', 'cad_digit_frame', 'cad_evaluate', 'cad_export_verified', 'cad_import_light_trace', 'cad_import_segment_trace', 'cad_light_frame', 'cad_list_projects', 'cad_motion_scan', 'cad_motion_solve', 'cad_open', 'cad_path_check', 'cad_preview', 'cad_propose', 'cad_save_revision', 'cad_search', 'cad_undo'];
const can = (t) => (t === 'cad_create_model' ? read().kinds?.length : t === 'cad_path_check' ? read().kinds?.some((k) => k.path) : !t.startsWith('cad_motion') || read().kinds?.some((k) => k.motion));
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const NOT_CHECKED = ['Lực và ma sát'];
/**
 * Tư thế GIẢ: ba phép nhân vô nghĩa, cố ý không giống cơ cấu nào, để không ai lấy làm bằng chứng động học.
 * Dạng thì theo hsa.motion-result/v1. `fake` trong gia.json chỉnh được: `slow` chờ bao lâu, `wrongAngle`/`wrongModel`
 * trả nhầm, `unsolved` góc nào không có tư thế, `answer` đè lên cả câu trả lời để thử câu trả lời sai dạng.
 */
const fakePose = (p, angle, geometry) => {
  const at = p.fake?.wrongAngle ? angle + 1 : angle;
  const met = geometry ? { clear: angle !== 90, pairsInAll: 1, near: [{ a: 'p', b: 'q', contact: angle === 90 ? 'overlapping' : 'apart', gapMm: angle === 90 ? null : 1 }], interfering: Number(angle === 90), problems: angle === 90 ? [{ code: 'interference', severity: 'error', reason: 'p và q lấn vào nhau.' }] : [] } : null;
  if (p.fake?.unsolved?.includes(angle)) return { angle: at, solved: false, geometry: null, problem: { code: 'no_solution', severity: 'error', path: 'motion.joints', reason: 'Không có tư thế (giả).', remedy: '', object: { kind: 'motion', id: '' } } };
  return { angle: at, seconds: 0, solved: true, residualMm: 0, residualDeg: 0, rotationError: 0, leastSingularValue: 1, limits: angle > 300 ? 'exceeded' : 'within', geometry: met,
    joints: [{ id: 'r', value: angle, unit: 'deg', residualMm: 0, residualDeg: 0, pastBound: 0 }, { id: 's', value: angle / 10, unit: 'mm', residualMm: 0, residualDeg: 0, pastBound: Math.max(0, angle / 10 - 30) }],
    probes: Object.keys(p.draft.model.motion.probes).map((id, i) => ({ id, world: [angle / 10 + i, i - angle / 20, 5], ...(p.draft.model.target && { at: [angle / 10 + i, 1 + i - angle / 20, 5] }) })) };
};
const moving = async ({ project, contentHash }) => {
  const p = answers.cad_open({ project });
  if (p.fake?.slow) await new Promise((done) => { setTimeout(done, p.fake.slow); });
  if (contentHash !== undefined && p.contentHash !== contentHash) refuse('stale_content', 'Nội dung đã đổi so với bản đang hỏi.');
  return p;
};
const answers = {
  cad_motion_solve: async (a) => {
    const p = await moving(a);
    const poses = a.angles.map((g) => fakePose(p, g, a.geometry));
    const solved = poses.every((x) => x.solved) && p.evaluation.motion.kinematicSolved;
    return { schema: 'hsa.motion-result/v1', project: a.project, of: 'draft', outdated: false, version: p.version, contentHash: p.fake?.wrongModel ? 'f'.repeat(64) : p.contentHash, status: p.status, problems: [],
      asked: { count: poses.length, offset: 0, given: poses.length, next: null }, poses, notChecked: NOT_CHECKED,
      mechanism: { solver: 'gia', ...p.evaluation.motion, joints: [{ id: 'r', type: 'revolute', unit: 'deg', min: null, max: null, between: ['khung', 'rotor'] }, { id: 's', type: 'prismatic', unit: 'mm', min: 0, max: 30, between: ['khung', 'truotA'] }] },
      states: { kinematicSolved: solved, geometryVerified: Boolean(a.geometry) && poses.every((x) => x.geometry?.clear), pathCoverage: 'none', commandSource: 'request', physicallyMeasured: false }, ...p.fake?.answer };
  },
  cad_motion_scan: async (a) => {
    if (a.cancel) return { schema: 'hsa.motion-result/v1', scan: { id: a.scan, state: 'canceled', progress: 0 }, result: null };
    const p = await moving(a);
    const [from, to] = a.scan ? a.scan.split('-').slice(1).map(Number) : [a.from, a.to];
    const at = { id: `s-${from}-${to}`, contentHash: p.contentHash, from, to, seconds: 0, why: null };
    // Lần hỏi đầu còn đang quét, hỏi tiếp bằng mã thì xong.
    const done = Boolean(a.scan);
    return { schema: 'hsa.motion-result/v1', project: p.project, version: p.version, contentHash: p.contentHash, isDraft: true, scan: { ...at, state: done ? 'done' : 'running', progress: done ? 1 : 0.4 },
      result: done ? { schema: 'hsa.motion-scan/v1', scanner: 'gia', contentHash: p.contentHash, from, to, driverRange: [0, 360], wholeRange: from === 0 && to === 360, coverage: 'partial', verdict: 'overlap', counts: { pairs: 1, clear: 0, contact: 0, touching: 0, inconclusive: 0, overlap: 1 }, unproved: { intervals: 3, degrees: 0.01 }, noPose: [], withoutSolid: [], joints: [], problems: [], notChecked: NOT_CHECKED,
        pairs: [{ a: 'p', b: 'q', status: 'overlap', gapAtLeastMm: null, overlaps: [{ first: [88, 88.1], last: [91.9, 92], witness: 90, sharedMm3: 2 }], intervals: [], touches: null, unproved: { intervals: 3, degrees: 0.01 } }], ...p.fake?.sweep } : null };
  },
  cad_path_check: async (a) => { const p = await moving(a); return { proof: { ...p.fake.proof, contentHash: p.contentHash }, ...(p.fake.scope && { scope: { ...p.fake.scope, contentHash: p.contentHash } }) }; },
  cad_capabilities: () => ({ workbench: { url, ...(read().kinds?.length && { modelUrl: `${url}model.html` }) }, tools: TOOLS.filter(can).map((name) => ({ name })), projectKinds: [{ kind: 'plate' }, ...(read().kinds ?? [])], workspace: { id: place }, dataFolder: dir, exportsFolder: join(dir, 'exports'), segmentTrace: { version: 1 }, lightTrace: { version: 1 }, contract: { schema: 'hsa.plate-approval/v1', version: 1, fieldOrigins: true, approvalInWorkbench: true, exportsApprovedOnly: true, linkedDrawing: true, imports: [] } }),
  cad_list_projects: () => ({ projects: read().projects.map(({ project, kind, name, version, contentHash }) => ({ project, kind, name, version, contentHash })) }),
  cad_open: ({ project }) => { const p = read().projects.find((x) => x.project === project) ?? refuse('notFound', 'Không có dự án này.'); return { savedAt: '2026-12-26T00:00:00Z', revisions: [], exports: [], recentChanges: [], ...p, approval: p.approval && { ...p.approval, page: `${url}model.html#project=${project}&approve=draft` } }; },
  cad_preview: ({ project }) => ({ contentHash: answers.cad_open({ project }).contentHash, image: true }),
  cad_save_revision: ({ project, contentHash, name }) => {
    const all = read();
    const p = all.projects.find((x) => x.project === project);
    if (p.approval?.state !== 'approved') refuse('approval_required', 'Chưa duyệt.');
    const id = `R${(p.revisions ??= []).length + 1}`;
    p.revisions.push({ id, name, contentHash, createdAt: '2026-12-26T00:00:00Z', approval: { state: 'approved', contentHash } });
    writeFileSync(file, JSON.stringify(all));
    return { revision: id };
  },
};
const server = new Server({ name: 'cad3d-gia-TEST-ONLY', version: '0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS.map((name) => ({ name, inputSchema: { type: 'object' } })) }));
server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: args = {} } }) => {
  try {
    const value = await (answers[name] ?? (() => refuse('fake', 'Máy chủ giả không có việc này.')))(args);
    return { content: [{ type: 'text', text: JSON.stringify(value) }, ...(value.image ? [{ type: 'image', mimeType: 'image/png', data: PNG.toString('base64') }] : [])] };
  } catch (error) { return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: error.code ?? 'crash', message: error.message } }) }] }; }
});
process.stdin.on('end', () => process.exit(0));
await server.connect(new StdioServerTransport());
