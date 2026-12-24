#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Dịch crates/wasm bằng wasm-pack, đúng cấu hình release của repo, vào engine/.
// Tắt tính năng mặc định esp32-rom-console: bài học chỉ chạy ATmega328P, nên engine này
// không mang ROM có bản quyền của Espressif. Dịch xong thì dò lại trong tệp .wasm.
// Cần wasm-pack 0.13.1 và target wasm32-unknown-unknown.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { romWindows } from './rom-scan.mjs';

const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
const OUT = join(APP, 'engine');
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();

// Commit cuối cùng chạm vào engine, không phải HEAD của ứng dụng.
const commit = git('log', '-1', '--format=%H', '--', 'crates', 'configs', 'Cargo.toml', 'Cargo.lock');
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error('Không tìm thấy commit nào chạm vào engine. Cần bản checkout có lịch sử git.');
  process.exit(1);
}
// Trong checkout nông, git coi commit ở mép là nơi thêm mọi tệp, nên sẽ trả về
// một commit không hề sửa engine. Thà dừng còn hơn ghi sai phiên bản.
const shallow = resolve(REPO, git('rev-parse', '--git-path', 'shallow'));
if (existsSync(shallow) && readFileSync(shallow, 'utf8').split('\n').includes(commit)) {
  console.error(`Lịch sử git bị cắt ngay tại ${commit}, không xác định được commit engine. Chạy: git fetch --unshallow`);
  process.exit(1);
}
const dirty = git('status', '--porcelain', '--', 'crates', 'configs', 'Cargo.toml', 'Cargo.lock');
if (dirty) {
  console.error(`Mã engine có thay đổi chưa commit, không ghi được phiên bản đúng:\n${dirty}`);
  process.exit(1);
}

// wasm-opt của gói npm binaryen nằm trong node_modules/.bin.
const env = { ...process.env, PATH: `${join(APP, 'node_modules/.bin')}${delimiter}${process.env.PATH}` };
rmSync(OUT, { recursive: true, force: true });
execFileSync('wasm-pack', ['build', 'crates/wasm', '--target', 'web', '--release', '--no-typescript', '--no-pack', '--out-dir', OUT, '--', '--no-default-features'], { cwd: REPO, env, stdio: 'inherit' });

const wasm = join(OUT, 'labwired_wasm_bg.wasm');
const found = romWindows(readFileSync(join(REPO, 'crates/core/roms/esp32/brom_console.bin')), readFileSync(wasm));
if (found.length) {
  rmSync(OUT, { recursive: true });
  console.error(`Engine vẫn chứa ROM ESP32 của Espressif: ${found.length} đoạn 16 byte, đoạn đầu ở byte ${found[0]} của brom_console.bin. Đã xóa engine/.`);
  process.exit(1);
}
writeFileSync(join(OUT, 'engine.json'), `${JSON.stringify({ commit, esp32Rom: false }, null, 2)}\n`);
console.log(`engine/ xong: ${statSync(wasm).size} byte, không có ROM ESP32, commit ${commit}`);
