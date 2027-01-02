// SPDX-License-Identifier: MIT
// Biên nhận của launcher, chương trình trùng tên trong Path, và hai bản plugin thử.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { launcherFile, onPath, putLauncher, receiptOf, takeLauncher } from '../installer/lenh.mjs';
import { NAME, trials } from '../plugins/dung.mjs';
import { EXE, windows } from '../../hardware-demo/personal/place.mjs';

const made = (t) => { const d = mkdtempSync(join(tmpdir(), 'lenh của Ẩn ')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const put = (file, text) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, text); };
const kitIn = (home, kit) => {
  const at = join(home, 'cong-cu', kit);
  put(join(at, `node${EXE}`), 'node');
  put(join(at, 'bo-cai/apps/connect/mcpb/index.mjs'), 'cửa nối');
  put(join(at, 'bo-cai/docs/DOC.md'), 'tài liệu');
  return at;
};

test('biên nhận có Node và mọi tệp mã của bộ, đúng SHA-256, đường dẫn tính từ bộ', (t) => {
  const home = made(t);
  const at = kitIn(home, '0.1.0-a');
  const sum = (x) => createHash('sha256').update(x).digest('hex');
  assert.equal(receiptOf(at, '0.1.0-a'), `0.1.0-a\n${sum('node')}  node${EXE}\n${sum('cửa nối')}  bo-cai/apps/connect/mcpb/index.mjs\n`);
  const from = join(home, 'goi', `x${EXE}`);
  put(from, 'lệnh');
  assert.match(putLauncher({ home, kit: '0.1.0-a', from }), /Lệnh cho plugin/);
  assert.equal(readFileSync(join(home, 'bin/bien-nhan.txt'), 'utf8'), receiptOf(at, '0.1.0-a'));
  assert.equal(readFileSync(join(home, 'bin/ban.txt'), 'utf8'), '0.1.0-a\n');
  assert.deepEqual(readdirSync(join(home, 'bin')).filter((n) => /\.moi$/.test(n)), []);
});

test('tên lệnh trong Path: tệp đầu tiên quyết định, kể cả khi nó không phải của Studio', (t) => {
  const home = made(t);
  put(launcherFile(home), 'của Studio');
  const other = join(home, 'cho khac');
  const theirs = join(other, windows ? 'hardware-ai-studio-mcp.cmd' : 'hardware-ai-studio-mcp');
  put(theirs, 'của ai đó');
  const see = (...dirs) => onPath({ home, env: { PATH: dirs.join(delimiter), PATHEXT: '.COM;.EXE;.BAT;.CMD' } });
  assert.deepEqual(see(), { first: null, ours: false });
  assert.deepEqual(see(join(home, 'bin'), other), { first: launcherFile(home), ours: true });
  assert.equal(see(other, join(home, 'bin')).ours, false);
  assert.equal(see(other, join(home, 'bin')).first.toLowerCase(), theirs.toLowerCase());
});

test('gỡ lệnh: bỏ Path trước, chỉ xóa tệp của Studio, không bỏ được thì nói', (t) => {
  const from = join(made(t), `goc${EXE}`);
  put(from, 'lệnh');
  const place = () => { const home = made(t); put(launcherFile(home), 'của Studio'); for (const n of ['ban.txt', 'bien-nhan.txt', 'hardware-ai-studio-mcp.cu-123']) put(join(home, 'bin', n), 'x'); return home; };
  const calls = [];
  const path = (status) => (file) => { calls.push(file); return { status, stderr: status ? 'bị chặn' : '' }; };
  const a = place();
  assert.match(takeLauncher({ home: a, from, path: path(0) }), /^Đã bỏ .* Đã gỡ lệnh/);
  assert.ok(!existsSync(join(a, 'bin')) && calls[0] === launcherFile(a));
  const b = place();
  put(join(b, 'bin/cua-toi.txt'), 'của người dùng');
  const said = takeLauncher({ home: b, from, path: path(1) });
  assert.match(said, /Chưa bỏ được .*bị chặn/);
  assert.match(said, /không phải của Studio/);
  assert.deepEqual(readdirSync(join(b, 'bin')), ['cua-toi.txt']);
  const c = made(t); // tệp lệnh đã mất nhưng mục trong Path vẫn phải được bỏ, bằng bản trong bộ công cụ
  assert.match(takeLauncher({ home: c, from, path: path(0) }), /^Đã bỏ .*Không có lệnh/);
  assert.equal(calls.at(-1), from);
  assert.match(takeLauncher({ home: c, from: join(c, 'khong-co'), path: path(0) }), /Chưa bỏ được/);
});

test('hai bản thử: tệp vào chỉ mở launcher ở chỗ cố định, không shell, không mạng, không tìm trong Path', (t) => {
  const d = trials(join(made(t), 'thu'));
  for (const [host, at] of [['claude', 'vao-node/claude'], ['openai', 'openai-di-dong']]) {
    const text = readFileSync(join(d, at, NAME, 'server/start.mjs'), 'utf8');
    assert.ok(text.includes(`['--from', '${host}']`) && !text.includes('{{'));
    assert.doesNotMatch(text.replace(/^\/\/.*$/gm, ''), /shell|https?:|fetch|exec|PATH\b|eval|readdir/);
  }
  const root = JSON.parse(readFileSync(join(d, 'openai-di-dong', NAME, 'plugin.json'), 'utf8'));
  assert.equal(root.extensions['com.openai'].requires_local_executor, true);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(d, 'openai-di-dong', NAME, 'mcp.json'), 'utf8')).mcpServers), ['studio']);
});
