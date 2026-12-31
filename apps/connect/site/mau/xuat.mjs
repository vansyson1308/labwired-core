// SPDX-License-Identifier: MIT
// Ghi dữ liệu cho trang trình diễn từ một gói đã dựng: cài vào hồ sơ tạm, chạy firmware trong engine đi kèm, để kernel CAD
// dựng và đo, rồi chép lại nguyên văn. Trang chỉ phát lại tệp này. Không có số nào được gõ tay ở đây.
//
//   node xuat.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_TẠM TỆP_RA.json
//   node xuat.mjs GÓI_ĐÃ_GIẢI_NÉN TIỆN_ÍCH_ĐÃ_GIẢI_NÉN THƯ_MỤC_TẠM --so TỆP_ĐÃ_CÓ.json   gói này có cho đúng dữ liệu đó không
//
// Vỏ 70 mm và việc dời gá chỉ là đề xuất: không đề xuất nào được áp dụng, nên bản nháp trong kho tạm vẫn là bản 80 mm.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Session } from '../../../machlab/mcp/integration/session.mjs';
import { profile, windows } from '../../../hardware-demo/e2e/profile.mjs';

const [gift, extension, out, to, old] = process.argv.slice(2).map((x) => (x === '--so' ? x : resolve(x)));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const SAMPLES = [80, 51, 20, 51, 80];
mkdirSync(out, { recursive: true });
const p = profile({ out, bin: join(out, 'khong-co-lenh'), client: 'codex' });
Object.assign(process.env, { HOME: p.env.HOME, USERPROFILE: p.env.USERPROFILE, LOCALAPPDATA: p.env.LOCALAPPDATA, APPDATA: p.env.APPDATA });
delete process.env.XDG_DATA_HOME;
const setup = spawnSync(join(gift, 'ung-dung/app/node', windows ? 'node.exe' : 'node'), [join(gift, 'bo-cai/apps/connect/installer/cai.mjs'), 'install'], { env: p.env, encoding: 'utf8' });
assert.equal(setup.status, 0, setup.stdout);
const entry = JSON.parse(readFileSync(join(extension, 'manifest.json'))).server.mcp_config.args[0].replace('${__dirname}', extension);
const s = new Session('xuat', { command: process.execPath, args: [entry], cwd: out }, { log: join(out, 'mcp.txt'), timeoutMs: 60000, name: 'demo-recorder' });
await s.open();
try {
  const { presets } = await s.call('lab_list_presets');
  const preset = presets.find((x) => x.onBelow === 40 && x.offAtOrAbove === 60);
  const signal = await s.call('lab_export_trace', { preset: preset.id, samples: SAMPLES });
  assert.equal((await s.call('lab_verify_trace', { trace: signal.trace })).status, 'match');
  // Tệp ELF và engine trên đĩa của bản vừa cài, không phải lời trace tự nói về mình.
  const kit = join(p.state().current.root, 'app/lab/apps/machlab');
  const elf = readdirSync(join(kit, 'firmware/prebuilt')).filter((f) => f.endsWith('.elf')).map((f) => ({ name: f, bytes: readFileSync(join(kit, 'firmware/prebuilt', f)) })).find((f) => sha256(f.bytes) === signal.trace.elfSha256);
  assert.ok(elf, 'Không tệp ELF nào trong bản đã cài có mã mà trace ghi');
  const engine = readFileSync(join(kit, 'engine/labwired_wasm_bg.wasm'));
  assert.equal(sha256(engine), signal.trace.engineSha256);

  const dock = await s.call('cad_create_lightdock', { name: 'Đèn trình diễn' });
  const { trace } = await s.call('cad_import_light_trace', { json: signal.text, sha256: signal.sha256 });
  const frames = [];
  let root;
  for (let sample = 1; sample <= SAMPLES.length; sample += 1) {
    const f = await s.call('cad_light_frame', { project: dock.project, trace, sample, stateOnly: true });
    root = new URL(f.page).origin;
    frames.push({ sample, level: f.sensor.reading, lamp: Number(f.led.on), cad: dock.contentHash });
  }
  assert.deepEqual(frames.map((f) => [f.level, f.lamp]), signal.trace.samples.map((v, i) => [v, signal.trace.outputs[i]]));

  const meshes = {};
  const keep = (glb) => { const code = sha256(Buffer.from(glb, 'base64')); meshes[code] = glb; return code; };
  const look = async (id, set) => {
    const q = set && await s.call('cad_propose', { project: dock.project, version: dock.version, set });
    const r = await fetch(`${root}/api/docks/${dock.project}/look`, { method: 'POST', headers: { 'content-type': 'application/json', origin: root }, body: JSON.stringify(q ? { proposal: q.proposal } : {}) });
    const v = await r.json();
    assert.equal(r.status, 200, JSON.stringify(v).slice(0, 300));
    if (q) assert.deepEqual([v.contentHash, v.status], [q.contentHash, q.status]);
    const e = v.evaluation;
    return {
      id, set: set ?? {}, applied: false, contentHash: v.contentHash, status: v.status, blocking: e.blocking,
      figures: { width: v.spec.shell.width, depth: v.spec.shell.depth, height: v.spec.shell.height + v.spec.lid.thickness, mountX: v.spec.mount.x },
      parts: e.elements.map((x) => ({ id: x.id, min: x.measures.bboxMin, max: x.measures.bboxMax, made: x.role === 'made', mesh: keep(v.meshes[x.id].glb) })),
      shared: v.shared.map((x) => ({ a: x.a, b: x.b, mesh: keep(x.glb) })),
      findings: e.findings.filter((f) => f.severity === 'rule').map(({ code, elements, limit, value, unit, span }) => ({ code, elements, limit, value, unit, span })),
      gaps: e.pairs.filter((x) => x.limitMm !== undefined || x.sharedMm3 !== undefined).map(({ a, b, contact, gapMm, limitMm, sharedMm3, ok }) => ({ a, b, contact, gapMm, limitMm, sharedMm3, ok })),
      colours: v.colours,
    };
  };
  const states = [await look('goc', null), await look('hep', { 'shell.width': 70 }), await look('sua', { 'shell.width': 70, 'mount.x': 9 })];
  const { colours } = states[0];
  for (const x of states) { assert.deepEqual(x.colours, colours); delete x.colours; }
  // Xem thử không được đổi bản nháp.
  const after = await s.call('cad_open', { project: dock.project });
  assert.deepEqual([after.version, after.contentHash], [dock.version, dock.contentHash]);
  const about = JSON.parse(readFileSync(join(gift, 'phat-hanh.json'), 'utf8'));
  const demo = {
    schema: 'hardware-studio.demo-recording-data', version: 1,
    recorded: { at: new Date().toISOString(), platform: `${process.platform}-${process.arch}`, package: about.id, how: 'apps/connect/site/mau/xuat.mjs' },
    sources: { lab: about.lab.sha, cad: about.cad.sha },
    signal: { preset: preset.id, text: signal.text, sha256: signal.sha256 }, elf: { name: elf.name, bytes: elf.bytes.length, sha256: signal.trace.elfSha256 }, engine: { bytes: engine.length, sha256: signal.trace.engineSha256 },
    frames, colours, states, meshes,
    physicallyMeasured: false,
  };
  if (to === '--so') {
    const was = JSON.parse(readFileSync(old, 'utf8'));
    const bare = ({ recorded, sources, meshes: m, ...x }) => ({ ...x, meshes: windows ? Object.keys(m).length : m });
    // Số dấu phẩy động do cùng kernel tính: Linux so từng byte; hệ khác so với sai số một phần tỷ và không so mã lưới.
    const near = (a, b, at = '') => {
      if (typeof a === 'number' && typeof b === 'number') return assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)), `${at}: ${a} khác ${b}`);
      if (a && typeof a === 'object') { assert.deepEqual(Object.keys(a), Object.keys(b ?? {}), at); for (const k of Object.keys(a)) if (!(windows && k === 'mesh')) near(a[k], b[k], `${at}/${k}`); return undefined; }
      return assert.equal(a, b, at);
    };
    if (windows) near(JSON.parse(JSON.stringify(bare(demo))), bare(was)); else assert.deepEqual(JSON.parse(JSON.stringify(bare(demo))), bare(was));
    console.log(`ĐẠT  Gói ${about.id} cho đúng dữ liệu trình diễn đã ghi (${was.recorded.package})`);
  } else {
    writeFileSync(to, `${JSON.stringify(demo)}\n`);
    console.log(`Đã ghi ${to}: ${readFileSync(to).length} byte, ${Object.keys(meshes).length} lưới, đèn ${frames.map((f) => `${f.level}:${f.lamp}`).join(' ')}, ${states.map((x) => `${x.id} ${x.status} ${x.blocking}`).join(', ')}`);
  }
} finally { await s.close?.(); }
process.exit(process.exitCode ?? 0);
