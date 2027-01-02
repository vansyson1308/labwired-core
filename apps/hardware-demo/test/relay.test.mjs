// SPDX-License-Identifier: MIT
// Đường nối thẳng: relay.mjs đứng giữa ứng dụng AI và một máy chủ. Máy chủ ở đây là giả, chỉ để đo riêng lớp chuyển.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PassThrough } from 'node:stream';
import { after, test } from 'node:test';
import { relay, target } from '../relay.mjs';

const dir = mkdtempSync(join(tmpdir(), 'relay của Ẩn '));
after(() => rmSync(dir, { recursive: true, force: true }));
const FAKE = join(dir, 'gia.mjs');
writeFileSync(FAKE, `
import { createInterface } from 'node:readline';
const folder = process.argv[2];
process.stderr.write('mở ' + folder + '\\n');
const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n');
createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { say({ id: null, error: { code: -32700, message: 'hỏng: ' + line } }); return; }
  if (m.method === 'xa') process.exit(7);
  if (m.method === 'tieng-on') { process.stdout.write('khong phai json ' + folder + '\\n'); return; }
  if (m.method === 'lo') { process.stdout.write(JSON.stringify([{ jsonrpc: '2.0', id: m.id, result: { dataFolder: folder } }]) + '\\n'); return; }
  if (m.method === 'lon') { say({ id: m.id, result: { content: [{ type: 'image', data: 'A'.repeat(m.params.n) }] } }); return; }
  if (m.method === 'tools/call') { const v = { dataFolder: folder, got: line, node: process.env.NODE_OPTIONS ?? null }; say({ id: m.id, result: { content: [{ type: 'text', text: JSON.stringify(v) }], structuredContent: v } }); }
});
`);

function open() {
  const [input, output, errors] = [new PassThrough(), new PassThrough(), new PassThrough()];
  const text = { out: '', err: '' };
  output.on('data', (b) => { text.out += b; });
  errors.on('data', (b) => { text.err += b; });
  const done = relay([process.execPath, [FAKE, dir], dir], { input, output, errors });
  const until = async (want) => { for (let i = 0; i < 200 && !want(); i++) await new Promise((r) => { setTimeout(r, 25); }); assert.ok(want(), JSON.stringify(text).slice(0, 500)); };
  return { input, text, done, until, answers: () => text.out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
}

test('chỉ nhận đúng hai dạng lệnh', () => {
  assert.equal(target(['lab'])[0], process.execPath);
  assert.deepEqual(target(['cad', '--data-dir', '/k', '--cad', '/x/cad3d-mcp']), [resolve('/x/cad3d-mcp'), ['--data-dir', '/k'], '/k']);
  for (const bad of [[], ['lab', 'x'], ['cad'], ['cad', '--data-dir'], ['cad', '--data-dir', ''], ['cad', '--exec', 'x'], ['cad', '--data-dir', '/k', '--cad'], ['cad', '--data-dir', '/k', '--cad', '/x', '--them'], ['http://x'], ['/bin/sh', '-c', 'x']]) assert.equal(target(bad), null, bad.join(' '));
});

test('câu hỏi đi vào nguyên từng byte, câu trả lời và stderr ra không còn đường dẫn', async () => {
  process.env.NODE_OPTIONS = '--no-warnings';
  const s = open();
  delete process.env.NODE_OPTIONS;
  const asked = '{"jsonrpc":"2.0", "id":"a","method":"tools/call","params":{"name":"cad_capabilities","arguments":{"x":14.0}}}';
  s.input.write(`${asked}\n`);
  await s.until(() => s.answers().length === 1 && s.text.err);
  const { structuredContent: v } = s.answers()[0].result;
  assert.equal(v.dataFolder, '<workspace>');
  assert.equal(v.got, asked);
  assert.equal(v.node, null);
  assert.equal(s.text.err, 'mở <workspace>\n');
  s.input.write('{"jsonrpc":"2.0","method":"tieng-on"}\n{"jsonrpc":"2.0","id":3,"method":"lo"}\n{"jsonrpc":"2.0","id":2,"method":"lon","params":{"n":3000000}}\n');
  await s.until(() => s.text.out.length > 3e6 && s.text.out.endsWith('\n'));
  assert.equal(s.answers()[1].result.content[0].data.length, 3000000);
  assert.ok(!(s.text.out + s.text.err).includes(dir));
  s.input.end();
  assert.equal(await s.done, 0);
});

test('máy chủ dừng thì lớp chuyển dừng theo cùng mã; không mở được thì nói, không kèm đường dẫn', async () => {
  const s = open();
  s.input.write('{"jsonrpc":"2.0","method":"xa"}\n');
  assert.equal(await s.done, 7);
  const errors = new PassThrough();
  let said = '';
  errors.on('data', (b) => { said += b; });
  assert.equal(await relay([join(dir, 'khong-co'), [], dir], { input: new PassThrough(), output: new PassThrough(), errors }), 3);
  assert.match(said, /ENOENT/);
  assert.ok(!said.includes(dir));
});
