#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// TEST ONLY. Máy chủ giả đứng chỗ cad3d-mcp để thử màn "Thiết kế tham số" trước khi có CAD3D thật.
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

const TOOLS = ['cad_apply', 'cad_capabilities', 'cad_compare', 'cad_create_digit', 'cad_create_lightdock', 'cad_create_model', 'cad_create_plate', 'cad_digit_frame', 'cad_evaluate', 'cad_export_verified', 'cad_import_light_trace', 'cad_import_segment_trace', 'cad_light_frame', 'cad_list_projects', 'cad_open', 'cad_preview', 'cad_propose', 'cad_save_revision', 'cad_search', 'cad_undo'];
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const answers = {
  cad_capabilities: () => ({ workbench: { url, ...(read().kinds?.length && { modelUrl: `${url}model.html` }) }, tools: TOOLS.filter((t) => t !== 'cad_create_model' || read().kinds?.length).map((name) => ({ name })), projectKinds: [{ kind: 'plate' }, ...(read().kinds ?? [])], workspace: { id: place }, dataFolder: dir, exportsFolder: join(dir, 'exports'), segmentTrace: { version: 1 }, lightTrace: { version: 1 }, contract: { schema: 'hsa.plate-approval/v1', version: 1, fieldOrigins: true, approvalInWorkbench: true, exportsApprovedOnly: true, linkedDrawing: true, imports: [] } }),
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
server.setRequestHandler(CallToolRequestSchema, ({ params: { name, arguments: args = {} } }) => {
  try {
    const value = (answers[name] ?? (() => refuse('fake', 'Máy chủ giả không có việc này.')))(args);
    return { content: [{ type: 'text', text: JSON.stringify(value) }, ...(value.image ? [{ type: 'image', mimeType: 'image/png', data: PNG.toString('base64') }] : [])] };
  } catch (error) { return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: error.code ?? 'crash', message: error.message } }) }] }; }
});
process.stdin.on('end', () => process.exit(0));
await server.connect(new StdioServerTransport());
