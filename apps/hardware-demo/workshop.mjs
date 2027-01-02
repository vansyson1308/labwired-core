// SPDX-License-Identifier: MIT
// Kho thiết kế: danh sách dự án, bản vẽ gốc, duyệt số, lưu mốc, xuất hồ sơ. Mọi thao tác đi
// qua cad3d-mcp trên cùng một kho với Claude Code và Codex; ở đây không đọc hay sửa tệp dự
// án. Thứ ghi thêm là ảnh bản vẽ, liên kết của nó, kết quả kiểm hồ sơ và trace gốc của hồ sơ.
// Nguồn của từng số và việc duyệt do CAD3D giữ; ứng dụng đọc lại mỗi lần, không có bản sao nào
// để quyết định theo.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { testSchedule } from './angle-source.mjs';
import { HOMING } from '../machlab/truc/pham-vi.js';
import { axisConfig, axisCsv, runAxis } from './axis.mjs';
import { NEEDED, readApproval, readContract, readOrigins, readSource } from './contract.mjs';
import { Drawings } from './drawings.mjs';
import { Evidence, conclude, levels, sampleStores, verdict } from './evidence.mjs';
import { ask } from './old-data.mjs';
import { KIND as PARAMETRIC, NEEDED as NEEDED_PARAMETRIC, readAbility, readDifference, readModel } from './parametric.mjs';
import { BATCH, NEEDED as NEEDED_MOTION, TOOL, anglesOf, csvOf, pathOf, readMotion, readMotionAbility, readPoses, readSeenOf, readSweep } from './motion.mjs';
import { NEEDED as NEEDED_PATH, PATH_TOOL, readPathAbility, readProof, readScopeOf, readWanted, zipEntry } from './path.mjs';
import { Problem } from './problem.mjs';

const need = (ok, say) => { if (!ok) throw new Problem('input', say); };
const PAGES = { plate: (url, id) => `${url}#${id}`, lightdock: (url, id) => `${url}dock.html#project=${id}`, digit: (url, id) => `${url}digit.html#project=${id}`, [PARAMETRIC]: (url, id) => `${url}model.html#project=${id}` };
/** Mọi số cần để dựng một tấm. Thiếu số nào thì báo tên số đó, không tự điền. */
export const FIGURES = {
  'plate.width': 'Tấm, dài theo X', 'plate.height': 'Tấm, rộng theo Y', 'plate.thickness': 'Tấm, dày',
  'a.diameter': 'Lỗ A, đường kính', 'a.pitchX': 'Cụm A, bước theo X', 'a.pitchY': 'Cụm A, bước theo Y', 'a.centerX': 'Cụm A, tâm X', 'a.centerY': 'Cụm A, tâm Y',
  'b.diameter': 'Lỗ B, đường kính', 'b.pitchX': 'Cụm B, bước theo X', 'b.pitchY': 'Cụm B, bước theo Y', 'b.centerX': 'Cụm B, tâm X', 'b.centerY': 'Cụm B, tâm Y',
};
const ID = /^[a-z]-[0-9a-f]{6,}$/;

export class Workshop extends EventEmitter {
  #reading = null;
  #cards = new Map();
  #samples = new Map();
  #pictures = new Map();
  #paths = new Map(); // vài hành trình gần nhất, để tải CSV đúng bộ số đang hiện
  #axes = new Map(); // các lần chạy trục, theo mã của trace
  #tips = new Map(); // đầu công tác đã hỏi, theo mô hình và đầu đo
  #running = false;
  #packs = new Map(); // hồ sơ hành trình đã xuất trong phiên này, theo nội dung
  #refused = new Map(); // lần gửi ảnh gốc bị CAD3D từ chối, để không gửi lại mãi

  /** @param {{studio: import('./studio.mjs').Studio, place: ReturnType<typeof import('./layout.mjs').workspace>, verifier: string}} options */
  constructor({ studio, place, verifier, programs = null }) {
    super();
    Object.assign(this, { studio, place, programs });
    this.drawings = new Drawings(place);
    this.evidence = new Evidence({ place, verifier, home: studio.home ?? place.root, sessions: () => sampleStores(dirname(dirname(place.root))) });
    this.projects = [];
    this.url = null;
    this.run = null; // lần chạy của chủ kho, CAD3D đổi mỗi lần mở; bản cũ không nói
    this.line = null;
    this.exports = null;
    this.readAt = null;
    this.trouble = '';
    this.contract = null;
    this.parametric = null; // CAD3D nói gì về thiết kế tham số; null là chưa đọc
    this.wayAbility = null; // đường mục tiêu của vòng 10; bản CAD3D cũ không có
    this.motion = null; // và về chuyển động; bản CAD3D cũ không có, và đó không phải lỗi
  }

  /** Loại dự án này có đi theo luật duyệt trên trang CAD3D không. */
  #signs(kind, { contract = this.contract, parametric = this.parametric } = {}) { return kind === 'plate' ? contract?.ok : kind === PARAMETRIC && Boolean(parametric?.ok); }

  get state() {
    return {
      folder: this.place.cad, storeId: this.storeId ?? null, exportsFolder: this.exports, url: this.url, run: this.run ?? null, line: this.line, readAt: this.readAt, trouble: this.trouble, note: this.drawings.note, figures: FIGURES, contract: this.contract && { ...this.contract, say: this.contract.missing.map((k) => NEEDED[k]) },
      parametric: this.parametric && { ...this.parametric, say: this.parametric.missing.map((k) => NEEDED_PARAMETRIC[k]) },
      homing: HOMING,
      motion: this.motion && { ...this.motion, say: this.motion.missing.map((k) => NEEDED_MOTION[k]) },
      way: this.wayAbility && { ...this.wayAbility, say: this.wayAbility.missing.map((k) => NEEDED_PATH[k]) },
      projects: this.projects.map((p) => ({ ...p, exports: p.exports?.map((e) => ({ ...e, check: this.#shownCheck(this.evidence.get(e.packageSha256)) })) })),
      evidence: { note: this.evidence.note, list: this.evidence.list.slice(0, 30).map((r) => this.#shownCheck(r)) },
      drawings: this.drawings.list.map((d) => ({ ...d, path: this.drawings.pathOf(d), folder: join(this.drawings.folder, d.id) })),
    };
  }

  /** Kết quả kiểm như trang và báo cáo hiện ra. */
  #shownCheck(r) { return r && { ...r, check: conclude(r), rows: levels(r), verdict: verdict(r), held: this.evidence.held(r.packageSha256) }; }

  #call(tool, args) { return this.studio.call('store', tool, args); }

  /** Đọc lại kho. Đọc hỏng thì giữ danh sách cũ nhưng nói rõ là cũ, và từ lúc nào. */
  async refresh({ fresh = false } = {}) {
    // Vừa ghi xong thì lần đọc đang dở có thể bắt đầu từ trước lần ghi: chờ nó, rồi đọc lần mới.
    if (fresh && this.#reading) await this.#reading;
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
    const parametric = readAbility(can);
    const motion = readMotionAbility(can);
    const wayAbility = readPathAbility(can);
    const { url } = can.workbench;
    need(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(url ?? ''), 'CAD3D trả địa chỉ trang không nằm trên máy này.');
    // Chủ cũ bị tắt ngang thì cổng của nó có thể đã thuộc về một kho khác: hỏi chính cổng đó.
    const meta = await ask(url, 'api/meta');
    if (typeof meta.place !== 'string' || meta.place !== can.workspace?.id) throw new Problem('other-store', 'Cổng của trang CAD3D đang trả lời cho một kho khác, không phải kho của bạn. Mọi số dưới đây là lần đọc trước và chưa ghi gì được. Đóng chương trình CAD3D kia, rồi bấm Mở lại ở Kho thiết kế.');
    const run = typeof meta.run === 'string' ? meta.run : null;
    const { projects } = await this.#call('cad_list_projects');
    // Duyệt trên trang CAD3D không nhất thiết làm tăng phiên bản, nên tấm nào cũng phải hỏi lại.
    const cards = [];
    for (const p of projects) {
      const known = this.#cards.get(p.project);
      const card = known?.version === p.version && known.name === p.name && !p.problem && !this.#signs(p.kind, { contract, parametric }) ? known : p.problem ? { id: p.project, kind: p.kind, name: p.name, problem: p.problem } : await this.#open(p, url, parametric);
      this.#cards.set(p.project, card);
      cards.push({ ...card, page: PAGES[p.kind]?.(url, p.project) ?? card.approval?.page ?? url });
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
        if (!this.#refused.has(key)) Object.assign(card, await this.#give(url, run, card, d));
      } catch (error) { this.#refused.set(key, error.message); }
      card.sourceTrouble = this.#refused.get(key) ?? null;
    }
    this.#set({ projects: cards, storeId: meta.place, url, run, line: createHash('sha256').update(`${meta.place} ${url} ${run}`).digest('hex').slice(0, 16), contract, parametric, motion, wayAbility, exports: can.exportsFolder, readAt: new Date().toISOString(), trouble: '' });
  }

  /** Đưa ảnh gốc cho CAD3D giữ, hoặc gỡ ra. CAD3D tự tính mã SHA-256 từ các byte nhận được. */
  async #give(url, run, card, drawing) {
    const bytes = drawing && this.drawings.read(drawing);
    if (drawing && !bytes) throw new Problem('altered', 'Tệp ảnh đã bị xóa hoặc đã khác ảnh đã nhận.');
    await ask(url, `api/projects/${card.id}/source`, JSON.stringify({ version: card.version, ...(drawing ? { image: bytes.toString('base64') } : { none: true }) }), 'PUT', run);
    const now = await this.#open({ project: card.id }, url);
    if (drawing && now.source?.sha256 !== drawing.sha256) throw new Problem('altered', 'CAD3D ghi mã ảnh khác với ảnh đã gửi.');
    this.#cards.set(card.id, now);
    return now;
  }

  async #open(listed, url, parametric = this.parametric) {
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
      revisions: o.revisions.map(({ id, name, contentHash, createdAt, passes, status, approval: signed }) => ({ ...(readMotion(o) && { seen: readSeenOf({ contentHash, approval: signed }) }), id, name, contentHash, createdAt, passes: passes ?? (o.kind === PARAMETRIC ? status === 'ready' : null), approval: approval.revisions[id] })),
      exports: (o.exports ?? []).map(({ revision, fileName, packageSha256, exportedAt }) => ({ revision, fileName, packageSha256, exportedAt })),
      changes: o.recentChanges.slice(-12).reverse(),
      ...(parametric?.there && o.kind === PARAMETRIC && { approval: approval.draft, parametric: { ...readModel(o, parametric.units), notChecked: parametric.notChecked }, motion: readMotion(o), wanted: readWanted(o) }),
      ...(plate && {
        approval: approval.draft, source: readSource(o.source), origins: readOrigins(o, paths),
        spec: o.draft.spec, holes: e.holes, headline: e.headline.lead, volume: e.expectedVolumeMm3,
        gap: e.tightestBetweenHoles, edge: e.tightestToEdge,
        findings: e.findings.filter((f) => f.severity !== 'caution').map(({ title, message, holes }) => ({ title, message, holes })),
      }),
    };
  }

  /**
   * Trang ghi thì nói nó đã đọc kho ở lần chạy nào (`line`). Khác lần đang chạy nghĩa là chủ kho đã
   * bị tắt và mở lại, hoặc cổng đã sang kho khác, từ lúc trang đọc: không ghi, đọc lại trước đã.
   */
  async hold(line) {
    await this.refresh();
    if (this.trouble) throw new Problem('lost', this.trouble);
    if (line !== undefined && line !== this.line) throw new Problem('restarted', 'CAD3D đã được mở lại từ lúc trang này đọc dự án. Chưa ghi gì. Đã đọc lại kho; xem lại số rồi bấm lần nữa.');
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
    if (this.contract?.ok && card && (project || card.source?.sha256 === d.sha256)) await this.#give(this.url, this.run, card, project ? d : null);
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
  #approved(approval, what, kind = 'plate') {
    if (!this.#signs(kind)) throw new Problem('outdated', `Bản CAD3D đi kèm chưa có: ${(kind === 'plate' ? this.contract?.missing.map((k) => NEEDED[k]) : this.parametric?.missing.map((k) => NEEDED_PARAMETRIC[k]))?.join(', ') || 'hợp đồng duyệt phiên bản này'}. Xem và đo được, nhưng chưa ${what} được từ ứng dụng.`);
    if (approval?.status === 'approved') return;
    if (approval?.status === 'stale') throw new Problem('stale_approval', `${{ sourcesChanged: 'Nguồn của số liệu hoặc giả định đã đổi sau lần duyệt trước', sourcesUnseen: 'Lần duyệt trước chưa kèm nguồn số và giả định' }[approval.why] ?? 'Số hoặc ảnh gốc đã đổi sau lần duyệt trước'}. Duyệt lại trên trang CAD3D rồi mới ${what}.`);
    if (['pending', 'legacy'].includes(approval?.status)) throw new Problem('approval_required', `Nội dung này chưa được duyệt trên trang CAD3D, nên chưa ${what} được.`);
    throw new Problem('approval_required', `Không có dữ liệu cho biết nội dung này đã được duyệt, nên chưa ${what} được.`);
  }

  /** CAD3D bảo mô hình còn chỗ chưa đạt thì dừng ở đây, nói đúng lý do. Tấm có luật riêng của nó. */
  #sound(status, what) {
    if (status !== undefined && status !== 'ready') throw new Problem('blocked', `CAD3D chưa cho mô hình này là đạt (${{ interference: 'có chi tiết lấn vào nhau', failed: 'có phần không dựng được', invalid: 'mô hình sai', unmet: 'khớp chưa giải được, hoặc có yêu cầu về lỗ hay thành chưa đạt' }[status] ?? 'trạng thái lạ'}), nên chưa ${what} được. Xem các lời báo ở mục Mô hình.`);
  }

  async saveRevision({ project, contentHash, name }) {
    need(typeof name === 'string' && name.trim() && name.trim().length <= 80, 'Đặt tên cho mốc, tối đa 80 ký tự.');
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    need(card.kind === 'plate' || card.parametric, 'Mốc của loại dự án này lưu ở trang CAD3D.');
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Số trong dự án vừa đổi. Xem lại rồi lưu mốc.');
    this.#approved(card.approval, 'lưu mốc', card.kind);
    this.#sound(card.parametric?.status, 'lưu mốc');
    const saved = await this.#call('cad_save_revision', { project, version: card.version, contentHash, name: name.trim() });
    await this.refresh();
    return { revision: saved.revision };
  }

  /** Xuất một mốc của tấm rồi mở gói bằng plate-studio verify đi kèm. */
  async export({ project, revision }) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    need(card.kind === 'plate' || card.parametric, 'Hồ sơ của loại dự án này xuất ở trang CAD3D.');
    const r = card.revisions.find((x) => x.id === revision);
    need(r, 'Không có mốc này.');
    this.#approved(r.approval, 'xuất hồ sơ', card.kind);
    const packed = await this.#call('cad_export_verified', { project, revision, contentHash: r.contentHash });
    await this.refresh();
    await this.examine(readFileSync(packed.artifact.file));
    return { sha256: packed.artifact.sha256, file: packed.artifact.file };
  }

  /**
   * Kiểm một hồ sơ ZIP từ bất kỳ đâu: trang CAD3D tải về, client ngoài xuất, hay kho khác.
   * Hồ sơ chữ số được kiểm cùng đúng tệp trace gốc mà nó ghi; `given` là tệp trace người dùng đưa.
   */
  async examine(zip, given) {
    const r = await this.evidence.check(zip, { given, find: (said, sha) => this.#find(said, sha), replay: (trace) => this.#replay(trace) });
    this.#set({});
    return r;
  }

  /** Người dùng đưa tệp trace cho ZIP đã chọn trước đó. */
  addTrace(sha, bytes) { return this.examine(this.evidence.zipOf(sha), bytes); }

  /** Gói thuộc mốc nào của kho đang mở. Tên trùng không đủ: phải trùng mã gói, hoặc mã nội dung. */
  async #find({ kind, revision, contentHash }, sha) {
    await this.refresh();
    if (this.trouble) return { cad: 'unknown', project: null };
    const same = [];
    for (const p of this.projects.filter((x) => x.kind === (kind === 'motion' ? PARAMETRIC : kind) && !x.problem)) {
      if (!p.revisions.some((r) => r.id === revision && r.contentHash === contentHash)) continue;
      if ((await this.#allExports(p)).some((e) => e.packageSha256 === sha && e.revision === revision)) return { cad: 'recorded', project: p.id };
      same.push(p.id);
    }
    return same.length === 1 ? { cad: 'same-content', project: same[0] } : { cad: 'none', project: null };
  }

  /** cad_open chỉ kể năm lần xuất gần nhất; trang của CAD3D biết hết. */
  async #allExports(p) {
    if (p.exports.length < 5) return p.exports;
    try {
      const said = await (await fetch(`${this.url}api/${{ plate: 'projects', lightdock: 'docks', digit: 'digits', [PARAMETRIC]: 'models' }[p.kind]}/${p.id}`, { signal: AbortSignal.timeout(10000) })).json();
      return said.project?.exports ?? said.digit?.exports ?? said.dock?.exports ?? said.exports ?? p.exports;
    } catch { return p.exports; }
  }

  /** Firmware chạy lại theo trace. Mạch Lab chưa sẵn sàng thì nói chưa chạy, không nói sai. */
  async #replay(trace) {
    try { return await this.studio.call('lab', 'lab_verify_segment_trace', { trace }); } catch { return null; }
  }

  /** Kiểm lại gói đã xuất, kể cả gói cũ chưa duyệt. "Còn nguyên" không có nghĩa là đã duyệt. */
  async check({ project, revision, sha256 }) {
    await this.examine(this.#exported(project, revision, sha256).bytes);
    return {};
  }

  /** Tệp ZIP của một mốc đã duyệt, chỉ khi đúng mã mà dự án ghi. */
  async packageOf(project, revision) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    this.#approved(card.revisions.find((r) => r.id === revision)?.approval, 'tải hồ sơ', card.kind);
    const { name, bytes } = this.#exported(project, revision);
    return { name, bytes };
  }

  #exported(project, revision, sha256) {
    const made = this.#card(project).exports?.findLast((e) => e.revision === revision && (sha256 === undefined || e.packageSha256 === sha256));
    need(made && this.exports && basename(made.fileName) === made.fileName, 'Mốc này chưa có hồ sơ xuất.');
    const file = join(this.exports, made.fileName);
    if (!existsSync(file)) throw new Problem('gone', `Không thấy ${file}. Nếu hồ sơ được xuất ở trang CAD3D thì nó nằm trong thư mục tải về của trình duyệt: chọn tệp đó ở màn Kiểm hồ sơ.`);
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== made.packageSha256) throw new Problem('altered', `${made.fileName} trên đĩa đã khác gói mà dự án ghi. Xuất lại.`);
    return { name: made.fileName, bytes, file, sha256: made.packageSha256 };
  }

  async compare({ project, from, to }) {
    const card = this.#card(project);
    need([from, to].every((r) => card.revisions.some((x) => x.id === r)), 'Không có mốc này.');
    const said = await this.#call('cad_compare', { project, from, to });
    if (card.parametric) return { model: readDifference(said, this.parametric.units) };
    const { changes } = said;
    return { figures: changes.changedFigures ?? [], moved: (changes.movedHoles ?? []).map((h) => h.id) };
  }

  // ---------------------------------------------------------- chuyển động

  /** Chỉ hỏi, không ghi: góc không phải là một phần của thiết kế, nên không đổi phiên bản hay việc duyệt. */
  #moving(project, contentHash) {
    const card = this.#card(project);
    if (!this.motion?.ok) throw new Problem('outdated', 'Bản CAD3D đi kèm chưa có chuyển động.');
    need(card.motion?.ready, 'Mô hình này chưa khai trục dẫn, không có góc nào để hỏi.');
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Mô hình vừa đổi. Tư thế của mô hình cũ không còn dùng được.');
    return card;
  }

  async #solve(tool, project, contentHash, args) {
    try { return await this.#call(tool, { project, contentHash, ...args }); } catch (error) {
      if (['conflict', 'stale_content'].includes(error.why)) this.refresh();
      throw error;
    }
  }

  async pose({ project, contentHash, angle }) {
    const { motion: { driver } } = this.#moving(project, contentHash);
    need(Number.isFinite(angle) && angle >= driver.min && angle <= driver.max, `Góc phải nằm trong ${driver.min}° tới ${driver.max}°.`);
    // Một góc thì thử luôn cả khối: số đang hiện phải nói được có lấn vào nhau hay không.
    return { pose: readPoses(await this.#solve(TOOL.solve, project, contentHash, { angles: [angle], geometry: true }), { angles: [angle], model: contentHash })[0] };
  }

  /** Cả hành trình, hỏi từng loạt. Mô hình đổi giữa chừng thì bỏ hết, không ghép hai mô hình. */
  async path({ project, contentHash, from, to, step, schedule: wanted }) {
    const { motion } = this.#moving(project, contentHash);
    const schedule = wanted ? testSchedule(wanted, motion.driver) : null;
    const angles = schedule?.angles ?? anglesOf({ from, to, step }, motion.driver);
    const poses = [];
    for (let k = 0; k < angles.length; k += BATCH) {
      const some = angles.slice(k, k + BATCH);
      poses.push(...readPoses(await this.#solve(TOOL.solve, project, contentHash, { angles: some, limit: BATCH }), { angles: some, model: contentHash }));
      this.#moving(project, contentHash);
    }
    const path = pathOf(poses, { ...motion, model: contentHash, source: schedule?.source ?? 'test', schedule });
    this.#paths.set(path.id, { ...path, command: schedule?.text });
    if (this.#paths.size > 20) this.#paths.delete(this.#paths.keys().next().value);
    return { path };
  }

  /**
   * Chạy trục mô phỏng rồi hỏi CAD3D đầu công tác ở đúng các góc đã đi qua. Mô hình đổi giữa chừng thì bỏ hết.
   * Tư thế đã hỏi của cùng nội dung được giữ lại, vì chạy lại với một lỗi khác vẫn đi qua các góc đó.
   */
  async axis({ project, contentHash, probe, ...asked }) {
    const { motion, wanted } = this.#moving(project, contentHash);
    need(motion.probes.some((p) => p.id === probe), 'Mô hình không có đầu đo này.');
    if (this.#running) throw new Problem('input', 'Đang có một lần chạy trục. Đợi nó xong.');
    this.#running = true;
    try {
      const id = `${contentHash} ${probe}`;
      const known = this.#tips.get(id) ?? new Map();
      const solve = async (angles) => {
        const poses = [];
        for (let k = 0; k < angles.length; k += BATCH) {
          const some = angles.slice(k, k + BATCH);
          poses.push(...readPoses(await this.#solve(TOOL.solve, project, contentHash, { angles: some, limit: BATCH }), { angles: some, model: contentHash }));
          this.#moving(project, contentHash);
        }
        return poses;
      };
      // Chỉ đầu công tác mà đường mục tiêu nói tới mới được đem so với nó.
      const target = wanted?.ok && wanted.tool === probe ? wanted.raw : null;
      const checked = target && this.wayAbility?.ok ? await this.#solve(PATH_TOOL.check, project, contentHash, {}) : null;
      const proof = checked && readProof(checked.proof, { model: contentHash, target });
      const scope = checked && readScopeOf(checked, { contentHash, wanted });
      const result = { ...await runAxis({ lab: (tool, args) => this.studio.call('lab', tool, args), solve }, { config: axisConfig(asked), driver: motion.driver, probe, known, model: contentHash, target, proof, scope, pack: this.#packs.get(contentHash) ?? null, programs: this.programs }), model: contentHash, proof };
      this.#moving(project, contentHash);
      this.#tips.set(id, known);
      if (this.#tips.size > 4) this.#tips.delete(this.#tips.keys().next().value);
      this.#axes.set(result.run, result);
      if (this.#axes.size > 8) this.#axes.delete(this.#axes.keys().next().value);
      const { files, ...seen } = result;
      return { axis: { ...seen, files: Object.keys(files) } };
    } finally { this.#running = false; }
  }

  /** @param {'csv'|'trace'|'config'|'integration'} what */
  axisFile(run, what = 'csv') {
    const r = this.#axes.get(run);
    const text = r && (what === 'csv' ? axisCsv(r) : r.files[what]);
    const name = { csv: `truc-${run.slice(0, 12)}-${r?.model.slice(0, 12)}.csv`, trace: `drive-trace-${run.slice(0, 12)}.json`, config: `drive-config-${run.slice(0, 12)}.json`, integration: `path-integration-${run.slice(0, 12)}.json` }[what];
    return text ? { name, text } : null;
  }

  /** Lịch lệnh, đúng từng byte đã tính mã SHA-256. */
  schedule(id) { const { command, schedule } = this.#paths.get(id) ?? {}; return command ? { name: `lich-goc-${schedule.sha256.slice(0, 12)}.json`, text: command } : null; }

  csv(id) { const path = this.#paths.get(id); return path ? { name: `hanh-trinh-${path.model.slice(0, 12)}-${id}.csv`, text: csvOf(path) } : null; }

  /**
   * Quét va chạm cả đoạn. CAD3D quét trong nền: lần đầu xin quét, các lần sau hỏi tiếp bằng `scan`. Mỗi lần
   * chờ ngắn để trang còn thấy tiến độ và dừng được. `cancel` thì bỏ, kể cả khi mô hình đã đổi.
   */
  async sweep({ project, contentHash, from, to, scan, cancel }) {
    need(scan === undefined || (typeof scan === 'string' && /^[\w-]{1,64}$/.test(scan)), 'Không có phép quét này.');
    if (cancel === true) { need(scan, 'Không có phép quét này.'); this.#card(project); await this.#call(TOOL.scan, { project, scan, cancel: true, waitSeconds: 0, limit: 0 }); return { sweep: null }; }
    const { motion: { driver }, parametric } = this.#moving(project, contentHash);
    if (!this.motion.canSweep) throw new Problem('outdated', 'Bản CAD3D này chưa kiểm được va chạm giữa hai góc.');
    need([from, to].every((v) => Number.isFinite(v) && v >= driver.min && v <= driver.max) && from < to, `Hai đầu phải nằm trong ${driver.min}° tới ${driver.max}°, đầu nhỏ trước.`);
    const said = await this.#solve(TOOL.scan, project, contentHash, { ...(scan ? { scan } : { from, to }), waitSeconds: 2, limit: 100 });
    this.#moving(project, contentHash);
    return { sweep: readSweep(said, { from, to, model: contentHash, scan, bodies: parametric?.occurrences?.length || null }) };
  }

  /**
   * Hồ sơ hành trình của một mốc đã duyệt: bảng tư thế cả đoạn, và ở mỗi góc trong `steps` một tệp STEP.
   * CAD3D ghi gói vào thư mục hồ sơ; ứng dụng mở lại gói đó bằng verifier rồi mới nói gì về nó.
   */
  async travel({ project, revision, steps }) {
    await this.refresh();
    need(!this.trouble, this.trouble);
    const card = this.#card(project);
    const r = card.revisions.find((x) => x.id === revision);
    need(r, 'Không có mốc này.');
    if (!this.motion?.canPack) throw new Problem('outdated', 'Bản CAD3D này chưa xuất được hồ sơ hành trình.');
    this.#approved(r.approval, 'xuất hồ sơ hành trình', card.kind);
    need(Array.isArray(steps) && steps.length <= 12 && new Set(steps).size === steps.length && steps.every(Number.isFinite), 'Tối đa 12 góc, cách nhau bằng dấu chấm phẩy, không góc nào lặp lại.');
    let packed;
    for (let left = 20; !packed; left -= 1) {
      // Gói phải kèm phép quét cả hành trình. CAD3D chờ một lúc rồi trả "scan_running"; quét vẫn chạy tiếp, hỏi lại là được.
      try { packed = await this.#call(TOOL.export, { project, revision, contentHash: r.contentHash, steps }); } catch (error) { if (error.why !== 'scan_running' || left <= 0) throw error; await new Promise((done) => { setTimeout(done, 3000); }); }
    }
    const { artifact } = packed;
    const bytes = readFileSync(artifact.file);
    if (packed.contentHash !== r.contentHash || packed.revision !== revision || createHash('sha256').update(bytes).digest('hex') !== artifact.sha256) throw new Problem('altered', 'Gói trên đĩa không phải gói vừa xuất. Xuất lại.');
    const checked = await this.examine(bytes);
    // Mã trong manifest chỉ dùng sau khi verifier đã đọc lại cả gói. Gói vòng 9 không có hai tệp này.
    const listed = checked.motion ? new Map((JSON.parse(zipEntry(bytes, 'manifest.json') ?? '{}').files ?? []).map((f) => [f.path, f.sha256])) : new Map();
    if (checked.motion) this.#packs.set(r.contentHash, !listed.has('path-proof.json') || !listed.has('target.json') ? { bare: true } : { packageSha256: artifact.sha256, proofSha256: listed.get('path-proof.json'), targetSha256: listed.get('target.json'), proofStatus: JSON.parse(zipEntry(bytes, 'path-proof.json')).status, revision });
    return { travel: { revision, sha256: artifact.sha256, file: artifact.file, verdict: verdict(checked) } };
  }

  /** Hình nhìn từ trên của đúng nội dung đang hiện, do kernel dựng. */
  async picture(project, contentHash) {
    const card = this.#card(project);
    if (card.contentHash !== contentHash) throw new Problem('conflict', 'Hình này thuộc về số cũ.');
    if (!this.#pictures.has(contentHash)) {
      const seen = await this.#call('cad_preview', { project, views: [card.parametric ? 'iso' : 'top'] });
      if (seen.contentHash !== contentHash) throw new Problem('conflict', 'Hình này thuộc về số cũ.');
      this.#pictures.set(contentHash, seen.images[0]);
      if (this.#pictures.size > 40) this.#pictures.delete(this.#pictures.keys().next().value);
    }
    return this.#pictures.get(contentHash);
  }
}
