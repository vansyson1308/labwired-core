// SPDX-License-Identifier: MIT
// Bộ khung ký số. Mặc định tắt: không có --sign thì không tệp nào được ký, và manifest ghi
// "signed": false. Chưa có chứng thư nào được mua, tạo hay dùng thử; đường ký thật chưa chạy.
//
// Cấu hình là một tệp JSON ngoài repo, không chứa khóa hay mật khẩu:
//   { "enabled": true, "signtool": "C:\\...\\signtool.exe", "thumbprint": "<SHA-1 của chứng thư>",
//     "timestampUrl": "http://..." }
// Khóa ở nguyên trong kho chứng thư Windows hoặc thiết bị của người ký. Không tạo chứng thư tự
// ký, không thêm gốc tin cậy. Chỉ ký tệp .exe do dự án dựng ra: hai tệp của cad3d, lệnh mở cửa nối, bộ cài và
// chương trình gỡ của nó; node.exe giữ chữ ký
// của OpenJS và không bao giờ bị ký đè. Ký trước khi tính mã băm và đóng gói.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const OURS = /^(cad3d-mcp|plate-studio|hardware-ai-studio-mcp|Hardware-AI-Studio-Setup-[\w.-]+|go-cai-dat)\.exe$/;
const powershell = (script, env) => execFileSync(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, env: { ...process.env, ...env } });
/** Những việc đụng tới Windows, tách ra để thử được phần còn lại. */
const SYSTEM = {
  windows: process.platform === 'win32',
  exists: existsSync,
  certificate: (thumbprint) => JSON.parse(powershell("$c = Get-ChildItem Cert:\\CurrentUser\\My, Cert:\\LocalMachine\\My -CodeSigningCert | Where-Object Thumbprint -eq $env:HS_THUMB | Select-Object -First 1; if ($c) { @{ key = $c.HasPrivateKey; until = $c.NotAfter.ToUniversalTime().ToString('o'); subject = $c.Subject } | ConvertTo-Json -Compress } else { 'null' }", { HS_THUMB: thumbprint })),
  sign: ({ signtool, thumbprint, timestampUrl }, path) => execFileSync(signtool, ['sign', '/sha1', thumbprint, '/fd', 'SHA256', '/tr', timestampUrl, '/td', 'SHA256', path], { stdio: 'inherit', windowsHide: true }),
  signature: (path) => JSON.parse(powershell("$s = Get-AuthenticodeSignature -LiteralPath $env:HS_FILE; @{ status = \"$($s.Status)\"; thumbprint = $s.SignerCertificate.Thumbprint; timestamp = $s.TimeStamperCertificate.Subject } | ConvertTo-Json -Compress", { HS_FILE: path })),
};

/** Đọc và kiểm cấu hình. Thiếu gì thì dừng trước khi dựng. */
export function readConfig(path, system = SYSTEM) {
  if (!system.windows) throw new Error('Chỉ ký được trên Windows.');
  let c;
  try { c = JSON.parse(readFileSync(path, 'utf8')); } catch (error) { throw new Error(`Không đọc được cấu hình ký ${path}: ${error.message}`); }
  if (c.enabled !== true) throw new Error('Cấu hình ký chưa bật ("enabled": true).');
  if (!/^[0-9A-Fa-f]{40}$/.test(c.thumbprint ?? '')) throw new Error('Chưa có chứng thư: "thumbprint" phải là 40 ký tự hex.');
  if (!/^https?:\/\/\S+$/.test(c.timestampUrl ?? '')) throw new Error('Thiếu "timestampUrl": không ký mà không có dấu thời gian.');
  if (!c.signtool || !system.exists(c.signtool)) throw new Error('Không thấy signtool.exe ở "signtool".');
  const cert = system.certificate(c.thumbprint.toUpperCase());
  if (!cert) throw new Error('Kho chứng thư của Windows không có chứng thư ký mã này.');
  if (!cert.key) throw new Error('Chứng thư này không kèm khóa riêng trên máy.');
  if (!(Date.parse(cert.until) > Date.now())) throw new Error('Chứng thư đã hết hạn.');
  return { signtool: c.signtool, thumbprint: c.thumbprint.toUpperCase(), timestampUrl: c.timestampUrl, subject: cert.subject };
}

/** Ký rồi đọc lại chữ ký của từng tệp. Tệp nào không đúng thì ném lỗi, không đóng gói tiếp. */
export function sign(paths, config, system = SYSTEM) {
  for (const path of paths) if (!OURS.test(basename(path))) throw new Error(`Không được ký ${basename(path)}.`);
  for (const path of paths) {
    system.sign(config, path);
    const s = system.signature(path);
    if (s.status !== 'Valid' || s.thumbprint !== config.thumbprint) throw new Error(`Chữ ký của ${basename(path)} không hợp lệ: ${s.status}`);
    if (!s.timestamp) throw new Error(`Chữ ký của ${basename(path)} không có dấu thời gian.`);
  }
  return { subject: config.subject, thumbprint: config.thumbprint, files: paths.map((p) => basename(p)), timestamped: true };
}
