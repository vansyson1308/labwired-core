// SPDX-License-Identifier: MIT
// Tiện ích Claude Desktop cho Hardware AI Studio: một cửa STDIO tới đúng hai máy chủ của ứng dụng đã cài.
//
// Tệp này không tính, không mô phỏng, không vẽ và không tải gì. Nó tìm bản đã cài, so từng tệp với biên nhận,
// mở hai máy chủ thật bằng đúng hai lệnh mà bản đó đưa ra, rồi chuyển lời gọi theo tên công cụ. Tên, mô tả
// và khuôn dữ liệu của công cụ giữ nguyên. Kết quả có thêm _meta nói máy chủ nào đã trả lời.
//
// Câu trả lời đi qua hsa.agent-view.v1 (agent-view.mjs) trước khi tới ứng dụng AI: đường dẫn do máy này tự ghi ra được
// thay bằng nhãn, mọi thứ khác giữ nguyên.
//
// Đã nối bằng hai mục hardware-studio-* trong Claude Desktop thì không mở lần thứ hai: cùng một công cụ hiện
// hai lần chỉ làm trợ lý gọi nhầm. Khi đó, và khi chưa cài, chỉ còn công cụ báo tình trạng.
//
// Cùng tệp này cũng là máy chủ của plugin: lệnh hardware-ai-studio-mcp mở nó với --from claude|antigravity|openai.
// Plugin có người đọc nói tiếng Anh, nên đường đó đổi tên và mô tả công cụ của Mạch Lab sang tiếng Anh (lab-en.mjs).
// Tên máy, khuôn dữ liệu, chú thích quyền và kết quả không đổi.
//
// stdout chỉ có giao thức. Chẩn đoán ra stderr.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { AgentView, CONTRACT, lines } from '../../hardware-demo/agent-view.mjs';
import { NAMES, bare } from '../../hardware-demo/clients.mjs';
import { DESKTOP_FILE, desktopEntry, desktopFiles, readDesktop } from '../../hardware-demo/desktop.mjs';
import { check, inspect } from '../../hardware-demo/personal/app.mjs';
import { Place } from '../../hardware-demo/personal/place.mjs';
import { LAB_EN, LAB_INSTRUCTIONS } from './lab-en.mjs';

export const STATUS = 'studio_connection_status';
export const SOURCE = 'hardware-studio/server';
/** Các cửa plugin, và trợ lý mà bộ cài có thể đã nối thẳng. null là tiện ích .mcpb của Claude Desktop. */
const ROUTES = { claude: 'claude', antigravity: null, openai: 'codex' };
const MAX_STARTS = 3;
const LEAVE_MS = 8000; // cad3d-mcp có thể cần tới 5 giây để ghi xong việc dở sau khi đầu vào đóng
const LABEL = { cad: 'CAD3D', lab: 'Mạch Lab' };
/** Trước khi biết bản đã cài thì chỉ che được đường dẫn nói chung. Ứng dụng AI hay lưu stderr vào nhật ký của nó. */
let view = new AgentView({});
const note = (text) => process.stderr.write(`hardware-ai-studio: ${view.log(text)}\n`);
const saidBy = (error) => view.diagnostic(String(error?.message ?? error).split('\n')[0]).slice(0, 400);

/** Đúng những biến hệ thống cần để chạy. Không chuyển cả môi trường của Claude Desktop, trong đó có thể có khóa. */
function childEnv(data) {
  const keep = ['PATH', 'PATHEXT', 'SystemRoot', 'SystemDrive', 'windir', 'ComSpec', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'ProgramData', 'ProgramFiles', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'LANG', 'XDG_DATA_HOME'];
  return { ...Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]])), HARDWARE_STUDIO_DATA: data };
}

/** Một máy chủ thật. Mỗi lần mở là một tiến trình riêng; nó hỏng thì chỉ công cụ của nó hỏng. */
class Server {
  #child = null;
  #waiting = new Map();
  #next = 0;
  #opening = null;
  starts = 0;

  constructor(key, command, env, hello, heard) { Object.assign(this, { key, command, env, hello, heard }); }

  get alive() { return this.#child !== null; }

  open() { return (this.#opening ??= this.#open().catch((error) => { this.#opening = null; throw error; })); }

  async #open() {
    if (this.starts >= MAX_STARTS) throw new Error(`${LABEL[this.key]} đã dừng ${MAX_STARTS} lần. Mở lại Claude Desktop; còn lỗi thì chạy Kiểm tra kết nối trong Cai-dat.cmd.`);
    this.starts += 1;
    const child = spawn(this.command.command, this.command.args, { cwd: tmpdir(), env: this.env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.#child = child;
    const gone = (why) => {
      if (this.#child !== child) return;
      this.#child = null;
      this.#opening = null;
      note(`${this.key}: ${why}`);
      for (const { failed } of this.#waiting.values()) failed(Object.assign(new Error(`${LABEL[this.key]} dừng giữa chừng (${why}). Lời gọi này chưa có kết quả; gọi lại sẽ mở máy chủ mới.`), { cut: true }));
      this.#waiting.clear();
    };
    child.on('error', (error) => gone(error.code ?? 'không mở được'));
    child.on('exit', (code, signal) => gone(signal ?? `mã ${code}`));
    child.stdin.on('error', () => {}); // máy chủ đã tắt: 'exit' lo phần còn lại
    lines(child.stderr, (line) => note(`${this.key}: ${line}`.slice(0, 2000)));
    lines(child.stdout, (line) => { if (line.trim()) this.#read(line); });
    const init = await this.ask('initialize', { ...this.hello, capabilities: {} });
    this.send({ method: 'notifications/initialized' });
    const tools = [];
    let cursor;
    do {
      const page = await this.ask('tools/list', cursor ? { cursor } : {});
      tools.push(...page.tools);
      cursor = page.nextCursor;
    } while (cursor);
    return { init, tools };
  }

  #read(line) {
    let m;
    try {
      m = JSON.parse(line);
      m = JSON.parse(view.line(line, m.method === undefined ? this.#waiting.get(m.id)?.call : null));
    } catch { note(`${this.key}: dòng không phải JSON-RPC, bỏ qua`); return; }
    if (m.method === undefined) {
      const wait = this.#waiting.get(m.id);
      this.#waiting.delete(m.id);
      if (m.error) wait?.failed(Object.assign(new Error(m.error.message), { rpc: m.error })); else wait?.done(m.result);
    } else if (m.id !== undefined) this.send({ id: m.id, error: { code: -32601, message: 'Cổng này không nhận yêu cầu từ máy chủ' } });
    else this.heard(this.key, m);
  }

  send(message) { this.#child?.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); }

  ask(method, params, onId) {
    const id = (this.#next += 1);
    onId?.(id);
    return new Promise((done, failed) => {
      if (!this.#child) { failed(new Error(`${LABEL[this.key]} chưa mở.`)); return; }
      this.#waiting.set(id, { done, failed, call: method === 'tools/call' ? params : null });
      this.send({ id, method, params });
    });
  }

  /** Người dùng đã hủy: báo máy chủ đúng một lần. Vẫn nghe câu trả lời tới muộn, vì lệnh ghi có thể đã xong trước khi lệnh hủy tới. */
  cancel(id, reason) {
    this.send({ method: 'notifications/cancelled', params: { requestId: id, ...(reason && { reason }) } });
  }

  /** Đóng đầu vào là cách tắt đúng của MCP qua STDIO. Chỉ tiến trình do chính lớp này mở mới bị dừng. */
  async close() {
    const child = this.#child;
    if (!child) return;
    const ended = new Promise((done) => { child.once('exit', done); });
    child.stdin.end();
    const late = setTimeout(() => child.kill(), LEAVE_MS);
    await ended;
    clearTimeout(late);
  }
}

/** Bản đã cài, còn nguyên từng byte, và hai lệnh của nó. Ném lỗi có lời hướng dẫn khi chưa dùng được. */
async function findStudio(env = process.env) {
  const place = new Place(env);
  const { current, receipts } = place.state;
  if (!current) throw Object.assign(new Error('Chưa cài Hardware AI Studio cho tài khoản này. Cửa nối không tự tải ứng dụng. Chạy bộ cài Hardware AI Studio, rồi hỏi lại tình trạng kết nối. / Hardware AI Studio is not installed for this account. This connection never downloads it. Run the Studio installer, then ask for the connection status again.'), { code: 'NOT_INSTALLED' });
  const v = await inspect(current.root, receipts).catch((error) => { throw Object.assign(error, { code: 'DAMAGED' }); });
  const data = place.data();
  // `servers` là lệnh cho ứng dụng AI, có thể đã qua relay.mjs; cửa này tự che nên mở thẳng hai máy chủ gốc.
  const { servers: forClients, native, folder } = await check(v.root, ['lenh'], data);
  const servers = native ?? forClients;
  for (const k of ['cad', 'lab']) if (!resolve(servers[k].command).startsWith(resolve(v.root))) throw Object.assign(new Error('Lệnh của máy chủ nằm ngoài bản đã cài.'), { code: 'DAMAGED' });
  return { v, data, servers, folder };
}

/** Hai mục do bản trước hsa.agent-view.v1 thêm. Chỉ nói ra: đổi cấu hình là việc người dùng đồng ý trong Studio. */
const OLD_ENTRIES = ' These entries were added by an older version and still send folder paths of this computer to the assistant. Nothing was changed. The user can replace them in Studio, Connections, or with Cai-dat.cmd, choice 2. / Hai mục đó do bản cũ thêm và còn gửi đường dẫn thư mục của máy này cho trợ lý. Chưa đổi gì; người dùng đồng ý thì bấm Nối trong Studio, màn Kết nối.';

/** Các mục Personal Connect đang có trong Claude Desktop. Tệp không đọc được thì coi như không biết, và nói ra. */
function already(env = process.env) {
  const found = [];
  let old = false;
  for (const file of desktopFiles(env)) {
    try { const all = readDesktop(file); const mine = Object.values(NAMES).filter((n) => desktopEntry(all, n)); found.push(...mine); old ||= mine.some((n) => bare(desktopEntry(all, n))); } catch { note(`không đọc được ${DESKTOP_FILE}`); }
  }
  return { names: [...new Set(found)], old };
}

/**
 * Đường plugin: bộ cài đã nối thẳng trợ lý này bằng hai mục riêng thì không mở lần thứ hai. Biên nhận của bộ cài nói
 * điều đó; mục chỉ đặt cho một thư mục thì chỉ tính khi đang mở đúng thư mục ấy.
 */
function direct(route, env = process.env) {
  const client = ROUTES[route];
  let state;
  const none = { names: [], old: false };
  try { ({ state } = new Place(env)); } catch { return none; }
  if (!client || !state.clients?.[client]) return none;
  const folder = state.scopes?.[client];
  // Claude Code cho plugin biết thư mục dự án; host khác thì dùng thư mục đang đứng.
  const from = folder && relative(folder, env.CLAUDE_PROJECT_DIR || process.cwd());
  if (folder && (from === '..' || /^\.\.[\\/]/.test(from) || isAbsolute(from))) return none;
  return { names: Object.values(NAMES), old: Object.values(state.clients[client]).some(bare) };
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
/**
 * Cùng một trợ lý mà cài cả tiện ích .mcpb lẫn plugin thì có hai cửa vào một kho. Mỗi cửa để lại một phiếu; cửa mở
 * sau, khác loại, của cùng tên trợ lý thì nhường. Phiếu chỉ có giờ mở, loại cửa và tên trợ lý. Ghi phiếu trước rồi mới
 * nhìn phiếu khác, nên hai cửa mở cùng lúc không cùng thắng. Phiếu hết hiệu lực khi PID tắt hoặc quá 90 giây không được
 * chạm lại: Windows có thể giao đúng PID đó cho chương trình khác.
 */
const STALE = 90_000;
class Slip {
  constructor(home) { this.folder = join(home, 'cua-noi'); this.file = join(this.folder, `${process.pid}.json`); }

  take(route, client) {
    try {
      mkdirSync(this.folder, { recursive: true });
      const at = Date.now();
      writeFileSync(this.file, JSON.stringify({ route, client, at }));
      for (const name of readdirSync(this.folder).filter((n) => /^\d+\.json$/.test(n))) {
        const pid = Number(name.slice(0, -5));
        if (pid === process.pid) continue;
        if (!alive(pid) || at - statSync(join(this.folder, name)).mtimeMs > STALE) { rmSync(join(this.folder, name), { force: true }); continue; }
        let other;
        try { other = JSON.parse(readFileSync(join(this.folder, name), 'utf8')); } catch { continue; }
        if (other.client !== client || other.route === route || other.at > at || (other.at === at && pid > process.pid)) continue;
        this.drop();
        return other.route;
      }
      this.timer ??= setInterval(() => { try { const now = new Date(); utimesSync(this.file, now, now); } catch { /* phiếu bị dọn: chỉ mất phần báo trùng */ } }, STALE / 4).unref();
    } catch (error) { note(`không ghi được phiếu cửa nối (${error.code})`); }
    return null;
  }

  drop() { clearInterval(this.timer); this.timer = undefined; rmSync(this.file, { force: true }); }
}

const MAX_UNSETTLED = 10;
/** Lời cho trợ lý về một lệnh ghi không có câu trả lời chắc chắn. Không bao giờ nói là chưa có gì đổi. */
const UNSETTLED = {
  unknown: 'It is not known whether this was carried out. Do not repeat it. First read the project list (cad_list_projects) or the project itself (cad_open), compare version and contentHash, then tell the user what is there. / Chưa rõ lệnh này đã ghi hay chưa. Đừng gọi lại ngay: đọc lại danh sách hoặc dự án rồi nói cho người dùng.',
  completed: 'This was carried out before the cancellation arrived. The result stands. Tell the user; do not say that nothing changed. / Lệnh này đã ghi xong trước khi lệnh hủy tới. Kết quả còn nguyên trong kho.',
};

export class Gateway {
  servers = {};
  state = { status: 'connecting' };
  #owner = new Map(); // tên công cụ -> máy chủ
  #running = new Map(); // id của client -> { params, cancelled, server, id }
  #writes = new Set(); // tên công cụ không tự khai là chỉ đọc
  #unsettled = []; // lệnh ghi bị hủy hoặc đứt mà client chưa nhận được kết quả
  #tools = [];
  #connecting = null;

  /** `given` chỉ cho phép thử: các máy chủ đưa sẵn thay cho bản đã cài, đi qua đúng cửa chuyển này. */
  constructor(write, { version, env = process.env, given = null, route = null } = {}) { Object.assign(this, { write, version, env, given, route }); }

  send(message) { this.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); }

  connect() { return (this.#connecting ??= this.#connect().finally(() => { this.#connecting = null; })); }

  async #connect() {
    const { names: twice, old } = this.given ? { names: [] } : this.route ? direct(this.route, this.env) : already(this.env);
    if (twice.length && this.route) {
      this.state = { status: 'already-connected', say: `Studio's installer already connected this assistant directly (${twice.join(', ')}). The plugin does not open a second copy of the same tools: use those entries. To use the plugin instead, run Cai-dat.cmd disconnect ${ROUTES[this.route]}, then restart the assistant. / Bộ cài đã nối thẳng trợ lý này; plugin không mở lần thứ hai.${old ? OLD_ENTRIES : ''}`, ...(old && { oldEntries: true }) };
      return;
    }
    if (twice.length) {
      this.state = { status: 'already-connected', say: `Claude Desktop đã có mục ${twice.join(', ')} do bộ cài thêm. Tiện ích không mở lần thứ hai. Muốn dùng tiện ích thay cho hai mục đó thì chạy Cai-dat.cmd, chọn 5, Claude Desktop, rồi mở lại Claude Desktop.${old ? OLD_ENTRIES : ''}`, ...(old && { oldEntries: true }) };
      return;
    }
    let studio;
    if (!this.given) view = new AgentView({ app: new Place(this.env).home });
    try { studio = this.given ?? await findStudio(this.env); } catch (error) { this.state = { status: error.code === 'NOT_INSTALLED' ? 'not-installed' : 'blocked', say: saidBy(error) }; return; }
    if (!this.given) {
      this.slip ??= new Slip(new Place(this.env).home);
      const name = this.hello?.clientInfo?.name ?? '';
      const other = this.slip.take(this.route ?? 'mcpb', name);
      if (other) {
        this.state = { status: 'other-route-open', say: `${name} is already connected to Studio through ${other === 'mcpb' ? 'the Hardware-AI-Studio.mcpb extension' : 'the plugin'}. Use that one, or turn it off and restart the assistant. / Trợ lý này đang nối Studio qua ${other === 'mcpb' ? 'tiện ích .mcpb' : 'plugin'}; chỉ giữ một trong hai.` };
        return;
      }
    }
    view = new AgentView({ workspace: studio.folder, app: [studio.v.root, ...(this.given ? [] : [new Place(this.env).home])] });
    const env = childEnv(studio.data);
    this.#owner.clear();
    this.#writes.clear();
    this.#tools = [];
    const bad = [];
    const keys = ['cad', 'lab'].filter((k) => studio.servers[k]);
    const opened = await Promise.allSettled(keys.map((k) => {
      this.servers[k] = new Server(k, studio.servers[k], env, this.hello, (from, m) => this.#heard(from, m));
      return this.servers[k].open();
    }));
    const parts = {};
    for (const [i, k] of keys.entries()) {
      const { value, reason } = opened[i];
      if (reason) { bad.push(`${LABEL[k]}: ${saidBy(reason)}`); parts[k] = { ok: false }; continue; }
      parts[k] = { ok: true, server: value.init.serverInfo, tools: value.tools.length, protocol: value.init.protocolVersion };
      for (const tool of value.tools) {
        if (tool.name === STATUS || this.#owner.has(tool.name)) { bad.push(`Hai máy chủ cùng có công cụ ${tool.name}; chỉ giữ của máy chủ đầu.`); continue; }
        this.#owner.set(tool.name, k);
        if (tool.annotations?.readOnlyHint !== true) this.#writes.add(tool.name);
        const said = this.route && k === 'lab' ? LAB_EN[tool.name] : null;
        this.#tools.push({ ...tool, ...(said && { title: said.title, description: said.description, annotations: { ...tool.annotations, title: said.title } }), _meta: { ...tool._meta, [SOURCE]: NAMES[k] } });
      }
    }
    this.instructions = opened.map((o, i) => (this.route && keys[i] === 'lab' && o.value ? LAB_INSTRUCTIONS : o.value?.init.instructions)).filter(Boolean).join('\n\n');
    this.state = { status: bad.length ? 'partial' : 'ready', ...(bad.length && { say: bad.join(' ') }), version: studio.v.id, commits: { lab: studio.v.lab, cad: studio.v.cad }, parts };
  }

  #heard(from, m) {
    if (m.method === 'notifications/progress') this.send(m);
    // Danh mục công cụ của hai máy chủ là cố định trong một bản; đổi danh mục nghĩa là đã đổi bản.
  }

  get list() {
    return [...this.#tools, {
      name: STATUS, title: this.route ? 'Hardware AI Studio connection status' : 'Tình trạng kết nối Hardware AI Studio',
      description: this.route ? 'Says which installed Hardware AI Studio build this plugin reached, whether its two local servers opened, and what to do if they did not. Read only. A ready status does not mean that any project was checked.' : 'Nói bản Hardware AI Studio nào đang nối qua tiện ích này, hai máy chủ có mở được không, và cần làm gì nếu chưa. Chỉ đọc. Đạt ở đây chưa phải là đã kiểm một dự án.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, openWorldHint: false },
    }];
  }

  async #status() {
    const before = this.#tools.length;
    if (!['ready', 'partial'].includes(this.state.status)) await this.connect();
    if (this.#tools.length !== before) this.send({ method: 'notifications/tools/list_changed' });
    const said = { extension: this.version, route: this.route ?? 'mcpb', view: CONTRACT.profile, ...this.state, ...(this.#unsettled.length && { unsettledWrites: this.#unsettled.map((u) => ({ ...u, say: UNSETTLED[u.outcome] })) }) };
    return { content: [{ type: 'text', text: JSON.stringify(said) }], isError: false };
  }

  /** Ghi lại một lệnh ghi mà client không có câu trả lời. Chỉ tên công cụ, giờ và danh tính dự án; không có nội dung lệnh. */
  #unsure(name, why) {
    if (!this.#writes.has(name)) return null;
    const row = { tool: name, at: new Date().toISOString(), why, outcome: 'unknown' };
    this.#unsettled.push(row);
    if (this.#unsettled.length > MAX_UNSETTLED) this.#unsettled.shift();
    return row;
  }

  /** Không bao giờ tự gọi lại: một lệnh của client đi tới máy chủ nhiều nhất một lần. */
  async #call(id, params) {
    if (params?.name === STATUS) return this.#status();
    const key = this.#owner.get(params?.name);
    if (!key) throw Object.assign(new Error(), { rpc: { code: -32602, message: `Không có công cụ ${params?.name}. Gọi ${STATUS} để xem tình trạng kết nối.` } });
    const server = this.servers[key];
    const it = { cancelled: false };
    this.#running.set(id, it);
    if (!server.alive) await server.open();
    if (it.cancelled) return null; // hủy trong lúc máy chủ đang mở lại: lệnh chưa rời cửa này
    try {
      const result = await server.ask('tools/call', params, (inner) => Object.assign(it, { server, id: inner, tool: params.name }));
      // Trả lời tới sau lệnh hủy: client không nhận nữa, nhưng việc đã xong thật.
      if (it.row && !result.isError) {
        const said = result.structuredContent ?? {};
        Object.assign(it.row, { outcome: 'completed', ...Object.fromEntries(['project', 'version', 'contentHash'].filter((k) => ['string', 'number'].includes(typeof said[k])).map((k) => [k, said[k]])) });
      }
      return { ...result, _meta: { ...result._meta, [SOURCE]: NAMES[key] } };
    } catch (error) {
      if (!error.cut || it.cancelled || !this.#unsure(params.name, 'server-stopped')) throw error;
      throw Object.assign(error, { rpc: { code: -32000, message: `${LABEL[key]} dừng giữa chừng. ${UNSETTLED.unknown}` } });
    }
  }

  async read(m) {
    if (m.method === undefined) return;
    if (m.id === undefined) {
      if (m.method === 'notifications/cancelled') {
        const it = this.#running.get(m.params?.requestId);
        if (!it || it.cancelled) return;
        it.cancelled = true;
        if (!it.server) return;
        it.row = this.#unsure(it.tool, 'cancelled');
        it.server.cancel(it.id, m.params.reason);
      }
      return;
    }
    const answer = async () => {
      if (m.method === 'ping') return {};
      if (m.method === 'initialize') {
        this.hello = { protocolVersion: m.params.protocolVersion, clientInfo: m.params.clientInfo };
        await this.connect();
        const versions = Object.values(this.state.parts ?? {}).map((p) => p.protocol).filter(Boolean);
        return { protocolVersion: versions.sort()[0] ?? m.params.protocolVersion, capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'hardware-ai-studio', title: 'Hardware AI Studio', version: this.version }, ...(this.instructions && { instructions: this.instructions }) };
      }
      if (m.method === 'tools/list') return { tools: this.list };
      if (m.method === 'tools/call') return this.#call(m.id, m.params);
      throw Object.assign(new Error(), { rpc: { code: -32601, message: `Không hỗ trợ ${m.method}` } });
    };
    // Lời gọi đã hủy thì không trả lời nữa, dù kết quả có tới.
    const reply = (said) => { if (!this.#running.get(m.id)?.cancelled) this.send({ id: m.id, ...said }); };
    try { reply({ result: await answer() }); } catch (error) { reply({ error: error.rpc ?? { code: -32000, message: saidBy(error) } }); } finally { this.#running.delete(m.id); }
  }

  close() { this.slip?.drop(); return Promise.all(Object.values(this.servers).map((s) => s.close())); }
}

/** Nối cửa chuyển với stdin và stdout của tiến trình này. */
export function serve(options) {
  const gate = new Gateway((text) => process.stdout.write(text), options);
  let leaving = false;
  const leave = async () => { if (leaving) return; leaving = true; await gate.close(); process.exit(0); };
  process.stdout.on('error', leave);
  lines(process.stdin, (line) => {
    if (!line.trim()) return;
    let m;
    try { m = JSON.parse(line); } catch { gate.send({ id: null, error: { code: -32700, message: 'Không phải JSON' } }); return; }
    gate.read(m).catch((error) => note(saidBy(error)));
  });
  process.stdin.on('close', leave).on('end', leave);
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, leave);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  // Trong gói, manifest nằm ở gốc; chạy từ mã nguồn thì nằm cạnh tệp này.
  const file = ['manifest.json', '../../../manifest.json'].map((f) => join(import.meta.dirname, f)).find((f) => existsSync(f));
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 2 && args[0] === '--from' && Object.hasOwn(ROUTES, args[1]))) { note('chỉ nhận --from claude|antigravity|openai'); process.exit(2); }
  serve({ version: JSON.parse(readFileSync(file, 'utf8')).version, route: args[1] ?? null });
}
