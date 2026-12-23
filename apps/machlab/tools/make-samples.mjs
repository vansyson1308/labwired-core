#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Sinh 20 phiếu tổng hợp vào samples/ để thử màn hình giáo viên. KHÔNG phải bài
// của học sinh: mọi phiếu có testData: true và bí danh "DỮ LIỆU THỬ nn".
// Kết quả trong phiếu là kết quả chạy ELF thật, trừ phiếu 19 cố ý ghi sai.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { release, run } from '../test/engine-node.js';
import { makeRun, makeSubmission } from '../test/samples.js';
import { parseSubmission } from '../src/data/submission.js';

const OUT = resolve(import.meta.dirname, '../samples');
const pair = [{ run: 2, sample: 3 }, { run: 2, sample: 7 }];
const text = 'Câu giải thích mẫu, do máy tạo. Hai lần cùng là 51 nhưng lần sau đèn đã bật từ trước nên vẫn giữ.';
const challenge = (n, samples) => ({ id: `thach-thu-${n}`, author: `DỮ LIỆU THỬ ${n}`, title: 'Thử thách mẫu', samples, why: 'Có đoạn dao động gần ngưỡng.' });

const plan = [
  { on: 50, off: 50 }, { on: 50, off: 50, explanation: text }, { on: 50, off: 50, predicted: 1 },
  { on: 15, off: 60 }, { on: 15, off: 50, explanation: text },
  { on: 40, off: 85 }, { on: 30, off: 85 },
  {}, { on: 45, off: 55 }, { on: 30, off: 70, marks: [pair[0]] },
  { explanation: text, marks: pair }, { on: 45, off: 60, explanation: text, marks: pair },
  { on: 30, off: 60, explanation: text, marks: pair, predicted: 10 },
  { on: 40, off: 70, explanation: text, marks: [{ run: 1, sample: 3 }, { run: 2, sample: 3 }] },
  { on: 45, off: 70, explanation: text, marks: pair, challenge: challenge('15', [90, 62, 58, 63, 57, 10, 90]) },
  { on: 30, off: 55, explanation: text, marks: pair, challenge: challenge('16', [50, 51, 50, 52]) },
  { runs: 1 }, { runs: 0, predicted: null },
  { on: 50, off: 50, explanation: text, marks: pair },
  { on: 40, off: 60, explanation: text, marks: pair },
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'loi'), { recursive: true });
const write = (name, value) => writeFileSync(join(OUT, name), typeof value === 'string' ? value : `${JSON.stringify(value, null, 1)}\n`);
const all = await Promise.all(plan.map((o, i) => makeSubmission(run, release, i + 1, o)));
all[18].runs[1].outputs = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]; // khai sai để thử phép đối chiếu
const c = challenge('15', [90, 62, 58, 63, 57, 10, 90]);
all[19].transfer = { challenge: c, prediction: { changes: 2, reason: '' }, run: await makeRun(run, release, 'chay-20t', 'bat40-tat60', c.samples, c.id) };
for (const s of all) write(`phieu-thu-${s.alias.slice(-2)}.json`, parseSubmission(s));

write('loi/hong.json', '{"schema":"machlab.submission","version":1,');
write('loi/phien-ban-la.json', { ...all[0], id: 'phieu-thu-la', version: 99 });
write('loi/trung-lap.json', parseSubmission(all[10]));
write('loi/khong-phai-phieu.json', { ghiChu: 'tệp khác' });
console.log(`samples/: ${all.length} phiếu thử và 4 tệp lỗi`);
