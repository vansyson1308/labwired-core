@echo off
rem Gom bang chung mot luot thu AI. Goi: Thu-Bang-Chung.cmd p-xxxxxxxxxxxx [--claude tep.jsonl] [--codex tep.jsonl]
"%~dp0..\Hardware-Studio-AI\app\node\node.exe" "%~dp0thu-bang-chung.mjs" %*
pause
