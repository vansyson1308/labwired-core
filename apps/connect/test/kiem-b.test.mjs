// SPDX-License-Identifier: MIT
// Bộ kiểm gói bàn giao của B phải bắt được gói sai. Cần GOI trỏ tới một gói cài đã giải nén.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'));
const good = { contractVersion: 1, repo: release.cad.repo, sourceSha: release.cad.sha, os: 'win32', arch: 'x64', buildCommand: 'cargo build', artifactPaths: ['x'], artifactHashes: {}, launch: ['cad3d-mcp.exe'], dataDirPolicy: '', requiredTools: ['cad_capabilities', 'cad_light_frame'], capabilitiesSample: { workspace: {} }, workspaceChecks: [], reviewGates: [], compatibility: {}, testResults: [], blockers: [] };
const two = { ...good, contractVersion: 2, previousSourceSha: '80f0cbc41947a3d4a204a39887176e4aa74f66c0', handoff: {}, pages: {}, session: { pattern: '^[0-9a-f]{16}$' }, cases: [], profiles: {}, mappingFromV1: [] };
function run(contract, spoil) {
  const root = mkdtempSync(join(tmpdir(), 'b-'));
  mkdirSync(join(root, 'redacted-evidence'));
  const files = { 'cad-contract.json': JSON.stringify(contract), 'cad-contract.schema.json': JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', required: ['repo'], properties: { contractVersion: { enum: [1, 2] } } }), 'redacted-evidence/a.txt': 'a' };
  for (const [n, t] of Object.entries(files)) writeFileSync(join(root, n), t);
  writeFileSync(join(root, 'SHA256SUMS'), Object.entries(files).map(([n, t]) => `${createHash('sha256').update(t).digest('hex')}  ${n}\n`).join(''));
  spoil?.(root);
  const r = spawnSync(process.execPath, [new URL('../kiem-b.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), root, '--goi', process.env.GOI], { encoding: 'utf8' });
  return { code: r.status, said: r.stdout + r.stderr };
}

test('gói đúng thì khớp phần kiểm được, gói sai thì bị bắt', { skip: !process.env.GOI && 'cần GOI' }, () => {
  const ok = run(good);
  assert.equal(ok.code, 3, ok.said); // byte khác khi dựng ở hai máy: chưa rõ, không phải khớp
  assert.doesNotMatch(ok.said, /^SAI/m);
  const bad = {
    'tệp bị sửa': run(good, (r) => writeFileSync(join(r, 'redacted-evidence/a.txt'), 'b')),
    'tệp lạ': run(good, (r) => writeFileSync(join(r, 'them.txt'), 'b')),
    'thiếu trường': run({ ...good, reviewGates: undefined }),
    'công cụ không có thật': run({ ...good, requiredTools: ['cad_khong_co'] }),
    'khả năng không có thật': run({ ...good, capabilitiesSample: { baySuot: true } }),
    'sai SHA': run({ ...good, sourceSha: 'main' }),
    'sai phiên bản': run({ ...good, contractVersion: 3 }),
    'bản 2 thiếu trường của bản 2': run({ ...good, contractVersion: 2 }),
    'bản 2 sai mẫu mã phiên': run({ ...two, session: { pattern: '^z$' } }),
  };
  for (const [name, r] of Object.entries(bad)) assert.equal(r.code, 1, `${name}: ${r.said}`);
  const second = run(two);
  assert.equal(second.code, 3, second.said);
  assert.match(second.said, /KHỚP +workbench\.run bằng run của \/api\/meta/);
  assert.equal(run({ ...good, sourceSha: 'a'.repeat(40) }).code, 3);
  assert.match(run({ ...good, blockers: ['thiếu chứng thư'] }).said, /còn 1 điều chặn/);
});
