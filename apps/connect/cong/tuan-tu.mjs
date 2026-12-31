// SPDX-License-Identifier: MIT
// Chạy lần lượt các phép thử của một hệ, mỗi cái qua chay.mjs trên cùng một ứng viên: node tuan-tu.mjs ID… (hoặc: tat-ca)
// Đường dẫn lấy từ biến môi trường, cùng tên cho Linux và Windows. Thiếu biến nào thì phép thử cần nó hỏng ngay, không bị bỏ qua.
//
//   VAO thư mục có gói và .mcpb | BANG, BANG_SHA | PL plugin | EXE | KQ nơi nhận | KIEM4, KIEM5 kho CAD ở SHA bộ kiểm v4, v5
//   KIEM2 kho CAD ở SHA bộ v2 | CU03, CU04, CU11 bản trước đã giải nén |
//   CU08 bản trước có cùng đường plugin mà CAD chưa có mã phiên, chỉ cho ca X08 | EXE_CU | CLAUDE chương trình claude | PW node_modules
//   TRINH_DUYET tệp trình duyệt, hoặc msedge | KIEM6 kho CAD ở SHA bộ kiểm v6, có cả kết luận bốn thành phần; bộ v4, v5 chỉ mở những mã ghi ở đó
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const HERE = import.meta.dirname;
const windows = process.platform === 'win32';
const e = (k) => { if (!process.env[k]) throw new Error(`Thiếu biến ${k}`); return process.env[k]; };
const t = (f) => join(HERE, '../test', f);
const plugins = () => ['claude', 'antigravity', 'openai'].flatMap((r) => ['--plugin', `{plugin}/${r}/hardware-ai-studio`]).concat('--plugin', '{mcpb}');
const approve = () => ['--approved', join(e('KIEM6'), 'apps/cad3d-mcp/proof6/verdict/approved.json')];
const web = () => ['--playwright', e('PW'), '--browser', e('TRINH_DUYET')];

/** Lệnh của từng phép thử, và hạn tính bằng giây. */
const COMMANDS = {
  'thanh-phan-b': [120, () => ['node', join(HERE, 'thanh-phan-b.mjs'), '{plugin}', '{ti}', '{mcpb}', e('KIEM6'), '{ra}']],
  huy: [600, () => ['node', t('e2e-huy.mjs'), '{goi}', '{ra}', '--runtime-da-sua']],
  'firmware-trang': [600, () => ['node', t('e2e-firmware-trang.mjs'), '{goi}', '{ti}', '{ra}']],
  'cau-hinh-cu': [600, () => ['node', t('e2e-cau-hinh-cu.mjs'), '{goi}', '{ti}', '{ra}']],
  'buoi-thu': [900, () => ['node', t('e2e-buoi-thu.mjs'), '{zip}', '{mcpb}', '{ra}']],
  launcher: [900, () => ['node', t('e2e-launcher.mjs'), '{goi}', '{ra}', '--claude', e('CLAUDE'), '--cu', e('CU03')]],
  'to-hop': [600, () => ['node', t('e2e-to-hop.mjs'), '{goi}', '{ti}', '{ra}', dirname(e('CLAUDE'))]],
  plugin: [900, () => ['node', t('e2e-plugin.mjs'), '{goi}', '{ti}', '{ra}', e('CLAUDE')]],
  'nang-cap-04': [900, () => ['node', t('e2e-nang-cap.mjs'), '{goi}', e('CU04'), '{ra}']],
  'phat-hanh': [300, () => ['node', join(HERE, '../phat-hanh/kiem-phat-hanh.mjs'), '{zip}', '--sha256', '{zipsha}', '--tam', '{tam}/xem', '--nguon', join(HERE, '../../..')]],
  mau: [300, () => ['node', join(HERE, '../site/mau/xuat.mjs'), '{goi}', '{ti}', '{ra}', '--so', join(HERE, '../site/mau/lightdock.json')]],
  v4: [9000, () => ['{node}', join(e('KIEM4'), 'apps/cad3d-mcp/review4/review.mjs'), '--package', '{goi}', '--package-sha256', '{zipsha}', '--temp', '{tam}', '--out', '{kq}/v4', ...plugins(), ...approve(), '--old-package', e('CU03'), '--old-package', e('CU11'), '--old-package', e('CU08'), '--claude', e('CLAUDE'), ...web()]],
  v5: [7200, () => ['{node}', join(e('KIEM5'), 'apps/cad3d-mcp/review5/review.mjs'), '--package', '{goi}', '--package-sha256', '{zipsha}', '--temp', '{tam}', '--out', '{kq}/v5', ...plugins(), ...approve(), ...web()]],
  v6: [3600, () => ['{node}', join(e('KIEM6'), 'apps/cad3d-mcp/proof6/prove.mjs'), '--package', '{goi}', '--package-sha256', '{zipsha}', '--temp', '{tam}', '--out', '{kq}/v6', ...plugins(), ...approve(), ...web()]],
  'cai-exe': [1800, () => ['node', t('e2e-exe.mjs'), '{exe}', '{ra}', e('EXE_CU')]],
  msix: [900, () => ['pwsh', '-NoProfile', '-File', join(HERE, 'msix.ps1'), '{goi}', '{ra}']],
  'tong-kiem': [3600, () => (windows
    ? ['pwsh', '-NoProfile', '-File', join(HERE, 'tong-kiem-thuong.ps1'), '{zip}', '{zipsha}', '{mcpb}', '{kq}/tong-kiem', e('CU11'), join(e('KIEM2'), 'apps/cad3d-mcp/connect'), dirname(e('CLAUDE'))]
    : ['node', join(HERE, 'tong-kiem-linux.mjs'), '{zip}', '{zipsha}', '{mcpb}', '{ra}', '{kq}/tong-kiem', e('CU11'), join(e('KIEM2'), 'apps/cad3d-mcp/connect'), dirname(e('CLAUDE'))])],
};
const asked = process.argv.slice(2);
const ids = asked[0] === 'tat-ca' ? Object.keys(COMMANDS).filter((k) => (windows ? k !== 'mau' : !['cai-exe', 'msix'].includes(k))) : asked;
let worst = 0;
for (const id of ids) {
  const [limit, make] = COMMANDS[id] ?? (() => { throw new Error(`Không có phép thử ${id}`); })();
  const env = { ...process.env, ...(id === 'cai-exe' && { THANH_PHAN: e('BANG'), THANH_PHAN_SHA: e('BANG_SHA'), THANH_PHAN_GOI: e('GOI') }) };
  if (/[\\/]/.test(process.env.TRINH_DUYET ?? '')) env.CHROME = process.env.TRINH_DUYET;
  console.log(`\n==== ${id}`);
  const r = spawnSync(process.execPath, [join(HERE, 'chay.mjs'), '--id', id, '--bang', e('BANG'), '--bang-sha', e('BANG_SHA'), '--tu', e('VAO'), '--plugin', e('PL'), ...(windows ? ['--exe', e('EXE')] : []), '--kq', e('KQ'), '--han', String(limit), '--', ...make()], { env, stdio: 'inherit' });
  if (![0, 3].includes(r.status)) worst = 1;
}
process.exitCode = worst; // BLOCKED không làm đỏ bước này; doc.mjs ở cuối mới là cổng
