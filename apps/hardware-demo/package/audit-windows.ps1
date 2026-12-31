# SPDX-License-Identifier: MIT
# Phan Windows cua phep doi chieu tinh: chu ky Authenticode cua tung tep PE, roi quet bang
# Microsoft Defender. Khong chay tep nao trong goi. Chi dung tren may thu, vi no doi cai dat
# Defender cua may do: tat gui mau va tat hoi dam may truoc khi cham vao goi.
#
#   pwsh audit-windows.ps1 -Zip goi.zip -Audit doi-chieu-tinh.json -Out thu-muc
#
# Ma 0: chu ky dung nhu cho doi va Defender quet xong, khong thay gi. Ma 1: co phat hien hoac
# chu ky sai. Ma 3: BLOCKED, khong co ket qua quet de noi gi. (Khong dau de PowerShell 5.1 doc duoc.)
param([Parameter(Mandatory)][string]$Zip, [Parameter(Mandatory)][string]$Audit, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
$Zip = (Resolve-Path $Zip).Path
New-Item -ItemType Directory -Force $Out | Out-Null
$zipSha = (Get-FileHash $Zip -Algorithm SHA256).Hash.ToLower()
function Save($name, $value) { [IO.File]::WriteAllText((Join-Path $Out $name), (($value | ConvertTo-Json -Depth 8) + "`n")) }

# --------------------------------------------------------------- Defender
$began = Get-Date
$report = [ordered]@{ schema = 'hardware-studio.defender-scan'; version = 1; zipSha256 = $zipSha; at = $began.ToUniversalTime().ToString('o'); status = 'BLOCKED'; reason = $null }
function Blocked($why) { $report.reason = $why; Save 'defender.json' $report; "`nDEFENDER: BLOCKED. $why" }
function RunDefender {
  try {
    $before = Get-MpPreference
    $report.exclusionsBefore = [ordered]@{ paths = @($before.ExclusionPath); extensions = @($before.ExclusionExtension); processes = @($before.ExclusionProcess) }
    # Truoc moi viec khac: khong gui mau, khong hoi dich vu dam may ve tep nay.
    Set-MpPreference -SubmitSamplesConsent 2 -MAPSReporting 0
    $now = Get-MpPreference
    $report.privacy = [ordered]@{ submitSamplesConsent = [int]$now.SubmitSamplesConsent; mapsReporting = [int]$now.MAPSReporting }
    if ([int]$now.SubmitSamplesConsent -ne 2 -or [int]$now.MAPSReporting -ne 0) { Blocked 'Khong tat duoc viec gui mau, nen khong quet.'; return }
  } catch { Blocked "Khong doc hoac khong dat duoc cai dat Defender: $($_.Exception.Message)"; return }
  $program = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Where-Object { $_.Directory.Name -match '^\d+(\.\d+){1,3}(-|$)' } | Sort-Object { [version](($_.Directory.Name -replace '-.*$')) } | Select-Object -Last 1 -ExpandProperty FullName
  if (-not $program) { $program = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
  if (-not (Test-Path $program)) { Blocked 'May nay khong co MpCmdRun.exe.'; return }
  $report.program = $program
  & $program -SignatureUpdate | Out-Host
  $report.signatureUpdateExitCode = $LASTEXITCODE
  if ($LASTEXITCODE) { & $program -SignatureUpdate -MMPC | Out-Host; $report.signatureUpdateExitCode = $LASTEXITCODE }
  try {
    $s = Get-MpComputerStatus
    $report.computer = [ordered]@{}
    foreach ($key in 'AMRunningMode', 'AMServiceEnabled', 'AntivirusEnabled', 'RealTimeProtectionEnabled', 'BehaviorMonitorEnabled', 'IoavProtectionEnabled', 'OnAccessProtectionEnabled', 'IsTamperProtected', 'AMProductVersion', 'AMServiceVersion', 'AMEngineVersion', 'AntivirusSignatureVersion', 'AntivirusSignatureAge') { $report.computer[$key] = $s.$key }
    $report.computer.AntivirusSignatureLastUpdated = $s.AntivirusSignatureLastUpdated.ToUniversalTime().ToString('o')
  } catch { Blocked "Khong hoi duoc trang thai Defender: $($_.Exception.Message)"; return }
  $report.computer | ConvertTo-Json | Out-Host
  if (-not $s.AMServiceEnabled -or -not $s.AntivirusEnabled) { Blocked 'Dich vu Defender dang tat tren may nay.'; return }
  if ($s.AntivirusSignatureAge -gt 2) { Blocked "Chu ky nhan dien cu $($s.AntivirusSignatureAge) ngay."; return }

  $report.scans = @()
  function Scan($name, $path) {
    $t = [Diagnostics.Stopwatch]::StartNew()
    # -DisableRemediation: bo qua danh sach loai tru, mo tep nen, va khong xoa hay cach ly.
    $said = (& $program -Scan -ScanType 3 -File $path -DisableRemediation 2>&1 | Out-String).Trim()
    $one = [ordered]@{ name = $name; path = $path; exitCode = $LASTEXITCODE; seconds = [math]::Round($t.Elapsed.TotalSeconds, 1); output = $said }
    $report.scans += $one
    "--- quet $name : ma $($one.exitCode), $($one.seconds) giay`n$said" | Out-Host
    $one.exitCode
  }
  # Doi chung: tep thu EICAR phai bi bat, ca khi nam trong ZIP; tep chu thuong thi khong.
  # Chuoi duoc ghep luc chay de chinh kich ban nay khong bi coi la tep thu.
  $trial = Join-Path $env:RUNNER_TEMP "doi-chung-$([guid]::NewGuid().ToString('N'))"
  foreach ($d in 'eicar', 'nen', 'sach') { New-Item -ItemType Directory "$trial\$d" | Out-Null }
  $eicar = ('X5O!P%@AP[4\PZX54(P^)7CC)7}', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', 'H+H*') -join '$'
  try {
    [IO.File]::WriteAllText("$trial\sach\chu.txt", 'chu thuong')
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $z = [IO.Compression.ZipFile]::Open("$trial\nen\thu.zip", 'Create')
    $w = [IO.StreamWriter]::new($z.CreateEntry('thu.com').Open()); $w.Write($eicar); $w.Dispose(); $z.Dispose()
    [IO.File]::WriteAllText("$trial\eicar\thu.com", $eicar)
  } catch { "Ghi tep doi chung: $($_.Exception.Message)" | Out-Host }
  $control = @((Scan 'doi chung sach' "$trial\sach"), (Scan 'doi chung EICAR' "$trial\eicar"), (Scan 'doi chung EICAR trong ZIP' "$trial\nen"))
  Remove-Item $trial -Recurse -Force -ErrorAction SilentlyContinue
  if ("$control" -ne '0 2 2') { Blocked "Doi chung khong nhu cho doi (ma $control, can 0 2 2), nen ket qua quet goi khong noi len dieu gi."; return }

  $codes = @((Scan 'ZIP' $Zip), (Scan 'cay giai nen' $script:tree))
  Start-Sleep 2
  $report.events = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Windows Defender/Operational'; StartTime = $began } -ErrorAction SilentlyContinue | Where-Object Id -In 1000, 1001, 1002, 1005, 1006, 1007, 1008, 1116, 1117, 2000, 2001 | Sort-Object TimeCreated | ForEach-Object {
      $x = [xml]$_.ToXml(); $data = [ordered]@{}
      foreach ($d in $x.Event.EventData.Data) { if ($d.Name -match '^(Scan ID|Scan Type|Scan Resources|Threat Name|Severity Name|Path|Security intelligence Version|Engine Version|Current .*Version)$' -and $d.'#text') { $data[$d.Name] = $d.'#text' } }
      [ordered]@{ id = $_.Id; at = $_.TimeCreated.ToUniversalTime().ToString('o'); data = $data }
    })
  "Nhat ky Defender: $($report.events.Count) su kien"; $report.events | ConvertTo-Json -Depth 6 -Compress | Out-Host
  if ($codes -contains 2) { $report.status = 'FAIL'; $report.reason = 'Defender co phat hien trong goi. Dung phan phoi, xem output cua lan quet.' }
  elseif ("$codes" -eq '0 0') { $report.status = 'PASS'; $report.reason = 'Khong phat hien, chi voi chu ky nhan dien tren may va khong hoi dam may. Khong noi gi ve Safe Browsing hay SmartScreen.' }
  else { $report.reason = "Lan quet khong xong (ma $codes)." }
  Save 'defender.json' $report
  "`nDEFENDER: $($report.status). $($report.reason)"
}

$script:tree = Join-Path $env:RUNNER_TEMP "cay-$([guid]::NewGuid().ToString('N'))"
Expand-Archive $Zip $script:tree
RunDefender | Out-Host

# ------------------------------------------------------------ Authenticode
$static = Get-Content $Audit -Raw -Encoding UTF8 | ConvertFrom-Json
$wrong = @()
$signed = foreach ($f in $static.files | Where-Object kind -EQ 'pe') {
  $path = Join-Path $script:tree $f.path
  $a = Get-AuthenticodeSignature -LiteralPath $path
  $c = $a.SignerCertificate
  $chain = @()
  if ($c) { $build = [Security.Cryptography.X509Certificates.X509Chain]::new(); [void]$build.Build($c); $chain = @($build.ChainElements | ForEach-Object { $_.Certificate.Subject }) }
  $one = [ordered]@{ path = $f.path; sha256 = (Get-FileHash $path).Hash.ToLower(); status = "$($a.Status)"; message = $a.StatusMessage; signer = $c.Subject; issuer = $c.Issuer; thumbprint = $c.Thumbprint; notAfter = "$($c.NotAfter)"; chain = $chain; timestamper = $a.TimeStamperCertificate.Subject }
  if ($one.sha256 -ne $f.sha256) { $wrong += "$($f.path): khac tep trong ZIP" }
  # Tep cua nha cung cap phai con nguyen chu ky cua ho. Tep tu xay: chua ky, hoac ky dung.
  if ($f.path -like '*/app/node/node.exe') { if ($one.status -ne 'Valid' -or $one.signer -notmatch 'OpenJS Foundation' -or -not $one.timestamper) { $wrong += "$($f.path): khong con chu ky hop le cua OpenJS Foundation ($($one.status))" } }
  elseif ($one.status -eq 'Valid') { if (-not $one.timestamper) { $wrong += "$($f.path): ky ma khong co dau thoi gian" } }
  elseif ($one.status -ne 'NotSigned') { $wrong += "$($f.path): chu ky $($one.status)" }
  $one
}
$own = @($signed | Where-Object { $_.path -notlike '*/app/node/node.exe' })
$state = if ($own.Count -and -not ($own | Where-Object status -NE 'Valid')) { 'SIGNED' } else { 'UNSIGNED' }
Save 'authenticode.json' ([ordered]@{ schema = 'hardware-studio.authenticode'; version = 1; zipSha256 = $zipSha; ownBinaries = $state; problems = $wrong; files = @($signed) })
"`nAUTHENTICODE: tep tu xay $state"
$signed | ForEach-Object { "  $($_.path)`n    $($_.status); nguoi ky: $($_.signer)`n    chuoi: $($_.chain -join ' <- ')`n    dau thoi gian: $($_.timestamper)" }
$wrong | ForEach-Object { "  SAI: $_" }

Remove-Item $script:tree -Recurse -Force
if ($wrong.Count -or $report.status -eq 'FAIL') { exit 1 }
if ($report.status -ne 'PASS') { exit 3 }
exit 0
