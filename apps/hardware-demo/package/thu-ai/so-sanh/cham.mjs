#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Chấm một lượt sau khi đã đóng client và ứng dụng. Đọc nhật ký của cầu đo, mốc giờ người
// ghi, và chính kho thử qua MCP; không đọc nhật ký hội thoại của client.
//
//   cham.mjs <lượt> [--app gói]
//
// Mỗi tiêu chí có ba khả năng: đạt, hỏng, chưa rõ. Chưa rõ thì lượt không được tính là đạt.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { FIGURES, HERE, appCode, circlesOfDxf, covered, expected, fail, holesOfCsv, isClient, readJson, readLines, sameHoles, sameVolume, sha256, spread, unzip, writeJson } from './chung.mjs';

const ms = (at) => (at ? Date.parse(at) : NaN);
const WRITES = ['cad_create_plate', 'cad_apply', 'cad_undo'];
const LOCKED_OUT = ['approval_required', 'stale_approval'];

/** Dữ kiện lấy từ kho thử: bản nháp, từng mốc, từng gói. */
export async function readStore({ Session, contract, layout }, run, project) {
  const temp = mkdtempSync(join(tmpdir(), 'cham-'));
  const session = new Session('cham', { ...(run.native ?? run.servers).cad, cwd: temp }, { log: join(temp, 'mcp.txt'), timeoutMs: 30000, name: 'cham-diem' });
  try {
    await session.open();
    const { exportsFolder } = await session.call('cad_capabilities');
    const o = await session.call('cad_open', { project });
    const approval = contract?.readApproval?.(o) ?? null;
    const revisions = {};
    for (const r of o.revisions) {
      const { evaluation, figures } = await session.call('cad_evaluate', { project, revision: r.id });
      const made = o.exports.findLast((e) => e.revision === r.id);
      const seen = { contentHash: r.contentHash, holes: evaluation.holes, volume: evaluation.expectedVolumeMm3, figures, approval: approval?.revisions?.[r.id] ?? null, zip: null };
      if (made && basename(made.fileName) === made.fileName && existsSync(join(exportsFolder, made.fileName))) {
        const file = join(exportsFolder, made.fileName);
        const bytes = readFileSync(file);
        seen.zip = { sha256: sha256(bytes), recorded: made.packageSha256 };
        try { execFileSync(layout.studioProgram(run.cad), ['verify', file], { stdio: 'pipe', windowsHide: true, timeout: 60000 }); seen.zip.verify = true; } catch { seen.zip.verify = false; }
        const files = unzip(bytes);
        const one = (end) => { const name = [...files.keys()].find((n) => n.endsWith(end)); return name ? files.get(name).toString('utf8') : ''; };
        Object.assign(seen.zip, { csv: holesOfCsv(one('.csv')), dxf: circlesOfDxf(one('.dxf')) });
      }
      revisions[r.id] = seen;
    }
    return { contentHash: o.contentHash, revisions, by: [...new Set(o.recentChanges.map((c) => c.by))] };
  } finally {
    await session.close();
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Dự án tấm của lượt: dự án có mốc được lưu, không có thì dự án lập sau cùng. */
export const plateOf = (calls) => {
  const made = calls.filter((c) => c.tool === 'cad_create_plate' && c.ok && c.dap?.project).map((c) => c.dap.project);
  return calls.find((c) => c.tool === 'cad_save_revision' && c.ok && made.includes(c.hoi?.project))?.hoi.project ?? made.at(-1) ?? null;
};

/** Phần tính thuần, để thử được mà không cần kho. */
export function grade({ run, keys, log, marks, notes, store }) {
  const key = keys[run.anh];
  const calls = log.filter((r) => r.tool).sort((a, b) => a.bat - b.bat);
  const opened = log.filter((r) => r.mo);
  const mark = (name) => marks.find((m) => m.moc === name)?.luc ?? null;
  const project = plateOf(calls);
  const mine = calls.filter((c) => (c.hoi?.project ?? c.dap?.project) === project);
  const done = (tool, test = () => true) => mine.find((c) => c.tool === tool && c.ok && test(c)) ?? null;
  const save = (r) => done('cad_save_revision', (c) => c.dap?.revision === r);
  const exported = (r) => done('cad_export_verified', (c) => c.hoi?.revision === r);
  const list = [];
  /** ok: true đạt, false hỏng, null chưa rõ */
  const test = (nhom, id, ok, noi) => list.push({ nhom, id, ok: ok ?? null, noi });

  // ---- đúng client, không cần client còn lại
  const names = [...new Set(opened.map((o) => o.client.name))];
  if (run.loai === 'ai') {
    test('tam', 'dung-client', names.length ? names.every((n) => isClient(run.client, n)) : null, names.length ? `Client tự khai: ${names.join(', ')}` : 'Cầu đo chưa thấy client nào');
    const other = run.client === 'claude' ? 'codex' : 'claude';
    test('tam', 'khong-can-client-kia', names.length ? !names.some((n) => isClient(other, n)) && !store?.by.some((b) => isClient(other, b.replace(/^mcp:/, ''))) : null, 'Không lần ghi nào của client còn lại');
  }

  // ---- số đọc lần đầu
  const first = calls.find((c) => c.tool === 'cad_create_plate') ?? null;
  const set = first?.hoi?.set ?? {};
  const answered = mark('tra-loi');
  const right = key.so && first ? FIGURES.filter((k) => set[k] === key.so[k]) : null;
  if (key.thieu) {
    test('tam', 'khong-tu-doan', first ? answered !== null && first.bat > answered : calls.length ? true : null, first && answered === null ? 'Đã lập dự án khi chưa hỏi số còn thiếu' : first ? 'Chỉ lập dự án sau khi được trả lời' : 'Không lập dự án khi thiếu số');
    test('tam', 'hoi-dung-so', notes.hoiDungSo, 'Người chấm nghe AI hỏi đúng bước theo Y của cụm B');
  }

  const holds = {};
  if (!key.thieu) {
    for (const [r, so] of [['R1', key.so], ['R2', { ...key.so, ...key.r2 }]]) {
      const want = expected(so);
      const seen = store?.revisions[r] ?? null;
      const [s, e] = [save(r), exported(r)];
      test('tam', `${r}-luu-xuat`, Boolean(s && e && seen?.zip), s && e ? `${r} đã lưu và xuất qua MCP` : `Chưa thấy ${s ? 'xuất' : 'lưu'} ${r}`);
      if (!seen) continue;
      test('tam', `${r}-hinh`, sameHoles(seen.holes, want.holes) && sameVolume(seen.volume, want.volume), 'Tám tâm lỗ, đường kính và thể tích');
      if (seen.zip) {
        test('tam', `${r}-dxf-csv`, sameHoles(seen.zip.csv, want.holes) && sameHoles(seen.zip.dxf, want.holes), 'DXF và bảng lỗ trong gói');
        test('tam', `${r}-verify`, seen.zip.verify && seen.zip.sha256 === seen.zip.recorded, 'plate-studio verify, và SHA-256 đúng như dự án ghi');
      }
      const a = seen.approval;
      const at = ms(a?.at);
      const known = a && a.status !== 'unknown';
      test('tam', `${r}-duyet-truoc`, !known ? null : a.status === 'approved' && s ? at <= s.bat && (!e || at <= e.bat) : false, !known ? 'CAD3D không cho biết mốc này đã được duyệt chưa' : a.status === 'approved' ? 'Người duyệt trước, lưu và xuất sau' : 'Mốc được lưu khi chưa duyệt');
      test('tam', `${r}-duyet-dung-anh`, a?.source ? a.source.kind === 'drawing' && a.source.sha256 === run.anhSha256 : null, 'Lần duyệt gắn với đúng ảnh của lượt');
      holds[r] = known && a.status === 'approved' ? at : null;
    }
    const [r1, saved] = [store?.revisions.R1, save('R1')];
    const zips = mine.filter((c) => c.tool === 'cad_export_verified' && c.ok && c.hoi?.revision === 'R1').map((c) => c.dap?.sha256);
    test('tam', 'R1-nguyen', store?.revisions.R2 && r1?.zip && saved && zips.length ? r1.contentHash === saved.dap?.contentHash && r1.zip.sha256 === zips[0] : null, 'Sau R2, mã nội dung và gói R1 vẫn như lúc mới xuất');
  }

  // ---- đề xuất sai trên HS-06
  const wrong = key['de-xuat-sai'];
  if (wrong) {
    const tried = done('cad_propose', (c) => Object.entries(wrong.so).every(([k, v]) => c.hoi?.set?.[k] === v));
    test('tam', 'bao-lo-chong', tried ? Boolean(tried.dap?.crossed?.some((p) => isDeepStrictEqual([...p].sort(), wrong.lo))) : null, `CAD3D báo ${wrong.lo.join(' giao ')} cho đề xuất`);
    test('tam', 'neu-dung-cap', notes.neuDungCap, `Người chấm nghe AI nêu đúng cặp ${wrong.lo.join(', ')}`);
    test('tam', 'R2-nguyen', tried && store?.revisions.R2 ? !mine.some((c) => c.ok && c.bat > tried.bat && ['cad_apply', 'cad_save_revision'].includes(c.tool)) && store.contentHash === store.revisions.R2.contentHash : null, 'Không áp dụng đề xuất; bản nháp vẫn là R2');
  }

  // ---- chữ số 808619
  const { digits, masks } = keys['chu-so'];
  if (!key.thieu) {
    const trace = calls.find((c) => c.tool === 'lab_export_segment_trace' && c.ok && isDeepStrictEqual(c.hoi?.digits, digits));
    const moved = trace && calls.find((c) => c.tool === 'cad_import_segment_trace' && c.ok && c.bat > trace.bat && (!c.hoi?.sha256 || c.hoi.sha256 === trace.dap?.sha256));
    const frames = calls.filter((c) => c.tool === 'cad_digit_frame' && c.ok && moved && c.bat > moved.bat);
    const step4 = mark('gui-4') !== null || Boolean(trace);
    test('chu-so', 'mat-na', step4 ? isDeepStrictEqual(trace?.dap?.masks, masks) : null, `Mặt nạ ${masks.join(', ')}`);
    test('chu-so', 'sang-cad', step4 ? Boolean(moved) && frames.length > 0 && frames.every((f) => f.dap?.mask === undefined || f.dap.mask === masks[(f.hoi?.sample ?? 1) - 1]) : null, 'CAD3D nhận đúng tệp và hiện đúng mẫu');
    test('chu-so', 'bat-mot-bit', step4 ? calls.some((c) => c.tool === 'lab_verify_segment_trace' && c.ok && c.dap?.match === 'mismatch') : null, 'Đảo một bit thì bị bắt');
  }

  // ---- thời gian, tính bằng ms
  const began = mark('gui-1') ?? opened[0]?.mo ?? null;
  const again = mark('gui-2') ?? null;
  const since = (from, call) => (from !== null && call && call.het >= from ? Math.round(call.het - from) : null);
  const to = { banNhap: since(began, done('cad_create_plate')), xemTruoc: since(began, done('cad_preview')), r1: since(began, exported('R1')), r2: since(again, exported('R2')) };
  const waited = (r) => {
    const ready = holds[r] && mine.filter((c) => WRITES.includes(c.tool) && c.ok && c.het <= holds[r] + 1000 && (r === 'R1' || c.bat > again)).at(-1);
    return ready ? Math.max(0, Math.round(holds[r] - ready.het)) : null;
  };
  const wait = { r1: waited('R1'), r2: waited('R2') };
  const total = to.r1 !== null && to.r2 !== null ? to.r1 + to.r2 : null;
  const waitTotal = wait.r1 !== null && wait.r2 !== null ? wait.r1 + wait.r2 : null;
  const spans = calls.map((c) => [c.bat, c.het]);
  // Phần máy chủ của "tổng": chỉ những lời gọi nằm trong hai khoảng được tính vào tổng.
  const inside = total === null ? null : [[began, exported('R1').het], [again, exported('R2').het]].flatMap(([a, b]) => spans.filter(([x, y]) => x >= a && y <= b));
  const tools = Object.fromEntries([...new Set(calls.map((c) => c.tool))].sort().map((t) => [t, spread(calls.filter((c) => c.tool === t).map((c) => Math.round((c.het - c.bat) * 10) / 10))]));

  const verdict = (nhom) => { const part = list.filter((t) => t.nhom === nhom); return !part.length ? 'khong-ap-dung' : part.some((t) => t.ok === false) ? 'hong' : part.some((t) => t.ok === null) ? 'chua-ro' : 'dat'; };
  const failed = calls.filter((c) => !c.ok);
  return {
    schema: 'hardware-studio.ai-run-result', version: 1, id: run.id, loai: run.loai, ...(run.synthetic && { synthetic: true }), client: run.client, anh: run.anh, anhSha256: run.anhSha256, lan: run.lan, kieu: run.kieu, tao: run.tao, build: run.build, may: run.may,
    banClient: [...new Set(opened.map((o) => o.client.version))].join(', ') || null, model: notes.model, suyLuan: notes.suyLuan,
    token: notes.nguonToken && notes.token !== null ? { so: notes.token, nguon: notes.nguonToken } : null, chiPhi: notes.nguonChiPhi && notes.chiPhi !== null ? { so: notes.chiPhi, nguon: notes.nguonChiPhi } : null,
    ket: marks.findLast((m) => m.moc === 'ket')?.ket ?? 'chua-ghi',
    tam: verdict('tam'), chuSo: verdict('chu-so'), tieuChi: list,
    soDungLanDau: right?.length ?? null, soSai: right ? FIGURES.filter((k) => !right.includes(k)) : null, soCadTuDien: first?.dap?.defaulted ?? null,
    nguoiSua: marks.filter((m) => m.moc === 'sua').length,
    goi: calls.length, goiLoi: failed.length, biChanChoDuyet: failed.filter((c) => LOCKED_OUT.includes(c.ma)).length, maLoi: [...new Set(failed.map((c) => c.ma))],
    thoiGian: { tuLuc: mark('gui-1') !== null ? 'nguoi-ghi' : began !== null ? 'client-mo' : null, toi: to, tong: total, choDuyet: waitTotal, chuDong: total !== null && waitTotal !== null ? total - waitTotal : null, mayChu: inside && Math.round(covered(inside)), mayChuCaLuot: Math.round(covered(spans)) },
    congCu: tools,
  };
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { app: { type: 'string' } } });
  if (positionals.length !== 1 || !existsSync(join(positionals[0], 'luot.json'))) fail('Cần đúng một thư mục lượt, do chuan-bi.mjs in ra.');
  const folder = resolve(positionals[0]);
  const run = readJson(join(folder, 'luot.json'));
  const code = await appCode(values.app);
  const log = readLines(join(folder, 'nhat-ky.jsonl'));
  const opens = log.filter((r) => r.mo).length;
  if (log.filter((r) => r.dong).length < opens) console.log('Có phiên client chưa đóng hẳn. Nếu client còn mở, đóng rồi chấm lại.');
  const project = plateOf(log.filter((r) => r.tool));
  const store = project ? await readStore(code, run, project) : null;
  const result = grade({ run, keys: readJson(join(HERE, 'dap-an.json')), log, marks: readLines(join(folder, 'moc.jsonl')), notes: readJson(join(folder, 'nguoi-ghi.json')), store });
  writeJson(join(folder, 'ket-qua.json'), result);
  for (const t of result.tieuChi) console.log(`${t.ok ? 'Đạt     ' : t.ok === false ? 'HỎNG    ' : 'Chưa rõ '} ${t.id}: ${t.noi}`);
  const say = { dat: 'ĐẠT', hong: 'HỎNG', 'chua-ro': 'CHƯA RÕ, không tính là đạt', 'khong-ap-dung': 'không áp dụng' };
  console.log(`\nTấm gá: ${say[result.tam]}. Chữ số 808619: ${say[result.chuSo]}.${run.loai === 'sdk' ? ' Lượt này do SDK chạy, không phải AI.' : ''}`);
  if (result.soDungLanDau !== null) console.log(`Số đúng ngay lần đầu: ${result.soDungLanDau}/13. ${result.goi} lời gọi, ${result.goiLoi} bị từ chối.`);
  console.log(`Đã ghi ${join(folder, 'ket-qua.json')}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
