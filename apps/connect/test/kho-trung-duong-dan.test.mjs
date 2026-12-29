// SPDX-License-Identifier: MIT
// Vì sao trang bảo so cả workbench.url: hai kho khác nhau ở cùng đường dẫn có cùng thư mục và cùng workspace.id.
// Windows làm được điều này với ứng dụng MSIX; ở đây đổi tên thư mục giữa hai lần mở. Cần GOI là gói đã giải nén.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { TEXT } from '../site/chu.js';

function open(dir) {
  const child = spawn(join(process.env.GOI, 'ung-dung/app/cad3d/cad3d-mcp'), ['--data-dir', dir], { stdio: ['pipe', 'pipe', 'ignore'] });
  const say = (m) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  let text = '';
  const can = new Promise((done, fail) => {
    child.on('error', fail);
    child.stdout.on('data', (d) => { text += d; for (const l of text.split('\n').slice(0, -1)) { const m = JSON.parse(l); if (m.id === 2) done(m.result.structuredContent); } });
  });
  say({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'thu', version: '1' } } });
  say({ method: 'notifications/initialized' });
  say({ id: 2, method: 'tools/call', params: { name: 'cad_capabilities', arguments: {} } });
  return { can, close: () => new Promise((done) => { child.on('exit', done); child.stdin.end(); }) };
}

test('hai kho ở cùng đường dẫn trùng mã, chỉ khác địa chỉ; hai lần mở một kho thì trùng cả địa chỉ', { skip: process.env.GOI && process.platform !== 'win32' ? false : 'Cần GOI, trên Linux' }, async () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'kho-')), 'cad');
  mkdirSync(dir);
  const all = [open(dir)];
  try {
    const first = await all[0].can;
    all.push(open(dir));
    assert.equal((await all[1].can).workbench.url, first.workbench.url);
    await all.pop().close();
    renameSync(dir, `${dir}-khac`);
    mkdirSync(dir);
    all.push(open(dir));
    const other = await all[1].can;
    assert.deepEqual([other.dataFolder, other.workspace.id], [first.dataFolder, first.workspace.id]);
    assert.notEqual(other.workbench.url, first.workbench.url);
  } finally { for (const o of all) await o.close(); }
});
test('trang bảo so địa chỉ, không chỉ thư mục, ở cả hai ngôn ngữ', () => {
  for (const lang of ['vi', 'en']) assert.match(JSON.stringify(TEXT[lang]), /workbench\.url/);
});
