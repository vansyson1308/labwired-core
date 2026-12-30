// SPDX-License-Identifier: MIT
// hsa.agent-view.v1. Kết quả mong đợi viết tay, không tính lại bằng mã đang thử. Mọi người và thư mục ở đây là giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PassThrough } from 'node:stream';
import { ownerPrompt } from '../clients.mjs';
import { AgentView, BEYOND, CONTRACT, edit, lines } from '../agent-view.mjs';

const WIN = { workspace: 'C:\\Users\\Trần Thử Ẩn\\AppData\\Local\\HardwareStudioAI\\workspaces\\v1\\cad', app: 'D:\\Ứng dụng của Ẩn\\ban\\0.1.0' };
const LIN = { workspace: '/home/tran-thu/.local/share/kho của Ẩn/cad', app: '/home/tran-thu/ung dung/0.1.0' };
const w = new AgentView(WIN);
const l = new AgentView(LIN);
const [OPEN, HIDDEN] = ['Ask the user to open Hardware AI Studio on this computer, from its own shortcut. The agent view leaves the command out.', 'The message named a place on this computer, so the agent view leaves it out. The user can read it in full in Hardware AI Studio, under the connection status.'];
const CANARY = /Trần|Ẩn|tran-thu|Tr%E1|%E1%BA%A8|\\u1ea7|Tra\u0302/i;

const answer = (value, more = {}) => JSON.stringify({ jsonrpc: '2.0', id: 7, result: { structuredContent: value, content: [{ type: 'text', text: JSON.stringify(value) }], ...more } });
const through = (view, tool, value, { args, ...more } = {}) => {
  const line = view.line(answer(value, more), { name: tool, arguments: args });
  const { result } = JSON.parse(line);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, 'hai kênh phải nói như nhau');
  return result.structuredContent;
};

const capabilities = ({ workspace, app }, s) => ({
  readOnly: false, dataFolder: workspace, exportsFolder: `${workspace}${s}exports`, workspace: { id: 'a0b1c2d3e4f50617', folder: workspace },
  workbench: { open: true, url: 'http://127.0.0.1:7413/', run: 'f0e1d2c3b4a59687', app: `${app}${s}cad3d${s}plate-studio`, startCommand: `"${app}${s}cad3d${s}plate-studio" --data-dir "${workspace}"`, lightdockUrl: 'http://127.0.0.1:7413/dock.html', digitUrl: null, modelUrl: 'http://192.168.1.9/model.html' },
  timeLimitSeconds: 120,
});

test('cad_capabilities: năm trường đường dẫn thành nhãn, mọi trường khác nguyên', () => {
  for (const [view, place, s] of [[w, WIN, '\\'], [l, LIN, '/']]) {
    const raw = capabilities(place, s);
    const got = through(view, 'cad_capabilities', raw);
    assert.deepEqual(got, {
      readOnly: false, dataFolder: '<workspace>', exportsFolder: '<exports>', workspace: { id: 'a0b1c2d3e4f50617', folder: '<workspace>' },
      workbench: { open: true, url: 'http://127.0.0.1:7413/', run: 'f0e1d2c3b4a59687', app: '<app>', startCommand: OPEN, lightdockUrl: 'http://127.0.0.1:7413/dock.html', digitUrl: null, modelUrl: '<not-local>' },
      timeLimitSeconds: 120,
    });
  }
  assert.equal(through(w, 'cad_capabilities', { workbench: { app: null } }).workbench.app, null);
  assert.ok(!('run' in through(w, 'cad_capabilities', { workbench: { open: true } }).workbench), 'không thêm mã phiên cho bản chưa có');
});

test('gói đã xuất chỉ còn tên tệp', () => {
  const id = { id: 'a-1', sha256: '0'.repeat(64), bytes: 5 };
  assert.deepEqual(through(w, 'cad_export_verified', { artifact: { ...id, file: `${WIN.workspace}\\exports\\Đèn_R1.zip` } }), { artifact: { ...id, file: '<exports>/Đèn_R1.zip' } });
  assert.deepEqual(through(l, 'cad_motion_export', { artifact: { ...id, file: '/mnt/o-khac/tran-thu/Den_R1-2.zip' } }), { artifact: { ...id, file: '<exports>/Den_R1-2.zip' } });
});

test('lỗi: thư mục, lời, lệnh mở đều sạch; mã lỗi và bản hiện tại còn nguyên', () => {
  // Máy chủ thật không gửi structuredContent kèm lỗi, nên bảng chỉ nói về chữ.
  const error = (e, args) => JSON.parse(JSON.parse(w.line(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: e }) }] } }), { name: 'cad_open', arguments: args })).result.content[0].text).error;
  assert.deepEqual(error({ code: 'shut', message: `the data folder ${WIN.workspace} is in use by a program that does not answer`, recovery: 'Tell the user what the message says.', workspace: { id: null, folder: WIN.workspace } }), {
    code: 'shut', message: 'the data folder <workspace> is in use by a program that does not answer', recovery: 'Tell the user what the message says.', workspace: { id: null, folder: '<workspace>' },
  });
  assert.equal(error({ code: 'shut', message: `${WIN.workspace} is a link to E:\\Kho của Ẩn` }).message, HIDDEN);
  assert.equal(error({ code: 'exportsFolder', message: `The package was made but not written. ${WIN.workspace}\\exports: No space left on device (os error 28)` }).message, 'The package was made but not written. <exports>: No space left on device (os error 28)');
  const closed = error({ code: 'notRunning', recovery: `Tell the user that ${WIN.app}\\cad3d\\plate-studio.exe is missing.`, startCommand: `"${WIN.app}\\x.exe" --data-dir "${WIN.workspace}"` });
  assert.deepEqual(closed, { code: 'notRunning', recovery: 'Tell the user that <app>\\cad3d\\plate-studio.exe is missing.', startCommand: OPEN });
  const conflict = { code: 'conflict', status: 409, current: 6, last: { version: 6, what: 'Đặt tên C:\\Users\\Trần Thử Ẩn\\đèn', by: 'mcp:x' } };
  assert.deepEqual(error(conflict), conflict);
  assert.equal(error({ code: 'approval_required', page: 'http://127.0.0.1:7413/approve.html#project=p-1' }).page, 'http://127.0.0.1:7413/approve.html#project=p-1');
  assert.equal(error({ code: 'approval_required', page: 'http://192.168.1.9/approve.html' }).page, '<not-local>');
  // Lỗi nhắc lại đúng điều người gọi vừa gõ: họ đã có nó, kể cả khi đó là chính thư mục kho.
  const typed = `đèn ${WIN.workspace}`;
  assert.equal(error({ code: 'notFound', message: `There is no project “${typed}”.` }, { project: typed }).message, `There is no project “${typed}”.`);
});

test('thư mục đã biết: mọi cách viết', () => {
  const esc = (t) => t.replaceAll('\\', '\\\\');
  const u = [...WIN.workspace].map((c) => (c.charCodeAt(0) > 127 ? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}` : c)).join('');
  for (const [view, said, want] of [
    [w, `${WIN.workspace}\\docks\\d-1.json: Access is denied. (os error 5)`, '<workspace>\\docks\\d-1.json: Access is denied. (os error 5)'],
    [w, WIN.workspace.toUpperCase(), '<workspace>'],
    [w, WIN.workspace.replaceAll('\\', '/'), '<workspace>'],
    [w, `{"at":"${esc(WIN.workspace)}"}`, '{"at":"<workspace>"}'],
    [w, `{"at":"${esc(esc(WIN.workspace))}"}`, '{"at":"<workspace>"}'],
    [w, u, '<workspace>'],
    [w, WIN.workspace.normalize('NFD'), '<workspace>'],
    [w, `file:///${encodeURI(WIN.workspace.replaceAll('\\', '/'))}/docks`, 'file:///<workspace>/docks'],
    [w, encodeURIComponent(WIN.workspace), '<workspace>'],
    [w, `"${WIN.app}\\node.exe" thiếu`, '"<app>\\node.exe" thiếu'],
    [l, `${LIN.workspace}/exports/x.zip: hết chỗ`, '<exports>/x.zip: hết chỗ'],
    [l, `file://${encodeURI(LIN.workspace)}`, 'file://<workspace>'],
    [l, `${LIN.workspace}2 và ${LIN.workspace}`, `${LIN.workspace}2 và <workspace>`],
  ]) assert.equal(view.places(said), want);
});

test('lời chẩn đoán có đường dẫn lạ thì thay cả câu; nhật ký thì chỉ bỏ đường dẫn', () => {
  for (const [view, said, want] of [
    [w, 'xem C:\\Users\\Trần Thử Ẩn', 'xem <path>'],
    [w, 'không mở được E:\\Bản vẽ của Ẩn\\x.json: hết chỗ', 'không mở được <path>: hết chỗ'],
    [w, 'xem “\\\\may-cua-tran-thu\\chung\\kho Ẩn” trước', 'xem “<path>” trước'],
    [l, 'không ghi được /home/tran-thu/Tài liệu/bản vẽ của Ẩn: hết chỗ', 'không ghi được <path>: hết chỗ'],
    [l, 'ở /tmp/tran-thu-1/x, rồi thử lại', 'ở <path>, rồi thử lại'],
  ]) {
    assert.equal(view.diagnostic(said), HIDDEN);
    assert.equal(view.log(said), want);
    assert.doesNotMatch(view.log(said), CANARY);
  }
  assert.equal(new AgentView({}).diagnostic('chưa cài Studio cho tài khoản này'), 'chưa cài Studio cho tài khoản này');
});

test('không đụng chữ chỉ giống đường dẫn, dữ liệu kỹ thuật và địa chỉ trong máy', () => {
  for (const text of ['shell.width/2', '40/60', '80, 51, 20', 'http://127.0.0.1:7413/dock.html#project=d-1', 'https://github.com/vansyson1308/labwired-core/tree/main', 'n/a', 'STM32F103/PB5', 'tỉ lệ 1:2', '/plate/width', 'a:\nb', 'hsa.light-trace/v1', 'mm/s', 'và/hoặc', 'cad/home']) {
    assert.equal(w.diagnostic(text), text);
    assert.equal(l.diagnostic(text), text);
    assert.equal(l.log(text), text);
  }
});

test('chữ người dùng gõ đi qua nguyên vẹn, kể cả khi trông như đường dẫn', () => {
  const name = `Đèn ${WIN.workspace}`;
  const project = { project: 'd-1', version: 3, name, draft: { note: name, spec: { rules: { source: 'C:\\xuong\\quy-tac.pdf' }, shell: { width: 80 } } }, recentChanges: [{ what: `Tạo dự án “${name}”`, by: 'mcp:x', at: '2026-12-30T01:02:03Z' }], revisions: [{ id: 'R1', name, note: name }], page: 'http://127.0.0.1:7413/dock.html#project=d-1' };
  assert.deepEqual(through(w, 'cad_open', project), project);
  const list = { projects: [{ name, page: project.page, problem: `<workspace>\\docks\\x: hỏng` }] };
  assert.deepEqual(through(w, 'cad_list_projects', { projects: [{ ...list.projects[0], problem: `${WIN.workspace}\\docks\\x: hỏng` }] }), list);
});

test('ngoài chuỗi bị thay, từng byte còn nguyên: cách viết số, thứ tự khóa, ảnh, số nguyên lớn', () => {
  const text = `{ "b": 14.0, "a":1e-7,"dataFolder" : ${JSON.stringify(LIN.workspace)}, "n": 9007199254740993, "s": "\\u00e9\\/" , "l":[0,0,1,1,0] }`;
  const png = Buffer.from(LIN.workspace.repeat(3)).toString('base64');
  const line = `{"id":1,"jsonrpc":"2.0","result":{"content":[{"type":"image","data":"${png}","mimeType":"image/png"},{"type":"text","text":${JSON.stringify(text)}}],"_meta":{"at":${JSON.stringify(LIN.app)}},"structuredContent":${text}}}`;
  const label = (t) => t.replace(JSON.stringify(LIN.workspace), '"<workspace>"');
  assert.equal(l.line(line, { name: 'cad_capabilities' }), line.replace(JSON.stringify(text), JSON.stringify(label(text))).replace(`"structuredContent":${text}`, `"structuredContent":${label(text)}`).replace(JSON.stringify(LIN.app), '"<app>"'));
  const clean = answer({ frame: { on: true, input: 51 }, samples: [80, 51, 20, 51, 80], limit: 0 });
  assert.equal(l.line(clean, { name: 'cad_light_frame' }), clean);
});

test('mọi kênh khác: lỗi JSON-RPC, lời không phải JSON, thông báo, bắt tay, danh sách công cụ, trường mới', () => {
  const at = LIN.workspace;
  const go = (m, call) => JSON.parse(l.line(JSON.stringify({ jsonrpc: '2.0', ...m }), call));
  assert.deepEqual(go({ id: 1, error: { code: -32602, message: `sai ở /var/tran-thu/x`, data: { file: `${at}/a` } } }, { name: 'cad_open' }).error, { code: -32602, message: HIDDEN, data: { file: '<workspace>/a' } });
  assert.equal(go({ id: 1, result: { isError: true, content: [{ type: 'text', text: `fault: hỏng ${LIN.app}/y, xem “E:\\đèn”` }] } }, { name: 'lab_verify' }).result.content[0].text, 'fault: hỏng <app>/y, xem “E:\\đèn”');
  assert.equal(go({ id: 1, result: { content: [{ type: 'text', text: `xong ở ${at}` }, { type: 'resource', resource: { uri: `file://${encodeURI(at)}/x` } }] } }, { name: 'cad_open' }).result.content[1].resource.uri, 'file://<workspace>/x');
  assert.deepEqual(go({ method: 'notifications/progress', params: { progressToken: 'm1', progress: 1, message: `ghi ${at}/x` } }).params, { progressToken: 'm1', progress: 1, message: 'ghi <workspace>/x' });
  assert.equal(go({ id: 0, result: { instructions: `Kho ở ${at}.` } }).result.instructions, 'Kho ở <workspace>.');
  assert.equal(go({ id: 2, result: { tools: [{ name: 'x', description: `đọc ${at}` }] } }).result.tools[0].description, 'đọc <workspace>');
  assert.equal(go({ id: 3, result: { content: [], structuredContent: { later: { cache: `${LIN.app}/z` } } } }, { name: 'cad_new' }).result.structuredContent.later.cache, '<app>/z');
  assert.throws(() => l.line('không phải JSON'));
});

test('bảng chung: mọi dòng đều có phép đổi mà lớp này làm, và câu thay lệnh mở không phải lệnh', () => {
  for (const r of CONTRACT.rows) {
    assert.ok(CONTRACT.transforms[r.transform] && r.why && r.tools.length, r.id);
    assert.ok(!['label', 'exported'].includes(r.transform) || CONTRACT.places.some((p) => p.name === r.place), r.id);
  }
  assert.equal(CONTRACT.profile, 'hsa.agent-view.v1');
  assert.equal(CONTRACT.texts.open, OPEN);
  assert.equal(CONTRACT.texts.diagnostic, HIDDEN);
  assert.doesNotMatch(CONTRACT.texts.open, /[<>"]|--/);
  assert.ok(BEYOND.design.every((p) => !CONTRACT.rows.some((r) => r.pointer === p)), 'không dòng nào của bảng nằm trong vùng chữ người dùng');
});

test('đi qua JSON lạ mà không hỏng, và cắt dòng chỉ ở \\n', async () => {
  for (const text of ['[]', '{}', ' [ ] ', '"x"', '{"a":{"b":[{},[],"\\\\"]},"":null}', '{"a\\"b":"c\\\\\\"d"}']) assert.equal(edit(text, () => undefined), text);
  assert.equal(edit('{"a":["x",{"b":"y"}]}', (path, v) => `${path.join('/')}=${v}`), '{"a":["a/0=x",{"b":"a/1/b=y"}]}');
  const s = new PassThrough();
  const got = [];
  lines(s, (x) => got.push(x));
  const bytes = Buffer.from('{"a":"x\u2028y\u0085Ẩ"}\r\n{"b":1}\nđuôi');
  for (const b of bytes) s.write(Buffer.from([b]));
  s.end();
  await new Promise((done) => { s.on('end', done); });
  assert.deepEqual(got, ['{"a":"x\u2028y\u0085Ẩ"}', '{"b":1}', 'đuôi']);
});

test('câu trả lời có ảnh lớn vẫn nhanh', () => {
  const line = answer({ contentHash: 'a' }, { content: [{ type: 'image', data: 'A'.repeat(8 << 20), mimeType: 'image/png' }, { type: 'text', text: '{"contentHash":"a"}' }] });
  const began = performance.now();
  assert.equal(w.line(line, { name: 'cad_preview' }), line);
  assert.ok(performance.now() - began < 1500);
});

test('Câu nhắc để dán vào chat không bao giờ mang đường dẫn, chỉ mang mã kho', () => {
  for (const path of ['C:\\Users\\Ân Bình\\AppData\\Local\\HardwareStudioAI\\workspaces\\v1\\cad', '/home/an/.local/share/hardware-studio-ai', 'D:kho', undefined, null]) {
    const said = ownerPrompt(path);
    assert.match(said, /đọc cho tôi workspace\.id/);
    if (path) assert.ok(!said.includes(path));
  }
  assert.match(ownerPrompt('0123456789abcdef'), /xác nhận workspace\.id là 0123456789abcdef /);
});
