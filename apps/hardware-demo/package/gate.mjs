#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Cổng giao bản dùng thử. Đọc phan-phoi.json, nói còn thiếu bằng chứng nào, và chỉ trả "đủ"
// khi mọi bằng chứng cần cho mức đó nói về đúng một tệp ZIP và có người đã duyệt tệp ấy.
//
//   node gate.mjs [--report THƯ_MỤC]   mã 0: đủ cho bản dùng thử; mã 3: BLOCKED; mã 1: khai sai
//
// --report là báo cáo của chính lượt dựng được chọn. Ba bằng chứng do máy làm (đối chiếu tĩnh,
// Defender, hợp đồng CAD3D) được đọc lại từ đó, không tin lời khai trong phan-phoi.json. Không
// có báo cáo thì cả hai mức đều BLOCKED; đầu ra "claimed" chỉ nói lời khai đã đủ để đi lấy báo cáo.
//
// Cổng này không liên quan tới bản cá nhân dựng trên máy của người dùng (PERSONAL-SETUP.md).
//
// Không có mức phát hành công khai trong workflow nào. Ở đây chỉ kể nó còn thiếu gì.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

export const NAMES = {
  static: 'Đối chiếu tĩnh, nguồn của mọi tệp', defender: 'Microsoft Defender', windowsTests: 'Phép thử trên Windows Server', cadContract: 'CAD3D giữ nguồn số và việc duyệt',
  chromeWindows10: 'Tải bằng Chrome trên Windows 10', chromeWindows11: 'Tải bằng Chrome trên Windows 11',
  signature: 'Chữ ký số có dấu thời gian', licenses: 'Giấy phép', aiClaude: 'Claude Code đã đăng nhập làm trọn bài', aiCodex: 'Codex CLI đã đăng nhập làm trọn bài',
};
const TRIAL = ['static', 'defender', 'windowsTests', 'cadContract', 'chromeWindows10', 'chromeWindows11'];
const STATUS = ['PASS', 'FAIL', 'BLOCKED'];
const SHA = /^[0-9a-f]{64}$/;

/** @returns {{errors: string[], trial: {ok: boolean, missing: string[]}, public: {ok: boolean, missing: string[]}}} */
export function decide(d) {
  const errors = [];
  if (d?.schema !== 'hardware-studio.distribution' || d.version !== 1) errors.push('Không đúng định dạng.');
  const why = {};
  for (const key of Object.keys(NAMES)) {
    const e = d?.evidence?.[key];
    if (!STATUS.includes(e?.status)) { errors.push(`${key}: trạng thái phải là ${STATUS.join(', ')}.`); why[key] = 'không khai'; continue; }
    if (e.status !== 'PASS') { why[key] = `${e.status}. ${e.note ?? ''}`.trim(); continue; }
    // PASS mà không nói ai kiểm, lúc nào, trên tệp nào thì không phải bằng chứng.
    const lacks = [!e.by && 'người hoặc lượt kiểm', Number.isNaN(Date.parse(e.at ?? '')) && 'thời điểm', !e.source && 'nơi xem lại'].filter(Boolean);
    if (lacks.length) { errors.push(`${key}: ghi PASS nhưng thiếu ${lacks.join(', ')}.`); why[key] = 'PASS không có bằng chứng'; } else if (!SHA.test(d.sha256 ?? '') || e.sha256 !== d.sha256) why[key] = 'bằng chứng thuộc về một tệp ZIP khác';
  }
  const extra = [];
  if (!Number.isInteger(d?.run)) extra.push('Chưa chọn lượt dựng.');
  if (!SHA.test(d?.sha256 ?? '')) extra.push('Chưa ghi SHA-256 của tệp ZIP.');
  const a = d?.approval;
  if (!a) extra.push('Chưa có người duyệt.');
  else if (!a.by || Number.isNaN(Date.parse(a.at ?? '')) || a.sha256 !== d.sha256) extra.push('Lời duyệt thiếu tên, thời điểm, hoặc nói về một tệp ZIP khác.');
  const lack = (keys) => [...keys.filter((k) => why[k]).map((k) => `${NAMES[k]}: ${why[k]}`), ...extra];
  const [trial, all] = [lack(TRIAL), lack(Object.keys(NAMES))];
  return { errors, trial: { ok: !errors.length && !trial.length, missing: trial }, public: { ok: !errors.length && !all.length, missing: all } };
}

/** Điều báo cáo của chính lượt dựng nói khác với lời khai. */
export function against(d, { audit, defender, manifest }) {
  const out = [];
  if (audit?.schema !== 'hardware-studio.static-audit' || audit.status !== 'passed' || audit.zip.sha256 !== d.sha256) out.push('Báo cáo đối chiếu tĩnh của lượt dựng không đạt, hoặc thuộc về tệp ZIP khác.');
  if (defender?.status !== 'PASS' || defender.zipSha256 !== d.sha256) out.push('Báo cáo Defender của lượt dựng không đạt, hoặc thuộc về tệp ZIP khác.');
  if (manifest?.designContract?.ok !== true) out.push('CAD3D trong gói thiếu khả năng bắt buộc của vòng 7.');
  return out;
}

/**
 * Kết luận sau cùng. Báo cáo của máy ràng buộc cả hai mức, và phát hành không bao giờ đủ khi
 * bản dùng thử còn thiếu.
 * @param {object|null} report ba báo cáo của lượt dựng, hoặc null khi không có
 */
export function judge(d, report) {
  const said = decide(d);
  const machine = report ? against(d, report) : ['Không có báo cáo của lượt dựng, nên lời khai về phần máy kiểm chưa được đối chiếu.'];
  const level = (missing) => ({ ok: !said.errors.length && !missing.length, missing });
  const trial = level([...said.trial.missing, ...machine]);
  return { errors: said.errors, claimed: said.trial.ok, trial, public: level([...new Set([...said.public.missing, ...trial.missing])]) };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { values } = parseArgs({ options: { report: { type: 'string' } } });
  const d = JSON.parse(readFileSync(join(import.meta.dirname, 'phan-phoi.json'), 'utf8'));
  const read = (name) => { try { return JSON.parse(readFileSync(join(values.report, name), 'utf8').replace(/^\ufeff/, '')); } catch { return null; } };
  const said = judge(d, values.report ? { audit: read('doi-chieu-tinh.json'), defender: read('defender.json'), manifest: read('release-manifest.json') } : null);
  const list = (items) => items.map((m) => `- ${m}`).join('\n');
  const text = [
    `## Bản dùng thử: ${said.trial.ok ? 'đủ bằng chứng' : 'BLOCKED'}`, '', ...(said.errors.length ? ['Khai sai:', list(said.errors), ''] : []), list(said.trial.missing), '',
    `## Phát hành công khai: ${said.public.ok ? 'đủ bằng chứng, nhưng workflow này không phát hành' : 'BLOCKED'}`, '', list(said.public.missing), '',
  ].join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `claimed=${said.claimed}\ntrial=${said.trial.ok}\nrun=${Number.isInteger(d.run) ? d.run : ''}\nsha256=${SHA.test(d.sha256 ?? '') ? d.sha256 : ''}\n`);
  process.exitCode = said.errors.length ? 1 : said.trial.ok ? 0 : 3;
}
