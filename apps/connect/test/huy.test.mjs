// SPDX-License-Identifier: MIT
// Hủy lệnh qua cửa nối và qua relay. Máy chủ ở đây là giả, để đặt được đúng thời điểm ghi, hủy và trả lời muộn.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { after, test } from 'node:test';
import { relay } from '../../hardware-demo/relay.mjs';
import { Gateway, STATUS } from '../mcpb/index.mjs';

const dir = mkdtempSync(join(tmpdir(), 'hủy '));
after(() => rmSync(dir, { recursive: true, force: true }));
const FAKE = join(dir, 'gia.mjs');
writeFileSync(FAKE, `
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
let slow = 0;
process.stdin.on('end', () => { if (slow) setTimeout(() => { appendFileSync(process.argv[2], JSON.stringify({ method: 'ghi-xong' }) + '\\n'); process.exit(0); }, slow); });
const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n');
const tool = (name, readOnlyHint) => ({ name, inputSchema: { type: 'object' }, annotations: { readOnlyHint } });
createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  appendFileSync(process.argv[2], line + '\\n');
  if (m.method === 'initialize') say({ id: m.id, result: { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'gia', version: '1' } } });
  if (m.method === 'tools/list') say({ id: m.id, result: { tools: [tool('ghi', false), tool('doc', true)] } });
  if (m.method !== 'tools/call') return;
  const how = m.params.arguments.how;
  if (how === 'chet') process.exit(9);
  if (how === 'cham') { slow = 4500; return; }
  if (how === 'im') return;
  const v = { project: 'l-1', version: 3, contentHash: 'abc', exported: process.argv[3] + '/exports/x.zip' };
  setTimeout(() => say(how === 'loi' ? { id: m.id, error: { code: -32603, message: 'canceled by the client' } } : { id: m.id, result: { content: [{ type: 'text', text: JSON.stringify(v) }], structuredContent: v } }), how === 'nhanh' ? 0 : 80);
});
`);
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
let runs = 0;
async function open() {
  const [log, heard] = [join(dir, `${runs += 1}.txt`), []];
  writeFileSync(log, '');
  const gate = new Gateway((text) => heard.push(JSON.parse(text)), { version: 'thử', given: { v: { id: 'thử', lab: null, cad: null }, data: dir, servers: { cad: { command: process.execPath, args: [FAKE, log, dir] } } } });
  gate.hello = { protocolVersion: '2025-06-18', clientInfo: { name: 'thử', version: '1' } };
  await gate.connect();
  const call = (id, name, how) => gate.read({ id, method: 'tools/call', params: { name, arguments: { how } } });
  const cancel = (id) => gate.read({ method: 'notifications/cancelled', params: { requestId: id, reason: 'thử' } });
  const status = async () => { await gate.read({ id: 's', method: 'tools/call', params: { name: STATUS, arguments: {} } }); return JSON.parse(heard.findLast((m) => m.id === 's').result.content[0].text); };
  const sent = (method) => readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.method === method);
  return { gate, heard, call, cancel, status, sent };
}

test('lệnh ghi đã xong trước khi lệnh hủy tới: không trả lời client, nhưng nói rõ là đã ghi', async () => {
  const c = await open();
  const going = c.call(1, 'ghi', 'muon');
  c.cancel(1); c.cancel(1);
  const first = await c.status();
  assert.deepEqual(first.unsettledWrites.map((u) => [u.tool, u.why, u.outcome]), [['ghi', 'cancelled', 'unknown']]);
  assert.match(first.unsettledWrites[0].say, /not known whether.*Do not repeat/s);
  await going;
  assert.equal(c.heard.filter((m) => m.id === 1).length, 0);
  const [row] = (await c.status()).unsettledWrites;
  assert.deepEqual([row.outcome, row.project, row.version, row.contentHash], ['completed', 'l-1', 3, 'abc']);
  assert.equal(row.exported, undefined);
  const cancels = c.sent('notifications/cancelled');
  assert.deepEqual([cancels.length, cancels[0].params.requestId], [1, c.sent('tools/call')[0].id]);
  assert.equal(c.sent('tools/call').length, 1, 'Cửa nối không được tự gọi lại');
  await c.gate.close();
});

test('máy chủ nói "canceled" hoặc im lặng thì vẫn là chưa rõ, không thành "không thay đổi"', async () => {
  for (const how of ['loi', 'im']) {
    const c = await open();
    c.call(1, 'ghi', how);
    c.cancel(1);
    await pause(150);
    const said = await c.status();
    assert.equal(said.unsettledWrites[0].outcome, 'unknown', how);
    assert.doesNotMatch(JSON.stringify(said), /nothing was changed|chưa có gì (đổi|được ghi)/i);
    assert.equal(c.sent('tools/call').length, 1);
    await c.gate.close();
  }
});

test('máy chủ chết giữa lệnh ghi: báo chưa rõ và không tự gọi lại; lệnh đọc thì không vào danh sách', async () => {
  const c = await open();
  await c.call(1, 'ghi', 'chet');
  assert.match(c.heard.find((m) => m.id === 1).error.message, /Do not repeat it/);
  assert.equal(c.sent('tools/call').length, 1);
  assert.deepEqual((await c.status()).unsettledWrites.map((u) => u.why), ['server-stopped']);
  // Hủy trong lúc máy chủ đang mở lại: lệnh chưa rời cửa nối nên không được gửi đi nữa.
  const late = c.call(2, 'ghi', 'nhanh');
  c.cancel(2);
  await late;
  assert.equal(c.sent('tools/call').length, 1);
  assert.equal(c.heard.filter((m) => m.id === 2).length, 0);
  c.call(3, 'doc', 'im'); c.cancel(3);
  assert.equal((await c.status()).unsettledWrites.length, 1);
  await c.call(4, 'ghi', 'nhanh');
  assert.equal(c.heard.find((m) => m.id === 4).result.structuredContent.version, 3);
  assert.equal((await c.status()).unsettledWrites.length, 1);
  await c.gate.close();
});

test('nối thẳng qua relay: lệnh hủy đi nguyên vẹn, câu trả lời muộn vẫn được che', async () => {
  const log = join(dir, 'relay.txt');
  writeFileSync(log, '');
  const [input, output] = [new PassThrough(), new PassThrough()];
  let text = '';
  output.on('data', (b) => { text += b; });
  const done = relay([process.execPath, [FAKE, log, dir], dir], { input, output, errors: new PassThrough() });
  const hủy = '{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":1,"reason":"thử"}}';
  input.write(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"cad_export_verified","arguments":{"how":"muon"}}}\n${hủy}\n`);
  for (let i = 0; i < 100 && !text; i += 1) await pause(20);
  assert.ok(text.includes('"version":3') && !text.includes(dir), text);
  assert.equal(readFileSync(log, 'utf8').split('\n').filter((l) => l === hủy).length, 1);
  input.end();
  assert.equal(await done, 0);
});

test('đóng cửa nối khi máy chủ còn việc dở: chờ nó ghi xong, không cắt ngang ở giây thứ ba', async () => {
  const c = await open();
  c.call(1, 'ghi', 'cham').catch(() => {});
  await pause(100);
  await c.gate.close();
  assert.equal(c.sent('ghi-xong').length, 1);
});
