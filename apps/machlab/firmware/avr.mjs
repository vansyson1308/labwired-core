// SPDX-License-Identifier: MIT
// Bộ dịch AVR ghim phiên bản, dùng chung cho mọi firmware của Mạch Lab.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const TOOLCHAIN = {
  'gcc-avr': '1:7.3.0+Atmel3.7.0-1',
  'avr-libc': '1:2.0.0+Atmel3.7.0-1',
  'binutils-avr': '2.26.20160125+Atmel3.7.0-2',
};
export const FLAGS = ['-mmcu=atmega328p', '-Os', '-std=gnu11', '-Wall', '-Wextra', '-Werror', '-fno-ident', '-Wl,--build-id=none'];

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export function checkToolchain() {
  for (const [pkg, want] of Object.entries(TOOLCHAIN)) {
    let got = '';
    try {
      got = execFileSync('dpkg-query', ['-W', '-f=${Version}', pkg], { encoding: 'utf8' });
    } catch {
      /* báo lỗi bên dưới */
    }
    if (got !== want) {
      console.error(`Cần ${pkg}=${want}, máy này có "${got || 'chưa cài'}".`);
      console.error(`  apt-get install ${Object.entries(TOOLCHAIN).map(([p, v]) => `${p}=${v}`).join(' ')}`);
      process.exit(2);
    }
  }
}

/** Dịch trong thư mục nguồn, đường dẫn tương đối: ELF không chứa đường dẫn máy dịch. */
export function compile(cwd, source, out, defines = []) {
  execFileSync('avr-gcc', [...FLAGS, ...defines, source, '-o', out], { cwd, stdio: 'inherit' });
  execFileSync('avr-strip', ['--strip-all', out]);
  return readFileSync(out);
}

/** So hai thư mục từng byte. */
export function differences(a, b) {
  const list = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  const names = [...new Set([...list(a), ...list(b)])];
  const bad = names.filter((n) => !existsSync(join(a, n)) || !existsSync(join(b, n)) || !readFileSync(join(a, n)).equals(readFileSync(join(b, n))));
  return { names, bad };
}
