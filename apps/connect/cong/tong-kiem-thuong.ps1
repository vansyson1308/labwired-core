# Tổng kiểm bằng một tài khoản Windows thường, tạo riêng cho máy CI dùng một lần. Không chạy tệp này trên máy của người dùng.
param([string]$Zip, [string]$Sha, [string]$Mcpb, [string]$Giu, [string]$Cu, [string]$Nguon, [string]$Claude)
if ($env:GITHUB_ACTIONS -ne 'true') { 'Chỉ chạy trên máy CI dùng một lần.'; exit 2 }
$repo = Resolve-Path "$PSScriptRoot\..\..\.."
node "$repo\apps\connect\test\dong-runner.mjs" "$env:TEMP\runner"
if ($LASTEXITCODE) { exit 1 }
New-Item -ItemType Directory C:\kt, C:\kt\ra, C:\kt\b | Out-Null
Expand-Archive "$env:TEMP\runner\Kiem-thu-Connect.zip" C:\kt
Copy-Item $Zip C:\kt\goi.zip; Copy-Item $Mcpb C:\kt\tien-ich.mcpb
Copy-Item $Claude C:\kt\cli -Recurse; Copy-Item $Cu C:\kt\cu -Recurse
Copy-Item $Nguon, "$Nguon\..\scenario" C:\kt\b -Recurse
# Mật khẩu ngẫu nhiên, chỉ nằm trong bộ nhớ của lần chạy này.
$pass = ConvertTo-SecureString ([Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)) + 'aA1!') -AsPlainText -Force
New-LocalUser -Name nguoithu -Password $pass -PasswordNeverExpires | Out-Null
Add-LocalGroupMember -Group Users -Member nguoithu
icacls C:\kt /grant "nguoithu:(OI)(CI)RX" /q | Out-Null
icacls C:\kt\ra /grant "nguoithu:(OI)(CI)M" /q | Out-Null
$who = New-Object pscredential nguoithu, $pass
# Start-Process giữ nguyên biến của tài khoản đang chạy. Đặt lại đúng hồ sơ của người thử, như khi họ tự đăng nhập.
@('@echo off', 'set "USERNAME=nguoithu"', 'set "HOMEDRIVE=C:"', 'set "HOMEPATH=\Users\nguoithu"', 'set "USERPROFILE=C:\Users\nguoithu"', 'set "HOME="', 'set "APPDATA=C:\Users\nguoithu\AppData\Roaming"', 'set "LOCALAPPDATA=C:\Users\nguoithu\AppData\Local"', 'set "TEMP=C:\Users\nguoithu\AppData\Local\Temp"', 'set "TMP=C:\Users\nguoithu\AppData\Local\Temp"', 'set "TMPDIR="', 'if not exist "%TEMP%" (echo Chua co ho so cua nguoi thu & exit /b 9)', 'call %*') | Set-Content C:\kt\ho-so.cmd -Encoding ascii
$line = "/d /c `"C:\kt\ho-so.cmd C:\kt\Kiem-thu-Connect\Tong-kiem.cmd C:\kt\goi.zip $Sha C:\kt\tien-ich.mcpb `"C:\kt\ra\kết quả`" --claude C:\kt\cli --cu C:\kt\cu --b-nguon C:\kt\b\connect > C:\kt\ra\ra.txt 2>&1`""
$p = Start-Process "$env:SystemRoot\System32\cmd.exe" $line -Credential $who -LoadUserProfile -WorkingDirectory C:\kt\ra -PassThru
$null = $p.Handle
if (-not $p.WaitForExit(50 * 60 * 1000)) { taskkill /pid $p.Id /t /f; 'Quá 50 phút'; exit 1 }
Get-Content C:\kt\ra\ra.txt -Encoding utf8
node "$PSScriptRoot\giu.mjs" "C:\kt\ra\kết quả" $Giu
exit $p.ExitCode
