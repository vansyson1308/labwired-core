// SPDX-License-Identifier: MIT
// Trục mô phỏng nối với cơ cấu: Mạch Lab chạy firmware và mô hình trục, CAD3D giải đầu công tác ở đúng
// những góc đã đi qua, còn ở đây chỉ hỏi hai bên, ghép theo góc và gọi phép so sánh chung với máy chủ MCP.
import { createHash } from 'node:crypto';
import { anglesOf, integration, poseTable, readTarget, report } from '../machlab/truc/bao-cao.js';
import { saidWrong, sheetWrong } from '../machlab/truc/doi-chieu.js';
import { driveTrace, named } from '../machlab/truc/hsa-trace.js';
import { scopeSays } from '../machlab/truc/pham-vi.js';
import { Problem } from './problem.mjs';

const need = (ok, say) => { if (!ok) throw new Problem('input', say); };
const PAGE = 400;
/** Nhiều hơn thì phải hỏi CAD3D quá lâu; bảo người dùng giảm số bước hoặc số vòng, không tự lấy thưa. */
export const MOST_ANGLES = 6400;
const FAULTS = ['lost_steps', 'home_stuck'];

/** Yêu cầu của trang thành cấu hình của lab_run_axis. Máy chủ Mạch Lab kiểm lại toàn bộ; đây chỉ chọn trường. */
export function axisConfig({ stepsPerTurn, speedDegPerS, startDeg, turns, direction, fault }) {
  need(Number.isInteger(turns) && turns >= 1 && turns <= 5, 'Số vòng phải từ 1 tới 5.');
  need([1, -1].includes(direction), 'Chiều phải là 1 hoặc −1.');
  need([stepsPerTurn, speedDegPerS, startDeg].every(Number.isFinite), 'Số bước, tốc độ và góc lúc bật nguồn phải là số.');
  need(fault === null || FAULTS.includes(fault?.kind), 'Không có lỗi này.');
  return { stepsPerTurn, speedDegPerS, startDeg, program: [{ do: 'home' }, { do: 'turn', degrees: 360 * turns * direction }], fault };
}

/** Góc trong một vòng, đưa về khoảng của trục dẫn. null là cơ cấu không có góc đó. */
export function toDriver(deg, { min, max }) {
  for (const g of [deg, deg - 360, deg + 360]) if (g >= min - 1e-9 && g <= max + 1e-9) return Math.min(max, Math.max(min, g));
  return null;
}

const sha256 = (x) => createHash('sha256').update(x).digest('hex');

/**
 * @param {{lab: (tool: string, args: object) => Promise<any>, solve: (angles: number[]) => Promise<{angle: number, solved: boolean, probes: {id: string, at: number[], within: number[]|null}[]}[]>}} ask
 * @param of `target`, `proof` và `scope` là của đúng nội dung `model`; `pack` là gói đã xuất từ nội dung đó, `programs` là mã của hai phần mềm
 */
export async function runAxis({ lab, solve }, { config, driver, probe, model, target = null, proof = null, scope = null, pack = null, programs = null, known = new Map() }) {
  const said = await lab('lab_run_axis', config);
  const all = async (what) => {
    const rows = [];
    for (let offset = 0; offset !== null;) { const page = await lab('lab_read_axis_run', { run: said.run, what, offset, limit: PAGE }); rows.push(...page.rows); offset = page.next; }
    return rows;
  };
  const rows = await all('steps');
  const events = await all('events');
  const run = { ...said, rows, events };
  const wanted = anglesOf(run).filter((g) => !known.has(g));
  need(wanted.length <= MOST_ANGLES, `Lần chạy này đi qua ${wanted.length} góc khác nhau, quá ${MOST_ANGLES}. Giảm số bước mỗi vòng.`);
  const pairs = wanted.map((g) => [g, toDriver(g, driver)]);
  for (const [g, at] of pairs) if (at === null) known.set(g, null); // ngoài khoảng của trục dẫn: thiếu tư thế, và báo cáo sẽ nói thiếu
  const askable = pairs.filter(([, at]) => at !== null);
  const poses = askable.length ? await solve(askable.map(([, at]) => at)) : [];
  // Đường mục tiêu ghi trong trục tọa độ của khung, nên đầu công tác cũng phải đọc ở đó, không phải tọa độ của cả cụm.
  const place = (p) => (target ? p?.within : p?.at) ?? null;
  askable.forEach(([g], i) => known.set(g, poses[i].solved ? place(poses[i].probes.find((p) => p.id === probe)) : null));
  const poseOf = poseTable([...known].map(([g, p]) => [g, ...(p ?? [])]));
  const told = report(run, { poseOf, target, proof });
  const [command, own] = ['commandDegMod360', 'modelDegMod360'].map((c) => said.columns.indexOf(c));
  const files = {};
  let trace = null;
  let whole = null;
  const missing = [];
  if (!target) missing.push('mô hình không có đường mục tiêu');
  else {
    try {
      const made = driveTrace(run, { contentHash: model, targetSha256: proof?.targetSha256 ?? pack?.targetSha256 ?? '', proofSha256: pack?.proofSha256 ?? null }, sha256);
      if (!proof && !pack?.targetSha256) throw Object.assign(new Error('CAD3D chưa cho mã của đường mục tiêu'), { code: 'no-target-hash' });
      files.trace = made.text;
      files.config = made.configText;
      trace = { sha256: sha256(made.text), events: made.trace.events.length };
      if (!pack) missing.push('chưa xuất hồ sơ hành trình của đúng nội dung này');
      if (pack?.bare) missing.push('hồ sơ hành trình đã xuất không kèm path-proof.json và target.json, CAD3D này chưa ghi chúng');
      // Báo cáo nêu mã của bằng chứng trong hồ sơ, còn tầng cơ khí chép lời CAD3D vừa trả. Hai thứ phải là một.
      const same = !pack || pack.bare || (pack.proofStatus === proof?.status && pack.targetSha256 === proof?.targetSha256);
      if (!same) missing.push('bằng chứng trong hồ sơ đã xuất khác bằng chứng CAD3D vừa trả; xuất lại hồ sơ rồi chạy lại');
      if (!programs) missing.push('không biết mã nguồn của hai phần mềm, vì đây không phải bản đóng gói');
      if (!scope) missing.push('CAD3D chưa cho biết phần nào của máy không được chấm (hsa.scope/v1)');
      if (pack && !pack.bare && same && programs && scope) {
        const names = { sha256: pack.proofSha256, packageSha256: pack.packageSha256, contentHash: model, targetSha256: pack.targetSha256, revision: pack.revision };
        const sheet = integration(told, { proof: names, programs, scope: scope.sheet, traces: [named(made.trace, `drive-trace-${said.run.slice(0, 12)}.json`, trace.sha256)] });
        // Đối lại với đúng những byte sắp lưu, không tin rằng lắp đúng: sai một mã thì không đưa ra tệp nào.
        const wrong = sheetWrong(JSON.parse(sheet.text), { traces: [{ text: made.text, configText: made.configText }], proof: names, programs, scope: scope.sheet, schedule: sheet.doc.schedule }, sha256);
        if (wrong.length) throw Object.assign(new Error(`báo cáo tích hợp không khớp với bằng chứng: ${saidWrong(wrong)}`), { code: 'evidence' });
        files.integration = sheet.text;
        whole = { overall: sheet.doc.overall, sha256: sha256(sheet.text) };
      }
    } catch (error) { if (!error.code) throw error; missing.push(error.message); }
  }
  const { results, refused, final, audit, commandSha256, counts, columns } = said;
  return {
    run: said.run, commandSha256, config: said.config, results, refused, final, audit, counts, status: said.status, probe, report: told, physicallyMeasured: false,
    columns, rows, tip: { command: rows.map((r) => (r[command] === null ? null : poseOf(r[command]))), model: rows.map((r) => (r[command] === null ? null : poseOf(r[own]))) },
    events: events.filter(([, pin]) => pin !== 'STEP'), // sườn lên của STEP đã là từng hàng
    goal: target && readTarget(target).segments, scope: scope && { ...scope, says: scopeSays(scope) }, trace, integration: whole, withoutIntegration: whole ? [] : missing, files,
  };
}

/** Một hàng mỗi xung: lệnh, mô hình, công tắc và đầu công tác ở cả hai góc. */
export function axisCsv(result) {
  const tip = ['commandX', 'commandY', 'commandZ', 'modelX', 'modelY', 'modelZ'];
  const three = (p) => p ?? [null, null, null];
  const lines = result.rows.map((r, i) => [...r, ...three(result.tip.command[i]), ...three(result.tip.model[i])].map((v) => v ?? '').join(','));
  return `${[...result.columns, ...tip].join(',')}\n${lines.join('\n')}\n`;
}
