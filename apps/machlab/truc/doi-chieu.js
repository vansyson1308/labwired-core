// SPDX-License-Identifier: MIT
// Đối một báo cáo tích hợp với đúng những byte mà nó nêu tên, và với những mã đã ghim ở ngoài nó.
//
// Mã băm khớp chỉ nói tệp chưa đổi từ lúc băm. Hai lời khai trong cùng một gói khớp nhau cũng không nói gì: sửa cả
// hai là xong. Nên ở đây mỗi trường được so với một thứ tính lại từ byte, hoặc với mã ghim mà người gọi đưa vào.
// Trả mọi chỗ sai, mỗi chỗ có đường dẫn trường, giá trị đã thấy và giá trị phải có.
import { INTEGRATION_SCHEMA } from './bao-cao.js';
import { TRACE_SCHEMA, breaks } from './hsa-trace.js';
import { scopeApart } from './pham-vi.js';
import { CLOCK_US, POLICY, POLICY_SHA256 } from './theo-gio.js';
import { mod360 } from './truc-bench.js';

const near = (a, b, most) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= most;
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b));

function list() {
  const wrong = [];
  const put = (field, got, want) => wrong.push({ field, got: got === undefined ? null : got, want });
  return { wrong, put, is: (field, got, want) => { if (!same(got, want)) put(field, got, want); }, close: (field, got, want, most) => { if (!near(got, want, most)) put(field, got, want); } };
}

/**
 * Mọi trường của một trace đối với cấu hình của nó và với cơ cấu mà nó nói là của mình.
 * @param known {contentHash, targetSha256, proofSha256} tính từ gói, không chép từ báo cáo
 */
export function traceWrong(trace, configText, known, sha) {
  const { wrong, put, is, close } = list();
  is('schema', trace?.schema, TRACE_SCHEMA);
  if (wrong.length) return wrong;
  is('physicallyMeasured', trace.physicallyMeasured, false);
  for (const k of ['contentHash', 'targetSha256', 'proofSha256']) is(`for.${k}`, trace.for?.[k], known[k]);
  is('source.configSha256', trace.source.configSha256, sha(configText));
  const { config, firmware } = JSON.parse(configText);
  is('source.firmwareSha256', trace.source.firmwareSha256, trace.source.commands === 'firmware_simulated' ? firmware.sha256 : null);
  const { step, zeroDeg, turn } = trace.drive;
  is('drive.turn', turn, 'ccw_seen_from_plus_z');
  // Trục của Mạch Lab luôn đếm từ công tắc gốc ở 0°. Gốc khác là lịch chưa hỗ trợ, không phải lịch được đổi thầm về 0.
  is('drive.zeroDeg', zeroDeg, 0);
  close('drive.step', step.num / step.den, 360 / config.stepsPerTurn, 0);
  const beat = config.ticks / 2;
  is('clock.unit', trace.clock.unit, 'us');
  is('clock.cycleUs', trace.clock.cycleUs, beat * config.stepsPerTurn);
  const first = trace.events.find((e) => e.kind === 'step');
  if (first) close('clock.startUs', trace.clock.startUs, first.tUs - beat, 0.5);
  const at = (field, v) => {
    const a = (v.steps * 360) / config.stepsPerTurn;
    close(`${field}.angleDeg`, v.angleDeg, a, 1e-9);
    close(`${field}.angleMod360Deg`, v.angleMod360Deg, mod360(a), 1e-9);
  };
  for (const [i, e] of trace.events.entries()) {
    is(`events[${i}].seq`, e.seq, i);
    at(`events[${i}]`, e);
    if (e.model) at(`events[${i}].model`, e.model); else put(`events[${i}].model`, null, 'góc của mô hình');
    if (wrong.length > 20) break;
  }
  const law = breaks(trace);
  if (law && !wrong.length) put('events', law, 'đúng mọi luật của hsa.drive-trace/v1');
  return wrong;
}

/**
 * @param doc báo cáo tích hợp
 * @param has.traces [{text, configText}] đúng những byte đã lưu
 * @param has.proof {sha256, packageSha256, contentHash, targetSha256, revision} tính từ gói
 * @param has.programs {cad3dCommit, labCommit, contractSha256} của bản đang chạy, lấy ở ngoài báo cáo
 * @param has.scope mục scope tính từ mô hình trong gói
 * @param has.again báo cáo dựng lại từ trace và tư thế, để đối từng tầng, từng điều kiện và từng vòng; bỏ trống là chưa đối
 * @param has.schedule {startUs, cycleUs, turns, stepsPerTurn} tính lại từ trace; null là lần chạy không có lịch chuẩn
 */
export function sheetWrong(doc, { traces, proof, programs, schedule, scope, again = null }, sha) {
  const { wrong, put, is, close } = list();
  is('schema', doc?.schema, INTEGRATION_SCHEMA);
  if (wrong.length) return wrong;
  is('physicallyMeasured', doc.physicallyMeasured, false);
  is('policy.id', doc.policy?.id, POLICY);
  is('policy.sha256', doc.policy?.sha256, POLICY_SHA256);
  for (const [k, v] of Object.entries(proof)) is(`proof.${k}`, doc.proof?.[k], v);
  for (const [k, v] of Object.entries(programs)) is(`programs.${k}`, doc.programs?.[k], v);
  if (!schedule !== !doc.schedule) put('schedule', doc.schedule, schedule);
  else if (schedule) for (const [k, v] of Object.entries(schedule)) close(`schedule.${k}`, doc.schedule[k], v, k === 'startUs' ? 1e-6 : 0);
  if (doc.schedule) is('schedule.tickUs', doc.schedule.tickUs, CLOCK_US);
  const apart = scope && scopeApart(doc.scope, scope);
  if (apart) put(`scope.${apart}`, doc.scope?.[apart], scope[apart]);
  if (again) for (const k of ['layers', 'checks', 'turnEnds', 'overall']) deep(k, doc[k], again[k], put);
  is('traces.length', doc.traces?.length, traces.length);
  const names = doc.traces.map((t) => t.file);
  if (new Set(names).size !== names.length) put('traces.file', names, 'mỗi trace một tên');
  for (const [i, { text, configText }] of traces.entries()) {
    const t = doc.traces[i];
    if (!t) continue;
    const { source } = JSON.parse(text);
    is(`traces[${i}].sha256`, t.sha256, sha(text));
    is(`traces[${i}].configSha256`, t.configSha256, sha(configText));
    is(`traces[${i}].commands`, t.commands, source.commands);
    is(`traces[${i}].firmwareSha256`, t.firmwareSha256, source.firmwareSha256);
    wrong.push(...traceWrong(JSON.parse(text), configText, { ...proof, proofSha256: proof.sha256 }, sha).map((w) => ({ ...w, field: `traces[${i}] ${w.field}` })));
  }
  return wrong;
}

/** Từng lá của hai cây số, sai một phần triệu là khác. Lời giải thích thì không đối: đó là chữ, không phải bằng chứng. */
function deep(path, got, want, put) {
  if (path.endsWith('.why')) return;
  if (want !== null && typeof want === 'object') {
    for (const k of new Set([...Object.keys(want), ...Object.keys(got ?? {})])) deep(Array.isArray(want) ? `${path}[${k}]` : `${path}.${k}`, got?.[k], want[k], put);
  } else if (typeof want === 'number' ? !near(got, want, 1e-6) : got !== want) put(path, got, want);
}

/** Một câu cho người đọc: ở đâu, thấy gì, phải là gì. */
export const saidWrong = (wrong, most = 3) => {
  const show = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 80);
  return `${wrong.slice(0, most).map((w) => `${w.field} là ${show(w.got)}, phải là ${show(w.want)}`).join('; ')}${wrong.length > most ? `; và ${wrong.length - most} chỗ nữa` : ''}`;
};
