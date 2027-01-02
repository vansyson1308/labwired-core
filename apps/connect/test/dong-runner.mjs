// SPDX-License-Identifier: MIT
// Đóng phép thử thành một ZIP chạy ngoại tuyến trên Windows, dùng node.exe trong gói cài: node dong-runner.mjs THƯ_MỤC_RA
import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { zipFolder } from '../installer/zip.mjs';

const REPO = resolve(import.meta.dirname, '../../..');
const out = resolve(process.argv[2]);
const name = 'Kiem-thu-Connect';
const root = join(out, name);
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
// Chỉ tệp đã có trong git. Thư mục này không chứa mã nguồn CAD, engine hay bản vẽ nào.
const files = execFileSync('git', ['-C', REPO, 'ls-files', '-z', '--', 'apps/connect', 'apps/hardware-demo/*.mjs', 'apps/hardware-demo/personal', 'apps/hardware-demo/web', 'apps/hardware-demo/package/audit-zip.mjs', 'apps/hardware-demo/e2e/profile.mjs', 'apps/machlab/mcp/integration', 'apps/machlab/mcp/package.json', 'apps/machlab/package.json', 'LICENSE'], { encoding: 'utf8' }).split('\0').filter((f) => f && !/(^|\/)(thu-ai|ho-so-mau|submissions)\//.test(f));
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
rem Chay phep thu Ket noi trong mot ho so tam. Khong doi cau hinh that cua Codex hay Claude, khong can mang.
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
// Cửa vào của tổng kiểm. So mã của ZIP bằng certutil trước, rồi mới lấy node.exe ra khỏi nó để chạy phần còn lại.
writeFileSync(join(root, 'Tong-kiem.cmd'), `@echo off
rem Tong kiem goi cuoi. Khong can quyen quan tri, khong can mang, khong doi cau hinh that cua Codex hay Claude.
rem   Tong-kiem.cmd GOI.zip SHA256_64_KY_TU TIEN_ICH.mcpb THU_MUC_RA_MOI [B.zip SHA256_64_KY_TU] [them tham so, vi du --adapter TEP.json]
setlocal
if "%~4"=="" goto usage
if not exist "%~f1" goto usage
if exist "%~f4" goto notnew
set "HS_GOT="
for /f "skip=1 delims=" %%h in ('%SystemRoot%\\System32\\certutil.exe -hashfile "%~f1" SHA256') do if not defined HS_GOT set "HS_GOT=%%h"
set "HS_GOT=%HS_GOT: =%"
if /i not "%HS_GOT%"=="%~2" goto wrong
mkdir "%~f4" || exit /b 1
pushd "%~f4" || exit /b 1
"%SystemRoot%\\System32\\tar.exe" -xf - --strip-components 4 "*/ung-dung/app/node/node.exe" <"%~f1"
popd
if not exist "%~f4\\node.exe" (echo Khong lay duoc node.exe tu goi & exit /b 1)
chcp 65001 >nul
set "HS_ZIP=%~f1"
set "HS_SHA=%~2"
set "HS_EXT=%~f3"
set "HS_OUT=%~f4"
set "HS_B="
set "HS_MORE=%~5"
if "%~5"=="" goto run
if "%HS_MORE:~0,2%"=="--" goto more
set HS_B=--b "%~f5" --b-sha "%~6"
shift /5
shift /5
:more
if "%~5"=="" goto run
set HS_B=%HS_B% "%~5"
shift /5
goto more
:run
"%HS_OUT%\\node.exe" "%~dp0ma\\apps\\connect\\tong-kiem\\tong-kiem.mjs" --goi "%HS_ZIP%" --goi-sha "%HS_SHA%" --tien-ich "%HS_EXT%" --out "%HS_OUT%" %HS_B%
exit /b %errorlevel%
:wrong
echo SAI MA SHA-256, khong mo goi nay. Tep la %HS_GOT%
exit /b 1
:notnew
echo Thu muc ra phai la thu muc chua co: "%~f4"
exit /b 2
:usage
echo Tong-kiem.cmd GOI.zip SHA256 TIEN_ICH.mcpb THU_MUC_RA_MOI [B.zip SHA256] [--adapter TEP.json]
exit /b 2
`.replace(/\n/g, '\r\n'));
// Cửa vào cho người kiểm: Thu-Windows.cmd dẫn từ dựng tới buổi thử 10 phút; Bat-dau.cmd chỉ cho máy tự kiểm lại gói đã có.
for (const f of ['Thu-Windows.cmd', 'Bat-dau.cmd']) writeFileSync(join(root, f), readFileSync(join(REPO, 'apps/connect/qa', f), 'utf8').replace(/\r?\n/g, '\r\n'));
copyFileSync(join(REPO, 'apps/connect/qa/The-thu-tay.md'), join(root, 'The-thu-tay.md'));
copyFileSync(join(REPO, 'apps/connect/docs/THE-10-PHUT.md'), join(root, 'THE-10-PHUT.md'));
mkdirSync(join(root, 'dau-vao'));
writeFileSync(join(root, 'dau-vao/DAT-GOI-VAO-DAY.txt'), 'Goi *-win32-x64.zip, Hardware-AI-Studio.mcpb, connect-handoff-v2.zip, tep cai .exe neu co, va SHA256SUMS.txt.\r\n');
// Cùng tổng kiểm trên Linux, bằng node của chính gói. Gói Linux chỉ để thử, không phải bản giao cho người dùng.
writeFileSync(join(root, 'tong-kiem.sh'), `#!/bin/sh
# sh tong-kiem.sh GOI-linux-x64.zip SHA256 TIEN-ICH.mcpb THU_MUC_RA_MOI [--b connect-handoff-v2.zip --b-sha SHA256] [--cu GOI_BAN_TRUOC] ...
set -eu
[ $# -ge 4 ] || { echo 'tong-kiem.sh GOI.zip SHA256 TIEN-ICH.mcpb THU_MUC_RA_MOI [tham so them]' >&2; exit 2; }
goi=$1; sha=$2; ext=$3; out=$4; shift 4
[ ! -e "$out" ] || { echo "Thu muc ra phai la thu muc chua co: $out" >&2; exit 2; }
printf '%s  %s\\n' "$sha" "$goi" | sha256sum -c --quiet - || { echo 'SAI MA SHA-256, khong mo goi nay' >&2; exit 1; }
mkdir -p "$out"
unzip -qj "$goi" '*/ung-dung/app/node/node' -d "$out"
exec "$out/node" "$(dirname "$0")/ma/apps/connect/tong-kiem/tong-kiem.mjs" --goi "$goi" --goi-sha "$sha" --tien-ich "$ext" --out "$out" "$@"
`);
zipFolder(root, `${root}.zip`, { under: name });
console.log(JSON.stringify({ zip: `${root}.zip`, files: readdirSync(root, { recursive: true }).length, packages: mcp.length + 1 }));
