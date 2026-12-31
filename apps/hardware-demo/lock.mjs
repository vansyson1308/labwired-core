// SPDX-License-Identifier: MIT
// Mỗi thư mục dữ liệu chỉ có một ứng dụng. Mở lần hai thì mở lại trang của lần đầu.
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/** 'yes' là đúng nó; 'slow' là có người nghe mà chưa trả lời kịp; 'no' là không còn ai, hoặc là chương trình khác. */
async function answers({ port, instance }, patience) {
  try {
    const said = await (await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(patience) })).json();
    return said.app === 'hardware-studio' && said.instance === instance ? 'yes' : 'no';
  } catch (error) { return error.name === 'TimeoutError' ? 'slow' : 'no'; }
}

/** @returns {Promise<{mine: true, ready: (port: number) => void, release: () => void} | {mine: false, port: number}>} */
export async function claim(home, instance, waitMs = 15000, patience = 3000) {
  const file = join(home, 'dang-chay.json');
  const read = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
  const note = (port) => JSON.stringify({ instance, pid: process.pid, port });
  for (const until = Date.now() + waitMs; Date.now() < until; await pause(200)) {
    try {
      writeFileSync(file, note(null), { flag: 'wx' });
      return {
        mine: true,
        ready(port) { writeFileSync(`${file}.${instance}`, note(port)); renameSync(`${file}.${instance}`, file); },
        release() { if (read()?.instance === instance) rmSync(file, { force: true }); },
      };
    } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const other = read();
    if (!other) continue; // đang được ghi dở
    const said = other.port ? await answers(other, patience) : null;
    if (said === 'yes') return { mine: false, port: other.port };
    // Còn sống mà đang bận (máy vừa thức dậy, đĩa chậm) thì khóa vẫn là của nó: hai ứng dụng cùng ghi một kho là hỏng kho.
    if (said === 'slow' && alive(other.pid)) continue;
    // Lần trước bị tắt ngang: dọn dấu của nó, trừ khi đã có lần khác thế chỗ. Mã tiến trình có thể đã sang chương trình khác,
    // nên khi đã có cổng thì cổng mới là bằng chứng.
    if ((other.port || !alive(other.pid)) && read()?.instance === other.instance) rmSync(file, { force: true });
  }
  throw new Error('Một lần mở khác đang khởi động hoặc đang bận mà chưa trả lời. Đợi một lát rồi thử lại, hoặc đóng nó.');
}
