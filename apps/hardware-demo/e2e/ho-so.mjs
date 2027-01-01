// SPDX-License-Identifier: MIT
// Hồ sơ ZIP và trace gốc, trên gói đã giải nén, bằng plate-studio verify thật.
//
//   node ho-so.mjs THƯ_MỤC_GÓI THƯ_MỤC_BẰNG_CHỨNG
//
// MORPH ONE được xuất bằng nút của trang CAD3D, trình duyệt tải về, rồi người dùng đưa ZIP đó
// vào ứng dụng. Phép thử đứng thay người bấm. Không có cơ cấu thật nào ở đây.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { Session } from '../../machlab/mcp/integration/session.mjs';
import { readZip } from '../package/audit-zip.mjs';
import { context, exported, gone, newHome, openBrowser, manifest, openPage, out, report, sha256, start, stateOf, step, trial, until, untouched } from './harness.mjs';

const SAMPLE = join(import.meta.dirname, '../ho-so-mau');
const sample = { zip: join(import.meta.dirname, '../test/ho-so-mau/goi-R1_mask127-63_60deg.zip'), trace: join(SAMPLE, 'segment-tu-nhap.json') };

/** Cùng các tệp, đổi vài tệp, ghi lại không nén với CRC đúng: chỉ có nội dung là khác. */
function rebuilt(zip, change) {
  const [body, list] = [[], []];
  let at = 0;
  for (const e of readZip(zip).entries) {
    const [name, data] = [Buffer.from(e.name), change(e.name, e.data)];
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(0x21, 12);
    head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20, 4); head.copy(entry, 6, 4, 30); entry.writeUInt32LE(at, 42);
    body.push(head, name, data); list.push(entry, name);
    at += 30 + name.length + data.length;
  }
  const central = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(list.length / 2, 8); end.writeUInt16LE(list.length / 2, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, central, end]);
}

let mcp = [];
await trial(async () => {
  await openBrowser();
  const home = newHome();
  let app = await start(home);
  const page = await openPage(app.port, '#/kiem-ho-so');
  await until('kho thiết kế sẵn sàng', async () => (await stateOf(app.port)).workshop.url, 30000);
  const { servers } = (await stateOf(app.port)).connect;
  const open = async (name, server) => { const s = new Session(name, { ...server, cwd: out }, { log: join(out, `mcp-${name}.txt`), timeoutMs: 30000, name }); await s.open(); mcp.push(s); return s; };
  const [cad, lab] = await Promise.all([open('khach-cad', servers.cad), open('khach-lab', servers.lab)]);
  /** Đưa một ZIP vào trang, trả kết quả ứng dụng ghi. */
  const give = async (path, status) => {
    // Bấm thẻ chứ không goto: goto đúng địa chỉ đang mở là tải lại trang, và ô chọn tệp có thể nhận tệp trước khi trang nghe.
    await page.getByRole('link', { name: 'Kiểm hồ sơ', exact: true }).click();
    await page.locator('#package:visible').waitFor();
    await page.setInputFiles('#package', path);
    const sha = sha256(readFileSync(path));
    await page.locator(`[data-package="${sha}"][data-trace="${status}"]`).waitFor({ timeout: 30000 });
    return (await stateOf(app.port)).workshop.evidence.list.find((r) => r.packageSha256 === sha);
  };
  const shown = (name) => page.locator('#examined table').first().locator('tr').filter({ has: page.locator('td:first-child, th:first-child').getByText(name, { exact: true }) }).innerText();

  // 1. Xuất trên trang CAD3D, từ mẫu 2 của trace firmware, rồi đưa ZIP trong thư mục tải về vào.
  const signal = await lab.call('lab_export_segment_trace', { digits: [8, 0, 8, 6, 1, 9] });
  const digit = await cad.call('cad_create_digit', { name: 'Số lật của bé Ân' });
  const kept = await cad.call('cad_import_segment_trace', { json: signal.text, sha256: signal.sha256 });
  const { url } = (await stateOf(app.port)).workshop;
  const web = await context.newPage();
  await web.goto(`${url}digit.html#project=${digit.project}&trace=${kept.trace}&sample=2`);
  await web.getByText(/Mẫu 2\/6.*mặt nạ 63/).first().waitFor({ timeout: 30000 });
  await web.locator('#keep').click();
  await web.locator('#revision-name').fill('Mốc để xuất');
  await web.keyboard.press('Enter');
  await web.locator('#dialog').waitFor({ state: 'hidden' });
  await web.locator('#turn').fill('60');
  await web.waitForFunction(() => { const t = document.getElementById('pose-now')?.textContent ?? ''; return t.startsWith('Mẫu 2, lật 60') && !t.includes('đang'); });
  await web.locator('#export').click();
  await web.locator('#pack:enabled').waitFor({ timeout: 60000 });
  const [download] = await Promise.all([web.waitForEvent('download'), web.locator('#pack').click()]);
  const folder = join(out, 'Tải về của Ân');
  mkdirSync(folder, { recursive: true });
  const zip = join(folder, download.suggestedFilename());
  await download.saveAs(zip);
  await web.close();
  await page.bringToFront();
  const r = await give(zip, 'match');
  assert.deepEqual([r.kind, r.geometryVerified, r.traceVerified, r.cad, r.project, r.revision, r.trace.sha256, r.trace.sample, r.trace.digit], ['digit', true, true, 'recorded', digit.project, 'R1', signal.sha256, 2, 0]);
  assert.equal(r.firmware.status, 'match');
  assert.match(await shown('Cơ cấu thật'), /Chưa kiểm/);
  const kho = join(home, 'workspaces', 'v1');
  assert.deepEqual(readFileSync(join(kho, 'trace-goc', `${signal.sha256}.json`)), Buffer.from(signal.text), 'Trace giữ lại không đúng từng byte');
  const html = await (await fetch(`http://127.0.0.1:${app.port}/kiem-ho-so/${r.packageSha256}.html`)).text();
  for (const say of ['hình học đạt, trace khớp', 'Đã đối chiếu với đúng tệp trace gốc: mẫu 2, số 0, mặt nạ 63', 'Chưa kiểm: không có truyền động', signal.sha256, r.packageSha256]) assert.ok(html.includes(say), say);
  await page.screenshot({ path: join(out, 'ho-so-1-khop.png'), fullPage: true });
  await page.goto(`http://127.0.0.1:${app.port}/#/du-an/${digit.project}`);
  await page.locator(`[data-export="${r.packageSha256}"] .good`).filter({ hasText: 'hình học đạt, trace khớp' }).waitFor();
  await page.screenshot({ path: join(out, 'ho-so-2-du-an.png'), fullPage: true });
  step('MORPH ONE xuất ở trang CAD3D: ZIP tải về, trong đường dẫn có dấu, khớp đúng trace gốc, khớp lần xuất trong kho, firmware chạy lại khớp', { zip: r.packageSha256, trace: signal.sha256 });

  // 2. Sửa đúng lời khai chữ số trong manifest: hình học vẫn đạt, trace phải nói không khớp.
  const lied = join(folder, 'sua chu so.zip');
  writeFileSync(lied, rebuilt(readFileSync(zip), (name, data) => {
    if (name !== 'manifest.json') return data;
    const m = JSON.parse(data);
    m.stand.of.digit = 9;
    return Buffer.from(JSON.stringify(m, null, 2));
  }));
  const bad = await give(lied, 'mismatch');
  assert.deepEqual([bad.geometryVerified, bad.traceVerified, bad.cad], [true, false, 'same-content']);
  assert.match(await shown('Trace'), /KHÔNG KHỚP trace gốc/);
  await page.screenshot({ path: join(out, 'ho-so-3-khong-khop.png'), fullPage: true });
  const torn = join(folder, 'sua hinh.zip');
  let bent = false;
  writeFileSync(torn, rebuilt(readFileSync(zip), (name, data) => { if (!/\.step$/i.test(name) || bent) return data; bent = true; const b = Buffer.from(data); b[b.length >> 1] ^= 1; return b; }));
  assert.ok(bent);
  assert.deepEqual([(await give(torn, 'unchecked')).geometryVerified], [false]);
  step('Sửa một chữ số trong manifest: hình học đạt mà trace KHÔNG khớp. Sửa một bit trong STEP: hình học không đạt, không xét trace', { say: bad.traceSay });

  // 3. ZIP từ kho khác, chưa có trace ở máy này: xem được, nhãn chưa đối chiếu; chỉ nhận đúng tệp gốc.
  const foreign = await give(sample.zip, 'missing');
  assert.deepEqual([foreign.geometryVerified, foreign.traceVerified], [true, null]);
  assert.match(await page.locator('[data-verdict="missing"]').innerText(), /chưa đối chiếu trace/);
  await page.screenshot({ path: join(out, 'ho-so-4-chua-doi-chieu.png'), fullPage: true });
  const other = join(folder, 'trace tạo lại.json');
  writeFileSync(other, signal.text);
  await page.setInputFiles(`[data-trace="${foreign.packageSha256}"][type="file"]`, other);
  await page.locator('#wrong').filter({ hasText: 'Không gắn trace khác vào hồ sơ cũ' }).waitFor();
  assert.equal((await stateOf(app.port)).workshop.evidence.list.find((x) => x.packageSha256 === foreign.packageSha256).traceStatus, 'missing');
  await page.setInputFiles(`[data-trace="${foreign.packageSha256}"][type="file"]`, sample.trace);
  await page.locator(`[data-package="${foreign.packageSha256}"][data-trace="match"]`).waitFor({ timeout: 60000 });
  step('Hồ sơ mẫu chung với CAD3D: thiếu trace thì ghi chưa đối chiếu; trace khác bị từ chối; đúng tệp gốc thì khớp', { zip: foreign.packageSha256 });

  // 4. Đèn: đúng phạm vi có thật. Gói vỏ đèn không ghi trace nào.
  const dock = await cad.call('cad_create_lightdock', { name: 'Đèn của Ân' });
  const d1 = await cad.call('cad_save_revision', { project: dock.project, version: dock.version, contentHash: dock.contentHash, name: 'Mốc đầu' });
  const dockZip = (await cad.call('cad_export_verified', { project: dock.project, revision: d1.revision, contentHash: dock.contentHash })).artifact;
  const light = await give(exported(servers.cad, dockZip.file), 'unsupported');
  assert.deepEqual([light.kind, light.geometryVerified, light.traceVerified, light.cad], ['lightdock', true, null, 'recorded']);
  assert.match(await shown('Trace'), /Chưa hỗ trợ.*không ghi trace nào/);
  step('Vỏ đèn: kiểm được hình học và lần xuất trong kho; tín hiệu đèn ghi rõ là chưa hỗ trợ', { zip: light.packageSha256 });

  // 5. Bản đang chạy: gói thử này không do bộ cài cá nhân dựng, nên không có biên nhận.
  await page.goto(`http://127.0.0.1:${app.port}/#/ban-dang-chay`);
  await page.locator('#diagnosis-rows [data-row="Đối chiếu trace"] .good').waitFor({ timeout: 60000 });
  const rows = Object.fromEntries(await page.locator('#diagnosis-rows tr').evaluateAll((all) => all.map((x) => [x.dataset.row, x.cells[1].textContent])));
  assert.deepEqual([rows['labwired-core'], rows.cad3d], ['chưa xác định', 'chưa xác định']);
  assert.equal(rows['Gói tự khai'], `labwired-core ${manifest.labwired.sha}, cad3d ${manifest.cad3d.sha}. Đây là lời của chính gói, chưa đối chiếu với biên nhận nào`);
  assert.match(rows['4. Client thật'], /Đang có một chương trình ngoài mở MCP/);
  const text = await page.locator('#diagnosis pre').innerText();
  for (const secret of ['Ân', home, 'Số lật', digit.project, 'khach-cad', 'workspaces']) assert.ok(!text.includes(secret), `Báo cáo lộ ${secret}`);
  assert.match(await page.locator('#owner-check pre').innerText(), /cad_capabilities và cad_list_projects.*lab_capabilities và lab_list_presets/);
  await page.screenshot({ path: join(out, 'ban-dang-chay.png'), fullPage: true });
  writeFileSync(join(out, 'ban-dang-chay.txt'), text);
  step('Màn Bản đang chạy: không có biên nhận thì ghi chưa xác định, báo cáo không lộ tên hay đường dẫn', { store: rows.Kho });

  // 6. Mở lại ứng dụng: kết quả còn, và không tệp nào của kho CAD bị phép kiểm đụng tới.
  for (const s of mcp) await s.close();
  mcp = [];
  await page.click('#quit');
  await gone();
  await page.close();
  app = await start(home);
  const again = (await stateOf(app.port)).workshop.evidence.list;
  assert.deepEqual(again.map((x) => x.traceStatus), ['unsupported', 'match', 'unchecked', 'mismatch', 'match']);
  assert.deepEqual(readdirSync(join(kho, 'trace-goc')).sort(), [signal.sha256, sha256(readFileSync(sample.trace))].map((s) => `${s}.json`).sort());
  const last = await openPage(app.port);
  await last.click('#quit');
  await gone();
  report.packages = again.map(({ packageSha256, kind, traceStatus, trace }) => ({ packageSha256, kind, traceStatus, trace: trace?.sha256 ?? null }));
  step('Mở lại: năm kết quả còn nguyên, trace gốc giữ dưới tên là mã của nó');
  await untouched({ connections: false });
}).finally(async () => { for (const s of mcp) await s.close(); });
