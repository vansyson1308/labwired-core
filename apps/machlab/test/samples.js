// SPDX-License-Identifier: MIT
// Dựng phiếu tổng hợp bằng cách chạy ELF thật. Mọi phiếu có testData: true.
import { presetIdFor } from '../src/platform/gate.js';
import denSanTruong from '../src/templates/den-san-truong.js';
import { provenanceOf } from '../src/core/runner.js';

export const DUSK = denSanTruong.main.samples;

export async function makeRun(run, release, id, presetId, samples = DUSK, scenarioId = 'chinh') {
  const r = await run(presetId, samples);
  return { id, presetId, scenarioId, scenarioVersion: scenarioId === 'chinh' ? 1 : 0, samples, adc: r.adc, outputs: r.outputs, provenance: provenanceOf(release, presetId) };
}

export async function makeSubmission(run, release, n, { on = 40, off = 60, runs = 2, marks, explanation = '', predicted = 3, challenge = null, extra = {} } = {}) {
  const pad = String(n).padStart(2, '0');
  const list = [];
  if (runs >= 1) list.push(await makeRun(run, release, `chay-${pad}a`, 'bat50-tat50'));
  if (runs >= 2) list.push(await makeRun(run, release, `chay-${pad}b`, presetIdFor(0, on, off)));
  return {
    schema: 'machlab.submission', version: 1, id: `phieu-thu-${pad}`, revision: 1, testData: true,
    lesson: denSanTruong,
    alias: `DỮ LIỆU THỬ ${pad}`,
    prediction: { changes: predicted, reason: '' },
    runs: list,
    marks: marks ?? [],
    explanation, challenge, transfer: null, ...extra,
  };
}
