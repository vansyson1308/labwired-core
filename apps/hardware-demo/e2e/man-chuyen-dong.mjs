// SPDX-License-Identifier: MIT
// Màn "Chuyển động" nhìn từ người dùng: mọi thứ trang từng hiện ra trong lúc tua đều được ghi lại, rồi đối
// với đúng câu trả lời mà máy chủ đã gửi. Ở đây không biết cơ cấu nào đúng hay sai; chỉ kiểm rằng trang
// không bao giờ đặt số của góc này, mô hình này dưới nhãn của góc khác, mô hình khác.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pause, until } from './harness.mjs';

/** Bắt đầu ghi: tải lại trang, rồi mỗi lần trang đổi là một dòng, và mọi câu trả lời của /api/pose theo góc và mô hình. */
export async function watch(page) {
  const answers = new Map();
  const asked = [];
  const reading = [];
  const keep = async (r) => {
    const { angle, contentHash } = r.request().postDataJSON();
    asked.push(angle);
    try { const { pose } = await r.json(); if (pose) answers.set(`${contentHash} ${angle}`, JSON.stringify(pose.probes.map((p) => p.at))); } catch { /* trang đã đóng, hoặc câu trả lời bị chặn */ }
  };
  page.on('response', (r) => { if (r.url().endsWith('/api/pose')) reading.push(keep(r)); });
  await page.reload(); // để mọi số trên trang đều đi qua chỗ ghi ở trên
  await fresh(page);
  await page.evaluate(() => {
    window.seenPoses = [];
    const read = () => {
      const status = document.getElementById('mo-status');
      if (!status.dataset.angle && !status.textContent) return;
      const rows = [...document.querySelectorAll('#mo-probes tbody tr')].map((tr) => [...tr.querySelectorAll('td[data-exact]')].map((td) => (td.dataset.exact === '' ? null : Number(td.dataset.exact))));
      const line = JSON.stringify({ model: document.querySelector('#mo-head [data-fact="Mã nội dung"]')?.textContent ?? '', wanted: Number(document.getElementById('mo-slider')?.value), angle: status.dataset.angle === '' ? null : Number(status.dataset.angle), fresh: status.dataset.fresh === 'true', dim: document.getElementById('mo-pose').dataset.fresh === 'false', stale: document.body.dataset.stale === 'true', rows, title: document.querySelector('#mo-pose h2')?.textContent ?? '' });
      if (window.seenPoses.at(-1) !== line) window.seenPoses.push(line);
    };
    new MutationObserver(read).observe(document.getElementById('motion'), { subtree: true, childList: true, attributes: true, characterData: true });
    read();
  });
  return {
    asked,
    /** Mọi khung hình đã hiện: số phải là câu trả lời của đúng góc ghi trên nó, và chỉ góc đang yêu cầu mới được coi là mới. */
    async settle(what) {
      const all = (await page.evaluate(() => window.seenPoses.splice(0))).map((l) => JSON.parse(l));
      await Promise.all(reading);
      assert.ok(all.length > 0, `${what}: trang không hiện gì`);
      for (const f of all) {
        assert.equal(f.dim, !f.fresh, `${what}: số cũ mà không mờ`);
        if (f.angle === null) { assert.deepEqual([f.fresh, f.rows], [false, []], `${what}: có số mà không ghi góc`); continue; }
        assert.ok(f.title.endsWith('°'), what);
        // Trang ghi trên và số ở dưới đổi trong cùng một lượt vẽ, nên MutationObserver chỉ thấy cả hai cùng lúc.
        assert.equal(JSON.stringify(f.rows), answers.get(`${f.model} ${f.angle}`), `${what}: số dưới nhãn ${f.angle}° không phải câu trả lời của góc đó, mô hình ${f.model.slice(0, 12)}`);
        if (f.fresh) assert.deepEqual([Math.abs(f.angle - f.wanted) < 0.006, f.stale], [true, false], `${what}: coi ${f.angle}° là mới khi đang yêu cầu ${f.wanted}°`);
      }
      return all;
    },
  };
}

export const fresh = (page, angle) => page.locator(`#mo-status[data-fresh="true"]${angle === undefined ? '' : `[data-angle="${angle}"]`}`).waitFor({ timeout: 30000 });
export async function goTo(page, angle) {
  await page.fill('#mo-angle', String(angle));
  await page.locator('#mo-angle').press('Enter');
  await page.locator('#mo-angle').blur();
  await fresh(page, angle);
}
/** Số trên trang, đủ chữ số, theo tên đầu đo. */
export const probesOn = (page) => page.locator('#mo-probes tbody tr').evaluateAll((rows) => Object.fromEntries(rows.map((r) => [r.dataset.probe, [...r.querySelectorAll('td[data-exact]')].map((td) => Number(td.dataset.exact))])));

const slide = (page, values, gap) => page.locator('#mo-slider').evaluate(async (s, [all, ms]) => {
  for (const v of all) { s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => { setTimeout(r, ms); }); }
}, [values, gap]);

/** Kéo nhanh, có câu trả lời chậm thất thường: dừng ở góc cuối, không câu nào tới trễ đè lên. */
export async function scrub(page, seenBy) {
  let n = 0;
  const slow = async (route) => { n += 1; await pause([5, 180, 20, 90, 0][n % 5]); await route.continue().catch(() => {}); };
  await page.route('**/api/pose', slow);
  await slide(page, Array.from({ length: 120 }, (_, i) => (i * 7) % 361), 6);
  await slide(page, [300, 12, 247.5], 0);
  await fresh(page, 247.5);
  const frames = await seenBy.settle('tua nhanh');
  assert.ok(frames.some((f) => !f.fresh), 'Không lần nào trang nhận là đang hiện số cũ: phép thử chưa thử gì');
  assert.ok(seenBy.asked.length < 121, 'Mỗi nấc kéo đều gửi một câu hỏi');
  await page.unroute('**/api/pose', slow);
}

/** Chạy, đổi tốc độ, dừng: dừng rồi thì góc đứng yên, và góc đang hiện là góc đã giải. */
export async function play(page, seenBy) {
  await goTo(page, 100);
  await page.click('#mo-play');
  await pause(700);
  await page.selectOption('#mo-speed', '90');
  await pause(500);
  await page.click('#mo-play');
  await fresh(page);
  const at = await page.locator('#mo-status').getAttribute('data-angle');
  await pause(300);
  assert.equal(await page.locator('#mo-status').getAttribute('data-angle'), at, 'Đã dừng mà vẫn chạy');
  const frames = await seenBy.settle('chạy và dừng');
  assert.ok(new Set(frames.map((f) => f.angle)).size > 3, 'Không thấy chạy');
  return Number(at);
}

/** Kho mất giữa lúc đang hỏi: số đang có thành số cũ, có lại thì tự hỏi lại đúng góc đó. */
export async function loseStore(page, seenBy, { lose, restore }) {
  await goTo(page, 60);
  await seenBy.settle('trước khi mất kho');
  await lose();
  await page.locator('body[data-stale="true"]').waitFor({ timeout: 20000 });
  await page.locator('#mo-status[data-fresh="false"]').filter({ hasText: 'Mất kết nối' }).waitFor({ timeout: 10000 });
  await slide(page, [75], 0);
  await pause(300);
  const lost = await seenBy.settle('đang mất kho');
  assert.ok(lost.filter((f) => f.stale).every((f) => !f.fresh && f.angle === 60), 'Mất kho mà vẫn nhận số là mới');
  await restore();
  await page.locator('body[data-stale="false"]').waitFor({ timeout: 60000 });
  await fresh(page);
  await seenBy.settle('có kho lại');
}

/** Mô hình đổi khi câu hỏi cũ còn đang bay: câu trả lời cũ không bao giờ được hiện. */
export async function changeMidway(page, seenBy, change) {
  await goTo(page, 200);
  await page.click('#mo-path');
  await page.locator('#mo-path-say').waitFor({ timeout: 60000 });
  const before = await page.locator('#mo-head [data-fact="Mã nội dung"]').innerText();
  let release;
  let held = 0;
  const wait = new Promise((done) => { release = done; });
  // Máy chủ đã trả lời xong cho mô hình cũ; chỉ có câu trả lời là đến muộn.
  const late = async (route) => { if (route.request().postDataJSON().contentHash !== before) { await route.continue(); return; } const answer = await route.fetch(); assert.ok(answer.ok()); held += 1; await wait; await route.fulfill({ response: answer }).catch(() => {}); };
  await page.route('**/api/pose', late);
  await slide(page, [210], 0);
  await until('câu hỏi cũ đang bay', () => held > 0);
  const now = await change();
  await page.locator('#mo-head [data-fact="Mã nội dung"]').filter({ hasText: now }).waitFor({ timeout: 20000 });
  assert.equal(await page.locator('#mo-path-say').count(), 0, 'Hành trình của mô hình cũ còn đứng trên trang');
  release();
  await fresh(page);
  await pause(200);
  const frames = await seenBy.settle('mô hình đổi giữa chừng');
  assert.ok(frames.filter((f) => f.model === now).every((f) => f.angle !== 210), 'Tư thế của mô hình cũ hiện dưới mô hình mới');
  await page.unroute('**/api/pose', late);
  return before;
}

export async function route(page, { from, to, step }, name) {
  await page.selectOption('#mo-source', 'range');
  for (const [id, v] of Object.entries({ 'mo-from': from, 'mo-to': to, 'mo-step': step })) await page.fill(`#${id}`, String(v));
  const old = await page.locator('#mo-csv').getAttribute('href', { timeout: 200 }).catch(() => null);
  await page.click('#mo-path');
  await until('trang có hành trình mới', async () => (await page.locator('#mo-csv').count()) > 0 && (await page.locator('#mo-csv').getAttribute('href')) !== old && !(await page.locator('#mo-path').isDisabled()), 60000);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#mo-csv')]);
  await download.saveAs(name);
  return readFileSync(name, 'utf8');
}
/** Lịch bước thử: tải tệp lịch, tính lại mã và từng góc từ số bước. */
export async function schedule(page, name, { stepsPerTurn, every, speed, direction }) {
  await page.selectOption('#mo-source', 'steps');
  for (const [id, v] of Object.entries({ 'mo-turn': stepsPerTurn, 'mo-every': every, 'mo-rate': speed })) await page.fill(`#${id}`, String(v));
  await page.selectOption('#mo-direction', String(direction));
  const old = await page.locator('#mo-command').getAttribute('data-sha', { timeout: 200 }).catch(() => null);
  await page.click('#mo-path');
  await until('trang có lịch mới', async () => (await page.locator('#mo-command').count()) > 0 && (await page.locator('#mo-command').getAttribute('data-sha')) !== old, 60000);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#mo-schedule')]);
  await download.saveAs(name);
  return { text: readFileSync(name), sha: await page.locator('#mo-command').getAttribute('data-sha') };
}
