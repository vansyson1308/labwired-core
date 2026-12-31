// SPDX-License-Identifier: MIT
// Chỉ để phép kiểm của B (P20) đi qua đúng cửa chuyển của tiện ích, với cad3d-mcp và kho mà B đưa:
//
//   { "command": "node", "args": ["lop-giua.mjs", "{cad}", "--data-dir", "{data}"], "prefix": "" }
//
// Không đọc bản đã cài, không nằm trong gói nào. Vẫn có thêm studio_connection_status, như tiện ích thật.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../mcpb/index.mjs';

const [command, ...args] = process.argv.slice(2);
serve({ version: 'phép thử', given: { v: { id: 'phép thử', lab: null, cad: null }, data: join(tmpdir(), 'khong-dung'), servers: { cad: { command, args } } } });
