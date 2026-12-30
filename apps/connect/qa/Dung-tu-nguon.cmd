@echo off
rem Danh cho nguoi dung ban noi bo, khong phai cho nguoi thu. Can Git va mang; khong can Visual Studio, Node, Rust hay quyen quan tri.
rem Lay ma tu nguon.bundle canh tep nay, dung dung commit ghi trong commit.txt, roi xep goi vao thu muc dau-vao.
setlocal
set "HS_W=%SystemDrive%\hs-dung"
set "HS_NODE_SHA=4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
where git >nul 2>nul || (echo Can Git: https://git-scm.com/download/win & goto stop)
set /p HS_COMMIT=<"%~dp0commit.txt"
if exist "%HS_W%\ma" (echo %HS_W%\ma da co. Doi ten hoac tu xoa thu muc do roi chay lai. & goto stop)
mkdir "%HS_W%" 2>nul
git clone -c core.autocrlf=false --no-checkout --quiet https://github.com/vansyson1308/labwired-core "%HS_W%\ma" || goto stop
git -C "%HS_W%\ma" fetch --quiet "%~dp0nguon.bundle" "+refs/heads/*:refs/bundle/*" || goto stop
git -C "%HS_W%\ma" -c advice.detachedHead=false checkout --quiet --detach %HS_COMMIT% || goto stop
if not exist "%HS_W%\node.zip" "%SystemRoot%\System32\curl.exe" -fL --proto =https -o "%HS_W%\node.zip" https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip || goto stop
set "HS_GOT="
for /f "skip=1 delims=" %%h in ('%SystemRoot%\System32\certutil.exe -hashfile "%HS_W%\node.zip" SHA256') do if not defined HS_GOT set "HS_GOT=%%h"
set "HS_GOT=%HS_GOT: =%"
if /i not "%HS_GOT%"=="%HS_NODE_SHA%" (echo SAI MA SHA-256 cua Node, dung lai: %HS_GOT% & goto stop)
if not exist "%HS_W%\node-v22.24.0-win-x64\node.exe" "%SystemRoot%\System32\tar.exe" -xf "%HS_W%\node.zip" -C "%HS_W%" || goto stop
chcp 65001 >nul
set "PATH=%HS_W%\node-v22.24.0-win-x64;%PATH%"
"%HS_W%\node-v22.24.0-win-x64\node.exe" "%HS_W%\ma\apps\connect\qa\dung-tu-nguon.mjs" --ra "%~dp0." --cho-dung "%HS_W%" || goto stop
echo.
pause
exit /b 0
:stop
echo.
echo Da dung. Khong co gi duoc cai vao may; thu muc lam viec la %HS_W%.
pause
exit /b 1
