#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đọc lại bằng chứng trên đĩa trước khi một job được xanh, rồi ghi release-candidate.json.
//
//   node integration/confirm.mjs THU_MUC --cad-checkout duong/dan/cad3d
//
// THU_MUC có den/ và chu-so/ của two-servers.mjs, morph/ của kịch bản bên CAD3D nếu đã chạy,
// lightdock-qc/ nếu đã chạy. SHA của hai repo lấy bằng git ngay tại đây, không tin báo cáo.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO, sha256File } from './evidence.mjs';

const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { 'cad-checkout': { type: 'string' }, 'not-run': { type: 'string', multiple: true, default: [] } } });
if (!folder || !values['cad-checkout']) { console.error('Cần THU_MUC và --cad-checkout.'); process.exit(2); }
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
const load = (...path) => JSON.parse(readFileSync(join(folder, ...path), 'utf8'));
const lab = git(REPO, 'rev-parse', 'HEAD');
const cad = git(resolve(values['cad-checkout']), 'rev-parse', 'HEAD');
const frames = (report) => report.result.cases.reduce((n, c) => n + c.frames.length, 0);

/** Báo cáo đạt, đúng cặp commit, đủ khung, đủ ca âm, và mọi tệp còn đúng mã băm. */
async function flow(name, kind, count, badFiles) {
  const report = load(name, 'report.json');
  assert.deepEqual([report.flow, report.status, report.missingEvidence], [kind, 'passed', []], `${name}: chưa đạt`);
  assert.deepEqual([report.lab.commit, report.cad.commit, report.lab.clean, report.cad.clean], [lab, cad, true, true], `${name}: báo cáo của cặp commit khác`);
  assert.equal(frames(report), count, `${name}: số khung`);
  assert.equal(report.result.negatives.filter((n) => n.what.startsWith('Tệp trái hợp đồng')).length, badFiles, `${name}: số tệp trái hợp đồng`);
  assert.deepEqual(report.result.project.before, report.result.project.after, `${name}: dự án đổi sau khi phát`);
  for (const [file, sha] of Object.entries(report.files)) assert.equal(await sha256File(join(folder, name, file)), sha, `${name}/${file}`);
  return report;
}

const light = await flow('den', 'light', 22, 34);
const digit = await flow('chu-so', 'digit', 32, 77);
assert.deepEqual([digit.lab.engine, digit.cad.binaries], [light.lab.engine, light.cad.binaries], 'Hai luồng chạy trên hai bản dựng khác nhau');
const seen = digit.result.cases.flatMap((c) => c.pictures);
assert.equal(seen.length, 32, 'Số ảnh chữ số đọc bằng điểm ảnh');

const checks = { 'two-servers light': 'passed, 22 khung', 'two-servers digit': 'passed, 32 khung và 32 ảnh đọc bằng điểm ảnh' };
const notRun = Object.fromEntries(values['not-run'].map((s) => s.split('=')).map(([k, ...v]) => [k, v.join('=')]));
if (existsSync(join(folder, 'lightdock-qc'))) {
  const [run, ...others] = readdirSync(join(folder, 'lightdock-qc'));
  assert.ok(run && !others.length, 'lightdock-qc: cần đúng một lần chạy');
  assert.equal(load('lightdock-qc', run, 'report.json').status, 'passed', 'lightdock-qc chưa đạt');
  checks['lightdock-qc.mjs'] = 'passed';
} else assert.ok(notRun['lightdock-qc.mjs'], 'Không có lightdock-qc/ và không nói lí do');
let browser = null;
if (existsSync(join(folder, 'morph'))) {
  const morph = load('morph', 'report.json');
  assert.deepEqual([morph.status, morph.pair.cad3d.sha, morph.pair.labwired.sha], ['passed', cad, lab], 'morph.mjs: chưa đạt hoặc của cặp commit khác');
  assert.deepEqual([morph.reads.length, morph.pageReads.length], [26, 26], 'morph.mjs: số lần đọc');
  assert.equal(morph.pair.cad3d['cad3d-mcp'].sha256, digit.cad.binaries['cad3d-mcp'], 'morph.mjs chạy tệp CAD khác');
  browser = morph.on.browser;
  checks['morph.mjs của CAD3D'] = 'passed, 26 ảnh MCP và 26 ảnh trang';
} else assert.ok(notRun['morph.mjs của CAD3D'], 'Không có morph/ và không nói lí do');

const tool = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: 'utf8' }).trim();
const candidate = {
  schema: 'hardware-studio.release-candidate', version: 1,
  labwired: { repo: 'vansyson1308/labwired-core', sha: lab },
  cad3d: { repo: 'vansyson1308/cad3d', sha: cad },
  build: { id: process.env.GITHUB_RUN_ID ?? 'local', attempt: process.env.GITHUB_RUN_ATTEMPT ?? null, at: new Date().toISOString() },
  os: { platform: light.platform, image: process.env.ImageOS ?? null, imageVersion: process.env.ImageVersion ?? null },
  toolchain: { node: process.version, rustForCad: tool('rustc', ['--version'], join(values['cad-checkout'], 'apps')), browser },
  sha256: {
    binaries: digit.cad.binaries,
    wasm: digit.lab.engine.sha256,
    elf: Object.fromEntries([...light.result.cases, ...digit.result.cases].map((c) => [c.preset, c.elfSha256])),
    traces: Object.fromEntries([...light.result.cases, ...digit.result.cases].map((c) => [c.name, c.sha256])),
  },
  checks,
  notRun,
};
writeFileSync(join(folder, 'release-candidate.json'), `${JSON.stringify(candidate, null, 2)}\n`);
console.log(JSON.stringify(candidate, null, 2));
