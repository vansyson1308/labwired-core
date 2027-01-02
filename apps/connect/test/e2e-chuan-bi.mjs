// SPDX-License-Identifier: MIT
// Phần chuẩn bị của Thu-Windows.cmd, đi đúng từng bước nhưng trên máy này: node e2e-chuan-bi.mjs Kiem-thu-Connect.zip THƯ_MỤC_RA_MỚI [THƯ_MỤC_TARGET_CŨ]
//
// Bắt lỗi mà mọi phép trên gói dựng sẵn không thấy: bộ thử thiếu commit, bundle nạp sai chỗ, bản dựng không khớp bảng của nó.
// Cần mạng tới GitHub và Rust. THƯ_MỤC_TARGET_CŨ chỉ để khỏi biên dịch lại từ đầu; mã nguồn luôn lấy mới. Không thay cho lượt chạy trên Windows.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [zip, out, old] = process.argv.slice(2).map((x) => resolve(x));
const work = join(out, 'w');
mkdirSync(join(work, 'd'), { recursive: true });
execFileSync('unzip', ['-q', zip, '-d', out]);
const kit = join(out, 'Kiem-thu-Connect');
const commit = readFileSync(join(kit, 'commit.txt'), 'utf8').trim();
const git = (...a) => execFileSync('git', a, { stdio: ['ignore', 'inherit', 'inherit'] });
const source = join(work, 'ma');
git('clone', '-c', 'core.autocrlf=false', '--no-checkout', '--quiet', 'https://github.com/vansyson1308/labwired-core', source);
git('-C', source, 'fetch', '--quiet', join(kit, 'nguon.bundle'), '+refs/heads/*:refs/bundle/*');
git('-C', source, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', '--detach', commit);
if (old) for (const d of ['target', 'target-native']) symlinkSync(join(old, d), join(work, 'd', d));
const go = () => spawnSync(process.execPath, [join(source, 'apps/connect/qa/dung-tu-nguon.mjs'), '--commit', commit, '--bo', kit, '--cho-dung', work], { encoding: 'utf8', maxBuffer: 1e8 });
const first = go();
writeFileSync(join(out, 'lan-1.txt'), first.stdout + first.stderr);
assert.equal(first.status, 0, first.stderr.slice(-2000));
const made = JSON.parse(readFileSync(join(work, 'chuan-bi.json'), 'utf8'));
const table = JSON.parse(readFileSync(join(work, 'san-sang/dau-vao/thanh-phan.json'), 'utf8'));
const pinned = JSON.parse(readFileSync(join(source, 'apps/connect/release.json'), 'utf8'));
assert.deepEqual([table.sources.lab, table.sources.cad, table.sources.recipe], [pinned.lab.sha, pinned.cad.sha, commit]);
assert.ok(made.check.status !== 'FAIL' && made.check.package === table.package.sha256);
assert.ok(['Thu-Windows.cmd', 'THE-10-PHUT.md', 'dau-vao', 'ma', 'plugin'].every((f) => readdirSync(join(work, 'san-sang')).includes(f)));
// Bấm lại thì dùng lại đúng tệp cũ, không dựng lần hai.
const again = go();
writeFileSync(join(out, 'lan-2.txt'), again.stdout + again.stderr);
assert.equal(again.status, 0, again.stderr.slice(-2000));
assert.match(again.stdout, /Dùng lại bản đã dựng/);
assert.equal(JSON.parse(readFileSync(join(work, 'san-sang/dau-vao/thanh-phan.json'), 'utf8')).package.sha256, table.package.sha256);
const said = { platform: process.platform, commit, build: made.build, sources: table.sources, package: table.package.sha256, extension: table.extension.sha256, plugins: Object.fromEntries(Object.entries(table.plugins).map(([k, p]) => [k, p.sha256])), selfCheck: made.check.status, minutes: made.minutes, secondRunReused: true, windows: 'NOT_RUN' };
writeFileSync(join(out, 'report.json'), `${JSON.stringify(said, null, 2)}\n`);
console.log(JSON.stringify(said, null, 2));
