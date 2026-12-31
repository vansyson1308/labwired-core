// SPDX-License-Identifier: MIT
// Điều phối hai máy chủ MCP qua STDIO: Mạch Lab chạy firmware, CAD3D dựng hình theo
// đúng tín hiệu đó. Ở đây không có bảng chữ số, không có luật bật tắt đèn: trạng thái
// nào hiện ra cũng đọc từ hai máy chủ, và hai bên lệch nhau thì dừng.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Session, Refused } from '../machlab/mcp/integration/session.mjs';
import { checkPackage, packageRoot } from './layout.mjs';
import { Problem } from './problem.mjs';
import { reportPage } from './report.mjs';

export const MAX_SAMPLES = 24;
export const LIGHT_SAMPLES = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
const LIGHT_PRESETS = [{ onBelow: 50, offAtOrAbove: 50 }, { onBelow: 40, offAtOrAbove: 60 }];
const MAX_FILE = 64 * 1024;
const PAGE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/(digit|dock)\.html#project=[\w-]+&trace=[\w-]+&sample=\d+$/;
const TOOLS = {
  lab: ['lab_list_presets', 'lab_export_trace', 'lab_verify_trace', 'lab_export_segment_trace', 'lab_verify_segment_trace', 'lab_run_axis', 'lab_read_axis_run'],
  cad: ['cad_capabilities', 'cad_open', 'cad_create_digit', 'cad_import_segment_trace', 'cad_digit_frame', 'cad_create_lightdock', 'cad_import_light_trace', 'cad_light_frame'],
};
/** Công cụ mà kho thiết kế và client ngoài cần, cho cả hai máy chủ. */
export const DESIGN_TOOLS = ['cad_capabilities', 'cad_list_projects', 'cad_open', 'cad_create_plate', 'cad_propose', 'cad_preview', 'cad_evaluate', 'cad_compare', 'cad_apply', 'cad_save_revision', 'cad_export_verified'];
TOOLS.store = DESIGN_TOOLS;
/** `cad` là kho riêng của hai bài mẫu, nằm trong phiên; `store` là kho thiết kế của người dùng. */
const NAMES = { lab: 'Mạch Lab', cad: 'CAD3D của bài mẫu', store: 'Kho thiết kế' };
const ROLES = ['lab', 'cad', 'store'];
/** Hai cổng của bảy chân: a đến f ở PORTD, g ở PORTB. */
const PORT_D = 0b0111111;
const PORT_B = 0b1000000;

export { Problem };
class Stopped extends Error {}
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const need = (ok, code, message) => { if (!ok) throw new Problem(code, message); };

/**
 * So mặt nạ đọc được với mặt nạ của tín hiệu ở một mẫu. Bảy chân nằm trên hai cổng, nên
 * lỗi đáng ngờ nhất là mẫu bị xé: một cổng của mẫu này, cổng kia của mẫu trước.
 */
export function compareMask(got, want, before) {
  if (got === want) return 'same';
  const torn = [(want & PORT_D) | (before & PORT_B), (before & PORT_D) | (want & PORT_B)];
  return torn.includes(got) ? 'torn' : 'different';
}

/** Dãy người dùng nhập, đã kiểm. Chữ số đi dưới dạng chuỗi nên số 0 đứng đầu còn nguyên. */
export function readInput({ kind, digits, samples, text, sha256: sha }) {
  if (kind === 'digit') {
    need(typeof digits === 'string' && /^[0-9]{1,24}$/.test(digits), 'input', `Nhập từ 1 đến ${MAX_SAMPLES} chữ số, chỉ gồm 0 đến 9.`);
    return { kind, digits: [...digits].map(Number) };
  }
  if (kind === 'light') {
    need(Array.isArray(samples) && samples.length >= 1 && samples.length <= MAX_SAMPLES && samples.every((v) => Number.isInteger(v) && v >= 0 && v <= 100), 'input', `Nhập từ 1 đến ${MAX_SAMPLES} mức sáng, mỗi mức là số nguyên từ 0 đến 100.`);
    return { kind, samples };
  }
  if (kind === 'file') {
    need(typeof text === 'string' && Buffer.byteLength(text) <= MAX_FILE, 'input', 'Tệp tín hiệu lớn hơn 64 KiB.');
    need(sha === undefined || (typeof sha === 'string' && /^[0-9a-f]{64}$/.test(sha)), 'input', 'Mã SHA-256 cần đúng 64 ký tự 0-9, a-f.');
    return { kind, text, sha256: sha ?? sha256(text) };
  }
  throw new Problem('input', 'Không hiểu yêu cầu này.');
}

/** Câu lỗi của máy chủ: CAD3D trả JSON, Mạch Lab trả "mã: câu". */
export function saidBy(error) {
  if (!(error instanceof Refused)) return error.message;
  const text = error.body ?? error.message.slice(error.message.indexOf(': ') + 2);
  try { return JSON.parse(text).error.message ?? text; } catch { return text; }
}

export const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] : null;
};

export class Studio extends EventEmitter {
  #sessions = {};
  #projects = {};
  #run = null; // lần chạy hiện tại; mọi lần chạy khác đã bỏ
  #closing = false;
  #count = 0;

  /**
   * @param {{home: string, servers: Record<'lab'|'cad'|'store', {command: string, args: string[]}>, check?: () => Promise<{total: number, missing: string[], changed: string[]}>}} options
   */
  constructor({ home, servers, check = packageRoot ? () => checkPackage() : null, timeoutMs = 60000 }) {
    super();
    Object.assign(this, { home, servers, check, timeoutMs });
    this.roles = ROLES.filter((name) => name !== 'store' || servers.store);
    this.parts = Object.fromEntries(['files', ...this.roles].map((name) => [name, { status: 'waiting' }]));
    this.runs = new Map();
    for (const dir of ['logs', 'runs']) mkdirSync(join(home, dir), { recursive: true });
  }

  get state() { return { parts: this.parts, run: this.#run }; }
  pidOf(name) { return this.#sessions[name]?.transport.pid ?? null; }

  /** Gọi một công cụ ngoài các lần chạy bài mẫu. */
  async call(name, tool, args = {}) {
    const session = this.#sessions[name];
    need(session && this.parts[name].status === 'ready', 'not-ready', `${NAMES[name]} chưa sẵn sàng.`);
    try { return await session.call(tool, args); } catch (error) {
      if (!(error instanceof Refused)) {
        const say = `${NAMES[name]} không trả lời: ${error.message}.`.replace(/\.\.$/, '.');
        throw session.writes.has(tool) ? new Problem('unsure', say) : new Problem('lost', say);
      }
      throw Object.assign(new Problem('refused', saidBy(error)), { why: /"code":"(\w+)"/.exec(error.body)?.[1] });
    }
  }

  #part(name, status, say) {
    this.parts[name] = { status, ...(say && { say }) };
    this.emit('change');
  }

  async open() {
    if (this.check) {
      this.#part('files', 'starting', 'Đang kiểm các tệp trong gói');
      const { total, missing, changed } = await this.check();
      if (missing.length || changed.length) {
        const list = [...missing.map((f) => `thiếu ${f}`), ...changed.map((f) => `đã bị đổi: ${f}`)];
        this.#part('files', 'error', `Gói không còn nguyên (${list.slice(0, 3).join('; ')}${list.length > 3 ? `; và ${list.length - 3} tệp khác` : ''}). Giải nén lại từ tệp ZIP gốc.`);
        for (const name of this.roles) this.#part(name, 'blocked', 'Chưa mở, vì gói không còn nguyên');
        return;
      }
      this.#part('files', 'ready', `${total} tệp đúng mã SHA-256`);
    } else this.#part('files', 'source', 'Chạy từ mã nguồn, không có danh sách mã SHA-256');
    await Promise.all(this.roles.map((name) => this.start(name)));
  }

  async start(name) {
    if (this.#closing || this.parts.files.status === 'error' || ['starting', 'ready'].includes(this.parts[name].status)) return;
    const { command, args = [] } = this.servers[name];
    if (!command || !existsSync(command)) { this.#part(name, 'missing', `Thiếu chương trình ${NAMES[name]}`); return; }
    this.#part(name, 'starting', `Đang mở ${NAMES[name]}`);
    const began = performance.now();
    this.#count += 1;
    const log = `${name}-${this.#count}.txt`;
    const session = new Session(name, { command, args, cwd: this.home }, { log: join(this.home, 'logs', log), timeoutMs: this.timeoutMs, name: 'hardware-studio' });
    let words = '';
    session.transport.stderr.on('data', (chunk) => { words = (words + chunk).slice(-600); });
    this.#sessions[name] = session;
    try {
      await session.open();
      const missing = TOOLS[name].filter((t) => !session.tools.includes(t));
      need(!missing.length, 'tools', `${NAMES[name]} thiếu công cụ ${missing.join(', ')}`);
      if (name !== 'lab') {
        const can = await session.call('cad_capabilities');
        need(can.segmentTrace?.version === 1 && can.lightTrace?.version === 1, 'contract', 'CAD3D không hỗ trợ hợp đồng tín hiệu phiên bản 1');
      }
      if (this.#closing) { await session.close(); return; }
      session.client.onclose = () => this.#lost(name, session);
      this.#part(name, 'ready', `Sẵn sàng sau ${((performance.now() - began) / 1000).toFixed(1)} giây`);
      Object.assign(this.parts[name], { ms: Math.round(performance.now() - began), pid: session.transport.pid });
    } catch (error) {
      await session.close();
      if (this.#closing) return;
      const last = words.trim().split('\n').at(-1);
      this.#part(name, 'error', `Không mở được ${NAMES[name]}: ${last || error.message}`);
    }
  }

  #lost(name, session) {
    if (this.#closing || this.#sessions[name] !== session) return;
    delete this.#sessions[name];
    if (name === 'cad') this.#projects = {};
    this.#part(name, 'lost', `Tiến trình ${NAMES[name]} đã dừng ngoài ý muốn`);
    if (name !== 'store' && this.#run?.status === 'running') this.#end(this.#run, 'failed', `Mất tiến trình ${NAMES[name]} giữa chừng. Bấm Mở lại rồi chạy lại.`);
  }

  // ---------------------------------------------------------------- chạy

  /** Bắt đầu một lần chạy; lần đang chạy bị bỏ, câu trả lời tới muộn của nó cũng vậy. */
  run(request) {
    const input = readInput(request);
    for (const name of ['lab', 'cad']) need(this.parts[name].status === 'ready', 'not-ready', `${NAMES[name]} chưa sẵn sàng.`);
    this.stop();
    const before = [...this.runs.values()].findLast((r) => r.status === 'done' && r.kind === input.kind && isDeepStrictEqual([r.digits, r.samples, r.fileSha256], [input.digits, input.samples, input.sha256]));
    const id = `${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}-${input.kind}`;
    const { text, sha256: fileSha256, ...shown } = input;
    const run = { id, ...shown, ...(fileSha256 && { fileSha256 }), status: 'running', say: '', startedAt: new Date().toISOString(), series: [], project: null, ms: {}, again: null };
    run.folder = join(this.home, 'runs', id);
    mkdirSync(run.folder);
    Object.defineProperty(run, 'folder', { enumerable: false });
    this.#run = run;
    this.runs.set(id, run);
    this.emit('change');
    const job = input.kind === 'light' ? this.#light(run) : this.#digit(run, input);
    job.then(() => {
      if (before) run.again = { run: before.id, sameTrace: isDeepStrictEqual(run.series.map((s) => s.sha256), before.series.map((s) => s.sha256)), sameProject: isDeepStrictEqual(run.project.after, before.project.after) };
      this.#end(run, 'done', '');
    }).catch((error) => {
      if (error instanceof Stopped || run.status !== 'running') return;
      this.#end(run, 'failed', saidBy(error));
    });
    return run;
  }

  stop() {
    if (this.#run?.status === 'running') this.#end(this.#run, 'stopped', 'Đã dừng theo yêu cầu.');
  }

  #end(run, status, say) {
    Object.assign(run, { status, say, endedAt: new Date().toISOString() });
    const frames = run.series.flatMap((s) => s.frames.map((f) => f.ms));
    run.ms.frameP50 = percentile(frames, 50);
    run.ms.frameP95 = percentile(frames, 95);
    writeFileSync(join(run.folder, 'report.json'), `${JSON.stringify({ schema: 'hardware-studio.run', version: 1, scope: 'Mô phỏng firmware và hình CAD danh nghĩa. Không phải bo thật.', ...run }, null, 2)}\n`);
    writeFileSync(join(run.folder, 'bao-cao.html'), reportPage(run));
    this.emit('change');
  }

  /** Gọi một công cụ cho một lần chạy. Lần chạy đã bị bỏ thì câu trả lời không được dùng. */
  async #ask(run, step, tool, args) {
    const session = this.#sessions[tool.startsWith('lab_') ? 'lab' : 'cad'];
    if (run.status !== 'running' || !session) throw new Stopped();
    const began = performance.now();
    let answer;
    try { answer = await session.call(tool, args); } catch (error) { if (run.status !== 'running') throw new Stopped(); throw error; }
    if (run.status !== 'running') throw new Stopped();
    if (step) run.ms[step] = (run.ms[step] ?? 0) + Math.round(performance.now() - began);
    return answer;
  }

  #say(run, say) { run.say = say; this.emit('change'); }

  /** Một dự án CAD cho mỗi loại, dùng lại giữa các lần chạy; phát lại không được làm nó đổi. */
  async #project(run, kind) {
    const known = this.#projects[kind];
    const made = known
      ? await this.#ask(run, 'project', 'cad_open', { project: known })
      : await this.#ask(run, 'project', kind === 'digit' ? 'cad_create_digit' : 'cad_create_lightdock', { name: kind === 'digit' ? 'Chữ số lật' : 'Đèn thông minh' });
    this.#projects[kind] = made.project;
    run.project = { id: made.project, before: { version: made.version, contentHash: made.contentHash }, after: null };
  }

  async #settled(run) {
    const { id, before } = run.project;
    const now = await this.#ask(run, null, 'cad_open', { project: id });
    run.project.after = { version: now.version, contentHash: now.contentHash };
    need(isDeepStrictEqual(run.project.after, before), 'project', 'Dự án CAD đã đổi trong lúc phát, nên kết quả này không dùng được.');
  }

  #keep(run, name, data) { writeFileSync(join(run.folder, name), data); return name; }

  /** Khung phải thuộc đúng dự án, tín hiệu và mẫu đã hỏi; rồi lưu ảnh và địa chỉ trang. */
  #frame(run, series, sample, f, ms) {
    const { id, before } = run.project;
    need(isDeepStrictEqual([f.project, f.version, f.contentHash, f.trace?.trace, f.frame?.sample], [id, before.version, before.contentHash, series.trace, sample]), 'frame', `CAD3D trả khung không khớp mẫu ${sample} đã hỏi.`);
    need(PAGE.test(f.page ?? '') && Number(PAGE.exec(f.page)[1]) < 65536, 'page', 'CAD3D trả địa chỉ trang không nằm trên máy này.');
    need(f.images.length > 0, 'picture', `CAD3D không trả ảnh cho mẫu ${sample}.`);
    return { sample, image: this.#keep(run, `${series.name}-mau-${String(sample).padStart(2, '0')}.png`, f.images[0]), imageSha256: sha256(f.images[0]), page: f.page, ms };
  }

  async #digit(run, input) {
    const own = input.kind === 'digit';
    let file = input;
    if (own) {
      this.#say(run, 'Firmware đang chạy từng chữ số');
      file = await this.#ask(run, 'firmware', 'lab_export_segment_trace', { digits: input.digits });
      need(sha256(file.text) === file.sha256 && isDeepStrictEqual(file.trace.digits, input.digits), 'trace', 'Mạch Lab trả tín hiệu của dãy khác.');
    }
    await this.#project(run, 'digit');
    this.#say(run, 'CAD3D đang nhận tín hiệu');
    const kept = await this.#ask(run, 'import', 'cad_import_segment_trace', { json: file.text, sha256: file.sha256 });
    const trace = JSON.parse(file.text); // CAD3D đã kiểm hợp đồng
    const series = { name: 'chu-so', trace: kept.trace, sha256: file.sha256, file: this.#keep(run, 'tin-hieu-chu-so.json', file.text), source: trace.source, digits: trace.digits, masks: trace.masks, engineSha256: trace.engineSha256, elfSha256: trace.elfSha256, unlikeDigits: kept.unlikeDigits, verify: null, frames: [] };
    run.series.push(series);
    this.#say(run, 'Firmware đang chạy lại để kiểm tín hiệu');
    const check = await this.#ask(run, 'verify', 'lab_verify_segment_trace', { trace });
    series.verify = { ok: check.ok, status: check.status, message: check.message, ...(check.firstMismatch && { firstMismatch: check.firstMismatch }) };
    // Tín hiệu vừa tạo thì phải khớp. Tệp đưa từ ngoài thì hiện đúng như tệp, kèm kết quả kiểm.
    need(check.status === 'match' || !own, 'verify', check.message);
    for (let sample = 1; sample <= trace.masks.length; sample += 1) {
      this.#say(run, `CAD3D đang dựng mẫu ${sample}/${trace.masks.length}`);
      const began = performance.now();
      const f = await this.#ask(run, 'frames', 'cad_digit_frame', { project: run.project.id, trace: series.trace, sample });
      const frame = this.#frame(run, series, sample, f, Math.round(performance.now() - began));
      const [want, before] = [trace.masks[sample - 1], sample > 1 ? trace.masks[sample - 2] : 0];
      const seen = Array.isArray(f.segments) && f.segments.length === 7 ? f.segments.reduce((m, on, i) => m | (Number(on === true) << i), 0) : -1;
      const verdict = seen === f.mask ? compareMask(f.mask, want, before) : 'different';
      need(verdict !== 'torn', 'torn', `Mẫu ${sample} bị xé: đoạn g và các đoạn a đến f thuộc hai mẫu khác nhau.`);
      need(verdict === 'same', 'mask', `Mẫu ${sample}: CAD3D hiện mặt nạ ${f.mask}, tín hiệu ghi ${want}.`);
      series.frames.push({ ...frame, digit: trace.digits[sample - 1], mask: f.mask, changed: sample > 1 ? want ^ before : null });
      this.emit('change');
    }
    await this.#settled(run);
  }

  async #light(run) {
    const { samples } = run;
    const { presets } = await this.#ask(run, null, 'lab_list_presets', {});
    await this.#project(run, 'light');
    for (const want of LIGHT_PRESETS) {
      const preset = presets.find((p) => p.onBelow === want.onBelow && p.offAtOrAbove === want.offAtOrAbove);
      need(preset, 'preset', `Mạch Lab không có cấu hình ${want.onBelow}/${want.offAtOrAbove}.`);
      const name = `den-${want.onBelow}-${want.offAtOrAbove}`;
      this.#say(run, `Firmware ${want.onBelow}/${want.offAtOrAbove} đang chạy`);
      const file = await this.#ask(run, 'firmware', 'lab_export_trace', { preset: preset.id, samples });
      need(sha256(file.text) === file.sha256 && isDeepStrictEqual(file.trace.samples, samples), 'trace', 'Mạch Lab trả tín hiệu của dãy khác.');
      const check = await this.#ask(run, 'verify', 'lab_verify_trace', { trace: file.trace });
      need(check.status === 'match', 'verify', check.message); // other-engine cũng ok: true, nhưng không phải máy vừa chạy
      const kept = await this.#ask(run, 'import', 'cad_import_light_trace', { json: file.text, sha256: file.sha256 });
      run.series.push({ name, ...want, trace: kept.trace, sha256: file.sha256, file: this.#keep(run, `tin-hieu-${name}.json`, file.text), source: file.trace.source, outputs: file.trace.outputs, engineSha256: file.trace.engineSha256, elfSha256: file.trace.elfSha256, verify: { ok: true, status: check.status, message: check.message }, frames: [] });
    }
    for (let sample = 1; sample <= samples.length; sample += 1) {
      this.#say(run, `CAD3D đang dựng mẫu ${sample}/${samples.length}`);
      for (const series of run.series) {
        const began = performance.now();
        const f = await this.#ask(run, 'frames', 'cad_light_frame', { project: run.project.id, trace: series.trace, sample });
        const frame = this.#frame(run, series, sample, f, Math.round(performance.now() - began));
        need(typeof f.led?.on === 'boolean' && f.sensor?.reading === samples[sample - 1] && Number(f.led.on) === series.outputs[sample - 1], 'led', `Mẫu ${sample}: đèn của CAD3D khác tín hiệu.`);
        series.frames.push({ ...frame, input: f.sensor.reading, on: f.led.on });
        this.emit('change');
      }
    }
    await this.#settled(run);
  }

  async close() {
    this.stop();
    this.#closing = true;
    await Promise.all(Object.values(this.#sessions).map((s) => s.close()));
  }
}
