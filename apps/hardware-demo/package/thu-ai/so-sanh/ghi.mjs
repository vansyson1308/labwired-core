#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Những gì máy không tự biết: lúc bạn gửi lời nhờ, số lần bạn phải sửa, tên model.
//
//   ghi.mjs <lượt> gui 1..4       hiện lời nhờ, chờ Enter, ghi giờ gửi
//   ghi.mjs <lượt> sua            bạn vừa phải chỉ ra một chỗ sai cho AI
//   ghi.mjs <lượt> tra-loi        bạn vừa trả lời số còn thiếu mà AI hỏi (HS-08)
//   ghi.mjs <lượt> ket hoan-tat|loi|het-gio|bo-do
//   ghi.mjs <lượt> dat <mục> <giá trị>
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { CLIENTS, HERE, fail, readJson, readLines, writeJson } from './chung.mjs';

const FIELDS = { model: 'model', 'suy-luan': 'suyLuan', token: 'token', 'nguon-token': 'nguonToken', 'chi-phi': 'chiPhi', 'nguon-chi-phi': 'nguonChiPhi', 'neu-dung-cap': 'neuDungCap', 'hoi-dung-so': 'hoiDungSo', 'ghi-chu': 'ghiChu' };
const [folder, what, a, ...rest] = process.argv.slice(2);
if (!folder || !existsSync(join(folder, 'luot.json'))) fail('Cần thư mục của lượt, do chuan-bi.mjs in ra.');
const run = resolve(folder);
const about = readJson(join(run, 'luot.json'));
const mark = (moc, extra) => { appendFileSync(join(run, 'moc.jsonl'), `${JSON.stringify({ moc, luc: Date.now(), ...extra })}\n`); console.log(`Đã ghi: ${moc}.`); };

if (what === 'gui' && /^[1-4]$/.test(a ?? '')) {
  if (a === '3' && about.anh !== 'HS-06') fail('Bước 3 chỉ dành cho HS-06.');
  const made = readLines(join(run, 'nhat-ky.jsonl')).filter((c) => c.tool === 'cad_save_revision' && c.ok).at(-1)?.hoi?.project;
  if (a === '2' && !made) fail('Chưa thấy R1 nào được lưu, nên chưa làm bước 2 được.');
  const ask = readFileSync(join(HERE, 'loi-nho.md'), 'utf8').split(/^## Bước /m).find((s) => s.startsWith(a)).split('\n').slice(1).join('\n').trim();
  console.log(`\n${ask.replace('[ID]', made)}\n`);
  if (process.stdin.isTTY) {
    const line = createInterface({ input: process.stdin, output: process.stdout });
    await line.question(`Dán vào ${CLIENTS[about.client]}. Bấm Enter ở đây ngay khi bấm gửi ở đó. `);
    line.close();
  }
  mark(`gui-${a}`);
} else if (what === 'sua') mark('sua');
else if (what === 'tra-loi') mark('tra-loi');
else if (what === 'ket' && ['hoan-tat', 'loi', 'het-gio', 'bo-do'].includes(a)) mark('ket', { ket: a });
else if (what === 'dat' && FIELDS[a] && rest.length) {
  const said = rest.join(' ').slice(0, 300);
  const file = join(run, 'nguoi-ghi.json');
  const yes = { co: true, khong: false }[said];
  if (['neu-dung-cap', 'hoi-dung-so'].includes(a) && yes === undefined) fail('Mục này nhận co hoặc khong.');
  if (['token', 'chi-phi'].includes(a) && !(Number(said) >= 0)) fail('Mục này nhận một số. Không có nguồn thì để trống, đừng ước lượng.');
  writeJson(file, { ...readJson(file), [FIELDS[a]]: yes ?? (['token', 'chi-phi'].includes(a) ? Number(said) : said) });
  console.log(`Đã ghi ${a}.`);
} else fail(`Lệnh: gui 1..4, sua, tra-loi, ket hoan-tat|loi|het-gio|bo-do, dat ${Object.keys(FIELDS).join('|')}.`);
