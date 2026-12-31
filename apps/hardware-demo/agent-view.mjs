// SPDX-License-Identifier: MIT
// hsa.agent-view.v1: bỏ đường dẫn của máy này khỏi những gì ứng dụng AI nhận được. Bảng quy tắc do agent CAD giữ;
// agent-view-v1.mjs là bản chép của ../connect/docs/agent-view/hsa.agent-view.v1.json. Phần tệp này làm thêm ở BEYOND.
//
// Mọi thứ làm trên chữ của dòng JSON, chỉ thay đúng những chuỗi phải thay. Vì vậy 14.0 vẫn là 14.0, thứ tự khóa và
// ảnh vẫn nguyên từng byte. Tệp này không đọc kho, không mở mạng.
import { realpathSync } from 'node:fs';
import { CONTRACT } from './agent-view-v1.mjs';

export { CONTRACT };

/**
 * Đi qua một đoạn JSON hợp lệ và thay chuỗi. `change(path, value)` trả chuỗi mới, hoặc undefined để giữ nguyên từng byte.
 * `raw(path)` đúng thì chuỗi ở đó không được đọc, dành cho ảnh.
 */
export function edit(json, change, skip = () => false) {
  const out = [];
  let kept = 0;
  let at = 0;
  const blank = () => { while (at < json.length && ' \t\r\n'.includes(json[at])) at += 1; };
  const string = () => {
    const from = at;
    for (at += 1; ; at += 1) {
      at = json.indexOf('"', at);
      if (at < 0) throw new SyntaxError('chuỗi không có dấu đóng');
      let slashes = 0;
      while (json[at - 1 - slashes] === '\\') slashes += 1;
      if (slashes % 2 === 0) break;
    }
    at += 1;
    return from;
  };
  const value = (path) => {
    blank();
    const c = json[at];
    if (c === '"') {
      const from = string();
      if (skip(path)) return;
      const was = JSON.parse(json.slice(from, at));
      const now = change(path, was);
      if (now !== undefined && now !== was) { out.push(json.slice(kept, from), JSON.stringify(now)); kept = at; }
    } else if (c === '{' || c === '[') {
      const end = c === '{' ? '}' : ']';
      at += 1;
      blank();
      for (let i = 0; json[at] !== end; i += 1) {
        if (at >= json.length) throw new SyntaxError('thiếu dấu đóng');
        let key = i;
        if (c === '{') { const from = string(); key = JSON.parse(json.slice(from, at)); blank(); at += 1; }
        value([...path, key]);
        blank();
        if (json[at] === ',') { at += 1; blank(); }
      }
      at += 1;
    } else while (at < json.length && !',]} \t\r\n'.includes(json[at])) at += 1;
  };
  value([]);
  return out.length ? out.join('') + json.slice(kept) : json;
}

/** Những gì lớp này làm thêm ngoài bảng chung. Bảng luôn thắng khi cả hai nói về cùng một chỗ. */
export const BEYOND = {
  spellings: 'As in the table, and also: any run of \\ between two names, \\uXXXX, a single character percent-encoded or in decomposed Unicode, and any case for Windows folders.',
  others: 'A string of an answer that no row speaks of gets `places`, except the texts under `design` and any text that stands word for word in the arguments of the same call. Measured on all 38 tools of the pinned build, this changes nothing; it is there for a field that a later build may add.',
  design: ['/name', '/label', '/projects/*/name', '/revision/name', '/revision/note', '/revisions/*/name', '/revisions/*/note', '/recentChanges/*/what', '/error/last/what', '/trace/label', '/traces/*/label', '/draft/**', '/figures/**', '/startingValues/**', '/valueOrigins/**', '/evaluation/**', '/changedFigures/**'],
  loopback: 'An address of the workbench (`page`, `url`, `…Url`) that is not http://127.0.0.1:PORT/ becomes <not-local>. The pinned build has none. Nothing is ever fetched.',
  handshake: 'Strings of initialize, tools/list and every other result get `places`.',
  stderr: 'As `places`; then every other absolute path becomes <path>. An assistant app may keep it in its log.',
};

const quote = (c) => c.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const hex = (n, width) => n.toString(16).padStart(width, '0').replace(/[a-f]/g, (d) => `[${d}${d.toUpperCase()}]`);
const units = (c) => [...Array(c.length)].map((_, i) => `\\\\+u${hex(c.charCodeAt(i), 4)}`).join('');
const percent = (c) => [...Buffer.from(c)].map((b) => `%${hex(b, 2)}`).join('');
/** Một ký tự của đường dẫn, dưới mọi cách viết đã biết. */
function letter(c) {
  if (/[\\/]/.test(c)) return '(?:\\\\+|/|%5[cC]|%2[fF]|\\\\+u005[cC])';
  if (/^[A-Za-z0-9]$/.test(c)) return c;
  const forms = [...new Set([c, c.normalize('NFD')])];
  return `(?:${[...forms.map(quote), ...forms.map(percent), ...forms.map(units)].join('|')})`;
}
/** Một thư mục đã biết. Chỉ khớp khi cả thư mục đứng đó: kho và kho2 là hai thư mục. */
function folder(path) {
  const text = [...path.normalize('NFC').replace(/[\\/]+$/, '')].map(letter).join('');
  return new RegExp(`${text}(?!${CONTRACT.boundaryOfAPlace})`, /^(?:[A-Za-z]:|\\\\)/.test(path) ? 'giu' : 'gu');
}

const ANY_PATH = new RegExp(CONTRACT.anyPath, 'u');
/** Cho nhật ký: chỉ bỏ đường dẫn, giữ lời quanh nó. Thà che dư chữ còn hơn để lại nửa tên thư mục. */
const IN_LOG = new RegExp(`(?:${CONTRACT.anyPath})[^"'“”‘’\`<>|*?\\r\\n]*?(?=:(?:\\s|$)|["'“”‘’\`<>|*?\\r\\n]|[.,;)\\]](?:\\s|$)|$)`, 'gu');

const parts = (pointer) => pointer.split('/').slice(1);
/** `*` khớp một mức, `**` khớp không hay nhiều mức. */
function fits(pattern, path) {
  const go = (i, j) => {
    if (i === pattern.length) return j === path.length;
    if (pattern[i] === '**') { for (let k = j; k <= path.length; k += 1) if (go(i + 1, k)) return true; return false; }
    return j < path.length && (pattern[i] === '*' || pattern[i] === String(path[j])) && go(i + 1, j + 1);
  };
  return go(0, 0);
}
const ROWS = CONTRACT.rows.map((r) => ({ ...r, parts: [...parts(r.pointer), ...(r.type.includes('any') ? ['**'] : [])] }));
const [PAGE, LOCAL] = [/^(?:page|url|\w+Url)$/, /^http:\/\/127\.0\.0\.1:\d{1,5}\//];
const DESIGN = BEYOND.design.map(parts);
const speaks = (row, tool) => row.tools.some((t) => t === '*' || t === tool || (t.endsWith('*') && tool.startsWith(t.slice(0, -1))));
const strings = (v, into = []) => { if (typeof v === 'string') into.push(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, into)); return into; };
const real = (p) => { try { return realpathSync.native(p); } catch { return p; } };

export class AgentView {
  /** Những thư mục mà tiến trình đứng ở ranh giới biết chắc; mỗi mục là một đường dẫn hoặc một danh sách. */
  constructor({ workspace, exports, app } = {}) {
    const known = { workspace, exports: exports ?? (workspace && `${workspace}${workspace.includes('\\') ? '\\' : '/'}exports`), app };
    const all = CONTRACT.places.flatMap(({ name, label }) => [known[name]].flat().filter(Boolean).flatMap((p) => [p, real(p)]).filter((p) => p.split(/[\\/]+/).filter(Boolean).length > 1).map((p) => [label, p]));
    this.folders = [...new Map(all.map((x) => [x[1], x])).values()].sort((a, b) => b[1].length - a[1].length).map(([label, p]) => [label, folder(p)]);
  }

  places(text, said = []) { return this.folders.reduce((t, [label, is]) => t.replace(is, (found) => (said.some((s) => s.includes(found)) ? found : label)), text); }

  diagnostic(text) {
    const t = this.places(text);
    return ANY_PATH.test(t) ? CONTRACT.texts.diagnostic : t;
  }

  log(text) { return this.places(text).replace(IN_LOG, '<path>'); }

  #by(row, text) {
    const label = CONTRACT.places.find((p) => p.name === row.place)?.label;
    if (row.transform === 'label') return label;
    if (row.transform === 'exported') return `${label}/${text.split(/[\\/]/).at(-1)}`;
    // Lời khuyên gốc bảo so `workspace.folder`; ở đây chỗ đó là nhãn, nên trợ lý sẽ xin người dùng dán đường dẫn vào chat.
    if (row.transform === 'advice') return text.includes('workspace.folder') ? CONTRACT.texts[row.text] : text;
    return row.transform === 'diagnostic' ? this.diagnostic(text) : row.transform === 'places' ? this.places(text) : CONTRACT.texts[row.transform];
  }

  #string({ tool, channel, code = null, path, text, said = [] }) {
    const row = ROWS.find((r) => r.channel === channel && speaks(r, tool) && (!r.codes || r.codes.includes(code)) && fits(r.parts, path));
    if (row) return this.#by(row, text);
    if (channel === 'result' || channel === 'error') if (PAGE.test(path.at(-1)) && !DESIGN.some((d) => fits(d, path)) && !LOCAL.test(text)) return '<not-local>';
    return DESIGN.some((d) => fits(d, path)) ? text : this.places(text, said);
  }

  #text(tool, text, isError, said) {
    let inner;
    if (/^\s*[{[]/.test(text)) try { inner = JSON.parse(text); } catch { /* không phải JSON: coi là lời */ }
    if (inner === undefined) return this.#string({ tool, channel: isError ? 'errorText' : 'words', path: [''], text, said });
    const code = isError ? inner.error?.code : null;
    return edit(text, (path, v) => this.#string({ tool, channel: isError ? 'error' : 'result', code, path, text: v, said }));
  }

  /**
   * Một dòng JSON-RPC từ máy chủ, trước khi ứng dụng AI nhận nó. `call` là params của lời gọi tools/call mà dòng này trả
   * lời, nếu có. Dòng không phải JSON thì ném lỗi: nơi gọi không được chuyển tiếp nó.
   */
  line(json, call = null) {
    const m = JSON.parse(json);
    const said = strings(call?.arguments ?? {});
    const tool = call?.name ?? '';
    const media = (path) => path[0] === 'result' && path[1] === 'content' && path.length === 4 && path[3] === 'data';
    return edit(json, (path, text) => {
      const [top, kind, ...rest] = path;
      if (m.method !== undefined) return top === 'params' && kind !== 'progressToken' ? this.#string({ tool, channel: 'notification', path: path.slice(1), text }) : text;
      if (top === 'error') return this.#string({ tool, channel: 'rpcError', path: path.slice(1), text });
      if (top !== 'result') return text;
      if (call && kind === 'structuredContent') return this.#string({ tool, channel: 'result', path: rest, text, said });
      if (call && kind === 'content' && rest.length === 2 && rest[1] === 'text') return this.#text(tool, text, m.result.isError === true, said);
      return this.places(text);
    }, media);
  }
}

/** Cắt luồng thành dòng, chỉ ở \n: U+2028 nằm trong một chuỗi JSON là hợp lệ và không kết thúc dòng. */
export function lines(stream, each) {
  let rest = [];
  stream.on('data', (chunk) => {
    let from = 0;
    for (let at = chunk.indexOf(10); at >= 0; from = at + 1, at = chunk.indexOf(10, from)) {
      const line = Buffer.concat([...rest, chunk.subarray(from, at)]).toString('utf8').replace(/\r$/, '');
      rest = [];
      each(line);
    }
    if (from < chunk.length) rest.push(chunk.subarray(from));
  });
  stream.on('end', () => { if (rest.length) each(Buffer.concat(rest).toString('utf8')); });
}
