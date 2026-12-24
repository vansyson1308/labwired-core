// SPDX-License-Identifier: MIT
// Màn Kết nối: ba trạng thái khác nhau, không gộp. "Tự kiểm" là ứng dụng thử hai lệnh;
// "đã cấu hình" là câu trả lời của chính client; "đã có cuộc gọi" là dấu client để lại
// trong kho. Chưa hỏi thì nói chưa hỏi.
import { EventEmitter } from 'node:events';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TRIED, checkClient, commands, lastWrites, mcpConfig } from './clients.mjs';
import { importCopy, oldStores, openStore } from './old-data.mjs';
import { Problem } from './problem.mjs';
import { selfTest } from './self-test.mjs';

export class Connect extends EventEmitter {
  #children = new Map();
  #busy = new Set();

  constructor({ workshop, servers, home, program }) {
    super();
    Object.assign(this, { workshop, servers, home, program });
    this.mcpFile = join(workshop.place.root, 'claude-mcp.json');
    writeFileSync(this.mcpFile, mcpConfig(servers));
    this.test = null;
    this.clients = {};
    this.old = null;
  }

  get state() {
    const { imports } = this.workshop.drawings;
    return {
      windows: process.platform === 'win32', tried: TRIED, commands: commands(this.servers, { mcpFile: this.mcpFile }), mcpFile: this.mcpFile, servers: this.servers,
      test: this.test, clients: this.clients, writes: lastWrites(this.workshop.projects), busy: [...this.#busy],
      old: this.old?.map(({ plates, ...s }) => ({ ...s, plates: plates.map((p) => ({ ...p, imported: imports.find((i) => i.from === s.folder && i.project === p.id)?.as ?? null })) })) ?? null,
    };
  }

  /** Mỗi việc chỉ chạy một lần tại một thời điểm. */
  async #once(name, work) {
    if (this.#busy.has(name)) throw new Problem('busy', 'Việc này đang chạy.');
    this.#busy.add(name);
    this.emit('change');
    try { return await work(); } finally { this.#busy.delete(name); this.emit('change'); }
  }

  selfTest() {
    return this.#once('test', async () => {
      this.test = null;
      await this.workshop.refresh();
      const { url, projects, trouble } = this.workshop;
      if (trouble) throw new Problem('lost', trouble);
      this.test = await selfTest({
        servers: this.servers, folder: this.workshop.place.cad, home: this.home, url, projects: projects.filter((p) => !p.problem),
        onStep: (steps) => { this.test = { ok: null, steps: [...steps] }; this.emit('change'); },
      });
      return { ok: this.test.ok };
    });
  }

  check({ client }) {
    if (!Object.hasOwn(TRIED, client)) throw new Problem('input', 'Không biết client này.');
    return this.#once(client, async () => {
      this.clients[client] = { ...await checkClient(client, this.servers, this.home), at: new Date().toISOString() };
      return {};
    });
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
      const made = await importCopy({ store: from, project, url: this.workshop.url, cad: this.servers.cad.command, home: this.home });
      drawings.imports.push({ from: from.folder, project, as: made.project, at: new Date().toISOString() });
      drawings.save();
      await this.workshop.refresh();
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
