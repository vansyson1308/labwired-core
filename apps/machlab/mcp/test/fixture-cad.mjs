// SPDX-License-Identifier: MIT
// MÁY CHỦ GIẢ, chỉ để thử kịch bản liên thông. Không phải CAD3D, không dựng hình.
// Tham số: none | no-contract | good | wrong
import { createInterface } from 'node:readline';

const mode = process.argv[2];
const names = mode === 'none' ? ['khac'] : ['cad_capabilities', 'fixture_import'];
const reply = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const handle = {
  initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture-khong-phai-cad3d', version: '0' } }),
  'tools/list': () => ({ tools: names.map((name) => ({ name, inputSchema: { type: 'object' } })) }),
  'tools/call': ({ name, arguments: args }) => (name === 'cad_capabilities'
    ? reply(mode === 'no-contract' ? { imports: [] } : { imports: [{ schema: 'hsa.light-trace', version: 1 }] })
    : reply({ replay: { outputs: mode === 'wrong' ? args.trace.outputs.with(5, 0) : args.trace.outputs } })),
};
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: handle[method]?.(params) ?? {} })}\n`);
});
