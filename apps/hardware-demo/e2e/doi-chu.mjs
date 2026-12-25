// SPDX-License-Identifier: MIT
// Chủ kho bị tắt ngang, rồi cổng cũ của nó mở lại cho một kho khác, trên gói đã giải nén.
//
//   node doi-chu.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
//
// Chủ kho ở đây là một client ngoài: nó mở kho trước nên giữ trang CAD3D, ứng dụng vào sau. Trang
// đã đọc dự án qua chủ cũ thì không được ghi bằng những gì nó đọc lúc đó, và không một lệnh nào của
// nó được rơi sang kho mới đang ngồi ở cổng cũ.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { gone, kill, newHome, openBrowser, openPage, out, processes, root, sha256, start, stateOf, step, trial, until, untouched, windows } from './harness.mjs';

const FIGURES = { 'plate.width': 90, 'plate.height': 60, 'plate.thickness': 4, 'a.diameter': 5, 'a.pitchX': 70, 'a.pitchY': 40, 'a.centerX': 0, 'a.centerY': 0, 'b.diameter': 3, 'b.pitchX': 30, 'b.pitchY': 20, 'b.centerX': 0, 'b.centerY': 0 };
const command = join(root, 'app/cad3d', windows ? 'cad3d-mcp.exe' : 'cad3d-mcp');
const open = [];
async function client(name, args) {
  const before = new Set(processes().map((p) => p.pid));
  const s = new Session(name, { command, args, cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 30000, name });
  await s.open();
  open.push(s);
  return Object.assign(s, { pid: processes().find((p) => !before.has(p.pid)).pid });
}
const portOf = async (s) => Number(new URL((await s.call('cad_capabilities')).workbench.url).port);
/** Mọi tệp dự án của một kho, theo mã. */
const files = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('app.')).map((f) => join(f.parentPath, f.name)).sort().map((p) => [relative(dir, p), sha256(readFileSync(p))]));
const post = async (port, path, body, line) => {
  const at = `http://127.0.0.1:${port}`;
  const answer = await fetch(at + path, { method: 'POST', headers: { origin: at, 'x-kho': line }, body: JSON.stringify(body) });
  return { status: answer.status, ...await answer.json() };
};

await trial(async () => {
  await openBrowser();
  const home = newHome();
  const mine = join(home, 'workspaces', 'v1', 'cad');
  const other = join(out, 'du-lieu', 'kho khác');
  for (const dir of [mine, other]) mkdirSync(dir, { recursive: true });

  const owner = await client('chu-cu', ['--data-dir', mine]);
  const made = await owner.call('cad_create_plate', { name: 'Của tôi', set: FIGURES });
  const port = await portOf(owner);
  const app = await start(home);
  const page = await openPage(app.port, `#/du-an/${made.project}`);
  await page.locator('[data-fact="ID"]').filter({ hasText: made.project }).waitFor();
  const { workshop: before } = await stateOf(app.port);
  assert.equal(Number(new URL(before.url).port), port, 'Ứng dụng phải vào kho qua chủ cũ');
  step('Client ngoài giữ kho, ứng dụng vào sau và hiện dự án qua trang của nó', { port });

  // Tắt ngang chủ cũ; ngay sau đó một chương trình khác mở kho khác ở đúng cổng đó.
  kill(owner.pid);
  await until('chủ cũ dừng', () => !processes().some((p) => p.pid === owner.pid));
  const stranger = await client('kho-khac', ['--data-dir', other, '--port', String(port)]);
  assert.equal(await portOf(stranger), port, 'Phép thử cần đúng cổng cũ');
  const theirs = files(other);
  const ours = files(mine);

  const card = before.projects.find((p) => p.id === made.project);
  const old = await post(app.port, '/api/create', { name: 'Từ trang cũ', set: FIGURES }, before.line);
  assert.deepEqual([old.status, old.code], [409, 'restarted'], JSON.stringify(old));
  const save = await post(app.port, '/api/revision', { project: made.project, contentHash: card.contentHash, name: 'R1' }, before.line);
  assert.deepEqual([save.status, save.code], [409, 'restarted'], JSON.stringify(save));
  assert.deepEqual([files(other), files(mine)], [theirs, ours], 'Không kho nào được đổi');
  step('Cổng cũ nay thuộc kho khác: hai lệnh ghi từ trang cũ đều bị chặn, hai kho còn nguyên từng byte');

  // Ép đọc lại: trang phải sang lần đọc mới, qua chủ mới của đúng kho, rồi mới ghi được.
  const now = await until('ứng dụng đọc lại đúng kho', async () => { const { workshop: w } = await stateOf(app.port); return !w.trouble && w.line !== before.line && w; });
  assert.notEqual(Number(new URL(now.url).port), port);
  assert.deepEqual(now.projects.filter((p) => !p.sample).map((p) => p.id), [made.project]);
  await until('trang sang lần đọc mới', async () => (await page.locator('a.cad').first().getAttribute('href'))?.startsWith(now.url));
  const fresh = await post(app.port, '/api/create', { name: 'Sau khi đọc lại', set: FIGURES }, now.line);
  assert.equal(fresh.status, 200, JSON.stringify(fresh));
  assert.deepEqual(files(other), theirs);
  const listed = (await stranger.call('cad_list_projects')).projects.map((p) => p.project);
  assert.ok(!listed.includes(made.project) && !listed.includes(fresh.project));
  step('Đọc lại xong thì ghi được, và ghi vào đúng kho; kho khác không nhận gì', { from: port, to: Number(new URL(now.url).port) });

  await page.click('#quit');
  for (const s of open.splice(0)) await s.close();
  await gone();
  await untouched({ connections: false });
}).finally(async () => { for (const s of open) await s.close(); });
