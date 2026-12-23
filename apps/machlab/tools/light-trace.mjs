#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Xuất và kiểm tín hiệu PB5 của bài đèn bằng engine thật.
//
//   node tools/light-trace.mjs export [--out out/light-trace]
//   node tools/light-trace.mjs verify <tệp.json> [...]
//
// Không có engine/ hoặc dist/ thì dừng, không tạo tệp nào.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { changesOf } from '../src/core/observe.js';
import { LIGHT_EXPERIMENT, captureLightTrace, presetName, readLightTrace, verifyLightTrace } from '../src/data/light-trace.js';
import { TEMPLATES } from '../src/templates/index.js';
import { APP, readLab, sha256 } from './lab-files.mjs';
import { nodeEngine } from './node-engine.mjs';

export const RESETS = 20;
const PRESETS = ['bat50-tat50', 'bat40-tat60'];
/** Mức ngay hai bên từng ngưỡng. Bằng ngưỡng bật thì chưa bật, bằng ngưỡng tắt thì tắt. */
export const NEAR = { 'bat50-tat50': [80, 50, 49, 50, 49], 'bat40-tat60': [80, 40, 39, 40, 59, 60, 59] };

export async function exportTraces(engine, samples = TEMPLATES[0].main.samples) {
  const files = [];
  for (const presetId of PRESETS) {
    const { trace, text, run } = await captureLightTrace(engine, { experiment: LIGHT_EXPERIMENT, presetId, samples });
    const key = (r) => JSON.stringify(r.records.map(({ workerMs, ...x }) => x));
    for (let i = 0; i < RESETS; i += 1) {
      if (key(await engine.run(presetId, samples)) !== key(run)) throw new Error(`${presetId}: lần khởi động lại ${i + 1} cho kết quả khác`);
    }
    const near = await captureLightTrace(engine, { experiment: LIGHT_EXPERIMENT, presetId, samples: NEAR[presetId] });
    const preset = engine.release.presets.find((p) => p.id === presetId);
    files.push({
      name: `light-${presetName(preset)}.json`,
      text,
      evidence: {
        sha256: sha256(text), bytes: Buffer.byteLength(text), preset: presetId, elfSha256: preset.sha256,
        thresholds: { onBelow: preset.onPct, onBelowAdc: preset.onCode, offAtOrAbove: preset.offPct, offAtOrAboveAdc: preset.offCode },
        samples: trace.samples, adc: run.adc, outputs: trace.outputs, changesAt: changesOf(trace.outputs),
        pb5EdgeCycles: run.records.map((r) => r.edgeCycle), identicalResets: RESETS,
        nearThreshold: { samples: near.trace.samples, adc: near.run.adc, outputs: near.trace.outputs },
      },
    });
  }
  return files;
}

function provenance(release) {
  const path = join(APP, 'dist/release.json');
  if (!existsSync(path)) throw new Error('Chưa có dist/. Chạy: npm run build');
  const built = JSON.parse(readFileSync(path, 'utf8'));
  if (built.engine.wasmSha256 !== release.engine.wasmSha256 || built.boardSha256 !== release.boardSha256) throw new Error('dist/ dựng từ engine khác. Chạy lại: npm run build');
  const git = (...args) => execFileSync('git', args, { cwd: APP, encoding: 'utf8' }).trim();
  return {
    commit: git('rev-parse', 'HEAD'),
    ...(process.env.PR_HEAD_SHA && { prHeadCommit: process.env.PR_HEAD_SHA }),
    uncommittedChanges: git('status', '--porcelain', '--', '.', '../../crates', '../../configs') !== '',
    buildId: built.buildId,
    engine: { commit: release.engine.commit, sha256: release.engine.wasmSha256 },
    board: { files: [release.board, release.chip], sha256: release.boardSha256 },
  };
}

async function exportTo(out) {
  // Xóa trước, để tệp cũ không bị tưởng là kết quả của lần chạy này.
  for (const name of [...PRESETS.map((id) => id.replace(/^bat(\d+)-tat(\d+)$/, (_, a, b) => `light-${a === b ? a : `${a}-${b}`}.json`)), 'evidence.json']) rmSync(join(out, name), { force: true });
  const lab = readLab();
  const from = provenance(lab.release);
  const engine = nodeEngine({ lab });
  try {
    const files = await exportTraces(engine);
    const evidence = {
      schema: 'machlab.light-trace-evidence', version: 1, ...from,
      inputScale: 'Mức 0 đến 100 là thang quy ước, đưa vào A0 thành 0 đến 5000 mV. adc là mã 10 bit firmware đọc được: floor(mức x 10,24), tối đa 1023. Không phải lux.',
      timebase: 'Số thứ tự mẫu, bắt đầu từ 1. Không phải giây.',
      files: Object.fromEntries(files.map((f) => [f.name, f.evidence])),
    };
    mkdirSync(out, { recursive: true });
    for (const f of files) writeFileSync(join(out, f.name), f.text);
    writeFileSync(join(out, 'evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    for (const f of files) console.log(`${f.evidence.sha256}  ${join(out, f.name)}  đổi ở mẫu ${f.evidence.changesAt.join(', ')}`);
    console.log(`Bằng chứng: ${join(out, 'evidence.json')}`);
  } finally {
    engine.dispose();
  }
}

async function verifyFiles(paths) {
  const engine = nodeEngine();
  let bad = 0;
  try {
    for (const path of paths) {
      let result;
      try {
        result = await verifyLightTrace(engine, readLightTrace(readFileSync(path)));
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
  const { values, positionals: [command, ...paths] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: join(APP, 'out/light-trace') } } });
  try {
    if (command === 'export' && !paths.length) await exportTo(resolve(values.out));
    else if (command === 'verify' && paths.length) process.exitCode = (await verifyFiles(paths)) ? 1 : 0;
    else throw new Error('Dùng: light-trace.mjs export [--out thư-mục] | verify <tệp.json> ...');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
