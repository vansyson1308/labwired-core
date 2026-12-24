// SPDX-License-Identifier: MIT
// Cờ dịch cad3d trên Windows, một chỗ duy nhất cho gói và cho phép thử.
import { execFileSync } from 'node:child_process';

/** @param {string} apps thư mục workspace của cad3d, nơi có rust-toolchain; @returns {{target: string, env: object, said: string|null}} */
export function cadRust(apps, env = process.env) {
  const rustc = (...args) => execFileSync('rustc', args, { cwd: apps, env, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  const target = /^host: (\S+)$/m.exec(rustc('-vV'))[1];
  // crt-static: tệp chạy không cần Visual C++ Redistributable.
  const flags = target.includes('-windows-') ? ['-C', 'target-feature=+crt-static'] : [];
  // Host GNU (đường không cần Visual Studio) liên kết bằng lld của chính bộ Rust. GNU ld ghép hỏng
  // thư viện nhập kiểu ngắn mà llvm-dlltool tạo ra: dịch được, nhưng chạy thì ACCESS_VIOLATION.
  // Phải gọi thẳng rust-lld: gcc kèm theo Rust lặng lẽ bỏ qua -fuse-ld=lld.
  if (target.endsWith('-windows-gnu')) flags.push('-C', 'linker=rust-lld', '-C', 'link-self-contained=yes');
  if (!flags.length) return { target, env, said: null };
  const { RUSTFLAGS: _, ...rest } = env;
  return { target, env: { ...rest, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f') }, said: flags.join(' ') };
}
