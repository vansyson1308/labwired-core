@echo off
rem Cai Hardware AI Studio cho rieng tai khoan nay. Chi chay node.exe co san trong goi, bang duong dan
rem tuyet doi. Khong PowerShell, khong can quyen quan tri, khong tai gi, khong doi chinh sach cua may.
setlocal
rem cmd.exe tim lenh trong thu muc dang dung truoc: tat dieu do, de mot tep la canh goi khong duoc chay thay.
set "NoDefaultCurrentDirectoryInExePath=1"
title Hardware AI Studio
set "HS_ROOT=%~dp0"
set "HS_NODE=%HS_ROOT%ung-dung\app\node\node.exe"
if not exist "%HS_NODE%" set "HS_NODE=%HS_ROOT%node.exe"
if not exist "%HS_NODE%" goto broken
if not exist "%HS_ROOT%bo-cai\apps\connect\installer\cai.mjs" goto broken
chcp 65001 >nul
"%HS_NODE%" "%HS_ROOT%bo-cai\apps\connect\installer\cai.mjs" %*
set "HS_CODE=%errorlevel%"
if "%HS_CODE%"=="0" exit /b 0
if /i "%~1"=="mo" pause
exit /b %HS_CODE%
:broken
echo Goi bi thieu tep. Hay giai nen lai toan bo tep ZIP ra mot thu muc roi mo lai.
if "%~1"=="" pause
exit /b 1
