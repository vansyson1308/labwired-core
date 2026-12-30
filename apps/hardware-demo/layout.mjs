// SPDX-License-Identifier: MIT
// Mọi thứ nằm ở đâu, và có còn nguyên không. Trong gói ZIP, repo này được chép với
// đúng cây thư mục của nó, nên cùng một mã chạy được cả từ gói lẫn từ mã nguồn.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const REPO = resolve(import.meta.dirname, '../..');
const EXE = process.platform === 'win32' ? '.exe' : '';
export const LAB_SERVER = join(REPO, 'apps/machlab/mcp/server.mjs');

/** Gốc của gói đã giải nén, hoặc null khi chạy từ mã nguồn. */
export const packageRoot = (() => {
  const root = resolve(REPO, '../..');
  return existsSync(join(root, 'release-manifest.json')) ? root : null;
})();

export const cadProgram = (cad) => (cad ? resolve(cad) : packageRoot && join(packageRoot, 'app/cad3d', `cad3d-mcp${EXE}`));

/** Chỗ ghi dữ liệu. Không bao giờ là nơi cài đặt. */
export function dataHome(env = process.env) {
  if (env.HARDWARE_STUDIO_DATA) return resolve(env.HARDWARE_STUDIO_DATA);
  if (process.platform === 'win32') return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData/Local'), 'HardwareStudioAI');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local/share'), 'hardware-studio-ai');
}

/** Gốc của bộ cài cá nhân, nơi có biên nhận ca-nhan.json. HARDWARE_STUDIO_DATA chỉ dời dữ liệu, không dời chỗ cài. */
export const installHome = (env = process.env) => (env.HARDWARE_STUDIO_HOME ? resolve(env.HARDWARE_STUDIO_HOME) : dataHome({ ...env, HARDWARE_STUDIO_DATA: '' }));

/**
 * Kho thiết kế bền vững của người dùng. Ứng dụng, lệnh cấu hình cho Claude Code, Claude Desktop và Codex,
 * và phép tự kiểm đều hỏi ở đây, nên không thể nói về hai kho khác nhau.
 * Nhật ký, bài mẫu và phép tự kiểm nằm trong thư mục phiên, không nằm ở đây.
 */
export function workspace(env = process.env) {
  const root = join(dataHome(env), 'workspaces', 'v1');
  return { root, cad: join(root, 'cad'), drawings: join(root, 'ban-ve'), links: join(root, 'lien-ket.json'), evidence: join(root, 'kiem-ho-so.json'), traces: join(root, 'trace-goc') };
}

/**
 * CAD3D giữ khóa một tệp rỗng tên này suốt mỗi lần chạy, để lần sau biết lần trước đã dừng hẳn. Nó
 * nói về một tiến trình chứ không về dự án, và Windows không cho ai đọc nó khi tiến trình còn sống.
 */
export const RUN_FILE = /^app\.run-[0-9a-f]+$/;

/** Mã băm của mọi tệp trong kho, trừ những tệp khóa và cổng của bàn làm việc đang mở. */
export function storeHash(folder = workspace().cad) {
  const hash = createHash('sha256');
  const names = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/^app\.(lock|port)$/.test(f.name) && !RUN_FILE.test(f.name)).map((f) => join(f.parentPath, f.name)).sort();
  for (const path of names) hash.update(path).update('\0').update(readFileSync(path)).update('\0');
  return { sha256: hash.digest('hex'), count: names.length };
}

/** Hai máy chủ gốc, giao thức và câu trả lời nguyên bản. Chỉ ứng dụng và cửa nối của nó tự mở. */
export const natives = ({ cad, env } = {}) => ({
  cad: { command: cadProgram(cad), args: ['--data-dir', workspace(env).cad] },
  lab: { command: process.execPath, args: [LAB_SERVER] },
});

const RELAY = join(import.meta.dirname, 'relay.mjs');
/** Hai lệnh đưa cho ứng dụng AI: cũng hai máy chủ đó, sau lớp hsa.agent-view.v1 của relay.mjs. */
export const servers = ({ cad, env } = {}) => ({
  cad: { command: process.execPath, args: [RELAY, 'cad', '--data-dir', workspace(env).cad, ...(cad && !packageRoot ? ['--cad', cadProgram(cad)] : [])] },
  lab: { command: process.execPath, args: [RELAY, 'lab'] },
});
/** Cùng lệnh CAD đó trên một kho khác. */
export const onFolder = ({ command, args }, folder) => ({ command, args: args.map((a, i) => (args[i - 1] === '--data-dir' ? folder : a)) });
export const studioProgram = (cad) => join(dirname(cadProgram(cad)), `plate-studio${EXE}`);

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

/** Mã nguồn đã dựng ra bản đang chạy, để ghi vào báo cáo tích hợp; null là chạy từ mã nguồn hoặc CAD3D chưa có hợp đồng đường. */
export const programsOf = (m) => (m?.pathContract ? { cad3dCommit: m.cad3d.sha, labCommit: m.labwired.sha, contractSha256: m.pathContract.sha256 } : null);
