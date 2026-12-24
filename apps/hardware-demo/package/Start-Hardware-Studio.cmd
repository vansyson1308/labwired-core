@echo off
rem Mo Hardware Studio AI. Cua so nay la ung dung: dong no la tat.
rem Chi chay node.exe trong goi, bang duong dan tuyet doi. Khong PowerShell, khong chay an,
rem khong can quyen quan tri, khong tu chay cung Windows.
setlocal
title Hardware Studio AI
set "HS_ROOT=%~dp0"
if not exist "%HS_ROOT%app\node\node.exe" goto broken
if not exist "%HS_ROOT%app\lab\apps\hardware-demo\start.mjs" goto broken
cd /d "%TEMP%"
echo Dang mo Hardware Studio AI. Trang se hien trong trinh duyet...
"%HS_ROOT%app\node\node.exe" "%HS_ROOT%app\lab\apps\hardware-demo\start.mjs"
if errorlevel 1 goto failed
exit /b 0
:broken
echo Goi bi thieu tep. Hay giai nen lai toan bo tep ZIP roi mo lai.
goto wait
:failed
echo Ung dung dung vi loi. Hay thu lai, hoac gui anh man hinh nay cho nguoi phu trach.
:wait
if not "%HARDWARE_STUDIO_NO_OPEN%"=="1" pause
exit /b 1
