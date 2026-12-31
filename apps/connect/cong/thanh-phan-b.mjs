// SPDX-License-Identifier: MIT
// Bộ đọc bốn thành phần của bên CAD, chạy trên đúng plugin và tiện ích của ứng viên này: node thanh-phan-b.mjs PLUGIN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN TỆP.mcpb KHO_CAD RA
// Tệp này chỉ xếp chỗ theo khuôn bên đó đọc; mọi phép đếm và mọi luật là của họ.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [plugins, extension, archive, cad, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
cpSync(plugins, join(out, 'plugin'), { recursive: true });
cpSync(extension, join(out, 'mcpb'), { recursive: true });
process.exitCode = spawnSync(process.execPath, [join(cad, 'apps/cad3d-mcp/proof6/components.mjs'), '--built', out, '--archive', archive, '--list', join(import.meta.dirname, '../phat-hanh/can-duyet.json')], { stdio: 'inherit' }).status ?? 1;
