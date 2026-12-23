// SPDX-License-Identifier: MIT
// Luồng LightDock giữa hai máy chủ: firmware chạy ở Mạch Lab, CAD phát lại từng mẫu.
//
// Kỳ vọng viết tay ở đây. Kết quả của CAD chỉ được đọc từ led.on của cad_light_frame:
// phần nhập tệp dội lại "outputs" không chứng minh đèn nào đã sáng.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { decodePng, findLamp } from './png.mjs';

export const SAMPLES = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
export const CASES = [
  { onBelow: 50, offAtOrAbove: 50, outputs: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], changesAt: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { onBelow: 40, offAtOrAbove: 60, outputs: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0], changesAt: [6, 11] },
];
const DIFFERS_AT = [2, 4, 7, 9];
export const PICTURED = [1, 3, 6, 7, 11];
/** Đèn trong ảnh rộng 1000 điểm chiếm cỡ 670 điểm; ô màu trong chú thích cỡ 100. */
const LAMP_PIXELS = 300;
export const LAB_TOOLS = ['lab_list_presets', 'lab_run_light', 'lab_export_trace', 'lab_verify_trace'];
export const CAD_TOOLS = ['cad_capabilities', 'cad_create_lightdock', 'cad_open', 'cad_import_light_trace', 'cad_light_frame'];

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const same = (actual, expected, message) => assert.ok(isDeepStrictEqual(actual, expected), `${message}: nhận ${JSON.stringify(actual)}, cần ${JSON.stringify(expected)}`);
const changesOf = (outputs) => outputs.flatMap((v, i) => (v === (i ? outputs[i - 1] : 0) ? [] : [i + 1]));

/** Khung của đúng dự án, đúng tín hiệu, đúng mẫu, đúng hình; rồi mới tới đèn. */
function readFrame(frame, { project, trace, contentHash, version }, sample, reading) {
  const where = `Mẫu ${sample}`;
  same(frame.project, project, `${where}, dự án`);
  same(frame.trace?.trace, trace, `${where}, tín hiệu`);
  same(frame.contentHash, contentHash, `${where}, mã nội dung dự án`);
  same(frame.version, version, `${where}, phiên bản dự án`);
  same(frame.frame?.sample, sample, `${where}, số thứ tự trong khung`);
  same(frame.sensor?.reading, reading, `${where}, mức sáng`);
  same(frame.led?.element, 'status_led', `${where}, tên đèn`);
  assert.equal(typeof frame.led.on, 'boolean', `${where}: led.on không phải true hoặc false`);
  return Number(frame.led.on);
}

/** Đèn trong ảnh phải sáng hay tắt đúng như firmware, và ảnh phải thuộc đúng mẫu này. */
function readPicture(bytes, { trace, contentHash }, sample, want, name) {
  const picture = decodePng(bytes);
  for (const [tag, value] of [['trace', trace], ['sample', String(sample)], ['contentHash', contentHash]]) same(picture.tags[tag], value, `Ảnh ${name}, thẻ ${tag}`);
  const lamp = findLamp(picture);
  if (want) assert.ok(lamp.size >= LAMP_PIXELS, `Ảnh ${name}: đèn phải sáng, vùng màu đèn chỉ có ${lamp.size} điểm ảnh`);
  else same(lamp.total, 0, `Ảnh ${name}: đèn phải tắt, số điểm ảnh màu đèn`);
  return { sample, file: name, sha256: sha256(bytes), lampPixels: lamp.size, lampAt: want ? [lamp.x, lamp.y] : null };
}

/**
 * @param {{lab: import('./session.mjs').Session, cad: import('./session.mjs').Session, save: (name: string, data: string | Buffer) => void, step: (name: string, detail?: object) => void}} io
 * @param {{name: string, file: string, code?: string}[]} badFiles tệp trái hợp đồng, CAD phải từ chối hết
 */
export async function runLightFlow({ lab, cad, save, step }, badFiles = []) {
  const can = await cad.call('cad_capabilities');
  same([can.lightTrace?.schema, can.lightTrace?.version], ['hsa.light-trace', 1], 'Hợp đồng CAD khai');
  const { presets } = await lab.call('lab_list_presets');

  const made = await cad.call('cad_create_lightdock', { name: 'LightDock liên thông' });
  const dock = { project: made.project, version: made.version, contentHash: made.contentHash };
  assert.ok(dock.project && dock.contentHash && Number.isInteger(dock.version), 'CAD không trả project, version, contentHash');
  same(made.status, 'meetsRules', 'Trạng thái dự án mới');
  step('cad_create_lightdock', dock);

  const cases = [];
  for (const want of CASES) {
    const name = `${want.onBelow}-${want.offAtOrAbove}`;
    const preset = presets.find((p) => p.onBelow === want.onBelow && p.offAtOrAbove === want.offAtOrAbove);
    assert.ok(preset, `Mạch Lab không có cấu hình ${name}`);
    const job = { preset: preset.id, samples: SAMPLES };

    const run = await lab.call('lab_run_light', job);
    same([run.samples, run.outputs, run.changesAt], [SAMPLES, want.outputs, want.changesAt], `Firmware ${name}`);
    const file = await lab.call('lab_export_trace', job);
    same(sha256(file.text), file.sha256, `SHA-256 của tệp ${name}`);
    const trace = JSON.parse(file.text);
    same(file.trace, trace, `Nội dung tệp ${name}`);
    same([trace.source, trace.samples, trace.outputs], ['labwired-wasm', SAMPLES, want.outputs], `Tín hiệu ${name}`);
    same([trace.engineSha256, trace.boardSha256, trace.elfSha256], [run.engineSha256, run.boardSha256, preset.elfSha256], `Mã băm trong tín hiệu ${name}`);
    const verified = await lab.call('lab_verify_trace', { trace });
    same([verified.ok, verified.status], [true, 'match'], `Chạy lại firmware theo tín hiệu ${name}`);
    save(`light-${name}.json`, file.text);

    const kept = await cad.call('cad_import_light_trace', { json: file.text, sha256: file.sha256 });
    assert.ok(kept.trace, 'CAD không trả mã tín hiệu');
    same(kept.sha256, file.sha256, `SHA-256 mà CAD giữ, ${name}`);
    step(`tín hiệu ${name}`, { trace: kept.trace, sha256: file.sha256 });

    const at = { ...dock, trace: kept.trace };
    const frames = [];
    const pictures = [];
    for (let sample = 1; sample <= SAMPLES.length; sample += 1) {
      const ask = { project: dock.project, trace: kept.trace, sample };
      const led = readFrame(await cad.call('cad_light_frame', { ...ask, stateOnly: true }), at, sample, SAMPLES[sample - 1]);
      same(led, want.outputs[sample - 1], `LED mẫu ${sample}, cấu hình ${name}`);
      frames.push({ sample, reading: SAMPLES[sample - 1], led });
      if (PICTURED.includes(sample)) {
        const shown = await cad.call('cad_light_frame', { ...ask, stateOnly: false });
        same(readFrame(shown, at, sample, SAMPLES[sample - 1]), led, `LED mẫu ${sample} khi có ảnh, cấu hình ${name}`);
        assert.ok(shown.images.length, `Mẫu ${sample}: CAD không trả ảnh`);
        const png = `led-${name}-mau-${String(sample).padStart(2, '0')}.png`;
        save(png, shown.images[0]);
        pictures.push(readPicture(shown.images[0], at, sample, led, png));
      }
    }
    const seen = frames.map((f) => f.led);
    same(changesOf(seen), run.changesAt, `Các mẫu đèn đổi, cấu hình ${name}`);
    const spots = new Set(pictures.filter((p) => p.lampAt).map((p) => p.lampAt.join()));
    same(spots.size, 1, `Số vị trí đèn trong ảnh, cấu hình ${name}`);
    cases.push({ name, preset: preset.id, trace: kept.trace, sha256: file.sha256, elfSha256: trace.elfSha256, engineSha256: trace.engineSha256, boardSha256: trace.boardSha256, frames, changesAt: changesOf(seen), pictures });
    step(`11 khung ${name}`, { leds: seen.join(''), changesAt: changesOf(seen) });
  }

  const [one, two] = cases;
  const differsAt = one.frames.flatMap((f, i) => (f.led === two.frames[i].led ? [] : [f.sample]));
  same(differsAt, DIFFERS_AT, 'Các mẫu mà hai cấu hình khác nhau');
  const compared = await cad.call('cad_light_frame', { project: dock.project, trace: two.trace, compareWith: one.trace, sample: 7, stateOnly: true });
  same([compared.led?.on, compared.comparedWith?.frame?.on, compared.comparedWith?.differ], [true, false, DIFFERS_AT], 'CAD so hai tín hiệu ở mẫu 7');
  step('mẫu 7: cùng mức 51, một ngưỡng tắt, hai ngưỡng sáng', { differsAt });

  const negatives = await runNegatives({ lab, cad }, dock, cases[1], badFiles);
  step(`${negatives.length} ca phải bị từ chối`);

  const last = await cad.call('cad_open', { project: dock.project });
  same([last.version, last.contentHash], [dock.version, dock.contentHash], 'Phiên bản và mã nội dung dự án sau khi phát');
  step('dự án không đổi sau khi phát', { before: dock, after: { project: last.project, version: last.version, contentHash: last.contentHash } });
  return { project: { before: dock, after: { project: last.project, version: last.version, contentHash: last.contentHash } }, cases, differsAt, negatives };
}

async function runNegatives({ lab, cad }, dock, { trace: id, name, sha256: sha }, badFiles) {
  const found = [];
  const refused = async (what, tool, args, code) => {
    const got = await cad.refusal(tool, args);
    assert.ok(got, `${what}: CAD phải từ chối nhưng đã nhận`);
    if (code) same(got, code, `${what}, mã lỗi`);
    found.push({ what, by: tool, result: got });
  };
  const preset = CASES.find((c) => `${c.onBelow}-${c.offAtOrAbove}` === name);
  const { text, trace } = await lab.call('lab_export_trace', { preset: `bat${preset.onBelow}-tat${preset.offAtOrAbove}`, samples: SAMPLES });
  same(sha256(text), sha, 'Xuất lại cùng tệp');

  await refused('Đúng tệp, sai SHA-256', 'cad_import_light_trace', { json: text, sha256: '0'.repeat(64) }, 'traceAltered');
  // Đảo mẫu 7. Giữ SHA cũ thì CAD phát hiện tệp bị sửa.
  const forged = { ...trace, outputs: trace.outputs.with(6, 1 - trace.outputs[6]) };
  const forgedText = `${JSON.stringify(forged)}\n`;
  await refused('Đảo mẫu 7, giữ SHA-256 cũ', 'cad_import_light_trace', { json: forgedText, sha256: sha }, 'traceAltered');
  // Tính lại SHA thì tệp nguyên vẹn và CAD nhận; chỉ chạy lại firmware mới lộ ra.
  const kept = await cad.call('cad_import_light_trace', { json: forgedText, sha256: sha256(forgedText) });
  const verdict = await lab.call('lab_verify_trace', { trace: forged });
  same([verdict.ok, verdict.status, verdict.firstMismatch], [false, 'mismatch', 7], 'Chạy lại firmware theo tệp bị đảo mẫu 7');
  found.push({ what: 'Đảo mẫu 7, tính lại SHA-256', by: 'lab_verify_trace', result: 'mismatch ở mẫu 7', note: `CAD nhận tệp (${kept.trace}) vì tệp nguyên vẹn theo SHA-256 mới. CAD không xác minh firmware.` });

  const frame = { project: dock.project, trace: id, sample: 7, stateOnly: true };
  await refused('Dự án không có', 'cad_light_frame', { ...frame, project: 'd-000000000000' }, 'notFound');
  await refused('Tín hiệu không có', 'cad_light_frame', { ...frame, trace: 't-0000000000000000' }, 'traceNotFound');
  for (const sample of [0, SAMPLES.length + 1]) await refused(`Mẫu ${sample}`, 'cad_light_frame', { ...frame, sample }, 'noSample');
  for (const sample of [1.5, -1]) await refused(`Mẫu ${sample}`, 'cad_light_frame', { ...frame, sample });
  const plate = (await cad.call('cad_list_projects')).projects?.find((p) => p.kind === 'plate');
  if (plate) await refused('Dự án tấm gá, không có đèn', 'cad_light_frame', { ...frame, project: plate.project }, 'docksOnly');
  for (const { name: what, file, code } of badFiles) await refused(`Tệp trái hợp đồng: ${what}`, 'cad_import_light_trace', { json: file, sha256: sha256(file) }, code);
  return found;
}
