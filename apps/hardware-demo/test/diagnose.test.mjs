// SPDX-License-Identifier: MIT
// Báo cáo "Bản đang chạy": nói đúng nguồn, và không lộ gì của chủ máy.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Notes, configOf, connected, installed, lastError, pack, reportText, rows, traceCheck } from '../diagnose.mjs';
import { readZip } from '../package/audit-zip.mjs';
import { workspace } from '../layout.mjs';

const dir = mkdtempSync(join(tmpdir(), 'chẩn đoán của Ân '));
after(() => rmSync(dir, { recursive: true, force: true }));
const [LAB, CAD] = ['a'.repeat(40), 'b'.repeat(40)];
let count = 0;
function install({ receipt = { lab: LAB, cad: CAD }, manifest = { lab: LAB, cad: CAD } } = {}) {
  const home = join(dir, `nhà ${count += 1}`);
  const root = join(home, 'versions', 'x');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'release-manifest.json'), JSON.stringify({ version: '0.1.0', labwired: { sha: manifest.lab }, cad3d: { sha: manifest.cad } }));
  writeFileSync(join(root, 'SHA256SUMS'), `tổng ${count}`);
  const build = createHash('sha256').update(readFileSync(join(root, 'SHA256SUMS'))).digest('hex');
  if (receipt) writeFileSync(join(home, 'ca-nhan.json'), JSON.stringify({ receipts: { [build]: { id: 'x', ...receipt, at: '2026-12-25T08:00:00Z' } } }));
  return { home, root, build };
}
const row = (d, name) => rows(d).find(([k]) => k.trim() === name);

test('hai mã commit lấy từ biên nhận của đúng thư mục đang chạy', () => {
  const { home, root, build } = install();
  assert.deepEqual(installed(root, home), { version: '0.1.0', lab: LAB, cad: CAD, build, declared: { lab: LAB, cad: CAD }, from: 'receipt', at: '2026-12-25T08:00:00Z' });
  assert.deepEqual(row(installed(root, home), 'Gói tự khai').slice(1), ['good', 'Trùng với biên nhận']);
});
test('không biên nhận, biên nhận trái manifest, hay chạy từ mã nguồn: chưa xác định, không đoán', () => {
  const cases = [install({ receipt: null }), install({ receipt: { lab: 'c'.repeat(40), cad: CAD } }), install({ receipt: { lab: 'HEAD', cad: CAD }, manifest: { lab: 'HEAD', cad: CAD } }), { home: dir, root: null }];
  for (const { home, root } of cases) {
    const d = installed(root, home);
    assert.deepEqual([d.lab, d.cad], [null, null]);
    assert.equal(row(d, 'labwired-core')[2], 'chưa xác định');
    assert.equal(row(d, 'cad3d')[2], 'chưa xác định');
  }
});
test('gói tách rời: lời tự khai có dòng riêng, không thành mã đã đối chiếu', () => {
  const { home, root } = install({ receipt: null });
  const d = installed(root, home);
  assert.deepEqual([d.from, d.lab, d.cad, d.declared], ['none', null, null, { lab: LAB, cad: CAD }]);
  const [, tone, say] = row(d, 'Gói tự khai');
  assert.equal(tone, '');
  assert.ok(say.includes(LAB) && say.includes(CAD) && say.includes('chưa đối chiếu'));
});
test('manifest trái biên nhận: nêu cả hai, không chọn bên nào', () => {
  const other = 'c'.repeat(40);
  for (const manifest of [{ lab: other, cad: CAD }, { lab: LAB, cad: other }]) {
    const { home, root } = install({ manifest });
    const d = installed(root, home);
    assert.deepEqual([d.from, d.lab, d.cad], ['conflict', null, null]);
    const [, tone, say] = row(d, 'Gói tự khai');
    assert.equal(tone, 'bad');
    assert.match(say, /^MÂU THUẪN/);
    for (const sha of [LAB, CAD, other]) assert.ok(say.includes(sha));
    assert.match(reportText(d), new RegExp(`labwired-core: chưa xác định\ncad3d: chưa xác định`));
  }
});
test('báo cáo không lộ đường dẫn, tên người, tên dự án, tên client tự khai hay khóa', () => {
  const place = workspace({ HARDWARE_STUDIO_DATA: join(dir, 'Users', 'Nguyễn Bí Mật') });
  const notes = new Notes(place);
  const store = notes.storeId();
  lastError(notes, '/api/export', 'gone');
  notes.put({ error: { ...notes.all.error, message: 'C:\\Users\\Nguyễn Bí Mật' } });
  const d = {
    ...installed(null, dir), version: null, at: '2026-12-25T09:00:00Z', way: 'desktop', app: 'open', parts: { lab: 'ready', store: 'ready' }, intact: 'yes', store, trace: 'yes', loaded: 'yes', error: notes.all.error,
    config: configOf({ installed: true, at: '2026-12-25T09:00:00Z', servers: { cad: { status: 'other', command: 'C:\\Users\\Nguyễn Bí Mật\\x', args: 'sk-khoa' }, lab: { status: 'same' } } }),
    test: { ok: true, at: '2026-12-25T09:00:00Z', build: null }, write: { client: 'desktop', at: '2026-12-25T09:00:00Z', by: 'mcp:claude-ai Bí Mật', name: 'Dự án Bí Mật', project: 'p-123456' },
  };
  const text = reportText(d);
  assert.doesNotMatch(text, /Bí Mật|Users|sk-khoa|p-123456|[A-Z]:\\|\/home|\/tmp/);
  assert.match(text, new RegExp(`Kho: ${store}`));
  assert.match(text, /Lỗi gần nhất: không còn tệp, ở xuất hồ sơ/);
  // Chữ lạ trong sổ cũng không lọt ra.
  assert.doesNotMatch(reportText({ ...d, error: { code: 'Bí Mật', where: 'Bí Mật', at: 'Bí Mật' }, store: 'Bí Mật', way: 'Bí Mật', write: { client: 'Bí Mật', at: 'x' }, config: { status: 'Bí Mật', at: 'Bí Mật' } }), /Bí Mật/);
});
test('mã kho là số ngẫu nhiên, còn nguyên qua lần mở sau', () => {
  const place = workspace({ HARDWARE_STUDIO_DATA: join(dir, 'kho A') });
  const id = new Notes(place).storeId();
  assert.match(id, /^kho-[0-9a-f]{8}$/);
  assert.equal(new Notes(place).storeId(), id);
  assert.notEqual(new Notes(workspace({ HARDWARE_STUDIO_DATA: join(dir, 'kho B') })).storeId(), id);
});
test('bốn việc tách nhau: ứng dụng tự gọi được không thành client thật, ghi cấu hình không thành đã nạp', () => {
  const { home, root, build } = install();
  const d = { ...installed(root, home), way: 'desktop', app: 'open', parts: { lab: 'ready', store: 'ready' }, config: { status: 'same', at: '2026-12-25T09:00:00Z' }, test: { ok: true, at: '2026-12-25T09:00:00Z', build } };
  assert.match(row(d, '2. Cấu hình client')[2], /chưa có nghĩa là Claude Desktop đã nạp/);
  assert.match(row(d, 'Lần tự kiểm')[2], /không phải client thật/);
  assert.equal(row(d, '4. Client thật')[1], '');
  assert.match(row(d, 'OWNER_CONNECTED')[2], /Không tự kết luận/);
  // Lần tự kiểm của bản khác không được tính cho bản này.
  assert.match(row({ ...d, test: { ...d.test, build: 'khác' } }, 'Lần tự kiểm')[2], /với một bản khác/);
});
test('client đã nối bằng bộ cài: lấy lần gần nhất, không đoán khi biên nhận cũ có nhiều client', () => {
  const home = join(dir, 'biên nhận client');
  mkdirSync(home);
  const of = (state) => { writeFileSync(join(home, 'ca-nhan.json'), JSON.stringify(state)); return connected(home); };
  assert.equal(of({ clients: { claude: {}, desktop: {} }, chosen: 'desktop' }), 'desktop');
  assert.equal(of({ clients: { claude: {} }, chosen: 'desktop' }), 'claude');
  assert.deepEqual([of({ clients: { claude: {}, desktop: {} } }), of({ clients: {} }), of({ clients: { 'Bí Mật': {} } }), connected(join(dir, 'không có'))], [null, null, null, null]);
});
test('tệp rời của hồ sơ mẫu đúng từng byte gói dùng chung với CAD3D, và ghép lại thành ZIP hợp lệ', () => {
  const [shared, loose] = [join(import.meta.dirname, 'ho-so-mau/goi-R1_mask127-63_60deg.zip'), join(import.meta.dirname, '../ho-so-mau/goi')];
  const inside = (bytes) => { const { entries, problems } = readZip(bytes); assert.deepEqual(problems, []); return Object.fromEntries(entries.map((e) => [e.name, e.data.toString('latin1')]).sort()); };
  const files = readdirSync(loose).map((name) => [name, readFileSync(join(loose, name))]);
  assert.equal(files.length, 6);
  assert.deepEqual(inside(pack(files)), inside(readFileSync(shared)));
});
test('không chạy được verifier thì là chưa thử, không phải làm được', async () => {
  assert.equal(await traceCheck(join(dir, 'không có'), join(dir, 'thử')), 'unknown');
  assert.equal(await traceCheck(process.execPath, join(dir, 'thử')), 'no');
});
