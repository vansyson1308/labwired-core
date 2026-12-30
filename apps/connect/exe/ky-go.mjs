// SPDX-License-Identifier: MIT
// makensis gọi tệp này để ký chương trình gỡ trước khi đặt nó vào bộ cài: node ky-go.mjs CẤU_HÌNH TỆP_TẠM.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig, sign } from '../../hardware-demo/package/sign.mjs';

const [config, file] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), 'hs-ky-'));
try {
  const named = join(dir, 'go-cai-dat.exe');
  copyFileSync(file, named);
  sign([named], readConfig(config));
  copyFileSync(named, file);
} finally { rmSync(dir, { recursive: true, force: true }); }
