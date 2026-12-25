# SPDX-License-Identifier: MIT
# Hardware Studio AI, ban ca nhan. Huong dan: PERSONAL-SETUP.md o goc repo.
#
#   .\apps\hardware-demo\personal.ps1 -Action Doctor -Client codex
#   .\apps\hardware-demo\personal.ps1 -Action Setup  -Client codex
#   .\apps\hardware-demo\personal.ps1 -Action Verify -Client codex
#
# Chay duoc voi Windows PowerShell 5.1 va PowerShell 7, khong can quyen quan tri. Tep nay chi
# tim hoac tai dung ban Node chinh thuc, so ma SHA-256, roi goi personal\main.mjs. No khong doi
# ExecutionPolicy, khong doi PATH, khong nhan khoa hay mat khau.
# Chu trong tep nay khong dau vi PowerShell 5.1 doc tep khong BOM theo bang ma cu.
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][ValidateSet('Doctor', 'Setup', 'Verify', 'Start', 'Connect', 'Disconnect', 'Rollback')][string]$Action,
  [ValidateSet('codex', 'claude', 'desktop')][string]$Client,
  [string]$AppRoot,
  # Chi cho Claude Code: 'user' la moi thu muc, hoac mot thu muc thi chi thu muc do dung duoc. Khong ghi thi giu nguyen lua chon cu.
  [string]$Scope
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Nap san hai module co ban, de PowerShell 5.1 khong phai do moi module trong may (22 giay o ho so moi).
Import-Module Microsoft.PowerShell.Management, Microsoft.PowerShell.Utility
# May co the khoa PowerShell o che do ConstrainedLanguage (App Control, AppLocker, __PSLockdownPolicy).
# Tep nay chi dung lenh ma che do do cho phep. No khong doi che do, khong tim cach thoat khoi che do.
$mode = "$($ExecutionContext.SessionState.LanguageMode)"
$full = $mode -eq 'FullLanguage'
# In duoc duong dan co dau. Bi khoa, hoac khong co cua so dong lenh, thi khong doi duoc bang ma: van chay tiep,
# chi co chu co dau do chinh tep nay in ra la sai. Phan Node in ra van dung.
$encoding = $null
if ($full) { try { $encoding = [Console]::OutputEncoding; [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch { $encoding = $null } }
# Khong doi duoc bang ma thi duong dan co dau in ra se sai. Khi do viet phan dau bang ten bien, vi du
# %LOCALAPPDATA%\HardwareStudioAI: doc dung, chep vao Explorer dung duoc, va khong lo ten tai khoan.
function Show-Path([string]$Path) {
  if ($encoding) { return $Path }
  foreach ($name in 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE') {
    $value = (Get-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue).Value
    if ($value) { $Path = $Path.Replace($value, "%$name%") }
  }
  $Path
}
function Exit-With([int]$Code) {
  if ($encoding) { try { [Console]::OutputEncoding = $encoding } catch { $null = $_ } }
  exit $Code
}

$NodeName = 'node-v22.24.0-win-x64'
$NodeUrl = "https://nodejs.org/dist/v22.24.0/$NodeName.zip"
$NodeZipSha = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
$NodeExeSha = 'f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825'

function Stop-Blocked([string]$Why) {
  Write-Output "BLOCKED: $Why"
  Write-Output 'KET QUA: BLOCKED'
  Exit-With 3
}
function Test-Sha([string]$Path, [string]$Want) {
  (Test-Path -LiteralPath $Path -PathType Leaf) -and ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -eq $Want)
}

if ($env:OS -ne 'Windows_NT' -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { Stop-Blocked 'Can Windows x64 va PowerShell 64 bit.' }
if (-not $full -and $Action -in 'Doctor', 'Setup') {
  Write-Output "CHU Y: PowerShell tren may nay bi khoa o che do $mode$(if ($env:__PSLockdownPolicy) { ", bien __PSLockdownPolicy = $env:__PSLockdownPolicy" }). Bo cai chay trong che do do va khong doi no."
}
if (-not $Client -and $Action -notin 'Start', 'Rollback') { Stop-Blocked 'Can -Client claude, desktop hoac codex, dung client dang dung.' }

$base = if ($env:HARDWARE_STUDIO_HOME) { $env:HARDWARE_STUDIO_HOME } else { Join-Path $env:LOCALAPPDATA 'HardwareStudioAI' }
$tools = Join-Path $base 'tools'
$own = Join-Path $tools "$NodeName\node.exe"
$main = Join-Path $PSScriptRoot 'personal\main.mjs'

# Claude Desktop ban .msix chay trong mot goi. Lenh chay ben trong goi ma tao thu muc goc moi trong AppData
# thi Windows giau thu muc do trong goi: ung dung cai xong chi minh Claude Desktop thay. Da do tren Windows.
$hidden = "$env:LOCALAPPDATA\Packages\Claude_*\LocalCache\Local\HardwareStudioAI"
function Clear-Hidden {
  foreach ($folder in @(Get-Item -Path $hidden -Force -ErrorAction SilentlyContinue)) {
    $files = @(Get-ChildItem -LiteralPath $folder.FullName -Recurse -File -Force)
    if ($files) { Stop-Blocked "Co $($files.Count) tep o $($folder.FullName), do mot lan cai chay ben trong Claude Desktop de lai. Bo cai khong xoa tep. Chu may xem va doi ten thu muc do, roi chay lai tu PowerShell mo o menu Start." }
    Remove-Item -LiteralPath $folder.FullName -Recurse -Force
    Write-Output "Da xoa thu muc rong con sot trong goi cua Claude Desktop: $($folder.FullName)"
  }
}
if (-not $env:HARDWARE_STUDIO_HOME) {
  if ($Action -eq 'Doctor' -and (Test-Path -Path $hidden)) { Write-Output "CHU Y: con sot $((Get-Item -Path $hidden -Force).FullName -join ', '). Setup se xoa neu trong do khong co tep nao, co tep thi dung va bao." }
  if ($Action -eq 'Setup') {
    Clear-Hidden
    New-Item -ItemType Directory -Force $tools | Out-Null
    if (Test-Path -Path $hidden) {
      Clear-Hidden
      Stop-Blocked 'Lenh nay dang chay ben trong goi cua Claude Desktop, nen Windows giau thu muc cai khoi cac chuong trinh khac. Chu may mo PowerShell tu menu Start roi chay lai dung lenh nay o do.'
    }
  }
}

# Node nao: ban trong tools, ban trong ung dung da cai, ban trong thu muc duoc dua. Phai dung ma.
$candidates = @($own)
$state = Join-Path $base 'ca-nhan.json'
if (Test-Path -LiteralPath $state) {
  try { $known = Get-Content -LiteralPath $state -Raw -Encoding UTF8 | ConvertFrom-Json; if ($known.current) { $candidates += Join-Path $known.current.root 'app\node\node.exe' } } catch { Write-Output "CHU Y: $state khong doc duoc." }
}
if ($AppRoot) { $AppRoot = $AppRoot.TrimEnd('\', '/'); $candidates += Join-Path $AppRoot 'app\node\node.exe' }
$node = $null
# Dung tu ma nguon can ca npm, chi co trong ban day du o tools.
if ($Action -eq 'Setup' -and -not $AppRoot) { $candidates = @($own) }
foreach ($path in $candidates) { if (Test-Sha $path $NodeExeSha) { $node = $path; break } }

if (-not $node -and $Action -eq 'Doctor') {
  # Doctor khong tai gi. Co Node 22 tro len san trong may thi muon de doc; khong co thi kiem phan lam duoc.
  $found = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) {
    $said = [string](& $found.Source --version)
    if ($said -match '^v(\d+)\.' -and [int]$Matches[1] -ge 22) { $node = $found.Source }
  }
  if (-not $node) {
    Write-Output 'Doctor rut gon: may chua co Node, va Doctor khong tai gi.'
    $missing = @()
    $desktop = $Client -eq 'desktop'
    foreach ($name in @('git') + $(if (-not $desktop) { $Client })) {
      $cmd = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($cmd) { Write-Output "  OK      $name`: $(Show-Path $cmd.Source)" } else { Write-Output "  THIEU   $name"; $missing += $name }
    }
    if ($desktop) {
      # Ba noi Claude Desktop de cau hinh, nhu trong desktop.mjs. Khong in noi dung tep.
      $places = "$env:APPDATA\Claude", "$env:LOCALAPPDATA\Claude-Data\claude_*", "$env:LOCALAPPDATA\Packages\Claude_*\LocalCache\Roaming\Claude"
      $configs = @($places | ForEach-Object { Get-Item -Path "$_\claude_desktop_config.json" -Force -ErrorAction SilentlyContinue } | ForEach-Object { $_.FullName })
      foreach ($file in $configs) {
        Write-Output "  OK      Claude Desktop, cau hinh: $(Show-Path $file)"
        foreach ($name in 'hardware-studio-cad', 'hardware-studio-lab') {
          if (Select-String -LiteralPath $file -SimpleMatch "`"$name`"" -Quiet) { Write-Output "  CHU Y   da co muc $name; Setup se kiem no co phai cua ung dung khong truoc khi ghi" } else { Write-Output "  OK      chua co muc $name" }
        }
      }
      if (-not $configs) { Write-Output '  THIEU   Claude Desktop, hoac da cai ma chua mo lan nao. Mo no mot lan roi chay lai.'; $missing += 'desktop' }
    }
    if ($missing -notcontains 'git') {
      $repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
      Write-Output "  OK      labwired-core $(& git -C $repo rev-parse HEAD)"
      Write-Output "  OK      cad3d $((Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package\cad-sha.txt') -Raw).Trim())"
      $changed = @(& git -C $repo status --porcelain).Count
      Write-Output "  OK      $changed tep sua chua commit, se duoc giu nguyen"
    }
    if (-not $desktop -and $missing -notcontains $Client) {
      foreach ($name in 'hardware-studio-cad', 'hardware-studio-lab') {
        $ErrorActionPreference = 'Continue'
        & (Get-Command $Client -CommandType Application | Select-Object -First 1).Source mcp get $name *> $null
        $has = $LASTEXITCODE -eq 0
        $ErrorActionPreference = 'Stop'
        if ($has) { Write-Output "  CHU Y   $Client da co muc $name; Setup se kiem no co phai cua ung dung khong truoc khi ghi" } else { Write-Output "  OK      $Client chua co muc $name" }
      }
    }
    Write-Output "  $(if (Test-Path -LiteralPath (Join-Path $base 'workspaces')) { 'OK      Da co kho thiet ke, se duoc giu' } else { 'OK      Chua co kho thiet ke' }): $(Show-Path $base)"
    Write-Output "  Setup se tai Node chinh thuc 22.24.0 vao $(Show-Path $tools), so ma SHA-256, roi kiem ky hon truoc khi lam."
    if ($missing) { Write-Output 'KET QUA: BLOCKED'; Exit-With 3 }
    Write-Output 'KET QUA: PASS'
    Exit-With 0
  }
}

if (-not $node) {
  if ($Action -ne 'Setup') { Stop-Blocked 'Chua cai, hoac ban da cai mat node.exe. Chay Setup truoc.' }
  if ($AppRoot) { Stop-Blocked "$AppRoot khong co node.exe dung ban chinh thuc 22.24.0, nen khong chac nguon. Khong chay tep nao trong do." }
  if (Test-Path -LiteralPath (Join-Path $tools $NodeName)) { Stop-Blocked "node.exe trong $tools\$NodeName khong dung ma. Doi ten thu muc do roi chay lai." }
  New-Item -ItemType Directory -Force $tools | Out-Null
  $zip = Join-Path $tools "$NodeName.zip"
  if (-not (Test-Sha $zip $NodeZipSha)) {
    Write-Output "Tai Node chinh thuc: $NodeUrl"
    # PowerShell 5.1 can duoc bao dung TLS 1.2; bi khoa thi khong dat duoc, nen curl.exe cua Windows tai thay.
    $why = ''
    if ($full) {
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    }
    try { Invoke-WebRequest -Uri $NodeUrl -OutFile $zip -UseBasicParsing } catch { $why = $_.Exception.Message }
    $curl = "$env:SystemRoot\System32\curl.exe"
    if ($why -and (Test-Path -LiteralPath $curl)) {
      Push-Location -LiteralPath $tools
      & $curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --output "$NodeName.zip" $NodeUrl
      if ($LASTEXITCODE -eq 0) { $why = '' } else { $why = "$why; curl.exe tra ma $LASTEXITCODE" }
      Pop-Location
    }
    if ($why) { Stop-Blocked "Khong tai duoc ${NodeUrl}: $why" }
    if (-not (Test-Sha $zip $NodeZipSha)) { Stop-Blocked "$zip sai ma SHA-256. Khong chay tep nay." }
  }
  $half = Join-Path $tools 'node-dang-giai'
  if (Test-Path -LiteralPath $half) { Remove-Item -LiteralPath $half -Recurse -Force }
  New-Item -ItemType Directory $half | Out-Null
  # Dung ten tuong doi: tar.exe cua Windows khong mo duoc duong dan co dau tieng Viet.
  Push-Location -LiteralPath $tools
  & "$env:SystemRoot\System32\tar.exe" -xf "$NodeName.zip" -C 'node-dang-giai'
  $unpacked = $LASTEXITCODE
  Pop-Location
  if ($unpacked) { Stop-Blocked "Khong giai nen duoc $zip" }
  Move-Item -LiteralPath (Join-Path $half $NodeName) -Destination (Join-Path $tools $NodeName)
  Remove-Item -LiteralPath $half -Recurse -Force
  if (-not (Test-Sha $own $NodeExeSha)) { Stop-Blocked "$own sai ma SHA-256." }
  $node = $own
}

$list = @($main, '--action', $Action)
if ($Client) { $list += '--client', $Client }
if ($AppRoot) { $list += '--app-root', $AppRoot }
if ($Scope) { $list += '--scope', $Scope.TrimEnd('\', '/') }
$ErrorActionPreference = 'Continue'
# Windows khong cho node.exe chay thi phai bao, khong duoc lay ma thoat cua lenh truoc do.
try { & $node $list } catch { Stop-Blocked "Windows khong cho chay ${node}: $($_.Exception.Message)" }
Exit-With $LASTEXITCODE
