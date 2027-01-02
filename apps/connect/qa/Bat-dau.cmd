@echo off
rem Bam dup de kiem goi trong thu muc "dau-vao" canh tep nay. Khong can quyen quan tri, khong can mang, khong can Node hay Git.
rem   Bat-dau.cmd [THU_MUC_NHAN_KET_QUA]     bo trong thi ket qua ra Desktop
setlocal
rem cmd.exe tim lenh trong thu muc dang dung truoc: tat dieu do, de mot tep la canh goi khong duoc chay thay.
set "NoDefaultCurrentDirectoryInExePath=1"
set "HS_IN=%~dp0dau-vao"
if not exist "%HS_IN%\SHA256SUMS.txt" (echo Thieu %HS_IN%\SHA256SUMS.txt & goto stop)
set "HS_ZIP="
for %%f in ("%HS_IN%\*-win32-x64.zip") do set "HS_ZIP=%%~ff"
if not defined HS_ZIP (echo Thieu goi *-win32-x64.zip trong %HS_IN% & goto stop)
rem So ma truoc khi lay node.exe ra khoi goi.
set "HS_GOT="
for /f "skip=1 delims=" %%h in ('%SystemRoot%\System32\certutil.exe -hashfile "%HS_ZIP%" SHA256') do if not defined HS_GOT set "HS_GOT=%%h"
set "HS_GOT=%HS_GOT: =%"
"%SystemRoot%\System32\findstr.exe" /i /b /c:"%HS_GOT% " "%HS_IN%\SHA256SUMS.txt" >nul || (echo SAI MA SHA-256, khong mo goi nay: %HS_GOT% & goto stop)
set "HS_TMP=%TEMP%\hs-qa-%RANDOM%%RANDOM%"
mkdir "%HS_TMP%" || goto stop
pushd "%HS_TMP%" || goto stop
"%SystemRoot%\System32\tar.exe" -xf - --strip-components 4 "*/ung-dung/app/node/node.exe" <"%HS_ZIP%"
popd
if not exist "%HS_TMP%\node.exe" (echo Khong lay duoc node.exe tu goi & goto stop)
set "HS_EXE="
if not exist "%HS_IN%\Hardware-AI-Studio-Setup-*.exe" goto run
echo.
echo Co tep cai .exe. Thu no se cai roi go Hardware AI Studio tren chinh tai khoan Windows nay,
echo co them roi bo mot thu muc trong Path. Ban nen dung mot tai khoan thu rieng.
choice /c CK /n /m "Bam C de thu ca tep .exe, bam K de bo qua phan do: "
if errorlevel 2 goto run
if errorlevel 1 set "HS_EXE=--cai-exe"
:run
chcp 65001 >nul
if "%~1"=="" ("%HS_TMP%\node.exe" "%~dp0ma\apps\connect\qa\bat-dau.mjs" --vao "%HS_IN%" %HS_EXE%) else ("%HS_TMP%\node.exe" "%~dp0ma\apps\connect\qa\bat-dau.mjs" --vao "%HS_IN%" --ra "%~f1" %HS_EXE%)
set "HS_CODE=%ERRORLEVEL%"
del "%HS_TMP%\node.exe"
rmdir "%HS_TMP%"
echo.
pause
exit /b %HS_CODE%
:stop
echo.
pause
exit /b 2
