// SPDX-License-Identifier: MIT
// Luật so kho, luật so đèn và năm mức của màn Kết nối. Không mở máy chủ thật: phép thử trọn đường ở
// apps/connect/test/e2e-noi.mjs. Máy chủ HTTP nhỏ ở đây chỉ đóng vai một cổng đang trả lời.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { describe, test } from 'node:test';
import { compareStores, originOf, sameStore, sessionAt, storeOf } from '../cung-kho.mjs';
import { Kit } from '../bo-cong-cu.mjs';
import { Trial, differences, sameLights } from '../thu-ket-noi.mjs';
import { workspace } from '../layout.mjs';
import { Workshop } from '../workshop.mjs';

const side = (more = {}) => ({ id: 'a'.repeat(16), folder: '/k', origin: 'http://127.0.0.1:7413', serves: false, ...more });
const at = (run, place = 'a'.repeat(16)) => ({ run, place });

describe('cùng kho', () => {
  test('gốc địa chỉ: bỏ phần sau #, chỉ nhận loopback', () => {
    assert.equal(originOf('http://127.0.0.1:7413/#p-1'), 'http://127.0.0.1:7413');
    assert.equal(originOf('http://127.0.0.1:7413/dock.html#project=d-1'), 'http://127.0.0.1:7413');
    for (const bad of [null, '', 'http://127.0.0.1/', 'http://127.0.0.1:0/', 'http://127.0.0.1:70000/', 'https://127.0.0.1:7413/', 'http://127.0.0.1:7413@vi-du.test/', 'http://127.0.0.1.vi-du.test:7413/', 'http://localhost:7413/', 'http://192.168.1.2:7413/']) assert.equal(originOf(bad), null, bad);
  });
  const cases = {
    'đủ bằng chứng': [side({ serves: true }), side(), at('r1'), at('r1'), 'same', 'SAME'],
    'hai bên cùng nối tới bàn của người thứ ba': [side(), side(), at('r1'), at('r1'), 'same', 'SAME'],
    'chỉ một bên chạy': [side(), side({ origin: null }), at('r1'), at('r1'), 'unknown', 'CLOSED'],
    'mã kho khác': [side(), side({ id: 'b'.repeat(16) }), at('r1'), at('r1'), 'other', 'STORE_OTHER'],
    'cùng thư mục, cùng mã, khác cổng (MSIX, bản sao)': [side(), side({ origin: 'http://127.0.0.1:7414' }), at('r1'), at('r1'), 'other', 'STORE_TWIN'],
    'hai bên cùng nói mình phục vụ một cổng': [side({ serves: true }), side({ serves: true }), at('r1'), at('r1'), 'other', 'STORE_TWIN'],
    'cổng đã về tay kho khác': [side(), side(), at('r1', 'b'.repeat(16)), at('r1', 'b'.repeat(16)), 'other', 'PORT_REUSED'],
    'mở lại giữa chừng': [side(), side(), at('r1'), at('r2'), 'unknown', 'RESTARTED'],
    'bàn làm việc không nói mã phiên': [side(), side(), null, null, 'unknown', 'NO_SESSION'],
  };
  for (const [name, [a, b, before, after, verdict, code]] of Object.entries(cases)) test(name, () => assert.deepEqual((({ verdict: v, code: c }) => [v, c])(sameStore(a, b, before, after)), [verdict, code]));

  test('hỏi thật qua HTTP: mã phiên đổi giữa hai lần hỏi thì không kết luận', async () => {
    let run = 'r1';
    const web = createServer((q, s) => { s.end(JSON.stringify({ place: 'a'.repeat(16), run })); });
    await new Promise((ok) => { web.listen(0, '127.0.0.1', ok); });
    const url = `http://127.0.0.1:${web.address().port}/`;
    const can = async () => ({ workspace: { id: 'a'.repeat(16) }, dataFolder: '/k', workbench: { url, servedByThisProcess: false } });
    assert.equal((await compareStores(can, can)).verdict, 'same');
    assert.equal((await compareStores(can, async () => { run = 'r2'; return can(); })).code, 'RESTARTED');
    await new Promise((ok) => { web.close(ok); web.closeAllConnections(); });
    assert.equal(await sessionAt(originOf(url)), null);
    assert.equal((await compareStores(can, can)).verdict, 'unknown');
    assert.deepEqual(storeOf({}), { id: null, folder: null, origin: null, serves: false });
  });
});

describe('so đèn', () => {
  const want = [0, 0, 1, 1, 0];
  test('khớp', () => assert.equal(sameLights(want, [false, false, true, true, false]).ok, true));
  test('thiếu mẫu 0 cuối vẫn là sai', () => assert.match(sameLights(want, [false, false, true, true]).say, /5 mẫu, CAD3D hiện 4/));
  test('thừa mẫu', () => assert.equal(sameLights(want.slice(0, 4), [false, false, true, true, false]).ok, false));
  test('lệch một mẫu nói đúng chỗ', () => assert.match(sameLights(want, [false, true, true, true, false]).say, /^Mẫu 2:/));
  test('không có mẫu nào không phải là khớp', () => assert.equal(sameLights([], []).ok, false));
});

test('khác nhau giữa hai bản mô tả: kể cả chỗ chỉ một bên có', () => {
  assert.deepEqual(differences({ a: { b: 1, c: [1, 2] } }, { a: { b: 2, c: [1, 2, 3] } }), [{ path: 'a.b', from: 1, to: 2 }, { path: 'a.c.2', from: undefined, to: 3 }]);
  assert.deepEqual(differences({ a: 1 }, { a: 1 }), []);
});

/** Kho giả đủ để thử luật của phép thử kết nối. Đạt ở đây không nói gì về CAD3D hay firmware thật. */
function bench() {
  const root = mkdtempSync(join(tmpdir(), 'thu-ket-noi-'));
  const kho = { docks: {}, traces: [], leds: null };
  const server = createServer((q, s) => { s.end(JSON.stringify({ traces: kho.traces })); });
  const outputsOf = (samples) => { let on = 0; return samples.map((v) => (on = v < 40 ? 1 : v >= 60 ? 0 : on)); };
  const calls = {
    lab_list_presets: () => ({ presets: [{ id: 'p4060', onBelow: 40, offAtOrAbove: 60 }] }),
    lab_export_trace: ({ samples }) => ({ trace: { samples, outputs: outputsOf(samples), engineSha256: 'e', elfSha256: 'f' }, sha256: `s-${samples.join('-')}` }),
    lab_verify_trace: () => ({ ok: true, status: kho.verify ?? 'match', message: 'Khớp khi chạy lại, dù tệp ghi phiên bản engine hoặc bo khác' }),
    cad_create_lightdock: ({ name }) => { const id = `d-${Object.keys(kho.docks).length + 1}`; kho.docks[id] = { project: id, name, version: 1, contentHash: 'h1', draft: { spec: { shell: { width: 80, depth: 50 } } }, recentChanges: [{ by: 'studio', version: 1 }] }; return structuredClone(kho.docks[id]); },
    cad_open: ({ project }) => { if (!kho.docks[project]) throw Object.assign(new Error('không có'), { code: 'refused' }); return structuredClone(kho.docks[project]); },
    cad_light_frame: ({ project, trace, sample }) => { const t = kho.traces.find((x) => x.id === trace); return { contentHash: kho.docks[project].contentHash, sensor: { reading: t.samples[sample - 1] }, led: { on: Boolean((kho.leds ?? t.outputs)[sample - 1]) }, images: ['ảnh'] }; },
  };
  const studio = { call: async (_, tool, args) => calls[tool](args) };
  const workshop = Object.assign(new EventEmitter(), { place: { root }, trouble: '', run: 'r1', projects: [], studio, refresh: async () => { workshop.projects = Object.values(kho.docks).map((d) => ({ id: d.project, version: d.version })); } });
  const edit = (id, by, set) => { const d = kho.docks[id]; d.version += 1; d.contentHash = `h${d.version}-${JSON.stringify(set)}`; Object.assign(d.draft.spec.shell, set); d.recentChanges.push({ by, version: d.version, at: '2026-01-01T00:00:00Z' }); };
  return { root, kho, workshop, studio, edit, server, outputsOf, open: () => new Promise((ok) => { server.listen(0, '127.0.0.1', () => { workshop.url = `http://127.0.0.1:${server.address().port}/`; ok(); }); }), close: () => server.close() };
}
const bring = (b, t) => b.kho.traces.push({ id: 't-1', sha256: t.trace, samples: t.samples, outputs: t.outputs });

test('đọc lại sau khi vừa ghi: không dùng chung lần đọc đã bắt đầu từ trước', async () => {
  const begun = [];
  const studio = { call: () => new Promise((_, no) => { begun.push(no); }) };
  const w = new Workshop({ studio, place: workspace(mkdtempSync(join(tmpdir(), 'doc-lai-'))), verifier: '' });
  const early = w.refresh();
  assert.equal(await Promise.race([w.refresh(), 'đang chung']), 'đang chung');
  assert.equal(begun.length, 1, 'Hai lần đọc thường thì gộp');
  const fresh = w.refresh({ fresh: true });
  begun[0](new Error('đóng'));
  await early;
  await new Promise((ok) => { setImmediate(ok); });
  assert.equal(begun.length, 2, 'Lần đọc sau khi ghi phải bắt đầu sau khi ghi');
  begun[1](new Error('đóng'));
  await fresh;
});

describe('bản nháp thử', () => {
  const run = async (work) => { const b = bench(); await b.open(); try { await work(b, new Trial({ workshop: b.workshop, studio: b.studio, build: 'bản 1' })); } finally { b.close(); } };
  test('phải đồng ý trước; không đồng ý thì không tạo gì', () => run(async (b, trial) => {
    await assert.rejects(trial.act({ client: 'codex', action: 'start' }), /đồng ý/);
    assert.deepEqual(b.kho.docks, {});
  }));
  test('tín hiệu ghi engine khác engine vừa chạy thì dừng, chưa tạo gì, dù đèn khớp', () => run(async (b, trial) => {
    b.kho.verify = 'other-engine';
    await assert.rejects(trial.act({ client: 'codex', action: 'start', agree: true }), /engine/);
    assert.deepEqual(b.kho.docks, {});
  }));
  test('trọn một lần: chờ, thấy đổi, thấy tín hiệu, đối chiếu đủ mẫu', () => run(async (b, trial) => {
    await trial.act({ client: 'codex', action: 'start', agree: true });
    const t = trial.all.codex;
    assert.equal(t.samples.length, 7);
    assert.deepEqual(t.samples.slice(0, 5), [80, 51, 20, 51, 80]);
    assert.ok(trial.state.codex.prompt.includes(t.project) && trial.state.codex.prompt.includes(String(t.to)));
    await trial.look();
    assert.deepEqual([t.phase, t.changed, t.traced], ['waiting', null, null]);
    b.edit(t.project, 'mcp:codex-mcp-client', { width: t.to });
    await trial.look();
    assert.deepEqual([t.phase, Boolean(t.changed), t.traced], ['waiting', true, null], 'Chưa có tín hiệu thì chưa xong');
    bring(b, t);
    await trial.look();
    assert.equal(t.phase, 'done');
    assert.equal(trial.state.codex.standing, 'now');
    b.workshop.run = 'r2';
    assert.equal(trial.state.codex.standing, 'earlier');
    // Mở lại ứng dụng: sổ còn, nội dung được đọc lại.
    const again = new Trial({ workshop: b.workshop, studio: b.studio, build: 'bản 1' });
    assert.equal(again.state.codex.standing, 'unknown', 'Chưa đọc kho thì chưa được nói bản nháp còn đúng');
    b.workshop.run = null;
    await again.look();
    assert.equal(again.state.codex.standing, 'unknown', 'Kho chưa mở cũng vậy');
    b.workshop.run = 'r2';
    await again.look();
    assert.equal(again.state.codex.standing, 'earlier');
    assert.equal(new Trial({ workshop: b.workshop, studio: b.studio, build: 'bản 2' }).state.codex.standing, 'other-build');
    b.edit(t.project, 'mcp:codex-mcp-client', { width: 90.5 });
    await b.workshop.refresh();
    await again.look();
    assert.equal(again.state.codex.standing, 'changed');
    delete b.kho.docks[t.project];
    await b.workshop.refresh();
    await again.look();
    assert.equal(again.state.codex.standing, 'missing');
  }));
  const wrong = {
    'client khác sửa': [(b, t) => b.edit(t.project, 'mcp:claude-code', { width: t.to }), /không phải trợ lý đang thử/],
    'người dùng tự sửa trên trang': [(b, t) => b.edit(t.project, 'studio', { width: t.to }), /không phải trợ lý đang thử/],
    'sai giá trị': [(b, t) => b.edit(t.project, 'mcp:codex', { width: t.to + 0.5 }), /chưa đúng/],
    'đúng giá trị nhưng đổi thêm số khác': [(b, t) => b.edit(t.project, 'mcp:codex', { width: t.to, depth: 51 }), /chưa đúng/],
    'CAD3D hiện sai mẫu cuối': [(b, t) => { b.edit(t.project, 'mcp:codex', { width: t.to }); b.kho.leds = [...t.outputs.slice(0, -1), 1]; }, /^Mẫu 7:/],
  };
  for (const [name, [change, say]] of Object.entries(wrong)) {
    test(`không thành xanh: ${name}`, () => run(async (b, trial) => {
      await trial.act({ client: 'codex', action: 'start', agree: true });
      const t = trial.all.codex;
      bring(b, t);
      change(b, t);
      await trial.look();
      assert.equal(t.phase, 'waiting');
      assert.match(t.wrong, say);
    }));
  }
  test('trợ lý không thấy bản nháp: giữ nguyên bản nháp đó, nối đúng kho rồi thì đi tiếp', () => run(async (b, trial) => {
    await trial.act({ client: 'desktop', action: 'start', agree: true });
    await trial.act({ client: 'desktop', action: 'elsewhere' });
    const t = trial.all.desktop;
    assert.equal(t.phase, 'elsewhere');
    assert.equal(Object.keys(b.kho.docks).length, 1);
    b.edit(t.project, 'mcp:claude-ai', { width: t.to });
    bring(b, t);
    await trial.look();
    assert.equal(t.phase, 'done');
  }));
  test('thử lại dùng đúng bản nháp cũ; hai trợ lý hai bản nháp', () => run(async (b, trial) => {
    for (const client of ['codex', 'codex', 'claude']) await trial.act({ client, action: 'start', agree: true });
    assert.deepEqual(Object.keys(b.kho.docks), ['d-1', 'd-2']);
    await trial.act({ client: 'codex', action: 'stop' });
    assert.equal(trial.state.codex.phase, 'stopped');
    await assert.rejects(trial.act({ client: 'codex', action: 'stop' }), /Không có lần thử/);
    const again = new Trial({ workshop: b.workshop, studio: b.studio, build: 'bản 1' });
    assert.equal(again.state.claude.phase, 'stopped', 'Lần thử dở không tự chạy tiếp sau khi mở lại');
  }));
  test('sổ hỏng không làm hỏng ứng dụng, và không thành đã thử', () => run(async (b) => {
    writeFileSync(join(b.root, 'thu-ket-noi.json'), '{hỏng');
    const trial = new Trial({ workshop: b.workshop, studio: b.studio, build: 'x' });
    assert.deepEqual(trial.state, { claude: null, desktop: null, codex: null });
    assert.match(trial.note, /Không đọc được/);
  }));
});

describe('năm mức', () => {
  // ket-noi.js là mã của trang: chỉ cần document khi vẽ, không cần khi tính mức.
  const load = () => import('../web/ket-noi.js');
  const ok = { ok: true, at: '2026-01-01T00:00:00Z', steps: [] };
  const seen = (status) => ({ installed: true, at: '2026-01-01T00:00:00Z', servers: { cad: { status }, lab: { status } } });
  test('mức thấp không kéo mức cao', async () => {
    const { levels, LEVELS } = await load();
    const of = (clients, test, trials = {}) => levels('desktop', { clients: { desktop: clients }, test, trials }).map(([, tone]) => tone);
    assert.deepEqual(levels('desktop', { clients: {}, test: null, trials: {} }).map(([l]) => l), LEVELS);
    assert.deepEqual(of(undefined, null), ['', '', '', '', '']);
    assert.deepEqual(of(seen('same'), ok), ['good', 'good', 'good', '', '']);
    assert.deepEqual(of(seen('other'), ok), ['good', 'bad', 'good', '', '']);
    const waiting = { phase: 'waiting', changed: null };
    assert.deepEqual(of(seen('same'), ok, { desktop: waiting }).slice(3), ['', '']);
    assert.deepEqual(of(seen('same'), ok, { desktop: { phase: 'elsewhere' } }).slice(3), ['bad', '']);
    const done = (standing) => ({ phase: 'done', standing, samples: [1], done: { at: '2026-01-01T00:00:00Z', seconds: 3, by: 'claude-ai' } });
    assert.deepEqual(of(seen('none'), ok, { desktop: done('now') }), ['good', '', 'good', 'good', 'good'], 'Tiện ích .mcpb: không có trong tệp cấu hình mà vẫn thử xong');
    for (const old of ['other-build', 'changed', 'missing']) assert.deepEqual(of(seen('same'), ok, { desktop: done(old) }).slice(3), ['bad', 'bad'], old);
    assert.deepEqual(of(seen('same'), ok, { desktop: done('unknown') }).slice(3), ['', ''], 'Chưa đọc được kho: không xanh, cũng không kết tội');
  });
});

test('bộ công cụ: chỉ dùng khi đúng là của bản đang chạy', () => {
  const home = mkdtempSync(join(tmpdir(), 'bo-cong-cu-'));
  const app = join(home, 'versions', 'x');
  const kit = join(home, 'cong-cu', 'x');
  const node = join(kit, process.platform === 'win32' ? 'node.exe' : 'node');
  for (const d of [app, join(home, 'khac'), join(kit, 'bo-cai/apps/connect/installer')]) mkdirSync(d, { recursive: true });
  const has = (root) => Boolean(new Kit({ home, root, data: home }).program);
  assert.equal(has(app), false);
  writeFileSync(join(home, 'ca-nhan.json'), JSON.stringify({ current: { id: 'x', root: app } }));
  for (const f of [node, join(kit, 'bo-cai/apps/connect/installer/cai.mjs')]) writeFileSync(f, readFileSync(import.meta.filename));
  assert.deepEqual([has(app), has(join(home, 'khac')), has(null)], [true, false, false]);
});
