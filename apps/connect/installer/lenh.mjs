// SPDX-License-Identifier: MIT
// Lệnh hardware-ai-studio-mcp mà plugin của trợ lý gọi. Nó ở <gốc>/bin, cạnh ban.txt nói mở bộ công cụ nào trong <gốc>/cong-cu.
// Mã nguồn ở ../native. Đặt tệp ở đây không đổi Path; việc đó chỉ xảy ra khi người dùng chọn (Cai-dat.cmd plugin on).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join, relative, resolve } from 'node:path';
import { EXE, windows } from '../../hardware-demo/personal/place.mjs';

export const COMMAND = 'hardware-ai-studio-mcp';
const KIT = resolve(import.meta.dirname, '../../..');
export const launcherFile = (home) => join(home, 'bin', `${COMMAND}${EXE}`);

/** Biên nhận cho launcher: tên bộ công cụ, rồi SHA-256 của Node và mọi tệp của bộ cài mà nó sắp chạy. */
export function receiptOf(kitFolder, kit) {
  const code = readdirSync(join(kitFolder, 'bo-cai'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(?:mjs|js|json)$/.test(f.name)).map((f) => relative(kitFolder, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
  return `${[kit, ...[`node${EXE}`, ...code].map((f) => `${createHash('sha256').update(readFileSync(join(kitFolder, f))).digest('hex')}  ${f}`)].join('\n')}\n`;
}

/**
 * Tệp mà một trợ lý sẽ mở khi gọi tên lệnh qua Path, và nó có phải của Studio không. Chỉ nhìn, không chạy.
 * Trợ lý lấy tệp đầu tiên trong Path; một chương trình khác trùng tên đứng trước thì plugin mở nhầm nó.
 */
export function onPath({ home, env = process.env }) {
  const names = windows ? (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map((e) => `${COMMAND}${e.toLowerCase()}`) : [COMMAND];
  const plain = (p) => (windows ? resolve(p).toLowerCase() : resolve(p));
  const found = (env.PATH ?? env.Path ?? '').split(delimiter).map((d) => d.trim().replace(/^"|"$/g, '')).filter(Boolean).flatMap((d) => names.map((n) => join(d, n))).filter((f) => existsSync(f));
  return { first: found[0] ?? null, ours: found.length > 0 && plain(found[0]) === plain(launcherFile(home)) };
}

/** Không ghi được thì nói ra: Studio và các đường nối khác không cần tệp này. */
export function putLauncher({ home, kit, from = join(KIT, 'bin', `${COMMAND}${EXE}`) }) {
  if (!existsSync(from)) return 'Gói này không kèm lệnh cho plugin.';
  const bin = join(home, 'bin');
  const file = launcherFile(home);
  try {
    mkdirSync(bin, { recursive: true });
    // Trợ lý có thể đang chạy lệnh cũ. Windows không cho ghi đè tệp đang chạy nhưng cho đổi tên nó.
    for (const old of readdirSync(bin).filter((n) => n.startsWith(`${COMMAND}.cu-`))) rmSync(join(bin, old), { force: true, maxRetries: 1 });
  } catch { /* bản cũ còn đang chạy: lần cài sau dọn */ }
  try {
    if (!existsSync(file) || !readFileSync(file).equals(readFileSync(from))) {
      const half = `${file}.moi`;
      copyFileSync(from, half);
      if (!windows) chmodSync(half, 0o755);
      const old = join(bin, `${COMMAND}.cu-${Date.now()}`);
      if (existsSync(file)) renameSync(file, old);
      renameSync(half, file);
      try { rmSync(old, { force: true }); } catch { /* đang chạy: lần cài sau dọn */ }
    }
    // Biên nhận trước, tên sau: dừng giữa hai lần ghi thì launcher thấy hai tên khác nhau và không chạy gì.
    for (const [name, text] of [['bien-nhan.txt', receiptOf(join(home, 'cong-cu', kit), kit)], ['ban.txt', `${kit}\n`]]) {
      writeFileSync(join(bin, `${name}.moi`), text);
      renameSync(join(bin, `${name}.moi`), join(bin, name));
    }
    return `Lệnh cho plugin: ${file}. Bộ cài chưa đổi Path; muốn dùng plugin thì chạy Cai-dat.cmd plugin on.`;
  } catch (error) { return `Không đặt được lệnh cho plugin (${error.code}): ${file}`; }
}

export function takeLauncher({ home }) {
  const file = launcherFile(home);
  if (!existsSync(file)) return 'Không có lệnh cho plugin để gỡ.';
  if (windows) spawnSync(file, ['--path', 'remove'], { windowsHide: true });
  try { rmSync(join(home, 'bin'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); return 'Đã gỡ lệnh cho plugin và bỏ thư mục của nó khỏi Path.'; } catch (error) { return `Không gỡ hết được ${join(home, 'bin')} (${error.code}). Đóng trợ lý rồi xóa thư mục đó.`; }
}
