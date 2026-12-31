// SPDX-License-Identifier: MIT
// Sau khi chủ dự án đặt trang lên HTTPS: tải lại từng tệp mà trang nhắc tới rồi so với bảng mã giữ ở nơi khác.
//
//   node kiem-tai.mjs --goc https://…/connect --ma SHA256SUMS.txt
//
// Bảng mã phải lấy từ gói bàn giao, không lấy từ chính trang: trang bị thay thì bảng mã trên trang cũng bị thay.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

export async function checkDownloads({ origin, sums, rewrite = (u) => u }) {
  const root = origin.replace(/\/$/, '');
  if (!/^https:\/\//.test(root)) throw new Error('Nơi đặt trang phải là HTTPS');
  const want = new Map(sums.split(/\r?\n/).filter(Boolean).map((l) => { const m = /^([0-9a-f]{64}) [ *](.+)$/i.exec(l); if (!m) throw new Error(`Dòng không đọc được trong bảng mã: ${l}`); return [m[2], m[1].toLowerCase()]; }));
  const get = async (url) => { const r = await fetch(rewrite(url), { redirect: 'error', headers: { 'user-agent': 'download-check' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
  const said = /export const RELEASE = (\{[\s\S]*\});/.exec((await get(`${root}/ban.js`)).toString('utf8'));
  if (!said) throw new Error('Không đọc được ban.js của trang');
  const release = JSON.parse(said[1]);
  const files = [];
  for (const k of ['setup', 'installer', 'extension']) {
    const f = release[k];
    const row = { kind: k, name: f.name, url: f.url, status: 'FAIL' };
    files.push(row);
    try {
      if (!f.url?.startsWith('https://')) throw new Error('trang không có liên kết HTTPS');
      const bytes = await get(f.url);
      row.bytes = bytes.length;
      row.sha256 = createHash('sha256').update(bytes).digest('hex');
      row.why = !want.has(f.name) ? 'bảng mã không nói gì về tệp này' : row.sha256 !== want.get(f.name) ? 'tệp tải về khác bảng mã' : row.sha256 !== f.sha256 || row.bytes !== f.bytes ? 'mã hoặc cỡ ghi trên trang sai' : undefined;
      if (!row.why) row.status = 'PASS';
    } catch (error) { row.why = error.message; }
  }
  return { at: new Date().toISOString(), origin, status: files.every((f) => f.status === 'PASS') ? 'PASS' : 'FAIL', files };
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: v } = parseArgs({ options: { goc: { type: 'string' }, ma: { type: 'string' } } });
  const r = await checkDownloads({ origin: v.goc, sums: readFileSync(resolve(v.ma), 'utf8') });
  console.log(JSON.stringify(r, null, 2));
  process.exitCode = r.status === 'PASS' ? 0 : 1;
}
