#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Dịch crates/wasm bằng wasm-pack, đúng cấu hình release của repo, vào engine/.
// Không sửa gì trong core. Cần wasm-pack 0.13.1 và target wasm32-unknown-unknown.
import { execFileSync } from 'node:child_process';
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const APP = resolve(import.meta.dirname, '..');
const REPO = resolve(APP, '../..');
const OUT = join(APP, 'engine');
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();

// Commit cuối cùng chạm vào engine, không phải HEAD của ứng dụng.
const commit = git('log', '-1', '--format=%H', '--', 'crates', 'configs', 'Cargo.toml', 'Cargo.lock');
const dirty = git('status', '--porcelain', '--', 'crates', 'configs', 'Cargo.toml', 'Cargo.lock');
if (dirty) {
  console.error(`Mã engine có thay đổi chưa commit, không ghi được phiên bản đúng:\n${dirty}`);
  process.exit(1);
}

// wasm-opt của gói npm binaryen nằm trong node_modules/.bin.
const env = { ...process.env, PATH: `${join(APP, 'node_modules/.bin')}:${process.env.PATH}` };
rmSync(OUT, { recursive: true, force: true });
execFileSync('wasm-pack', ['build', 'crates/wasm', '--target', 'web', '--release', '--no-typescript', '--no-pack', '--out-dir', OUT], { cwd: REPO, env, stdio: 'inherit' });
writeFileSync(join(OUT, 'engine.json'), `${JSON.stringify({ commit }, null, 2)}\n`);
console.log(`engine/ xong: ${statSync(join(OUT, 'labwired_wasm_bg.wasm')).size} byte, commit ${commit}`);
