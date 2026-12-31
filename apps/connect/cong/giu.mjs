// SPDX-License-Identifier: MIT
// Giữ lại phần đọc được của một lượt tổng kiểm, đã bỏ tên người, tên máy và đường dẫn: node giu.mjs THƯ_MỤC_RA_CỦA_TỔNG_KIỂM NƠI_GIỮ
import { resolve } from 'node:path';
import { collect } from '../qa/bat-dau.mjs';

const [from, to] = process.argv.slice(2).map((x) => resolve(x));
console.log(`Giữ ${collect(from, to).length} tệp của tổng kiểm`);
