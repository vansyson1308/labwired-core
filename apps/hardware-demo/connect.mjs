// SPDX-License-Identifier: MIT
// Màn Kết nối: năm mức khác nhau cho từng client, không gộp và không suy mức này ra mức kia. Hai máy chủ
// phản hồi là ứng dụng tự thử hai lệnh; đã cấu hình là câu trả lời của chính client; đúng kho và đã chạy thử
// chỉ có từ bản nháp thử (thu-ket-noi.mjs). Chưa hỏi thì nói chưa hỏi.
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TRIED, checkClient, commands, lastWrites, mcpConfig, ownerPrompt } from './clients.mjs';
import { installHome } from './layout.mjs';
import { importCopy, oldStores, openStore } from './old-data.mjs';
import { Problem } from './problem.mjs';
import { selfTest } from './self-test.mjs';
import { Kit } from './bo-cong-cu.mjs';

/** Bốn cách làm, chọn một. Các client không cần nhau. */
const WAYS = ['claude', 'desktop', 'codex', 'tay'];

export class Connect extends EventEmitter {
  #children = new Map();
  #busy = new Set();

  constructor({ workshop, servers, native = servers, home, program, trial = null, kit = new Kit({ data: resolve(workshop.place.root, '../..') }) }) {
    super();
    Object.assign(this, { workshop, servers, native, home, program, trial, kit });
    trial?.on('change', () => this.emit('change'));
    this.mcpFile = join(workshop.place.root, 'claude-mcp.json');
    writeFileSync(this.mcpFile, mcpConfig(servers));
    this.choice = join(workshop.place.root, 'lua-chon.json');
    this.way = null;
    try { const { way } = JSON.parse(readFileSync(this.choice, 'utf8')); if (WAYS.includes(way)) this.way = way; } catch { /* chưa chọn */ }
    this.test = null;
    this.clients = {};
    this.old = null;
  }

  /** Vừa cài xong, chưa chọn gì và chưa nối ai: mở thẳng màn Kết nối. */
  get fresh() { return Boolean(this.kit.program) && this.way === null && !Object.values(this.trial?.state ?? {}).some(Boolean); }

  get state() {
    const { imports } = this.workshop.drawings;
    return {
      way: this.way, windows: process.platform === 'win32', tried: TRIED, commands: commands(this.servers, { mcpFile: this.mcpFile }), mcpFile: this.mcpFile, servers: this.servers, native: this.native, prompt: ownerPrompt(this.workshop.storeId),
      test: this.test, clients: this.clients, trials: this.trial?.state ?? {}, joined: this.joined ?? {}, trialNote: this.trial?.note ?? '', canJoin: Boolean(this.kit.program), writes: lastWrites(this.workshop.projects), busy: [...this.#busy],
      old: this.old?.map(({ items, ...s }) => ({ ...s, items: items.map((p) => ({ ...p, imported: imports.find((i) => i.from === s.folder && i.project === p.id)?.as ?? null })) })) ?? null,
    };
  }

  /** Mỗi việc chỉ chạy một lần tại một thời điểm. */
  async #once(name, work) {
    if (this.#busy.has(name)) throw new Problem('busy', 'Việc này đang chạy.');
    this.#busy.add(name);
    this.emit('change');
    try { return await work(); } finally { this.#busy.delete(name); this.emit('change'); }
  }

  choose({ way }) {
    if (!WAYS.includes(way)) throw new Problem('input', 'Không có cách làm này.');
    writeFileSync(`${this.choice}.moi`, JSON.stringify({ way }));
    renameSync(`${this.choice}.moi`, this.choice);
    this.way = way;
    this.emit('change');
    return {};
  }

  /** Kiểm đúng cách đã chọn: hai máy chủ, rồi client đó. Không hỏi client còn lại. */
  async ready() {
    if (!this.way) throw new Problem('input', 'Chọn một cách làm trước.');
    const { way } = this;
    await Promise.all([this.selfTest(), way !== 'tay' && this.check({ client: way })]);
    return {};
  }

  selfTest() {
    return this.#once('test', async () => {
      this.test = null;
      await this.workshop.refresh();
      const { projects, trouble } = this.workshop;
      if (trouble) throw new Problem('lost', trouble);
      this.test = await selfTest({
        servers: this.servers, folder: this.workshop.place.cad, home: this.home, mine: () => this.workshop.studio.call('store', 'cad_capabilities'), projects: projects.filter((p) => !p.problem),
        onStep: (steps) => { this.test = { ok: null, steps: [...steps] }; this.emit('change'); },
      });
      return { ok: this.test.ok };
    });
  }

  check({ client }) {
    if (!Object.hasOwn(TRIED, client)) throw new Problem('input', 'Không biết client này.');
    return this.#once(client, async () => {
      await this.#look(client);
      return {};
    });
  }

  async #look(client) {
    const folder = this.#scope(client);
    const seen = (this.kit.program && await this.kit.look(client)) || await checkClient(client, this.servers, folder ?? this.home);
    this.clients[client] = { ...seen, folder, at: new Date().toISOString() };
  }

  /** Nối hoặc ngắt bằng bộ công cụ của bản đã cài. Người dùng đã xem đúng hai mục và bấm đồng ý. */
  join({ client, action, agree }) {
    if (!Object.hasOwn(TRIED, client)) throw new Problem('input', 'Không biết client này.');
    if (agree !== true) throw new Problem('input', 'Xem hai mục sẽ thêm hoặc gỡ rồi đồng ý trước.');
    return this.#once(client, async () => {
      try { await this.kit.change(client, action); } finally { await this.#look(client); }
      if (action === 'connect' && !this.way) this.choose({ way: client });
      this.joined = { ...this.joined, [client]: action === 'connect' ? new Date().toISOString() : null };
      return {};
    });
  }

  /** Bản nháp thử với client đó: bắt đầu, dừng, hoặc báo rằng trợ lý không thấy nó. */
  async tryOut(body) {
    if (!this.trial) throw new Problem('input', 'Bản này không có phép thử.');
    await this.trial.act(body);
    return {};
  }

  /** Thư mục mà chủ máy đã chọn bằng personal.ps1 -Scope, nếu có. Client chỉ thấy hai mục ở trong đó. */
  #scope(client) {
    try { const folder = JSON.parse(readFileSync(join(installHome(), 'ca-nhan.json'), 'utf8')).scopes?.[client]; return folder && existsSync(folder) ? folder : null; } catch { return null; }
  }

  findOld() { this.old = oldStores(this.home); this.emit('change'); return {}; }
  #store(id) {
    const store = this.old?.find((s) => s.id === id);
    if (!store) throw new Problem('input', 'Không có kho cũ này.');
    return store;
  }

  import({ store, project }) {
    return this.#once('import', async () => {
      const from = this.#store(store);
      const { drawings } = this.workshop;
      const done = drawings.imports.find((i) => i.from === from.folder && i.project === project);
      if (done && this.workshop.projects.some((p) => p.id === done.as)) throw new Problem('done', `Dự án này đã được nhập thành ${done.as}.`);
      const made = await importCopy({ store: from, project, url: this.workshop.url, run: this.workshop.run, imports: this.workshop.contract?.imports, cad: this.native.cad.command, home: this.home });
      drawings.imports.push({ from: from.folder, project, as: made.project, at: new Date().toISOString() });
      drawings.save();
      await this.workshop.refresh({ fresh: true });
      return made;
    });
  }

  openOld({ store }) {
    return this.#once('open-old', async () => {
      const { folder } = this.#store(store);
      const running = this.#children.get(folder);
      if (running && running.child.exitCode === null) return { url: running.url };
      const opened = await openStore({ folder, program: this.program });
      this.#children.set(folder, opened);
      return { url: opened.url };
    });
  }

  close() { for (const { child } of this.#children.values()) child.kill(); }
}
