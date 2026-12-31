// SPDX-License-Identifier: MIT
// Chạy thử kết nối với một trợ lý thật, trên một bản nháp riêng.
//
// Ứng dụng tạo bản nháp LightDock tên ngẫu nhiên rồi đưa cho trợ lý một câu. Trợ lý phải tìm thấy đúng bản nháp đó,
// đổi một số đo sang giá trị ngẫu nhiên, và đưa tín hiệu của firmware sang CAD3D. Ứng dụng tự đọc lại từng việc
// trong kho và cho firmware chạy lại; không tin lời kể của trợ lý hay của người dùng.
//
// Bằng chứng này phân biệt được những kho trông giống hệt nhau: bản nháp vừa sinh ra chỉ có trong kho đang mở ở
// đây, nên một bản sao làm từ trước, hay kho song sinh do MSIX tạo, không thể có nó.
//
// Mỗi trợ lý một bản nháp, dùng lại cho mọi lần thử sau. Không bao giờ đụng dự án khác.
import { randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Problem } from './problem.mjs';
import { trialPrompt } from './web/loi-nhac.js';

const CLIENTS = ['claude', 'desktop', 'codex'];
/** Tên client tự khai khi mở MCP. Tab Code của Claude Desktop khai là claude-code, như dòng lệnh. */
const FROM = { claude: /claude.?code/i, desktop: /claude/i, codex: /codex/i };
const SERIES = [80, 51, 20, 51, 80];
/** Hai mẫu cùng số đọc trong dãy trên, đánh số từ 1. */
export const TWICE = [2, 4];
const PRESET = { onBelow: 40, offAtOrAbove: 60 };
const PATH = 'shell.width';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** Mọi số trong một bản mô tả, theo đường dẫn. */
export const flat = (value, at = '') => (value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => flat(v, at ? `${at}.${k}` : k)) : [[at, value]]);
/** Những chỗ hai bản mô tả khác nhau, kể cả chỗ chỉ một bên có. */
export function differences(before, now) {
  const [a, b] = [new Map(flat(before)), new Map(flat(now))];
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).map((k) => ({ path: k, from: a.get(k), to: b.get(k) }));
}

/** Đèn ở từng mẫu của CAD3D so với tín hiệu. Thiếu hay thừa một mẫu là sai, trước khi so từng cái. */
export function sameLights(outputs, leds) {
  if (!Array.isArray(outputs) || !Array.isArray(leds) || !outputs.length) return { ok: false, say: 'Không có mẫu nào để so.' };
  if (outputs.length !== leds.length) return { ok: false, say: `Tín hiệu có ${outputs.length} mẫu, CAD3D hiện ${leds.length}.` };
  const at = outputs.findIndex((v, i) => Number(leds[i]) !== v);
  return at < 0 ? { ok: true, say: `${outputs.length} mẫu khớp` } : { ok: false, say: `Mẫu ${at + 1}: tín hiệu ghi ${outputs[at]}, CAD3D hiện ${Number(leds[at])}.` };
}

export class Trial extends EventEmitter {
  #checking = null;
  #again = false;
  #busy = new Set();

  constructor({ workshop, studio, build }) {
    super();
    Object.assign(this, { workshop, studio, build, file: join(workshop.place.root, 'thu-ket-noi.json'), all: {}, note: '' });
    try { if (existsSync(this.file)) { const { clients } = JSON.parse(readFileSync(this.file, 'utf8')); for (const c of CLIENTS) if (clients?.[c]?.project) this.all[c] = clients[c]; } } catch { this.note = 'Không đọc được sổ của phép thử kết nối; coi như chưa thử.'; }
    // Lần thử dở của lần mở trước không được tự chạy tiếp: người dùng bấm lại, vẫn đúng bản nháp đó.
    // Lần đã xong thì phải đọc lại kho rồi mới nói bản nháp còn đúng; lời của lần mở trước không tính.
    for (const t of Object.values(this.all)) if (t.phase !== 'done') t.phase = 'stopped'; else { t.kept = 'unknown'; delete t.seenAt; }
    workshop.on('change', () => this.look());
  }

  get state() {
    return Object.fromEntries(CLIENTS.map((c) => {
      const t = this.all[c];
      if (!t) return [c, null];
      const { base: _b, outputs, ...shown } = t;
      return [c, { ...shown, busy: this.#busy.has(c), ...(t.phase === 'done' && { outputs, standing: this.#standing(t) }), ...(['waiting', 'elsewhere'].includes(t.phase) && { prompt: trialPrompt(t) }) }];
    }));
  }

  /** Kết quả cũ còn nói được gì ở lúc này. Không bao giờ là "đang nối": chỉ là đã đạt, lúc nào, với bản nào. */
  #standing(t) {
    if (t.done.build !== this.build) return 'other-build';
    if (t.kept !== 'same') return t.kept ?? 'unknown';
    return t.done.run === this.workshop.run ? 'now' : 'earlier';
  }

  #call(tool, args) { return this.studio.call(tool.startsWith('lab_') ? 'lab' : 'store', tool, args); }
  #save() {
    writeFileSync(`${this.file}.moi`, `${JSON.stringify({ version: 1, clients: this.all }, null, 2)}\n`);
    renameSync(`${this.file}.moi`, this.file);
    this.emit('change');
  }

  async act({ client, action, agree }) {
    if (!CLIENTS.includes(client)) throw new Problem('input', 'Không biết client này.');
    if (action === 'start') {
      if (agree !== true) throw new Problem('input', 'Cần đồng ý tạo hoặc dùng lại bản nháp thử trước.');
      if (this.#busy.has(client)) throw new Problem('busy', 'Việc này đang chạy.');
      this.#busy.add(client);
      this.emit('change');
      try { await this.#start(client); } finally { this.#busy.delete(client); this.emit('change'); }
      return {};
    }
    const t = this.all[client];
    if (!t || !['waiting', 'elsewhere'].includes(t.phase) || !['stop', 'elsewhere'].includes(action)) throw new Problem('input', 'Không có lần thử nào đang chạy.');
    // "Trợ lý không thấy bản nháp": ghi lại, và vẫn tiếp tục nhìn, vì nối lại đúng kho thì cùng bản nháp đó hiện ra.
    t.phase = action === 'stop' ? 'stopped' : 'elsewhere';
    this.#save();
    return {};
  }

  async #open(project) {
    try { return await this.#call('cad_open', { project }); } catch (error) { if (error.code === 'refused') return null; throw error; }
  }

  async #traces() {
    const said = await (await fetch(`${this.workshop.url}api/traces`, { signal: AbortSignal.timeout(10000) })).json();
    if (!Array.isArray(said.traces)) throw new Problem('lost', 'CAD3D không kể được các tín hiệu đang giữ.');
    return said.traces;
  }

  async #start(client) {
    const { workshop } = this;
    await workshop.refresh();
    if (workshop.trouble) throw new Problem('lost', workshop.trouble);
    const had = await this.#traces();
    const { presets } = await this.#call('lab_list_presets', {});
    const preset = presets.find((p) => p.onBelow === PRESET.onBelow && p.offAtOrAbove === PRESET.offAtOrAbove);
    if (!preset) throw new Problem('preset', 'Mạch Lab không có cấu hình 40/60.');
    // Hai số cuối là ngẫu nhiên: tín hiệu của lần này không lẫn được với tín hiệu đã có trong kho.
    let samples;
    do { samples = [...SERIES, randomInt(61, 100), randomInt(61, 100)]; } while (had.some((t) => isDeepStrictEqual(t.samples, samples)));
    const file = await this.#call('lab_export_trace', { preset: preset.id, samples });
    const check = await this.#call('lab_verify_trace', { trace: file.trace });
    if (check.status !== 'match' || !isDeepStrictEqual(file.trace.samples, samples) || file.trace.outputs.length !== samples.length) throw new Problem('trace', `Firmware chạy lại không khớp chính nó: ${check.message}`);

    const old = this.all[client];
    let project = old && await this.#open(old.project);
    project ??= await this.#call('cad_create_lightdock', { name: `Thử kết nối ${code()}` });
    const base = project.draft.spec;
    const from = base.shell.width;
    let to;
    do { to = randomInt(80, 95); } while (to === from);
    this.all[client] = {
      client, phase: 'waiting', project: project.project, name: project.name ?? null, path: PATH, from, to, samples, ...PRESET, preset: preset.id,
      base: { spec: base, version: project.version, contentHash: project.contentHash }, trace: file.sha256, outputs: file.trace.outputs,
      engineSha256: file.trace.engineSha256, elfSha256: file.trace.elfSha256, startedAt: new Date().toISOString(), changed: null, traced: null, wrong: '', done: null,
    };
    this.#save();
    await workshop.refresh({ fresh: true });
  }

  /** Nhìn lại kho. Gọi lúc nào cũng được; các lần gọi chồng nhau gộp lại. */
  look() {
    if (this.#checking) { this.#again = true; return this.#checking; }
    this.#checking = (async () => {
      do {
        this.#again = false;
        for (const t of Object.values(this.all)) {
          const before = JSON.stringify(t);
          try { await (t.phase === 'done' ? this.#recheck(t) : ['waiting', 'elsewhere'].includes(t.phase) && this.#follow(t)); } catch { continue; } // kho đang đóng: giữ nguyên điều đã biết
          if (JSON.stringify(t) !== before) this.#save();
        }
      } while (this.#again);
    })().finally(() => { this.#checking = null; });
    return this.#checking;
  }

  /** Còn lần thử nào đang chờ trợ lý không, để ứng dụng nhìn kho theo nhịp. */
  get waiting() { return Object.values(this.all).some((t) => ['waiting', 'elsewhere'].includes(t.phase)); }

  async #recheck(t) {
    if (t.seenAt === `${this.workshop.run} ${this.workshop.projects.find((p) => p.id === t.project)?.version}`) return;
    if (!this.workshop.run || this.workshop.trouble) return;
    const now = await this.#open(t.project);
    t.kept = !now ? 'missing' : now.contentHash === t.done.contentHash ? 'same' : 'changed';
    t.seenAt = `${this.workshop.run} ${now?.version}`;
  }

  async #follow(t) {
    if (this.workshop.trouble || !this.workshop.run) return;
    const { run } = this.workshop;
    const now = await this.#open(t.project);
    if (!now) { t.wrong = 'Bản nháp thử không còn trong kho. Bấm thử lại để tạo bản mới.'; return; }
    const diff = differences(t.base.spec, now.draft.spec);
    const changes = (now.recentChanges ?? []).filter((c) => c.version > t.base.version);
    const by = [...new Set(changes.map((c) => c.by))];
    const own = by.length === 1 && by[0].startsWith('mcp:') && FROM[t.client].test(by[0]);
    const right = diff.length === 1 && diff[0].path === t.path && diff[0].from === t.from && diff[0].to === t.to;
    t.changed = now.version > t.base.version && right && own ? { by: by[0].slice(4, 84), at: changes.at(-1).at, version: now.version, contentHash: now.contentHash } : null;
    t.wrong = t.changed || now.version === t.base.version ? ''
      : !own ? `Bản nháp vừa được sửa bởi ${by.map((b) => b.slice(0, 60)).join(', ') || 'một bên không rõ'}, không phải trợ lý đang thử. Chưa tính lần này.`
        : `Trợ lý đã sửa bản nháp nhưng chưa đúng: cần ${t.path} từ ${t.from} thành ${t.to}, kho đang có ${diff.map((d) => `${d.path} ${d.from} → ${d.to}`).join(', ') || 'số đo như cũ'}.`;
    const kept = (await this.#traces()).find((x) => x.sha256 === t.trace);
    t.traced = kept ? { id: kept.id, at: t.traced?.at ?? new Date().toISOString() } : null;
    if (t.changed && t.phase === 'elsewhere') t.phase = 'waiting';
    if (!t.changed || !t.traced) return;

    // Đủ dấu của trợ lý. Giờ ứng dụng tự đối chiếu từng mẫu giữa firmware và CAD3D.
    const leds = [];
    for (let sample = 1; sample <= t.samples.length; sample += 1) {
      const f = await this.#call('cad_light_frame', { project: t.project, trace: kept.id, sample, stateOnly: true });
      if (f.contentHash !== now.contentHash || f.sensor?.reading !== t.samples[sample - 1] || typeof f.led?.on !== 'boolean') { t.wrong = `CAD3D trả khung không khớp mẫu ${sample}.`; return; }
      leds.push(f.led.on);
    }
    const lights = sameLights(t.outputs, leds);
    if (!lights.ok) { t.wrong = lights.say; return; }
    if (this.workshop.run !== run) return; // bàn làm việc vừa mở lại giữa chừng: nhìn lại từ đầu
    const at = new Date().toISOString();
    Object.assign(t, { phase: 'done', kept: 'same', wrong: '', seenAt: `${run} ${now.version}`, done: { at, seconds: Math.round((Date.parse(at) - Date.parse(t.startedAt)) / 100) / 10, build: this.build, run, by: t.changed.by, version: now.version, contentHash: now.contentHash, trace: t.trace } });
  }

  /** Ảnh LightDock ở một trong hai mẫu cùng số đọc, vẽ từ đúng tín hiệu của lần thử đã xong. */
  async picture(client, sample) {
    const t = this.all[client];
    if (t?.phase !== 'done' || !TWICE.includes(sample)) throw new Problem('input', 'Chưa có ảnh này.');
    const f = await this.#call('cad_light_frame', { project: t.project, trace: t.traced.id, sample });
    if (!f.images[0]) throw new Problem('picture', 'CAD3D không trả ảnh.');
    return f.images[0];
  }
}
