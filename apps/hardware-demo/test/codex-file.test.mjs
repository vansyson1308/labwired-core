// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CodexFile } from '../personal/codex-file.mjs';

const root = mkdtempSync(join(tmpdir(), 'codex-tệp '));
after(() => rmSync(root, { recursive: true, force: true }));
const servers = { cad: { command: 'C:\\Người dùng\\cad3d-mcp.exe', args: ['--data-dir', 'C:\\Người dùng\\kho'] }, lab: { command: 'C:\\Người dùng\\node.exe', args: ['C:\\Người dùng\\server.mjs'] } };
const none = { roots: [], entries: undefined };
let turn = 0;
function make(text, policy) {
  const home = join(root, `h${turn += 1}`);
  mkdirSync(home);
  if (text !== undefined) writeFileSync(join(home, 'config.toml'), text);
  const file = join(home, 'requirements.toml');
  if (policy) writeFileSync(file, policy);
  return new CodexFile({ env: { CODEX_HOME: home }, policy: file });
}
const read = (c) => readFileSync(c.file, 'utf8');
const both = async (c, what) => { for (const k of ['cad', 'lab']) await (what === 'add' ? c.add(k, servers[k]) : c.remove(k)); };
const status = async (c, own = none) => { const s = await c.look(servers, own); return [s.cad.status, s.lab.status]; };

const rich = `# cấu hình của tôi\nmodel = "x"  # đừng đổi\n\n[projects."C:\\\\Dự án"]\ntrust_level = "trusted"\n\n[mcp_servers.khac]\ncommand = "khac"\nargs = [\n  "[mcp_servers.hardware-studio-cad]",\n]\n\n[mcp_servers.khac.env]\nKHOA = "bi-mat"\n\n[[hooks]]\nname = "a"\n# chú thích cuối\n`;

for (const [name, text] of [['đủ thứ', rich], ['xuống dòng Windows', rich.replaceAll('\n', '\r\n')], ['BOM', `\ufeff${rich}`], ['không có dòng cuối', rich.trimEnd()], ['rỗng', ''], ['chưa có tệp', undefined]]) {
  test(`thêm rồi gỡ: ${name}`, async () => {
    const c = make(text);
    const others = await c.others();
    assert.deepEqual(await status(c), ['none', 'none']);
    await both(c, 'add');
    assert.deepEqual(await status(c), ['same', 'same']);
    assert.equal(await c.others(), others);
    assert.ok(read(c).startsWith(text ?? ''), 'phần có sẵn phải còn nguyên từng byte');
    if (text?.includes('\r\n')) assert.ok(!/[^\r]\n/.test(read(c)), 'không trộn hai kiểu xuống dòng');
    await both(c, 'remove');
    assert.deepEqual(await status(c), ['none', 'none']);
    const eol = text?.includes('\r\n') ? '\r\n' : '\n';
    assert.equal(read(c), text && !text.endsWith('\n') ? text + eol : text ?? '');
  });
}

test('gỡ khi người dùng đã thêm bảng và chú thích ở sau', async () => {
  const c = make('a = 1\n');
  await both(c, 'add');
  writeFileSync(c.file, `${read(c)}\n# của tôi\n[sau]  # ghi chú\nb = 2\n`);
  await both(c, 'remove');
  assert.equal(read(c), 'a = 1\n\n# của tôi\n[sau]  # ghi chú\nb = 2\n');
});

test('gỡ cả bảng con mà Codex ghi thêm cho mục của mình', async () => {
  const c = make('a = 1\n');
  await both(c, 'add');
  writeFileSync(c.file, `${read(c)}\n[mcp_servers.hardware-studio-cad.tools.cad_open]\napproval_mode = "approve"\n\n[z]\nb = 2\n`);
  await c.remove('cad');
  assert.ok(!read(c).includes('hardware-studio-cad') && read(c).includes('hardware-studio-lab') && read(c).includes('[z]\nb = 2'));
});

test('mục cùng tên của người khác thì chỉ báo, không coi là của mình', async () => {
  const c = make('[mcp_servers.hardware-studio-cad]\ncommand = "D:\\\\khac.exe"\nargs = []\n');
  assert.equal((await status(c))[0], 'foreign');
});

test('viết theo dạng không sửa an toàn được thì dừng, tệp còn nguyên', async () => {
  const text = 'mcp_servers = { "hardware-studio-cad" = { command = "x", args = [] } }\n';
  const c = make(text);
  await assert.rejects(c.remove('cad'), /không sửa an toàn/);
  await assert.rejects(c.add('lab', servers.lab), /không sửa an toàn|TOML/);
  assert.equal(read(c), text);
  assert.ok(!existsSync(`${c.file}.hardware-studio`));
});

test('tệp hỏng thì dừng, không ghi đè', async () => {
  const c = make('a = [1\n');
  await assert.rejects(status(c), /không đọc được/);
  await assert.rejects(c.add('cad', servers.cad), /không đọc được/);
  assert.equal(read(c), 'a = [1\n');
});

test('chính sách của quản trị viên không cho hai mục thì dừng', () => {
  assert.throws(() => make('', '[mcp_servers.khac.identity]\ncommand = "a"\n').allowed(), /quản trị viên/);
  make('', 'allowed_approval_policies = ["on-request"]\n').allowed();
  make('', '[mcp_servers.hardware-studio-cad.identity]\ncommand = "a"\n[mcp_servers.hardware-studio-lab.identity]\ncommand = "b"\n').allowed();
  make('').allowed();
});

test('chưa có thư mục của Codex thì nói thiếu, không tự tạo hồ sơ', () => {
  const c = new CodexFile({ env: { CODEX_HOME: join(root, 'khong-co') }, policy: join(root, 'khong') });
  assert.equal(c.program, null);
  assert.match(c.missing, /Mở Codex trên chính máy Windows này/);
});
