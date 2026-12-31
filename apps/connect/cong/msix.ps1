# Đóng gói MSIX thử từ bản đã cài trong một hồ sơ tạm. Chưa ký, không cài, không đăng ký gì vào máy.
param([string]$Goi, [string]$Ra)
$nha = "$env:TEMP\n"
$env:LOCALAPPDATA = $nha; $env:APPDATA = "$nha\r"; $env:HARDWARE_STUDIO_NO_OPEN = '1'
New-Item -ItemType Directory $env:APPDATA | Out-Null
& "$Goi\ung-dung\app\node\node.exe" "$Goi\bo-cai\apps\connect\installer\cai.mjs" install
if ($LASTEXITCODE) { exit 1 }
node "$PSScriptRoot\..\msix\dong-msix.mjs" --da-cai "$nha\HardwareStudioAI" --out $Ra
exit $LASTEXITCODE
