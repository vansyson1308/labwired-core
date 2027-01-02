@echo off
rem Mot cua duy nhat cho buoi thu tren Windows 11 x64.
rem   Lan dau, chua co goi: dung mot lan tu dung commit da ghim, may tu kiem, xep vao %SystemDrive%\hs-dung\MA\san-sang.
rem   Da co goi canh tep nay: mo buoi thu 10 phut, xuat mot ZIP nhat ky da loc ra Desktop. Khong gui gi di.
rem Khong xin quyen quan tri, khong doi PATH cua may, khong tat lop bao ve nao. Bi chan thi luu nguyen cau bao roi dung.
setlocal
rem cmd.exe tim lenh trong thu muc dang dung truoc: tat dieu do, de mot tep la canh goi khong duoc chay thay.
set "NoDefaultCurrentDirectoryInExePath=1"
set "HS_IN=%~dp0dau-vao"
set "HS_SYS=%SystemRoot%\System32"
set "HS_E=%TEMP%\hs-loi-%RANDOM%%RANDOM%.txt"
set "HS_VIEC=mo bo kiem"
if exist "%HS_IN%\thanh-phan.json" goto session

rem ---- Chuan bi. Thoi gian phan nay tinh rieng, khong tinh vao 10 phut cua nguoi thu. ----
if not exist "%~dp0nguon.bundle" (echo Thieu nguon.bundle canh tep nay. Giai nen lai 2-Bo-kiem-thu.zip. & goto stop)
set /p HS_COMMIT=<"%~dp0commit.txt"
set "HS_W=%SystemDrive%\hs-dung\%HS_COMMIT:~0,8%"
if exist "%HS_W%\san-sang\dau-vao\thanh-phan.json" (
  call :lock || goto stop
  goto ready
)
echo Chua co goi. May se dung mot lan tu ma nguon da ghim, trong %HS_W%.
echo Can Git, mang va khoang 8 GB trong. Thuong mat 30 den 60 phut, khong phai lam gi them. Lan sau dung lai, khong dung lai tu dau.
choice /c CK /n /m "Bam C de bat dau, bam K de thoi: "
if errorlevel 2 exit /b 0
set "HS_VIEC=tim Git"
where git >nul 2>nul || (echo Can Git: https://git-scm.com/download/win & goto stop)
set "HS_NODE_SHA=4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
set "HS_NODE=%HS_W%\node-v22.24.0-win-x64\node.exe"
call :lock || goto stop
if exist "%HS_W%\ma\.git" goto have
rem ma.tam la ban lay do dang cua chinh lenh nay o lan truoc.
if exist "%HS_W%\ma.tam" rmdir /s /q "%HS_W%\ma.tam"
set "HS_VIEC=lay ma nguon tu GitHub"
git clone -c core.autocrlf=false -c core.longpaths=true --no-checkout --quiet https://github.com/vansyson1308/labwired-core "%HS_W%\ma.tam" 2>"%HS_E%" || goto stop
set "HS_VIEC=mo nguon.bundle"
git -C "%HS_W%\ma.tam" fetch --quiet "%~dp0nguon.bundle" "+refs/heads/*:refs/bundle/*" 2>"%HS_E%" || goto stop
git -C "%HS_W%\ma.tam" -c advice.detachedHead=false checkout --quiet --detach %HS_COMMIT% 2>"%HS_E%" || goto stop
ren "%HS_W%\ma.tam" ma 2>"%HS_E%" || goto stop
:have
set "HS_VIEC=lay Node 22.24.0"
if exist "%HS_NODE%" goto build
if not exist "%HS_W%\node.zip" "%HS_SYS%\curl.exe" -fL --proto =https -o "%HS_W%\node.zip.tam" https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip || goto stop
if exist "%HS_W%\node.zip.tam" move /y "%HS_W%\node.zip.tam" "%HS_W%\node.zip" >nul
call :sha "%HS_W%\node.zip"
if /i not "%HS_GOT%"=="%HS_NODE_SHA%" (echo SAI MA SHA-256 cua Node, dung lai: %HS_GOT% & goto stop)
"%HS_SYS%\tar.exe" -xf "%HS_W%\node.zip" -C "%HS_W%" 2>"%HS_E%" || goto stop
:build
set "HS_VIEC=dung goi va tu kiem"
chcp 65001 >nul
set "PATH=%HS_W%\node-v22.24.0-win-x64;%PATH%"
"%HS_NODE%" "%HS_W%\ma\apps\connect\qa\dung-tu-nguon.mjs" --commit %HS_COMMIT% --bo "%~dp0." --cho-dung "%HS_W%"
if errorlevel 1 goto stop
:ready
echo.
echo San sang: %HS_W%\san-sang
echo Buoi thu nen chay o mot tai khoan Windows thuong, rieng cho viec thu. Dang nhap tai khoan do roi bam dup
echo   %HS_W%\san-sang\Thu-Windows.cmd
echo Lam theo THE-10-PHUT.md canh tep do.
echo.
pause
exit /b 0

rem ---- Buoi thu. node.exe lay tu chinh goi, sau khi so ma. ----
:session
set "HS_VIEC=so ma goi"
set "HS_ZIP="
for %%f in ("%HS_IN%\*-win32-x64.zip") do set "HS_ZIP=%%~ff"
if not defined HS_ZIP (echo Thieu goi *-win32-x64.zip trong %HS_IN% & goto stop)
call :sha "%HS_ZIP%"
"%HS_SYS%\findstr.exe" /i /b /c:"%HS_GOT% " "%HS_IN%\SHA256SUMS.txt" >nul || (echo SAI MA SHA-256, khong mo goi nay: %HS_GOT% & goto stop)
set "HS_TMP=%TEMP%\hs-qa-%RANDOM%%RANDOM%"
mkdir "%HS_TMP%" 2>"%HS_E%" || goto stop
pushd "%HS_TMP%" || goto stop
"%HS_SYS%\tar.exe" -xf - --strip-components 4 "*/ung-dung/app/node/node.exe" <"%HS_ZIP%"
popd
if not exist "%HS_TMP%\node.exe" (echo Khong lay duoc node.exe tu goi & goto stop)
chcp 65001 >nul
set "HS_VIEC=mo node.exe cua goi"
"%HS_TMP%\node.exe" --version >nul 2>"%HS_E%" || goto stop
"%HS_TMP%\node.exe" "%~dp0ma\apps\connect\qa\buoi-thu.mjs" --vao "%HS_IN%"
set "HS_CODE=%ERRORLEVEL%"
del "%HS_TMP%\node.exe"
rmdir "%HS_TMP%"
if exist "%HS_E%" del "%HS_E%"
echo.
pause
exit /b %HS_CODE%

rem Goc o dia cho moi tai khoan ghi. Khoa lai: tai khoan nay ghi, nguoi khac chi doc, vi tai khoan thu se mo goi o day.
rem Thu muc do nguoi khac tao san thi khong khoa duoc, va lenh dung, khong dung thu gi co san trong do.
:lock
set "HS_VIEC=khoa quyen ghi cua %HS_W%"
for %%d in ("%SystemDrive%\hs-dung" "%HS_W%") do (
  if not exist "%%~d\" mkdir "%%~d" 2>"%HS_E%" || exit /b 1
  "%HS_SYS%\icacls.exe" "%%~d" /inheritance:r /grant:r "%USERDOMAIN%\%USERNAME%:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-32-545:(OI)(CI)RX" /q >nul 2>"%HS_E%" || exit /b 1
)
exit /b 0

:sha
set "HS_GOT="
for /f "skip=1 delims=" %%h in ('%HS_SYS%\certutil.exe -hashfile "%~1" SHA256') do if not defined HS_GOT set "HS_GOT=%%h"
set "HS_GOT=%HS_GOT: =%"
exit /b 0

rem Luu cau bao, bo thu muc nha, ten nguoi va ten may.
:keep
set "HS_L=%~1"
call set "HS_L=%%HS_L:%USERPROFILE%=(nha)%%"
call set "HS_L=%%HS_L:%USERNAME%=(nguoi dung)%%"
call set "HS_L=%%HS_L:%COMPUTERNAME%=(may)%%"
setlocal enabledelayedexpansion
>>"!HS_BAO!" echo(!HS_L!
endlocal
exit /b 0

:stop
echo.
echo DUNG o buoc: %HS_VIEC%
rem Tai khoan thu chi doc duoc thu muc nay: khi do cau bao nam trong TEMP cua chinh tai khoan do.
set "HS_BAO=%~dp0Bao-loi.txt"
2>nul (>>"%HS_BAO%" echo off) || set "HS_BAO=%TEMP%\Bao-loi.txt"
if exist "%HS_E%" (
  type "%HS_E%"
  >"%HS_BAO%" echo Dung o buoc: %HS_VIEC%
  for /f "usebackq delims=" %%l in ("%HS_E%") do call :keep "%%l"
  del "%HS_E%"
  echo Cau bao, da bo ten nguoi va ten may, nam trong "%HS_BAO%". Xem truoc khi gui cho ai.
)
echo Khong thu cach khac va khong tat lop bao ve nao. Neu Windows hien cua so chan, chup lai cua so do.
pause
exit /b 1
