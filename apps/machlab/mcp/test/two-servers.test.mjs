// SPDX-License-Identifier: MIT
// Thử kịch bản liên thông bằng máy chủ CAD GIẢ. Test này xanh không có nghĩa là
// đã nối được với CAD3D thật.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { SERVER } from './raw-client.mjs';

const dir = mkdtempSync(join(tmpdir(), 'hai-mcp-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const fake = (mode) => ({ command: process.execPath, args: [join(import.meta.dirname, 'fixture-cad.mjs'), mode] });
const steps = [{ tool: 'fixture_import', arguments: { trace: '$trace' } }];

function go(name, cad, extra = {}) {
  const config = join(dir, `${name}.json`);
  writeFileSync(config, JSON.stringify({ mcpServers: { lab: { command: process.execPath, args: [SERVER] }, ...(cad && { cad }) }, ...extra }));
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, '../integration/two-servers.mjs'), '--config', config], { encoding: 'utf8' });
  assert.ok(stdout, stderr);
  return { code: status, ...JSON.parse(stdout) };
}

const cases = [
  ['chưa cấu hình CAD', null, {}, 'skipped', /chưa có mcpServers\.cad/],
  ['CAD không mở được', { command: join(dir, 'khong-co') }, {}, 'skipped', /Không mở được máy chủ CAD/],
  ['CAD chưa có cad_capabilities', fake('none'), {}, 'skipped', /chưa có cad_capabilities/],
  ['CAD chưa khai hợp đồng', fake('no-contract'), {}, 'skipped', /chưa khai hsa\.light-trace/],
  ['chưa điền bước nhập', fake('good'), {}, 'skipped', /Điền cad\.steps.*fixture_import/],
  ['máy chủ giả phát lại đúng', fake('good'), { cad: { steps } }, 'passed', null],
  ['máy chủ giả phát lại sai', fake('wrong'), { cad: { steps } }, 'failed', /CAD phát lại khác firmware/],
];
for (const [name, cad, extra, status, reason] of cases) {
  test(name, () => {
    const report = go(String(cases.findIndex((c) => c[0] === name)), cad, extra);
    assert.equal(report.status, status, report.reason);
    assert.equal(report.code, status === 'failed' ? 1 : 0);
    if (reason) assert.match(report.reason, reason);
    assert.deepEqual(report.steps.slice(0, 2).map((s) => s.step), ['lab_run_light', 'lab_export_trace']);
    assert.match(report.rerun, /two-servers\.mjs --config/);
    if (status === 'passed') {
      assert.equal(report.servers.cad.name, 'fixture-khong-phai-cad3d');
      assert.deepEqual(report.steps.at(-1).changesAt, [6, 11]);
    }
  });
}
