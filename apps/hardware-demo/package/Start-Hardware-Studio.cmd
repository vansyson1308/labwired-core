@echo off
rem Mo Hardware Studio AI. Cua so nay tu dong lai; ung dung mo trong trinh duyet.
rem Khong dung cmdlet nao trong lenh PowerShell: tim cmdlet lam no mo cham hon nhieu.
setlocal
set "HS_ROOT=%~dp0"
if not exist "%HS_ROOT%app\node\node.exe" goto broken
if not exist "%HS_ROOT%app\lab\apps\hardware-demo\start.mjs" goto broken
echo Dang mo Hardware Studio AI. Trang se hien trong trinh duyet...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Command "$ErrorActionPreference = 'Stop'; $p = [Diagnostics.ProcessStartInfo]::new(); $p.FileName = $env:HS_ROOT + 'app\node\node.exe'; $p.Arguments = [char]34 + $env:HS_ROOT + 'app\lab\apps\hardware-demo\start.mjs' + [char]34; $p.WorkingDirectory = $env:TEMP; $p.UseShellExecute = $false; $p.CreateNoWindow = $true; [void][Diagnostics.Process]::Start($p)"
if errorlevel 1 goto failed
exit /b 0
:broken
echo Goi bi thieu tep. Hay giai nen lai toan bo tep ZIP roi mo lai.
goto wait
:failed
echo Khong mo duoc ung dung. Hay thu lai, hoac gui anh man hinh nay cho nguoi phu trach.
:wait
if not "%HARDWARE_STUDIO_NO_OPEN%"=="1" pause
exit /b 1
