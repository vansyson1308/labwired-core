// SPDX-License-Identifier: MIT
// Nhờ Microsoft Defender quét thư mục vừa dựng. Có phát hiện thì dừng. Defender không làm việc thì
// nói là chưa quét, không gọi đó là phát hiện và cũng không gọi đó là sạch.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Stop, windows } from './place.mjs';

/**
 * MpCmdRun trả mã 2 cả khi có phát hiện lẫn khi chính nó không chạy được (dịch vụ tắt, hr = 0x…).
 * Chỉ coi là không chạy được khi nó nói đúng câu đó và không nhắc gì tới phát hiện.
 * @returns {'clean'|'found'|'idle'}
 */
export function verdict(status, output) {
  if (status === 0) return 'clean';
  if (/threat|detected|virus|malware/i.test(output)) return 'found';
  if (/failed with hr = 0x[0-9a-f]+/i.test(output)) return 'idle';
  return status === 2 ? 'found' : 'idle';
}

/** @returns {Promise<{scanned: boolean, say: string}|null>} null khi không phải Windows */
export async function defender(root) {
  if (!windows) return null;
  const program = join(process.env.ProgramFiles, 'Windows Defender/MpCmdRun.exe');
  if (!existsSync(program)) return { scanned: false, say: 'CHƯA QUÉT: máy này không có MpCmdRun.' };
  for (let turn = 1; ; turn += 1) {
    const said = spawnSync(program, ['-Scan', '-ScanType', '3', '-File', root, '-DisableRemediation'], { windowsHide: true, timeout: 600000, encoding: 'utf8' });
    const output = `${said.stdout ?? ''}${said.stderr ?? ''}`;
    const how = verdict(said.status, output);
    if (how === 'clean') return { scanned: true, say: 'Defender không thấy gì với chữ ký nhận diện hiện có trên máy; đây không phải lời bảo đảm an toàn.' };
    if (how === 'found') throw new Stop(`Microsoft Defender báo có vấn đề trong ${root}. Dừng ở đây, không chạy bản này:\n${output.slice(-1500)}`);
    // Dịch vụ có thể đang khởi động hay đang cập nhật: chờ rồi hỏi lại, tối đa ba lần.
    if (turn === 3) {
      const why = /hr = 0x[0-9a-f]+/i.exec(output)?.[0] ?? `mã ${said.status ?? said.error?.code}`;
      return { scanned: false, say: `CHƯA QUÉT: Defender không làm việc trên máy này (${why}). Có phần mềm diệt virus khác thì hãy quét thư mục ứng dụng bằng nó.` };
    }
    await new Promise((done) => { setTimeout(done, 15000); });
  }
}
