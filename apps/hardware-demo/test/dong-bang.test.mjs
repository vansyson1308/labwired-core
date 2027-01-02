// SPDX-License-Identifier: MIT
// Bản kê đóng băng trên hai repo nhỏ và một GitHub giả, chỉ để thử công cụ. Không phải bằng chứng của ứng viên nào.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { rezip } from '../e2e/mo-hinh.mjs';
import { KEEP, LAYERS, NEED, blockers, check, notAllowed, swapEach, unzipped, write } from '../dong-bang/dong-bang.mjs';

const root = mkdtempSync(join(tmpdir(), 'dong-bang-Ân 8-'));
after(() => rmSync(root, { recursive: true, force: true }));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const put = (dir, files) => { for (const [n, v] of Object.entries(files)) { mkdirSync(dirname(join(dir, n)), { recursive: true }); writeFileSync(join(dir, n), v); } };
const git = (dir, ...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=thu', '-c', 'user.email=thu@example.invalid', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' }).trim();
function repo(name, files) {
  const dir = join(root, name);
  put(dir, files);
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'thử');
  return { dir, sha: git(dir, 'rev-parse', 'HEAD') };
}
const cad = repo('cad', { 'docs/round11-contract.json': '{"contractVersion":1}\n', 'docs/timed-policy.v2.json': '{"id":"p"}\n', 'docs/khac.json': '{}', 'Cargo.lock': 'a', 'apps/Cargo.lock': 'b', 'rust-toolchain.toml': 'channel = "1.90.0"\n', 'apps/cad3d-mcp/scenario/requirements.txt': 'x==1\n' });
const guides = Object.fromEntries(['README.md', 'PERSONAL-SETUP.md', 'apps/hardware-demo/README.md', 'apps/hardware-demo/ve-duong/CHAM-LAI.md', 'docs/truc-mo-phong.md', 'docs/tu-duong-ve.md', 'docs/freeze-checklist.md', 'docs/round11-results.md', 'CHANGELOG.md'].map((n) => [n, `# ${n}\n`]));
const lab = repo('lab', {
  ...guides, 'apps/hardware-demo/package/cad-sha.txt': `${cad.sha}\n`, 'Cargo.lock': 'c', 'rust-toolchain.toml': '[toolchain]\nchannel = "1.95.0"\n', 'apps/machlab/package-lock.json': '{}', 'apps/machlab/mcp/package-lock.json': '{}',
  'apps/hardware-demo/cham-hinh/requirements.txt': 'cadquery-ocp==8.0.1.2.0 \\\n  --hash=x\ncadquery-ocp-proxy==8.0.1.2.0\nvtk==9.6.2\n', 'apps/hardware-demo/package/build.mjs': `const NODE = { version: '22.24.0', zip: 'n', sha256: '${'4'.repeat(64)}' };\n`,
});

// Artifact giả: mỗi cái một ZIP thật, mã băm do "GitHub" ghi là mã của chính ZIP đó.
const zips = join(root, 'zip');
mkdirSync(zips);
const digests = {};
for (const name of Object.keys(KEEP)) {
  const small = name === 'bang-chung-bai-ve' ? 'cham-bai-ve.json' : name === 'bao-cao-doi-chieu' ? 'release-manifest.json' : 'ket-qua.json';
  writeFileSync(join(zips, `${name}.zip`), rezip([[small, Buffer.from(`{"cua":"${name}"}\n`)], ['lon.bin', Buffer.from('không giữ lại')]]));
  digests[name] = sha(readFileSync(join(zips, `${name}.zip`)));
}
const world = () => {
  const runs = Object.entries(NEED).map(([workflow, jobs], k) => ({
    run: { name: workflow, id: 100 + k, html_url: `https://github.com/a/b/actions/runs/${100 + k}`, event: 'push', head_branch: 'x', head_sha: lab.sha, run_attempt: 1, status: 'completed', conclusion: 'success' },
    jobs: jobs.map(([name], i) => ({ name, id: 1000 * (k + 1) + i, run_attempt: 1, conclusion: 'success', labels: [name.includes('Windows') ? 'windows-2025' : 'ubuntu-24.04'], steps: [{ name: 'x', conclusion: 'success' }, { name: 'Bộ test của cad3d, bằng đúng bộ', conclusion: 'skipped' }] })),
    artifacts: Object.keys(KEEP).filter((n) => /^(ca-nhan|nang-cap)/.test(n) === (workflow === 'hardware-studio-personal')).map((name, i) => ({ name, id: 5000 * (k + 1) + i, size_in_bytes: 1, digest: `sha256:${digests[name]}`, expires_at: '2027-01-25T00:00:00Z' })),
  }));
  const api = (path) => {
    const [, id, what] = /runs\/(\d+)(?:\/(jobs|artifacts))?/.exec(path);
    const r = structuredClone(runs[id - 100]);
    if (!what) return r.run;
    const page = Number(/[?&]page=(\d+)/.exec(path)[1]);
    return { [what]: r[what].slice((page - 1) * 100, page * 100) };
  };
  return { runs, api };
};
const blind = { schema: 'hardware-studio.ai-mu/v1', pair: { lab: lab.sha, cad3d: cad.sha }, calls: 9, bytes: 9, errors: 0, selfRepairs: 0, stoppedAtDraft: true, saidWhatIsMissing: true, oracle: { independent: true, verdict: 'PASS' } };
let n = 0;
const make = (over = {}, w = world()) => { const out = join(root, `goi-${n++}`); return { out, w, m: write({ lab: lab.dir, labSha: lab.sha, cad: cad.dir, api: w.api, repo: 'a/b', runs: [100, 101], zip: zips, blind, out, made: '2027-01-01T00:00:00.000Z', ...over }) }; };
const full = (w) => ({ lab: lab.dir, cad: cad.dir, api: w.api, repo: 'a/b', zip: zips });

test('đủ mọi thứ thì READY_FOR_OWNER, và kiểm lại từ nguồn không thấy gì sai', () => {
  const { out, w, m } = make();
  assert.deepEqual([m.state, m.blockers, m.cad3d.sha, Object.keys(m.contracts)], ['READY_FOR_OWNER', [], cad.sha, ['docs/round11-contract.json', 'docs/timed-policy.v2.json']]);
  assert.deepEqual([m.owner.machineReport, m.owner.decision, m.physicallyMeasured, m.versions['cadquery-ocp'], m.versions.rustLab], ['CHUA_CO', 'CHUA_CO', false, '8.0.1.2.0', '1.95.0']);
  assert.deepEqual(m.layers.map((l) => l.status), Object.keys(LAYERS).map(() => 'PASS'));
  assert.ok(!readFileSync(join(out, 'SHA256SUMS'), 'utf8').includes('  SHA256SUMS'), 'SHA256SUMS không tự kể mình');
  assert.equal(readFileSync(join(out, 'bang-chung/kiem-thu-cold/ket-qua.json'), 'utf8'), '{"cua":"kiem-thu-cold"}\n');
  const r = check(out, full(w));
  assert.deepEqual([r.wrong, r.unchecked], [[], []]);
});
test('không cho nguồn thì nói chưa đối, không nói đúng', () => {
  const r = check(make().out);
  assert.deepEqual([r.wrong, r.unchecked.length], [[], 3]);
});
test('sửa một giá trị rồi tính lại SHA256SUMS vẫn bị bắt, đúng tên trường', () => {
  const { out, w } = make();
  const tried = swapEach(out, full(w));
  assert.deepEqual(tried.filter((t) => !t.said || !t.sumsAgree), []);
  assert.equal(tried.length, 16);
});
test('byte bị đổi, tệp lạ, tệp mất: SHA256SUMS bắt', () => {
  const { out, w } = make();
  writeFileSync(join(out, 'cad3d/docs/round11-contract.json'), '{"contractVersion":2}\n');
  writeFileSync(join(out, 'la.txt'), 'x');
  rmSync(join(out, 'bang-chung/kiem-thu-cold/ket-qua.json'));
  const { wrong } = check(out, full(w));
  for (const name of ['cad3d/docs/round11-contract.json: mã', 'la.txt: không có trong', 'bang-chung/kiem-thu-cold/ket-qua.json: có trong SHA256SUMS']) assert.ok(wrong.some((x) => x.startsWith(name)), `${name}: ${wrong}`);
});
test('CI trượt, thiếu job, sai commit, bỏ bước lạ, thiếu artifact: BLOCKED và nói vì sao', () => {
  const cases = [
    [(r) => { r[0].jobs[4].conclusion = 'failure'; }, /là failure/], [(r) => { r[0].jobs[4].conclusion = 'skipped'; }, /là skipped/], [(r) => { r[1].jobs.pop(); }, /vòng 10\.1.*có 0 lần/], [(r) => { r[0].run.head_sha = cad.sha; }, /không phải/],
    [(r) => { r[1].run.conclusion = 'cancelled'; }, /cancelled/], [(r) => { r[1].run.status = 'in_progress'; }, /in_progress/], [(r) => { r[0].jobs[2].steps.push({ name: 'Quét Defender', conclusion: 'skipped' }); }, /Quét Defender/],
  ];
  for (const [change, says] of cases) { const w = world(); change(w.runs); const { m } = make({}, w); assert.equal(m.state, 'BLOCKED'); assert.ok(m.blockers.some((b) => says.test(b)), `${says}: ${m.blockers}`); }
  const { m } = make();
  m.ci[0].artifacts = m.ci[0].artifacts.filter((a) => a.name !== 'bang-chung-bai-ve');
  assert.deepEqual(blockers(m), ['artifact bang-chung-bai-ve: không có']);
});
test('ZIP không phải ZIP mà GitHub ghi thì không viết gói', () => {
  const w = world();
  w.runs[0].artifacts[0].digest = `sha256:${'0'.repeat(64)}`;
  assert.throws(() => make({}, w), /GitHub ghi 0000/);
});
test('chưa có lượt AI mù, hoặc lượt đó của cặp khác, thì BLOCKED', () => {
  assert.match(make({ blind: undefined }).m.blockers[0], /chưa có lượt AI/);
  for (const [k, v] of Object.entries({ pair: { lab: cad.sha, cad3d: cad.sha }, stoppedAtDraft: false, saidWhatIsMissing: false, oracle: { independent: true, verdict: 'FAIL' }, calls: null })) assert.equal(make({ blind: { ...blind, [k]: v } }).m.state, 'BLOCKED', k);
});
test('gói không nhận chương trình, gói nén hay chuỗi giống bí mật', () => {
  for (const b of ['MZ\x90', 'PK\x03\x04', `{"a":"ghp_${'a'.repeat(36)}"}`, `https://x/y?sig=abc`]) assert.ok(notAllowed('t', Buffer.from(b, 'latin1')), b);
  assert.equal(notAllowed('t', Buffer.from('{"a":1}')), null);
});
test('đọc ZIP: đúng byte, chỉ tệp được giữ; sai CRC, cụt hay trỏ ra ngoài là lỗi', () => {
  const zip = rezip([['thư mục/kq.json', Buffer.from('{"a":1}')], ['app.exe', Buffer.from('MZ')]]);
  const keep = (n) => n.endsWith('.json');
  assert.deepEqual([...unzipped(zip, keep)].map(([n, b]) => [n, String(b)]), [['thư mục/kq.json', '{"a":1}']]);
  const bent = Buffer.from(zip);
  bent[bent.indexOf(Buffer.from('PK\x01\x02', 'latin1')) + 16] ^= 1;
  assert.throws(() => [...unzipped(bent, keep)], /CRC/);
  assert.throws(() => [...unzipped(zip.subarray(0, 40), keep)], /mục lục/);
  for (const name of ['../kq.json', '/kq.json', 'C:/kq.json', 'a\\..\\kq.json']) assert.throws(() => [...unzipped(rezip([[name, Buffer.from('{}')]]), keep)], /trỏ ra ngoài/, name);
});
