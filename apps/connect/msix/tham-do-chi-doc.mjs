// SPDX-License-Identifier: MIT
// Thăm dò trên Linux, KHÔNG phải MSIX: đặt nguyên thư mục đã cài thành chỉ đọc, như Windows làm với thư mục của một gói
// MSIX, rồi gọi lệnh mở cửa nối. Cho biết trước mã hiện tại vấp ở đâu; không thay được phép thử trên Windows.
//
//   unshare -m node tham-do-chi-doc.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA_MỚI
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { profile } from '../../hardware-demo/e2e/profile.mjs';

const [goi, out] = process.argv.slice(2).map((x) => resolve(x));
const { env, base } = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'desktop' });
const r = spawnSync(join(goi, 'ung-dung/app/node/node'), [join(goi, 'bo-cai/apps/connect/installer/cai.mjs'), 'install'], { env, encoding: 'utf8' });
if (r.status !== 0) throw new Error(`Cài không xong: ${r.stdout}${r.stderr}`);
const EMPTY = join(out, 'nha-moi');
mkdirSync(EMPTY);
const files = (at) => (existsSync(at) ? readdirSync(at, { recursive: true }).map(String).filter((f) => /cua-noi.|project.*\.json$|\.json$/.test(f)).sort() : []);

/** Gọi lệnh trong `root` với hồ sơ người dùng `home`, đọc trạng thái rồi tạo một nháp. */
async function attempt(name, root, home) {
  const data = join(home, '.local/share/hardware-studio-ai');
  const before = files(data);
  const row = { name };
  const s = new Session(name, { command: '/usr/bin/env', args: ['-u', 'XDG_DATA_HOME', `HOME=${home}`, join(root, 'bin/hardware-ai-studio-mcp'), '--from', 'claude'], cwd: out }, { log: join(out, `${name}.txt`), timeoutMs: 60000, name: 'tham-do' });
  try {
    await s.open();
    row.tools = s.tools.length;
    const said = await s.call('studio_connection_status', {});
    row.status = said.status;
    if (said.status !== 'ready') row.why = JSON.stringify(said.say ?? said).slice(0, 300);
    row.draft = await s.call('cad_create_lightdock', { name: 'Thăm dò' }).then((r) => (r.project ? 'WROTE' : 'NO_PROJECT'), (error) => String(error.message).slice(0, 200));
  } catch (error) { row.error = String(error.message).slice(0, 300); } finally { await s.close(); }
  row.outsidePackage = files(data).filter((f) => !before.includes(f)).length;
  return row;
}
const rows = [await attempt('cai-thuong', base, env.HOME)];
// Gói MSIX chỉ chứa chương trình; dữ liệu của người dùng ở chỗ khác. Chép đúng ba thư mục chương trình rồi khóa lại.
const pack = join(out, 'goi-chi-doc');
for (const d of ['bin', 'cong-cu', 'versions']) cpSync(join(base, d), join(pack, d), { recursive: true });
const lock = (...how) => execFileSync('mount', [...how, pack]);
lock('--bind', pack);
lock('-o', 'remount,ro,bind');
rows.push(await attempt('chi-chuong-trinh', pack, EMPTY));
// Biên nhận cài ghi đường dẫn tuyệt đối; thử thêm một biên nhận trỏ đúng thư mục gói để biết đó có phải chỗ vướng duy nhất không.
lock('-o', 'remount,rw,bind');
writeFileSync(join(pack, 'ca-nhan.json'), readFileSync(join(base, 'ca-nhan.json'), 'utf8').replaceAll(JSON.stringify(base).slice(1, -1), JSON.stringify(pack).slice(1, -1)));
lock('-o', 'remount,ro,bind');
rows.push(await attempt('co-bien-nhan', pack, EMPTY));
writeFileSync(join(out, 'ket-qua.json'), JSON.stringify({ status: 'PROBE', notMsix: true, platform: process.platform, rows }, null, 2));
console.log(JSON.stringify(rows, null, 2));
