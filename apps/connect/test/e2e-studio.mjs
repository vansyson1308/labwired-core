// SPDX-License-Identifier: MIT
// Màn Kết nối trong Studio dùng chung lời nhắc với trang /connect: node e2e-studio.mjs GÓI_ĐÃ_GIẢI_NÉN THƯ_MỤC_RA
// Chỉ có nghĩa với gói dựng từ commit đã có loi-nhac.js; cặp R11 đã đóng băng thì chưa có và phép này báo BLOCKED.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { profile, windows } from '../../hardware-demo/e2e/profile.mjs';
import { prompt } from '../../hardware-demo/web/loi-nhac.js';
import { launch } from './trinh-duyet.mjs';

const [gift, out] = process.argv.slice(2).map((x) => resolve(x));
if (!existsSync(join(gift, 'ung-dung/app/lab/apps/hardware-demo/web/loi-nhac.js'))) { console.log('BLOCKED  Gói này dựng từ commit chưa có màn Kết nối mới'); process.exit(3); }
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
const { env, base, step, lock } = p;
const [node, cai] = [join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), join(gift, 'bo-cai/apps/connect/installer/cai.mjs')];
let browser;
try {
  const r = spawnSync(node, [cai, 'install'], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  const url = `http://127.0.0.1:${lock().port}`;
  const state = async () => (await fetch(`${url}/api/state`)).json();
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/#/ket-noi`);
  await page.locator('#other-client').click().catch(() => {});
  for (const client of ['claude', 'desktop', 'codex']) {
    await page.locator(`#${client} [data-self] > summary`).click();
    await page.locator(`#${client} [data-sayings] summary`).click();
    assert.deepEqual(await page.locator(`#${client} [data-sayings] pre`).allTextContents(), [prompt('check'), prompt('tryout')]);
  }
  step('Cả ba client có đúng hai câu thử của trang');
  const { connect: { servers }, workshop } = await state();
  await page.locator('#codex [data-hand] summary').click();
  assert.deepEqual(await page.locator('#codex [data-hand] pre').allTextContents(), ['cad', 'lab'].flatMap((k) => [`hardware-studio-${k}`, servers[k].command, ...servers[k].args]));
  assert.deepEqual(servers.cad.args.slice(-3), ['cad', '--data-dir', join(base, 'workspaces/v1/cad')]);
  step('Ô điền tay đúng tên, lệnh và từng tham số, đường dẫn tuyệt đối');
  assert.match(workshop.storeId, /\S{6,}/);
  const folders = await page.locator('#folders pre').allTextContents();
  assert.deepEqual(folders.slice(0, 2), [workshop.folder, workshop.storeId]);
  assert.equal(await page.locator('#folders a').count(), 0, 'Chưa đăng trang thì không được có liên kết');
  assert.deepEqual(errors, []);
  await page.screenshot({ path: join(out, 'ket-noi.png'), fullPage: true });
  step('Mã kho hiện để so với câu trả lời của trợ lý');
  p.finish();
} catch (error) { p.finish(error); } finally { await browser?.close(); }
