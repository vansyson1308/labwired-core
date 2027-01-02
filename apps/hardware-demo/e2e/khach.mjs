// SPDX-License-Identifier: MIT
// Phần dùng chung của hai phép thử thiết kế tham số và chuyển động: một client ngoài qua STDIO, và người
// vận hành duyệt trên trang CAD3D bằng trình duyệt.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { context, exported, out, sha256, until } from './harness.mjs';

/** Mọi lần gọi MCP của phép thử, để ghi ra lenh-mcp.json. */
export const calls = [];
export let one = null;
/** Một client ngoài, đúng lệnh mà trang đưa ra. Mọi lần gọi được ghi lại, mô hình thì chỉ ghi mã. */
export async function connect(server) {
  const session = new Session('client-doc-lap', { ...server, cwd: out }, { log: join(out, `mcp-${calls.length}.txt`), timeoutMs: 60000, name: 'client-doc-lap' });
  await session.open();
  const [call, refusal] = [session.call.bind(session), session.refusal.bind(session)];
  const brief = ({ model, ...args }) => ({ ...args, ...(model && { model: `sha256 ${createHash('sha256').update(JSON.stringify(model)).digest('hex').slice(0, 16)}, ${JSON.stringify(model).length} byte` }) });
  const kept = async (tool, args, work, tell) => {
    const from = performance.now();
    const line = { at: new Date().toISOString(), tool, args: brief(args ?? {}) };
    calls.push(line);
    try { const v = await work(); Object.assign(line, { ms: Math.round(performance.now() - from), ...tell(v) }); return v; } catch (error) { line.error = error.message.slice(0, 300); throw error; }
  };
  session.call = (tool, args) => kept(tool, args, () => call(tool, args), (v) => Object.fromEntries(['project', 'version', 'contentHash', 'status', 'proposal', 'revision'].filter((k) => typeof v[k] !== 'object' && v[k] !== undefined).map((k) => [k, v[k]])));
  session.refusal = (tool, args) => kept(tool, args, () => refusal(tool, args), (v) => ({ refused: v }));
  session.exported = (file) => exported(server, file);
  one = session;
  return session;
}
export const post = async (port, path, body = {}) => {
  const answer = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { origin: `http://127.0.0.1:${port}` }, body: JSON.stringify(body) });
  return { status: answer.status, ...await answer.json() };
};

/** Trang đang mở dự án `id` hiện đúng phiên bản và mã nội dung mà client vừa nhận, không ai bấm đọc lại. */
export async function shown(page, o) {
  await page.locator('#pm-head [data-fact="Mã nội dung"]').filter({ hasText: o.contentHash }).waitFor({ timeout: 15000 });
  await until('trang hiện đúng phiên bản', async () => await page.locator('#pm-head [data-fact="Phiên bản"]').innerText() === String((await one.call('cad_open', { project: o.project })).version), 15000);
  assert.equal(await page.locator('#pm-head [data-fact="ID"]').innerText(), o.project);
}
/** Người vận hành duyệt trên trang CAD3D; phép thử bấm đúng nút trên đúng trang mà ứng dụng dẫn tới. */
export async function approve(page, name) {
  const [cad] = await Promise.all([context.waitForEvent('page'), page.click('#pm-review')]);
  try {
    await cad.locator('#approval-state[data-state="pending"], #approval-state[data-state="stale"]').waitFor({ timeout: 120000 }); // có khớp thì CAD3D quét cả hành trình trước khi cho duyệt
    // Người duyệt phải thấy đúng nội dung mà ứng dụng đang hiện, kể cả hình của nó.
    assert.equal(await cad.locator('#approval-hash').innerText(), await page.locator('#pm-head [data-fact="Mã nội dung"]').innerText());
    await cad.locator('#dialog img').waitFor({ timeout: 30000 });
    await cad.locator('#approve:enabled').waitFor({ timeout: 30000 });
    await cad.screenshot({ path: join(out, `cad-duyet-${name}.png`) });
    await cad.click('#approve');
    await cad.locator('#approval-state[data-state="approved"]').waitFor({ timeout: 30000 });
  } finally { await cad.close(); }
  await page.bringToFront();
  await page.locator('#pm-approval[data-approval="approved"]').waitFor({ timeout: 15000 });
}

export const save = async (id, name) => {
  const o = await one.call('cad_open', { project: id });
  return one.call('cad_save_revision', { project: id, version: o.version, contentHash: o.contentHash, name });
};
export const packed = async (id, revision) => {
  const o = await one.call('cad_open', { project: id });
  const { artifact } = await one.call('cad_export_verified', { project: id, revision, contentHash: o.revisions.find((r) => r.id === revision).contentHash });
  const file = one.exported(artifact.file);
  assert.equal(sha256(readFileSync(file)), artifact.sha256);
  return { ...artifact, file };
};
