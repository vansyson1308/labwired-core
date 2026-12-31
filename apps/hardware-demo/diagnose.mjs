// SPDX-License-Identifier: MIT
// Kiểm tra bản đang chạy. Màn hình, Doctor và Verify cùng dùng tệp này nên không nói khác nhau.
//
// Hai mã SHA lấy từ biên nhận mà bộ cài ghi lúc dựng xong, tìm theo mã của SHA256SUMS trong đúng
// thư mục đang chạy; không hỏi git, không đọc checkout nào. Không có biên nhận thì "chưa xác định",
// và lời của gói trong release-manifest.json đứng ở dòng riêng, không được nâng thành đã đối chiếu.
// Báo cáo chỉ ghép từ mã băm, ngày giờ và chữ cố định trong tệp này. Đường dẫn, tên người dùng,
// tên dự án, tên client tự khai và câu lỗi nguyên văn không bao giờ đi vào đó.
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { atWork } from './at-work.mjs';
import { lastWrites } from './clients.mjs';
import { installHome, packageRoot } from './layout.mjs';

export const CLIENT = { claude: 'Claude Code', desktop: 'Claude Desktop', codex: 'Codex CLI', tay: 'không dùng AI, tự nhập số' };
const UNKNOWN = 'chưa xác định';
/** Hồ sơ mẫu để rời từng tệp: ứng dụng không mang ZIP nào trong mình, ai cũng mở ra đọc được. */
const SAMPLE = join(import.meta.dirname, 'ho-so-mau');
const SHA = /^[0-9a-f]{40}$/;
const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/**
 * Bản cài ở `root`. `lab` và `cad` chỉ có khi biên nhận của bộ cài nói đúng về thư mục này. `declared`
 * là lời của chính gói trong release-manifest.json, ai sửa gói cũng sửa được: luôn đứng riêng.
 */
export function installed(root = packageRoot, home = installHome()) {
  const none = { version: null, lab: null, cad: null, build: null, declared: null, from: root ? 'none' : 'source' };
  const m = root && read(join(root, 'release-manifest.json'));
  if (!m) return none;
  let build = null;
  try { build = createHash('sha256').update(readFileSync(join(root, 'SHA256SUMS'))).digest('hex'); } catch { /* thiếu tệp: không biết */ }
  const version = /^[\w.-]{1,30}$/.test(m.version ?? '') ? m.version : null;
  const declared = SHA.test(m.labwired?.sha) && SHA.test(m.cad3d?.sha) ? { lab: m.labwired.sha, cad: m.cad3d.sha } : null;
  const receipt = read(join(home, 'ca-nhan.json'))?.receipts?.[build];
  if (!receipt) return { ...none, version, build, declared };
  const same = SHA.test(receipt.lab) && SHA.test(receipt.cad) && receipt.lab === m.labwired?.sha && receipt.cad === m.cad3d?.sha;
  return same ? { version, lab: receipt.lab, cad: receipt.cad, build, declared, from: 'receipt', at: receipt.at } : { ...none, version, build, declared, from: 'conflict', receipt: SHA.test(receipt.lab) && SHA.test(receipt.cad) ? { lab: receipt.lab, cad: receipt.cad } : null };
}

/** Client nối lần gần nhất bằng bộ cài. Biên nhận cũ không ghi lần nào gần hơn: chỉ nhận khi có đúng một. */
export function connected(home = installHome()) {
  const state = read(join(home, 'ca-nhan.json'));
  const names = Object.keys(state?.clients ?? {}).filter((n) => Object.hasOwn(CLIENT, n));
  return names.includes(state?.chosen) ? state.chosen : names.length === 1 ? names[0] : null;
}

/** Ghép vài tệp nhỏ, tên ASCII, thành một ZIP không nén, cho plate-studio đọc. */
export function pack(files) {
  const heads = [];
  const parts = [];
  let at = 0;
  for (const [name, data] of files) {
    const common = Buffer.alloc(26); // phần giống nhau của hai bản ghi: từ "version needed" tới "extra length"
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x21, 8); // 1980-01-01
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    heads.push(Buffer.from('504b01021400', 'hex'), common, tail, Buffer.from(name, 'latin1'));
    const local = [Buffer.from('504b0304', 'hex'), common, Buffer.from(name, 'latin1'), data];
    parts.push(...local);
    at += local.reduce((n, b) => n + b.length, 0);
  }
  const head = Buffer.concat(heads);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(head.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, head, end]);
}

/**
 * plate-studio có thật sự đối chiếu được trace không: thử một hồ sơ mẫu với đúng trace, rồi với
 * trace sai một byte. Bản cũ bỏ qua tham số trace nên phép thứ nhất không có câu xác nhận.
 * @returns {Promise<'yes'|'no'|'unknown'>}
 */
export async function traceCheck(verifier, folder) {
  try {
    const trace = join(SAMPLE, 'segment-tu-nhap.json');
    const wrong = join(folder, 'trace-sai-mot-byte.json');
    mkdirSync(folder, { recursive: true });
    const zip = join(folder, 'ho-so-mau.zip');
    writeFileSync(zip, pack(readdirSync(join(SAMPLE, 'goi')).map((name) => [name, readFileSync(join(SAMPLE, 'goi', name))])));
    writeFileSync(wrong, Buffer.concat([readFileSync(trace), Buffer.from('\n')]));
    const run = (file) => new Promise((done, failed) => {
      execFile(verifier, ['verify', zip, file], { timeout: 60000, windowsHide: true, encoding: 'utf8' }, (error) => (error && typeof error.code !== 'number' ? failed(error) : done(error?.code ?? 0)));
    });
    const [good, bad] = await Promise.all([run(trace), run(wrong)]);
    return good === 0 && bad !== 0 ? 'yes' : 'no';
  } catch { return 'unknown'; }
}

/** Sổ nhỏ cạnh kho: mã kho ngẫu nhiên, lần tự kiểm, lần hỏi client, lỗi gần nhất. */
export class Notes {
  constructor(place) { this.file = join(place.root, 'chan-doan.json'); this.root = place.root; }
  get all() { return read(this.file) ?? {}; }
  /** Đọc lại rồi mới ghi, vì ứng dụng và bộ cài cùng ghi vào đây. Không ghi được thì thôi. */
  put(changes) {
    const next = { schema: 'hardware-studio.diagnosis', version: 1, ...this.all, ...changes };
    try {
      mkdirSync(this.root, { recursive: true });
      writeFileSync(`${this.file}.moi`, `${JSON.stringify(next, null, 2)}\n`);
      renameSync(`${this.file}.moi`, this.file);
      return true;
    } catch { return false; }
  }
  /** Mã ẩn danh: số ngẫu nhiên, không suy ra được từ đường dẫn hay tên người. */
  storeId() {
    const { store } = this.all;
    if (/^kho-[0-9a-f]{8}$/.test(store ?? '')) return store;
    const made = `kho-${randomBytes(4).toString('hex')}`;
    return this.put({ store: made }) ? made : null;
  }
}

const WHERE = {
  '/api/drawing': 'nhận ảnh bản vẽ', '/api/package': 'kiểm hồ sơ', '/api/trace': 'đối chiếu trace', '/api/check': 'kiểm hồ sơ', '/api/export': 'xuất hồ sơ', '/api/travel': 'xuất hồ sơ hành trình', '/api/revision': 'lưu mốc', '/api/create': 'tạo dự án',
  '/api/self-test': 'tự kiểm MCP', '/api/client': 'hỏi client', '/api/ready': 'kiểm cách làm', '/api/import': 'nhập kho cũ', '/api/run': 'chạy firmware', 'part:lab': 'máy chủ Mạch Lab', 'part:store': 'máy chủ CAD3D', 'part:cad': 'CAD3D của bài mẫu', 'part:files': 'tệp của bản cài', setup: 'bộ cài',
};
const CODE = {
  lost: 'mất tiến trình', error: 'lỗi khi chạy', missing: 'thiếu tệp', disk: 'không ghi được xuống đĩa', verifier: 'không chạy được plate-studio verify', gone: 'không còn tệp', altered: 'tệp đã đổi', outdated: 'thiếu khả năng', test: 'có bước không đạt', crash: 'lỗi chưa lường trước',
  approval_required: 'chưa được duyệt', stale_approval: 'duyệt đã cũ', conflict: 'có người vừa sửa', restarted: 'chủ kho vừa mở lại', 'other-store': 'cổng CAD3D thuộc kho khác',
};
const word = (map, key) => (Object.hasOwn(map, key) ? map[key] : 'loại khác');
const at = (time) => (Number.isNaN(Date.parse(time)) ? 'không rõ lúc nào' : `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`);

/** Ghi lỗi gần nhất: chỉ mã và chỗ, không ghi câu lỗi vì trong đó có thể có đường dẫn. */
export const lastError = (notes, where, code) => notes.put({ error: { where, code: Object.hasOwn(CODE, code) ? code : 'other', at: new Date().toISOString() } });

/**
 * Từng dòng của báo cáo: [tên, sắc thái, câu].
 * @param {object} d `installed()`, `intact`, `way`, `app` ('open'|'closed'), `parts`, `config`, `test`, `write`, `loaded`, `trace`, `motion`, `store`, `error`
 */
export function rows(d) {
  const from = {
    receipt: 'Biên nhận của bộ cài cho đúng thư mục đang chạy, khớp release-manifest.json', none: 'Không có biên nhận nào của bộ cài cho thư mục đang chạy', conflict: 'Biên nhận và release-manifest.json nói khác nhau', source: 'Chạy từ mã nguồn, không phải bản cài',
  }[d.from];
  const pair = (p) => `labwired-core ${p.lab}, cad3d ${p.cad}`;
  const declared = !d.declared ? ['', UNKNOWN] : {
    receipt: ['good', 'Trùng với biên nhận'],
    none: ['', `${pair(d.declared)}. Đây là lời của chính gói, chưa đối chiếu với biên nhận nào`],
    conflict: ['bad', `MÂU THUẪN. Gói khai ${pair(d.declared)}. Biên nhận ghi ${d.receipt ? pair(d.receipt) : 'mã không đọc được'}. Chưa kết luận bên nào đúng`],
  }[d.from] ?? ['', UNKNOWN];
  const part = (k) => ({ ready: 'sẵn sàng', starting: 'đang mở', waiting: 'đang chờ' }[d.parts?.[k]] ?? (d.parts?.[k] ? 'không chạy' : UNKNOWN));
  const both = d.parts?.lab === 'ready' && d.parts?.store === 'ready';
  const client = CLIENT[d.way];
  const config = !client || d.way === 'tay' ? ['', 'Không áp dụng, chưa chọn client AI'] : !d.config ? ['', 'Chưa hỏi'] : {
    same: ['good', `${d.way === 'desktop' ? 'Đã ghi đúng hai mục vào tệp cấu hình. Ghi rồi chưa có nghĩa là Claude Desktop đã nạp' : `${client} đọc đúng hai mục`}, kiểm ${at(d.config.at)}`],
    none: ['bad', `Chưa có hai mục, kiểm ${at(d.config.at)}`], other: ['bad', `Có mục trỏ sang chỗ khác, kiểm ${at(d.config.at)}`], unknown: ['bad', `Không đọc được, kiểm ${at(d.config.at)}`], absent: ['bad', `Không thấy client này trên máy, kiểm ${at(d.config.at)}`],
  }[d.config.status] ?? ['', UNKNOWN];
  const stale = d.test && d.test.build !== d.build;
  const wrote = d.write && Object.hasOwn(CLIENT, d.write.client) ? d.write : null;
  return [
    ['Ứng dụng', '', d.version ?? UNKNOWN],
    ['labwired-core', '', d.lab ?? UNKNOWN],
    ['cad3d', '', d.cad ?? UNKNOWN],
    ['Biết hai mã từ đâu', d.from === 'receipt' ? 'good' : d.from === 'source' ? '' : 'bad', from],
    ['Gói tự khai', ...declared],
    ['Tệp của bản cài', { yes: 'good', no: 'bad' }[d.intact] ?? '', { yes: 'Còn nguyên từng byte', no: 'THIẾU hoặc ĐÃ ĐỔI', checking: 'Đang so' }[d.intact] ?? UNKNOWN],
    ['Đối chiếu trace', { yes: 'good', no: 'bad' }[d.trace] ?? '', { yes: 'Làm được. Đã thử hồ sơ mẫu với đúng trace và với trace sai một byte', no: 'plate-studio của bản này KHÔNG đối chiếu được trace' }[d.trace] ?? 'Chưa thử'],
    ['Chuyển động', { yes: 'good', partial: 'bad' }[d.motion] ?? '', { yes: 'CAD3D của bản này có hsa.motion/v1', partial: 'CAD3D của bản này khai chuyển động nhưng thiếu phần cần dùng', no: 'CAD3D của bản này chưa có chuyển động. Đây không phải lỗi: thiết kế đứng yên dùng như thường' }[d.motion] ?? 'Chưa đọc được kho'],
    ['Client đã chọn', '', client ?? 'Chưa chọn'],
    ['1. Ứng dụng đã mở', d.app === 'open' ? 'good' : '', { open: 'Đang mở', other: 'Đang mở, nhưng là một bản khác' }[d.app] ?? 'Không mở'],
    ['2. Cấu hình client', ...config],
    ['3. Hai MCP', both ? 'good' : d.parts ? 'bad' : '', `CAD3D ${part('store')}; Mạch Lab ${part('lab')}`],
    ['   Lần tự kiểm', !d.test || stale ? '' : d.test.ok ? 'good' : 'bad', !d.test ? 'Chưa kiểm lần nào' : `${d.test.ok ? 'Đạt' : 'KHÔNG đạt'} lúc ${at(d.test.at)}${stale ? ', với một bản khác; chưa kiểm bản này' : ''}. Do ứng dụng hoặc bộ cài gọi, không phải client thật`],
    ['4. Client thật', wrote ? 'good' : '', `${wrote ? `Có việc ghi vào kho lúc ${at(wrote.at)} mang tên ${CLIENT[wrote.client]}, theo lời tự khai` : 'Chưa thấy dấu ghi nào trong kho; việc chỉ đọc không để dấu'}. ${{ yes: 'Đang có một chương trình ngoài mở MCP của CAD3D, chưa biết là chương trình nào', no: 'Lúc này không chương trình ngoài nào mở MCP của CAD3D' }[d.loaded] ?? 'Chưa xem có chương trình ngoài nào mở MCP không'}`],
    ['OWNER_CONNECTED', '', 'Không tự kết luận. Chỉ chủ máy xác nhận, sau khi client thật trả lời đủ bốn công cụ chỉ đọc'],
    ['Kho', '', /^kho-[0-9a-f]{8}$/.test(d.store ?? '') ? d.store : UNKNOWN],
    ['Lỗi gần nhất', '', d.error ? `${word(CODE, d.error.code)}, ở ${word(WHERE, d.error.where)}, ${at(d.error.at)}` : 'Chưa ghi nhận lỗi nào'],
  ];
}
export const reportText = (d) => `Hardware Studio AI, kiểm tra bản đang chạy\nKiểm lúc: ${at(d.at)}\n${rows(d).map(([k, , v]) => `${k}: ${v}`).join('\n')}\n`;

/** Kết quả hỏi client, gộp thành một chữ. */
export function configOf(seen) {
  if (!seen) return null;
  if (!seen.installed) return { status: 'absent', at: seen.at };
  const all = Object.values(seen.servers).map((s) => s.status);
  return { status: ['same', 'none'].find((s) => all.every((a) => a === s)) ?? (all.includes('unknown') ? 'unknown' : 'other'), at: seen.at };
}

/** Lời CAD3D đang chạy khai về chuyển động, một chữ; null là chưa đọc được. */
export const motionOf = (m) => (!m ? null : m.ok ? 'yes' : m.there ? 'partial' : 'no');

/** Phần sống trong ứng dụng đang mở. */
export class Diagnosis extends EventEmitter {
  #trace = null;
  #loaded = null;
  #busy = false;
  constructor({ studio, workshop, connect, verifier }) {
    super();
    Object.assign(this, { studio, workshop, connect, verifier, notes: new Notes(workshop.place), install: installed(), at: null });
    this.store = this.notes.storeId();
    let test = null;
    connect.on('change', () => {
      if (connect.test?.at && connect.test !== test) {
        ({ test } = connect);
        this.notes.put({ test: { ok: test.ok, at: test.at, build: this.install.build } });
        if (!test.ok) this.error('/api/self-test', 'test');
      }
      for (const [name, seen] of Object.entries(connect.clients)) this.#asked(name, seen);
    });
    const was = {};
    studio.on('change', () => {
      for (const [k, { status }] of Object.entries(studio.parts)) {
        if (was[k] !== status && ['lost', 'error', 'missing'].includes(status)) this.error(`part:${k}`, status);
        was[k] = status;
      }
    });
  }

  #told = {};
  #asked(name, seen) {
    if (this.#told[name] === seen.at) return;
    this.#told[name] = seen.at;
    this.notes.put({ clients: { ...this.notes.all.clients, [name]: { ...configOf(seen), build: this.install.build } } });
  }

  error(where, code) { lastError(this.notes, where, code); }

  /** Bấm hoặc mở màn thì mới thử, vì phép thử trace chạy verifier hai lần. */
  async run() {
    if (this.#busy) return {};
    this.#busy = true;
    try {
      const own = ['cad', 'store'].map((n) => this.studio.pidOf(n)).filter(Boolean);
      const way = this.#way;
      const asked = Object.hasOwn(this.connect.clients, way) || way === 'tay' || !way ? null : this.connect.check({ client: way }).catch(() => {});
      const [trace] = await Promise.all([traceCheck(this.verifier, join(this.studio.home, 'chan-doan')), asked]);
      // Sau khi hỏi client: `claude mcp get` tự mở thử hai MCP, không được tính là chương trình ngoài.
      const who = await atWork({ own, ports: [] });
      this.#trace = trace;
      this.#loaded = who === null ? 'no' : who.startsWith('không kiểm được') ? null : 'yes';
      this.at = new Date().toISOString();
    } finally { this.#busy = false; this.emit('change'); }
    return {};
  }

  /** Chọn trong ứng dụng thì theo đó; chưa chọn thì theo client đã nối bằng bộ cài. */
  get #way() { return this.connect.way ?? connected(); }

  get data() {
    const { parts } = this.studio;
    const way = this.#way;
    const kept = this.notes.all;
    const config = configOf(this.connect.clients[way]) ?? (kept.clients?.[way]?.build === this.install.build ? kept.clients[way] : null);
    const writes = Object.entries(lastWrites(this.workshop.projects)).map(([client, w]) => ({ client, at: w.at })).sort((a, b) => (a.at < b.at ? 1 : -1));
    return {
      ...this.install, at: this.at ?? new Date().toISOString(), way, app: 'open', parts: { lab: parts.lab.status, store: parts.store.status }, intact: { ready: 'yes', waiting: 'checking', starting: 'checking', source: null }[parts.files.status] ?? (parts.files.status ? 'no' : null),
      config, test: kept.test ?? null, write: writes[0] ?? null, loaded: this.#loaded, motion: motionOf(this.workshop.motion), trace: this.#trace, store: this.store, error: kept.error ?? null,
    };
  }
  /** Chưa chạy lần nào thì trang chưa có gì để hiện. */
  get state() { return this.at ? { at: this.at, busy: this.#busy, rows: rows(this.data), text: reportText(this.data) } : { at: null, busy: this.#busy }; }
}
