// SPDX-License-Identifier: MIT
// Chạy bộ test của chính cad3d bằng đúng bộ Rust và cờ mà bộ cài cá nhân vừa dùng.
//   node cad-tests.mjs CHỖ_DỰNG       chỗ dựng là "buildHome" trong ca-nhan.json, hoặc thư mục tools
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cadRust } from '../package/rust-flags.mjs';
import { rust } from '../personal/source.mjs';

const home = resolve(process.argv[2]);
const apps = join(home, readdirSync(home).find((n) => /^cad3d-[0-9a-f]{12}$/.test(n)), 'apps');
const channel = /^channel = "(.*)"/m.exec(readFileSync(join(apps, '../rust-toolchain.toml'), 'utf8'))[1];
const { env } = await rust(home, channel, join(home, 'cad-tests.txt'));
Object.assign(process.env, env); // để tìm đúng rustc trên Windows
const { target, env: flagged, said } = cadRust(apps, env);
console.log(`${target}, ${said ?? 'không cờ riêng'}`);
const { status, error } = spawnSync('cargo', ['test', '--release', '--locked', '--no-fail-fast'], { cwd: apps, env: { ...flagged, CARGO_TARGET_DIR: join(home, 'target') }, stdio: 'inherit' });
if (error) throw error;
process.exit(status ?? 1);
