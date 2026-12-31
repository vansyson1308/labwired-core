// SPDX-License-Identifier: MIT
// Kho thiết kế: danh sách dự án, bản vẽ gốc, duyệt số, lưu mốc, xuất hồ sơ. Mọi thao tác đi
// qua cad3d-mcp trên cùng một kho với Claude Code và Codex; ở đây không đọc hay sửa tệp dự
// án. Thứ duy nhất ghi thêm là ảnh bản vẽ và liên kết của nó. Nguồn của từng số và việc
// duyệt do CAD3D giữ; ứng dụng đọc lại mỗi lần, không có bản sao nào để quyết định theo.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { NEEDED, readApproval, readContract, readOrigins, readSource } from './contract.mjs';
import { Drawings } from './drawings.mjs';
import { ask } from './old-data.mjs';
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
const ID = /^[pdm]-[0-9a-f]{6,}$/;

export class Workshop extends EventEmitter {
  #reading = null;
  #cards = new Map();
  #samples = new Map();
  #checks = new Map(); // kết quả plate-studio verify theo mã SHA-256 của gói
  #pictures = new Map();
  #refused = new Map(); // lần gửi ảnh gốc bị CAD3D từ chối, để không gửi lại mãi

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
    this.contract = null;
  }

  get state() {
    return {
      folder: this.place.cad, exportsFolder: this.exports, url: this.url, readAt: this.readAt, trouble: this.trouble, note: this.drawings.note, figures: FIGURES, contract: this.contract && { ...this.contract, say: this.contract.missing.map((k) => NEEDED[k]) },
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
    const contract = readContract(can);
    const { url } = can.workbench;
    need(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(url ?? ''), 'CAD3D trả địa chỉ trang không nằm trên máy này.');
    const { projects } = await this.#call('cad_list_projects');
    // Duyệt trên trang CAD3D không nhất thiết làm tăng phiên bản, nên tấm nào cũng phải hỏi lại.
    const cards = [];
    for (const p of projects) {
      const known = this.#cards.get(p.project);
      const card = known?.version === p.version && known.name === p.name && !p.problem && !(contract.ok && p.kind === 'plate') ? known : p.problem ? { id: p.project, kind: p.kind, name: p.name, problem: p.problem } : await this.#open(p, url);
      this.#cards.set(p.project, card);
      cards.push({ ...card, page: PAGES[p.kind]?.(url, p.project) ?? url });
    }
    for (const id of this.#cards.keys()) if (!projects.some((p) => p.project === id)) this.#cards.delete(id);
    for (const d of this.drawings.list) {
      if (d.project) continue;
      const own = cards.filter((c) => c.kind === 'plate' && !c.sample && c.name?.includes(d.id));
      if (own.length === 1 && own[0].id !== d.apart) this.drawings.link(d, own[0].id, 'mã trong tên dự án');
    }
    // CAD3D giữ ảnh gốc để người duyệt đối chiếu. Gửi khi nó chưa có gì; không ghi đè
    // nguồn mà người dùng đã chọn ở trang CAD3D.
    for (const card of contract.ok ? cards : []) {
      const d = card.source?.kind === 'none' && this.drawings.list.find((x) => x.project === card.id);
      if (!d) continue;
      const key = `${card.id} ${card.version} ${d.sha256}`;
      try {
        if (!this.#refused.has(key)) Object.assign(card, await this.#give(url, card, d));
      } catch (error) { this.#refused.set(key, error.message); }
      card.sourceTrouble = this.#refused.get(key) ?? null;
    }
    this.#set({ projects: cards, url, contract, exports: can.exportsFolder, readAt: new Date().toISOString(), trouble: '' });
  }

  /** Đưa ảnh gốc cho CAD3D giữ, hoặc gỡ ra. CAD3D tự tính mã SHA-256 từ các byte nhận được. */
  async #give(url, card, drawing) {
    const bytes = drawing && this.drawings.read(drawing);
    if (drawing && !bytes) throw new Problem('altered', 'Tệp ảnh đã bị xóa hoặc đã khác ảnh đã nhận.');
    await ask(url, `api/projects/${card.id}/source`, JSON.stringify({ version: card.version, ...(drawing ? { image: bytes.toString('base64') } : { none: true }) }), 'PUT');
    const now = await this.#open({ project: card.id }, url);
    if (drawing && now.source?.sha256 !== drawing.sha256) throw new Problem('altered', 'CAD3D ghi mã ảnh khác với ảnh đã gửi.');
    this.#cards.set(card.id, now);
    return now;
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
    const approval = readApproval(o, url);
    const paths = Object.keys(FIGURES);
    return {
      id: o.project, kind: o.kind, name: o.name, version: o.version, contentHash: o.contentHash, savedAt: o.savedAt, status: o.status ?? null,
      sample: this.#samples.get(o.project) ?? false,
      revisions: o.revisions.map(({ id, name, contentHash, createdAt, passes }) => ({ id, name, contentHash, createdAt, passes: passes ?? null, approval: approval.revisions[id] })),
      exports: (o.exports ?? []).map(({ revision, fileName, packageSha256, exportedAt }) => ({ revision, fileName, packageSha256, exportedAt })),
      changes: o.recentChanges.slice(-12).reverse(),
      ...(plate && {
        approval: approval.draft, source: readSource(o.source), origins: readOrigins(o, paths),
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
  async link({ drawing, project }) {
    const d = this.drawings.get(drawing);
    if (project) {
      const card = this.#card(project);
      need(card.kind === 'plate' && !card.sample, 'Chỉ gắn được với dự án tấm của bạn, không phải dự án mẫu.');
    }
    // Gửi cho CAD3D trước: bị từ chối thì hai bên vẫn khớp nhau.
    const card = this.projects.find((p) => p.id === (project || d.project) && !p.problem);
    if (this.contract?.ok && card && (project || card.source?.sha256 === d.sha256)) await this.#give(this.url, card, project ? d : null);
    this.drawings.link(d, project || null, project ? 'người dùng chọn' : null);
    this.#refused.clear();
    await this.refresh();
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

  // ------------------------------------------------------- mốc và hồ sơ

  /** Cùng một luật cho lưu mốc, xuất, tải: CAD3D phải nói nội dung này đã được duyệt. */
  #approved(approval, what) {
    if (!this.contract?.ok) throw new Problem('outdated', `Bản CAD3D đi kèm chưa có: ${this.contract?.missing.map((k) => NEEDED[k]).join(', ') || 'hợp đồng duyệt phiên bản này'}. Xem và đo được, nhưng chưa ${what} được từ ứng dụng.`);
    if (approval?.status === 'approved') return;
    if (approval?.status === 'stale') throw new Problem('stale_approval', `Số hoặc ảnh gốc đã đổi sau lần duyệt trước. Duyệt lại trên trang CAD3D rồi mới ${what}.`);
    if (['pending', 'legacy'].includes(approval?.status)) throw new Problem('approval_required', `Nội dung này chưa được duyệt trên trang CAD3D, nên chưa ${what} được.`);
    throw new Problem('approval_required', `Không có dữ liệu cho biết nội dung này đã được duyệt, nên chưa ${what} được.`);
  }

  async saveRevision({ project, contentHash, name }) {
    need(typeof name === 'string' && name.trim() && name.trim().length <= 80, 'Đặt tên cho mốc, tối đa 80 ký tự.');
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    need(card.kind === 'plate', 'Mốc của loại dự án này lưu ở trang CAD3D.');
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Số trong dự án vừa đổi. Xem lại rồi lưu mốc.');
    this.#approved(card.approval, 'lưu mốc');
    const saved = await this.#call('cad_save_revision', { project, version: card.version, contentHash, name: name.trim() });
    await this.refresh();
    return { revision: saved.revision };
  }

  /** Xuất một mốc của tấm rồi mở gói bằng plate-studio verify đi kèm. */
  async export({ project, revision }) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    need(card.kind === 'plate', 'Hồ sơ của loại dự án này xuất ở trang CAD3D.');
    const r = card.revisions.find((x) => x.id === revision);
    need(r, 'Không có mốc này.');
    this.#approved(r.approval, 'xuất hồ sơ');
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

  /** Kiểm lại gói đã xuất, kể cả gói cũ chưa duyệt. "Còn nguyên" không có nghĩa là đã duyệt. */
  async check({ project, revision }) {
    const { file, sha256 } = this.#exported(project, revision);
    await this.verify(file, sha256);
    return {};
  }

  /** Tệp ZIP của một mốc đã duyệt, chỉ khi đúng mã mà dự án ghi. */
  async packageOf(project, revision) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    this.#approved(this.#card(project).revisions.find((r) => r.id === revision)?.approval, 'tải hồ sơ');
    const { name, bytes } = this.#exported(project, revision);
    return { name, bytes };
  }

  #exported(project, revision) {
    const made = this.#card(project).exports?.findLast((e) => e.revision === revision);
    need(made && this.exports && basename(made.fileName) === made.fileName, 'Mốc này chưa có hồ sơ xuất.');
    const file = join(this.exports, made.fileName);
    if (!existsSync(file)) throw new Problem('gone', `Không thấy ${file}. Nếu hồ sơ được xuất ở trang CAD3D thì nó nằm trong thư mục tải về của trình duyệt.`);
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== made.packageSha256) throw new Problem('altered', `${made.fileName} trên đĩa đã khác gói mà dự án ghi. Xuất lại.`);
    return { name: made.fileName, bytes, file, sha256: made.packageSha256 };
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
