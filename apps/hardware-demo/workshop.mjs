// SPDX-License-Identifier: MIT
// Kho thiết kế: danh sách dự án, bản vẽ gốc, duyệt số, lưu mốc, xuất hồ sơ. Mọi thao tác đi
// qua cad3d-mcp trên cùng một kho với Claude Code và Codex; ở đây không đọc hay sửa tệp dự
// án. Thứ duy nhất ghi thêm là ảnh bản vẽ và liên kết của nó.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { Drawings } from './drawings.mjs';
import { Problem } from './problem.mjs';

const run = promisify(execFile);
const need = (ok, say) => { if (!ok) throw new Problem('input', say); };
const PAGES = { plate: (url, id) => `${url}#${id}`, lightdock: (url, id) => `${url}dock.html#project=${id}`, digit: (url, id) => `${url}digit.html#project=${id}` };
/** Mọi số cần để dựng một tấm. Thiếu số nào thì báo tên số đó, không tự điền. */
export const FIGURES = {
  'plate.width': 'Tấm, dài theo X', 'plate.height': 'Tấm, rộng theo Y', 'plate.thickness': 'Tấm, dày',
  'a.diameter': 'Lỗ A, đường kính', 'a.pitchX': 'Cụm A, bước theo X', 'a.pitchY': 'Cụm A, bước theo Y', 'a.centerX': 'Cụm A, tâm X', 'a.centerY': 'Cụm A, tâm Y',
  'b.diameter': 'Lỗ B, đường kính', 'b.pitchX': 'Cụm B, bước theo X', 'b.pitchY': 'Cụm B, bước theo Y', 'b.centerX': 'Cụm B, tâm X', 'b.centerY': 'Cụm B, tâm Y',
};
/**
 * cad_create_plate điền các số này khi lời gọi thiếu, và không nói là đã điền. Bảng duyệt
 * đánh dấu dòng nào trùng, để người duyệt nhìn kỹ dòng đó.
 */
export const FILLED = {
  'plate.width': 160, 'plate.height': 100, 'plate.thickness': 10,
  'a.diameter': 9, 'a.pitchX': 120, 'a.pitchY': 60, 'a.centerX': 0, 'a.centerY': 0,
  'b.diameter': 7, 'b.pitchX': 60, 'b.pitchY': 30, 'b.centerX': 0, 'b.centerY': 0,
};
const ID = /^[pdm]-[0-9a-f]{6,}$/;

export class Workshop extends EventEmitter {
  #reading = null;
  #cards = new Map();
  #samples = new Map();
  #checks = new Map(); // kết quả plate-studio verify theo mã SHA-256 của gói
  #pictures = new Map();

  /** @param {{studio: import('./studio.mjs').Studio, place: ReturnType<typeof import('./layout.mjs').workspace>, verifier: string}} options */
  constructor({ studio, place, verifier }) {
    super();
    Object.assign(this, { studio, place, verifier });
    this.drawings = new Drawings(place);
    this.projects = [];
    this.url = null;
    this.exports = null;
    this.readAt = null;
    this.trouble = '';
  }

  get state() {
    return {
      folder: this.place.cad, exportsFolder: this.exports, url: this.url, readAt: this.readAt, trouble: this.trouble, note: this.drawings.note, figures: FIGURES, filled: FILLED,
      projects: this.projects.map((p) => ({ ...p, exports: p.exports?.map((e) => ({ ...e, check: this.#checks.get(e.packageSha256) ?? null })) })),
      drawings: this.drawings.list.map((d) => ({ ...d, path: this.drawings.pathOf(d), folder: join(this.drawings.folder, d.id) })),
    };
  }

  #call(tool, args) { return this.studio.call('store', tool, args); }

  /** Đọc lại kho. Đọc hỏng thì giữ danh sách cũ nhưng nói rõ là cũ, và từ lúc nào. */
  async refresh() {
    this.#reading ??= this.#read().catch((error) => { this.#set({ trouble: error.message }); }).finally(() => { this.#reading = null; });
    return this.#reading;
  }

  #shown = '';
  #set(values) {
    Object.assign(this, values);
    // readAt đổi ở mỗi lần đọc; trang chỉ cần biết khi có gì khác.
    const { readAt, ...rest } = this.state;
    const now = JSON.stringify(rest);
    if (now !== this.#shown) { this.#shown = now; this.emit('change'); }
  }

  async #read() {
    const can = await this.#call('cad_capabilities');
    const { url } = can.workbench;
    need(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(url ?? ''), 'CAD3D trả địa chỉ trang không nằm trên máy này.');
    const { projects } = await this.#call('cad_list_projects');
    const cards = [];
    for (const p of projects) {
      const known = this.#cards.get(p.project);
      const card = known?.version === p.version && known.name === p.name && !p.problem ? known : p.problem ? { id: p.project, kind: p.kind, name: p.name, problem: p.problem } : await this.#open(p, url);
      this.#cards.set(p.project, card);
      cards.push({ ...card, page: PAGES[p.kind]?.(url, p.project) ?? url });
    }
    for (const id of this.#cards.keys()) if (!projects.some((p) => p.project === id)) this.#cards.delete(id);
    for (const d of this.drawings.list) {
      if (d.project) continue;
      const own = cards.filter((c) => c.kind === 'plate' && !c.sample && c.name?.includes(d.id));
      if (own.length === 1) this.drawings.link(d, own[0].id, 'mã trong tên dự án');
    }
    this.#set({ projects: cards, url, exports: can.exportsFolder, readAt: new Date().toISOString(), trouble: '' });
  }

  async #open(listed, url) {
    const o = await this.#call('cad_open', { project: listed.project });
    const plate = o.kind === 'plate';
    if (plate && !this.#samples.has(o.project)) {
      // Chỉ trang của Plate Studio biết dự án nào là mẫu do nó tự tạo.
      const said = await (await fetch(`${url}api/projects/${o.project}`, { signal: AbortSignal.timeout(10000) })).json();
      this.#samples.set(o.project, said.project?.sample === true);
    }
    const { evaluation: e } = o;
    return {
      id: o.project, kind: o.kind, name: o.name, version: o.version, contentHash: o.contentHash, savedAt: o.savedAt, status: o.status ?? null,
      sample: this.#samples.get(o.project) ?? false,
      revisions: o.revisions.map(({ id, name, contentHash, createdAt, passes }) => ({ id, name, contentHash, createdAt, passes: passes ?? null })),
      exports: (o.exports ?? []).map(({ revision, fileName, packageSha256, exportedAt }) => ({ revision, fileName, packageSha256, exportedAt })),
      changes: o.recentChanges.slice(-12).reverse(),
      ...(plate && {
        spec: o.draft.spec, holes: e.holes, headline: e.headline.lead, volume: e.expectedVolumeMm3,
        gap: e.tightestBetweenHoles, edge: e.tightestToEdge,
        findings: e.findings.filter((f) => f.severity !== 'caution').map(({ title, message, holes }) => ({ title, message, holes })),
      }),
    };
  }

  #card(id) {
    need(typeof id === 'string' && ID.test(id), 'Mã dự án không đúng dạng.');
    const card = this.projects.find((p) => p.id === id);
    need(card && !card.problem, 'Không có dự án này trong kho.');
    return card;
  }

  // -------------------------------------------------------------- bản vẽ

  addDrawing(name, bytes) {
    const d = this.drawings.add(name, bytes);
    this.#set({});
    return d;
  }

  /** Gắn bản vẽ với dự án theo lời người dùng. Gỡ thì truyền project rỗng. */
  link({ drawing, project }) {
    const d = this.drawings.get(drawing);
    if (project) {
      const card = this.#card(project);
      need(card.kind === 'plate' && !card.sample, 'Chỉ gắn được với dự án tấm của bạn, không phải dự án mẫu.');
    }
    this.drawings.link(d, project || null, project ? 'người dùng chọn' : null);
    this.#set({});
  }

  /** Người dùng nhập số bằng tay. Mọi số đều phải có; hai ngưỡng kiểm giữ nhãn số mẫu. */
  async create({ name, drawing, set }) {
    need(typeof name === 'string' && name.trim() && name.trim().length <= 80, 'Đặt tên dự án, tối đa 80 ký tự.');
    need(set && typeof set === 'object', 'Chưa có số nào.');
    const wrong = Object.keys(FIGURES).filter((k) => typeof set[k] !== 'number' || !Number.isFinite(set[k]));
    need(!wrong.length, `Chưa có số: ${wrong.map((k) => FIGURES[k]).join('; ')}. Hỏi lại người vẽ, đừng đo trên ảnh.`);
    const d = drawing ? this.drawings.get(drawing) : null;
    need(!d?.project, 'Bản vẽ này đã có dự án.');
    const made = await this.#call('cad_create_plate', { name: name.trim(), set: Object.fromEntries(Object.keys(FIGURES).map((k) => [k, set[k]])) });
    if (d) this.drawings.link(d, made.project, 'số nhập tay');
    await this.refresh();
    return { project: made.project };
  }

  /** Dấu "tôi đã đối chiếu từng số". Nó gắn với đúng mã nội dung đang hiện, không với dự án nói chung. */
  async approve({ drawing, project, contentHash }) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    const d = this.drawings.get(drawing);
    need(d.project === project, 'Bản vẽ này không thuộc dự án đó.');
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Số trong dự án vừa đổi. Xem lại bảng mới rồi duyệt.');
    this.drawings.approve(d, { project, version: card.version, contentHash });
    this.#set({});
  }

  // ------------------------------------------------------- mốc và hồ sơ

  async saveRevision({ project, contentHash, name }) {
    need(typeof name === 'string' && name.trim() && name.trim().length <= 80, 'Đặt tên cho mốc, tối đa 80 ký tự.');
    const card = this.#card(project);
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Số trong dự án vừa đổi. Xem lại rồi lưu mốc.');
    const saved = await this.#call('cad_save_revision', { project, version: card.version, contentHash, name: name.trim() });
    await this.refresh();
    return { revision: saved.revision };
  }

  /** Xuất một mốc của tấm rồi mở gói bằng plate-studio verify đi kèm. */
  async export({ project, revision }) {
    const card = this.#card(project);
    need(card.kind === 'plate', 'Hồ sơ của loại dự án này xuất ở trang CAD3D.');
    const r = card.revisions.find((x) => x.id === revision);
    need(r, 'Không có mốc này.');
    const packed = await this.#call('cad_export_verified', { project, revision, contentHash: r.contentHash });
    await this.verify(packed.artifact.file, packed.artifact.sha256);
    await this.refresh();
    return { sha256: packed.artifact.sha256, file: packed.artifact.file };
  }

  async verify(file, sha256) {
    let check;
    try {
      const { stdout } = await run(this.verifier, ['verify', file], { timeout: 60000, windowsHide: true, encoding: 'utf8' });
      check = { ok: true, say: stdout.trim() };
    } catch (error) { check = { ok: false, say: String(error.stderr || error.message).split('\n\n')[0].slice(0, 600) }; }
    this.#checks.set(sha256, { ...check, at: new Date().toISOString() });
    this.#set({});
    return check;
  }

  /** Tệp ZIP đã xuất của một mốc, chỉ khi đúng mã mà dự án ghi. */
  packageOf(project, revision) {
    const made = this.#card(project).exports.findLast((e) => e.revision === revision);
    need(made && this.exports && basename(made.fileName) === made.fileName, 'Mốc này chưa có hồ sơ xuất.');
    const file = join(this.exports, made.fileName);
    if (!existsSync(file)) throw new Problem('gone', `Không thấy ${file}. Nếu hồ sơ được xuất ở trang CAD3D thì nó nằm trong thư mục tải về của trình duyệt.`);
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== made.packageSha256) throw new Problem('altered', `${made.fileName} trên đĩa đã khác gói mà dự án ghi. Xuất lại.`);
    return { name: made.fileName, bytes };
  }

  async compare({ project, from, to }) {
    const card = this.#card(project);
    need([from, to].every((r) => card.revisions.some((x) => x.id === r)), 'Không có mốc này.');
    const { changes } = await this.#call('cad_compare', { project, from, to });
    return { figures: changes.changedFigures ?? [], moved: (changes.movedHoles ?? []).map((h) => h.id) };
  }

  /** Hình nhìn từ trên của đúng nội dung đang hiện, do kernel dựng. */
  async picture(project, contentHash) {
    const card = this.#card(project);
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Hình này thuộc về số cũ.');
    if (!this.#pictures.has(contentHash)) {
      const seen = await this.#call('cad_preview', { project, views: ['top'] });
      if (seen.contentHash !== contentHash) throw new Problem('conflict', 'Hình này thuộc về số cũ.');
      this.#pictures.set(contentHash, seen.images[0]);
      if (this.#pictures.size > 40) this.#pictures.delete(this.#pictures.keys().next().value);
    }
    return this.#pictures.get(contentHash);
  }
}
