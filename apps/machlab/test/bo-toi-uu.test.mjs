// SPDX-License-Identifier: MIT
// Node 22.24.0 sập khi V8 bỏ tối ưu một hàm JS đúng lúc hàm ấy đang gọi WASM, nếu lời gọi đó trả về đúng một đối tượng JS (externref).
// read_logic_edges của engine là một lời gọi như vậy. Ngoài đời bộ gom rác gây ra việc bỏ tối ưu nên rất hiếm; ở đây ép nó xảy ra, trong
// tiến trình riêng để cú sập (nếu có) không kéo theo cả bộ thử.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';

const at = (path) => JSON.stringify(new URL(path, import.meta.url).href);
const node = (flags, code) => new Promise((done) => {
  const child = spawn(process.execPath, [...flags, '-e', `(async () => { ${code} })()`], { timeout: 180000 });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { said += d; });
  child.on('close', (code, signal) => done({ ended: signal ?? code, said: said.trim() }));
});

test('engine thật: V8 bỏ tối ưu liên tục mà tiến trình không sập, kết quả vẫn đúng', async () => {
  const all = await Promise.all([30000, 100000, 300000].map((every) => node([`--deopt-every-n-times=${every}`], `
    const { axisEngine, runAxis } = await import(${at('../truc/files.mjs')});
    const engine = axisEngine({ watchdogMs: 120000 });
    const { trace } = await runAxis(engine, { stepsPerTurn: 800, speedDegPerS: 360, program: [{ do: 'home' }, { do: 'turn', degrees: 1080 }] });
    engine.dispose();
    console.log(JSON.stringify(trace.results.map((r) => r.outcome)));`)));
  for (const r of all) assert.deepEqual(r, { ended: 0, said: '["homed","done"]' });
});

// Mẫu nhỏ nhất của lỗi: a() trong WASM gọi f() của JS, f bỏ tối ưu đúng hàm h đang chờ a(), rồi a() trả về null kiểu externref.
const smallest = (first) => node(['--allow-natives-syntax'], `
  ${first}
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 2, 96, 0, 0, 96, 0, 1, 111, 2, 7, 1, 1, 109, 1, 102, 0, 0, 3, 2, 1, 1, 7, 5, 1, 1, 97, 0, 1, 10, 8, 1, 6, 0, 16, 0, 208, 111, 11]);
  let now = false;
  const w = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { f() { if (now) %DeoptimizeFunction(h); } } }).exports;
  function h() { return w.a(); }
  %PrepareFunctionForOptimization(h);
  for (let i = 0; i < 2000; i += 1) h();
  %OptimizeFunctionOnNextCall(h);
  h();
  now = true;
  console.log(h());`);

test('mẫu nhỏ nhất: nạp node-engine.mjs thì hết sập', async () => {
  assert.deepEqual(await smallest(`await import(${at('../tools/node-engine.mjs')});`), { ended: 0, said: 'null' });
});

// Khi bản Node đi kèm đã sửa lỗi thì ca này đỏ: lúc đó bỏ được cờ ở node-engine.mjs.
test('đối chứng: không nạp thì đúng cú sập ấy xảy ra', async () => {
  const r = await smallest('');
  assert.notEqual(r.ended, 0);
  assert.match(r.said, /unreachable code/);
});
