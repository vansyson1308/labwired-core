#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Xuất và kiểm tín hiệu chữ số bằng engine thật.
//
//   node morph-one/cli.mjs export [--out out/segment-trace]
//   node morph-one/cli.mjs verify <tệp.json> [...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { APP, sha256 } from '../tools/lab-files.mjs';
import { digitEngine } from './files.mjs';
import { captureSegmentTrace, readSegmentTrace, verifySegmentTrace } from './segment-trace.js';

export const DEMOS = {
  'segment-0-9-0.json': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0],
  'segment-0-9-0-nguoc.json': [0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  'segment-hai-so-8.json': [1, 8, 8, 1],
};

async function exportTo(out) {
  const engine = digitEngine();
  try {
    const files = {};
    mkdirSync(out, { recursive: true });
    for (const [name, digits] of Object.entries(DEMOS)) {
      const { trace, text, run } = await captureSegmentTrace(engine, digits);
      writeFileSync(join(out, name), text);
      files[name] = { sha256: sha256(text), digits, masks: trace.masks, changedBits: run.records.map((r) => r.changed), spreadCycles: run.records.map((r) => r.spreadCycles), settledCycles: run.records.map((r) => r.settledCycle) };
      console.log(`${files[name].sha256}  ${join(out, name)}  ${trace.masks.join(' ')}`);
    }
    const git = (...args) => execFileSync('git', args, { cwd: APP, encoding: 'utf8' }).trim();
    const { release } = engine;
    writeFileSync(join(out, 'evidence.json'), `${JSON.stringify({
      schema: 'machlab.segment-trace-evidence', version: 1,
      commit: git('rev-parse', 'HEAD'), uncommittedChanges: git('status', '--porcelain', '--', '.', '../../crates', '../../configs') !== '',
      status: 'Thử nghiệm. Logic bảy đoạn trong mô phỏng; không mô phỏng điện, không phải bo thật.',
      engine: { commit: release.engine.commit, sha256: release.engine.wasmSha256 }, board: { files: [release.board, release.chip], sha256: release.boardSha256 }, elfSha256: release.elfSha256,
      note: 'spreadCycles: số chu kỳ giữa đoạn đầu và đoạn cuối đổi mức, vì bảy đoạn nằm trên hai cổng. Mặt nạ chỉ được chụp sau khi firmware xác nhận.',
      rerun: 'npm run export:segment-trace', files,
    }, null, 2)}\n`);
  } finally {
    engine.dispose();
  }
}

async function verifyFiles(paths) {
  const engine = digitEngine();
  let bad = 0;
  try {
    for (const path of paths) {
      let result;
      try {
        result = await verifySegmentTrace(engine, readSegmentTrace(readFileSync(path)));
      } catch (error) {
        result = { ok: false, status: error.code ?? 'error', message: error.message };
      }
      if (!result.ok) bad += 1;
      console.log(`${result.ok ? 'ĐẠT ' : 'HỎNG'} ${basename(path)}: ${result.status}. ${result.message}`);
    }
  } finally {
    engine.dispose();
  }
  return bad;
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals: [command, ...paths] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: join(APP, 'out/segment-trace') } } });
  try {
    if (command === 'export' && !paths.length) await exportTo(resolve(values.out));
    else if (command === 'verify' && paths.length) process.exitCode = (await verifyFiles(paths)) ? 1 : 0;
    else throw new Error('Dùng: morph-one/cli.mjs export [--out thư-mục] | verify <tệp.json> ...');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
