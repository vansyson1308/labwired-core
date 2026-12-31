// SPDX-License-Identifier: MIT
// Mỗi thư mục dữ liệu chỉ có một ứng dụng. Mở lần hai thì mở lại trang của lần đầu.
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

async function answers({ port, instance }) {
  try {
    const said = await (await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(3000) })).json();
    return said.app === 'hardware-studio' && said.instance === instance;
  } catch { return false; }
}

/** @returns {Promise<{mine: true, ready: (port: number) => void, release: () => void} | {mine: false, port: number}>} */
export async function claim(home, instance, waitMs = 15000) {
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
    if (other.port && await answers(other)) return { mine: false, port: other.port };
    // Lần trước bị tắt ngang: dọn dấu của nó, trừ khi đã có lần khác thế chỗ.
    if ((other.port || !alive(other.pid)) && read()?.instance === other.instance) rmSync(file, { force: true });
  }
  throw new Error('Một lần mở khác đang khởi động mà không xong. Đóng nó rồi thử lại.');
}
