// SPDX-License-Identifier: MIT
// Tổng kiểm trên Linux rồi giữ phần đọc được: node tong-kiem-linux.mjs GÓI.zip SHA TIỆN_ÍCH.mcpb RA GIỮ GÓI_CŨ BỘ_KIỂM_v2 THƯ_MỤC_CÓ_claude
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const [zip, sha, mcpb, out, keep, old, source, claude] = process.argv.slice(2);
const run = (...a) => spawnSync(process.execPath, a, { stdio: 'inherit' }).status ?? 1;
const code = run(join(import.meta.dirname, '../tong-kiem/tong-kiem.mjs'), '--goi', zip, '--goi-sha', sha, '--tien-ich', mcpb, '--out', out, '--b-nguon', source, '--claude', claude, '--cu', old);
if (run(join(import.meta.dirname, 'giu.mjs'), out, keep)) process.exit(1);
process.exitCode = code;
