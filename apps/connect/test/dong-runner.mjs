// SPDX-License-Identifier: MIT
// Đóng phép thử thành một ZIP chạy ngoại tuyến trên Windows, dùng node.exe trong gói cài: node dong-runner.mjs THƯ_MỤC_RA
import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { zipFolder } from '../installer/zip.mjs';

const REPO = resolve(import.meta.dirname, '../../..');
const out = resolve(process.argv[2]);
const name = 'Kiem-thu-Connect-01';
const root = join(out, name);
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
// Chỉ tệp đã có trong git. Thư mục này không chứa mã nguồn CAD, engine hay bản vẽ nào.
const files = execFileSync('git', ['-C', REPO, 'ls-files', '-z', '--', 'apps/connect', 'apps/hardware-demo/*.mjs', 'apps/hardware-demo/personal', 'apps/hardware-demo/web', 'apps/hardware-demo/e2e/profile.mjs', 'apps/machlab/mcp/integration', 'apps/machlab/mcp/package.json', 'apps/machlab/package.json', 'LICENSE'], { encoding: 'utf8' }).split('\0').filter((f) => f && !/(^|\/)(thu-ai|ho-so-mau)\//.test(f));
for (const f of files) { mkdirSync(dirname(join(root, 'ma', f)), { recursive: true }); copyFileSync(join(REPO, f), join(root, 'ma', f)); }
/** Gói và mọi phụ thuộc của nó, theo package.json thật. */
const deps = (from, names, to) => {
  const queue = [...names];
  const done = new Set();
  for (const n of queue) {
    if (done.has(n)) continue;
    done.add(n);
    const dir = join(from, n);
    cpSync(dir, join(to, n), { recursive: true });
    queue.push(...Object.keys(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies ?? {}));
  }
  return [...done];
};
const mcp = deps(realpathSync(join(REPO, 'apps/machlab/mcp/node_modules')), ['@modelcontextprotocol/sdk'], join(root, 'ma/apps/machlab/mcp/node_modules'));
deps(realpathSync(join(REPO, 'apps/machlab/node_modules')), ['playwright-core'], join(root, 'ma/apps/machlab/node_modules'));
writeFileSync(join(root, 'Chay-thu.cmd'), `@echo off
rem Chay phep thu Connect-01 trong mot ho so tam. Khong doi cau hinh that cua Codex hay Claude, khong can mang.
rem   Chay-thu.cmd THU_MUC_GOI_DA_GIAI_NEN THU_MUC_TIEN_ICH THU_MUC_RA_MOI [THU_MUC_CO_LENH_CLAUDE]
setlocal
if "%~3"=="" goto usage
set "HS_NODE=%~f1\\ung-dung\\app\\node\\node.exe"
if not exist "%HS_NODE%" goto usage
chcp 65001 >nul
set "HS_CLAUDE="
if not "%~4"=="" set HS_CLAUDE=--claude "%~f4"
"%HS_NODE%" "%~dp0ma\\apps\\connect\\test\\nghiem-thu.mjs" --goi "%~f1" --tien-ich "%~f2" --out "%~f3" %HS_CLAUDE%
exit /b %errorlevel%
:usage
echo Chay-thu.cmd THU_MUC_GOI THU_MUC_TIEN_ICH THU_MUC_RA_MOI [THU_MUC_CO_LENH_CLAUDE]
exit /b 2
`.replace(/\n/g, '\r\n'));
zipFolder(root, `${root}.zip`, { under: name });
console.log(JSON.stringify({ zip: `${root}.zip`, files: readdirSync(root, { recursive: true }).length, packages: mcp.length + 1 }));
