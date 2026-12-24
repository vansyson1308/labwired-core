// SPDX-License-Identifier: MIT
// Mọi thứ nằm ở đâu, và có còn nguyên không. Trong gói ZIP, repo này được chép với
// đúng cây thư mục của nó, nên cùng một mã chạy được cả từ gói lẫn từ mã nguồn.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const REPO = resolve(import.meta.dirname, '../..');
const EXE = process.platform === 'win32' ? '.exe' : '';
export const LAB_SERVER = join(REPO, 'apps/machlab/mcp/server.mjs');

/** Gốc của gói đã giải nén, hoặc null khi chạy từ mã nguồn. */
export const packageRoot = (() => {
  const root = resolve(REPO, '../..');
  return existsSync(join(root, 'release-manifest.json')) ? root : null;
})();

export const cadProgram = (cad) => cad ?? (packageRoot && join(packageRoot, 'app/cad3d', `cad3d-mcp${EXE}`));

/** Chỗ ghi dữ liệu. Không bao giờ là nơi cài đặt. */
export function dataHome(env = process.env) {
  if (env.HARDWARE_STUDIO_DATA) return resolve(env.HARDWARE_STUDIO_DATA);
  if (process.platform === 'win32') return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData/Local'), 'HardwareStudioAI');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local/share'), 'hardware-studio-ai');
}

export const manifest = () => (packageRoot ? JSON.parse(readFileSync(join(packageRoot, 'release-manifest.json'), 'utf8')) : null);

async function sha256(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

/** So từng tệp trong gói với SHA256SUMS. Trả các tệp thiếu và các tệp đã đổi. */
export async function checkPackage(root = packageRoot) {
  const lines = readFileSync(join(root, 'SHA256SUMS'), 'utf8').split('\n').filter(Boolean);
  const missing = [];
  const changed = [];
  const one = async () => {
    for (let line = lines.pop(); line; line = lines.pop()) {
      const [sha, name] = [line.slice(0, 64), line.slice(66)];
      try {
        if (await sha256(join(root, name)) !== sha) changed.push(name);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        missing.push(name);
      }
    }
  };
  const total = lines.length;
  await Promise.all(Array.from({ length: 8 }, one));
  return { total, missing: missing.sort(), changed: changed.sort() };
}
