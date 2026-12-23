// SPDX-License-Identifier: MIT
import { observe } from '../core/observe.js';
import { wordsFor } from '../platform/registry.js';

export function presetPct(id) {
  const m = /^(cao-)?bat(\d+)-tat(\d+)$/.exec(id ?? '');
  return m ? { sense: m[1] ? 1 : 0, on: Number(m[2]), off: Number(m[3]) } : null;
}
export function ruleText(id) {
  const p = presetPct(id);
  if (!p) return id;
  return p.sense ? `Bật khi từ ${p.on} trở lên, tắt khi dưới ${p.off}` : `Bật khi dưới ${p.on}, tắt khi từ ${p.off} trở lên`;
}
export const stateWord = (v) => (v ? 'bật' : 'tắt');

/** Câu mô tả điều quan sát được, không chấm điểm. */
export function observationLines(experiment, samples, outputs) {
  const w = wordsFor(experiment);
  const seen = observe(samples, outputs, experiment.sense);
  const lines = [];
  const n = seen.changesAt.length;
  lines.push({ tone: 'plain', text: n ? `${w.device} đổi trạng thái ${n} lần, ở mẫu ${seen.changesAt.join(', ')}.` : `${w.device} không đổi trạng thái lần nào.` });
  for (const s of seen.noisy) lines.push({ tone: 'warn', text: `Từ mẫu ${s.from} đến mẫu ${s.to}, ${w.deviceLower} đổi ${s.changes} lần.` });
  if (seen.wrongLow.length) lines.push({ tone: 'warn', text: `${w.wrongLow} ở mẫu ${seen.wrongLow.join(', ')}.` });
  if (seen.wrongHigh.length) lines.push({ tone: 'warn', text: `${w.wrongHigh} ở mẫu ${seen.wrongHigh.join(', ')}.` });
  if (!seen.conclusive) lines.push({ tone: 'plain', text: 'Chuỗi này chưa có đủ hai vùng rõ, từ 20 trở xuống và từ 80 trở lên, nên chỉ để thăm dò.' });
  else if (seen.meets) lines.push({ tone: 'good', text: w.meets });
  return lines;
}
