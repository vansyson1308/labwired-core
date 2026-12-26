// SPDX-License-Identifier: MIT
// Chỗ duy nhất đọc hợp đồng "hsa.plate-approval/v1" của CAD3D (docs/round7-contract.json
// trong repo cad3d): số nào từ đâu ra, đối chiếu với bản vẽ nào, và người vận hành đã duyệt
// nội dung nào. CAD3D giữ và quyết định cả ba; ở đây chỉ đọc lại. Thiếu hay lạ thì là
// "unknown", không suy ra từ con số.

export const SCHEMA = 'hsa.plate-approval/v1';
export const CONTRACT = 1;
/** Các khả năng mà bản giao bắt buộc phải có. */
export const NEEDED = {
  fieldOrigins: 'lưu nguồn của từng số',
  approvalInWorkbench: 'duyệt trên trang CAD3D',
  exportsApprovedOnly: 'chỉ lưu và xuất mốc đã duyệt',
  linkedDrawing: 'giữ bản vẽ gốc cùng dự án',
};
export const ORIGINS = ['provided', 'defaulted', 'edited', 'unknown'];
export const APPROVALS = ['pending', 'approved', 'stale', 'legacy', 'unknown'];
/** Vì sao một lời duyệt không còn dùng được, theo `approval.reasons` của docs/round10-contract.json. Lạ thì bỏ. */
export const REASONS = ['never', 'edited', 'sourcesChanged', 'sourcesUnseen', 'altered', 'movedStore', 'noEvidence'];
const HASH = /^[0-9a-f]{64}$/;

/** @returns {{ok: boolean, version: number|null, missing: string[], imports: string[]}} */
export function readContract(can) {
  const c = can?.contract?.schema === SCHEMA ? can.contract : null;
  const version = Number.isInteger(c?.version) ? c.version : null;
  const missing = Object.keys(NEEDED).filter((k) => c?.[k] !== true);
  return { ok: version >= CONTRACT && !missing.length, version, missing, imports: Array.isArray(c?.imports) ? c.imports.filter((i) => typeof i === 'string') : [] };
}

/** Nguồn của từng số, theo đúng danh sách đường dẫn được hỏi. */
export function readOrigins(held, paths) {
  const said = held?.fieldOrigins;
  return Object.fromEntries(paths.map((p) => [p, said && Object.hasOwn(said, p) && ORIGINS.includes(said[p]) ? said[p] : 'unknown']));
}

/** Bản vẽ mà các số được đối chiếu với, hoặc lời nói rõ là nhập tay, hoặc chưa có. */
export function readSource(s) {
  if (s?.kind === 'drawing' && HASH.test(s.sha256 ?? '')) return { kind: 'drawing', sha256: s.sha256 };
  if (s?.kind === 'manual') return { kind: 'manual', id: String(s.id ?? '') };
  return s?.kind === 'none' ? { kind: 'none' } : null;
}

/** Trang duyệt chỉ được nằm ở chính trang CAD3D trên máy này. */
const pageOf = (page, base) => (base && typeof page === 'string' && page.startsWith(base) ? page : null);
function read(a, source, base) {
  if (!a || !APPROVALS.includes(a.state)) return { status: 'unknown', at: null, source: null, page: null, toConfirm: [] };
  return { status: a.state, ...(REASONS.includes(a.reason) && { why: a.reason }), at: a.approvedAt ?? null, source: readSource(source), page: pageOf(a.page, base), toConfirm: Array.isArray(a.toConfirm) ? a.toConfirm.filter((p) => typeof p === 'string') : [] };
}

/** Từ câu trả lời của cad_open: bản nháp và từng mốc. Duyệt nói về nội dung khác là đã cũ. */
export function readApproval(opened, base = opened?.workbench?.url) {
  const draft = read(opened?.approval, opened?.source, base);
  if (draft.status === 'approved' && opened.approval.contentHash !== opened.contentHash) draft.status = 'stale';
  return { draft, revisions: Object.fromEntries((opened?.revisions ?? []).map((r) => [r.id, read(r.approval, r.approval?.source, base)])) };
}
