// SPDX-License-Identifier: MIT
// hsa.agent-view.v1: bỏ đường dẫn của máy này khỏi những gì ứng dụng AI nhận được. Bảng quy tắc ở agent-view-v1.mjs.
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

const quote = (c) => c.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const hex = (n, width) => n.toString(16).padStart(width, '0').replace(/[a-f]/g, (d) => `[${d}${d.toUpperCase()}]`);
const units = (c) => [...Array(c.length)].map((_, i) => `\\\\+u${hex(c.charCodeAt(i), 4)}`).join('');
const percent = (c) => [...Buffer.from(c)].map((b) => `%${hex(b, 2)}`).join('');
/** Một ký tự của đường dẫn, dưới mọi cách viết đã biết. */
function letter(c) {
  if (/[\\/]/.test(c)) return '(?:\\\\+|/|%5[cC]|%2[fF]|\\\\+u005[cC])';
  if (/^[A-Za-z0-9]$/.test(c)) return c;
  const forms = [...new Set([c, c.normalize('NFD')])];
  return `(?:${[...forms.map(quote), ...forms.map(percent), ...forms.map(units), ...(c === ' ' ? ['\\+'] : [])].join('|')})`;
}
/** Một thư mục đã biết. Chỉ khớp khi cả thư mục đứng đó: kho và kho2 là hai thư mục. */
function folder(path) {
  const windows = /^(?:[A-Za-z]:|\\\\)/.test(path);
  const text = [...path.normalize('NFC').replace(/[\\/]+$/, '')].map(letter).join('');
  return new RegExp(`(?<![\\p{L}\\p{N}_.%-])(?:\\\\+[?.]\\\\+)?${text}(?![\\p{L}\\p{N}\\p{M}_-]|%(?!5[cC]|2[fF]|22|27|20|3[aA])|\\.[\\p{L}\\p{N}])`, windows ? 'giu' : 'gu');
}

const SEP = '(?:\\\\+|/|%5C|%2F)';
const REST = '[^"\'“”‘’`<>|*?\\r\\n]*?(?=:(?:\\s|$)|["\'“”‘’`<>|*?\\r\\n]|[.,;)\\]](?:\\s|$)|$)';
/** Mọi đường dẫn tuyệt đối khác, chỉ dùng cho lời chẩn đoán. Thà che dư chữ còn hơn để lại nửa tên thư mục. */
const ANY = new RegExp(`(?:file:/{2,3})?(?:(?<![\\p{L}\\p{N}_%])(?:\\\\+[?.]\\\\+)?[A-Za-z](?::|%3A)${SEP}|(?<![\\\\\\p{L}\\p{N}])\\\\\\\\+[^\\\\\\s/]+\\\\+(?=[^\\\\\\s])|(?<![\\p{L}\\p{N}_:/.%\\]-])(?:/|%2F)(?:${CONTRACT.roots.join('|')})(?=${SEP}|["'\\s:.,;)]|$))${REST}`, 'giu');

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
const FIELDS = CONTRACT.fields.map((f) => ({ ...f, parts: parts(f.pointer), when: f.when && { ...f.when, parts: parts(f.when.pointer) } }));
const USER = CONTRACT.userText.map((f) => ({ ...f, parts: parts(f.pointer) }));
const pick = (value, path) => path.reduce((v, k) => v?.[k], value);
const strings = (v, into = []) => { if (typeof v === 'string') into.push(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, into)); return into; };
const real = (p) => { try { return realpathSync.native(p); } catch { return p; } };

export class AgentView {
  /** Ba thư mục mà tiến trình đứng ở ranh giới biết chắc. Thiếu thư mục nào thì bỏ thư mục đó. */
  constructor({ workspace, exports, app }) {
    const known = [['<workspace>', workspace], ['<exports>', exports ?? (workspace && `${workspace}${workspace.includes('\\') ? '\\' : '/'}exports`)], ['<app>', app]];
    const all = known.filter(([, p]) => p).flatMap(([label, p]) => [...new Set([p, real(p)])].filter((x) => x.split(/[\\/]+/).filter(Boolean).length > 1).map((x) => [label, x]));
    this.folders = all.sort((a, b) => b[1].length - a[1].length).map(([label, p]) => [label, folder(p)]);
  }

  knownFolders(text) { return this.folders.reduce((t, [label, is]) => t.replace(is, () => label), text); }

  /** `said` là những chuỗi trong tham số của chính lời gọi này: người gọi đã có chúng rồi. */
  diagnostic(text, said = []) {
    return this.knownFolders(text).replace(ANY, (path) => (said.some((s) => s.includes(path)) ? path : '<path>'));
  }

  #apply({ transform, value }, text, said) {
    if (transform === 'set') return value;
    if (transform === 'keep') return text;
    if (transform === 'exportsFile') return `<exports>/${text.split(/[\\/]/).at(-1)}`;
    if (transform === 'localUrl') return /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?(?:[/?#]|$)/.test(text) ? text : '<not-local>';
    return this[transform](text, said);
  }

  /** Một chuỗi trong câu trả lời của công cụ. */
  #field(tool, whole, path, text, said) {
    const mine = (f) => (f.tool === '*' || f.tool === tool) && fits(f.parts, path);
    if (USER.some(mine)) return text;
    const rule = FIELDS.find((f) => mine(f) && (!f.when || pick(whole, f.when.parts) === f.when.equals));
    return this.#apply(rule ?? CONTRACT.otherStrings, text, said);
  }

  #text(tool, text, isError, said) {
    let inner;
    if (/^\s*[{[]/.test(text)) try { inner = JSON.parse(text); } catch { /* không phải JSON: coi là lời */ }
    if (inner === undefined) return isError ? this.diagnostic(text, said) : this.knownFolders(text);
    return edit(text, (path, v) => this.#field(tool, inner, path, v, said));
  }

  /**
   * Một dòng JSON-RPC từ máy chủ, trước khi ứng dụng AI nhận nó. `call` là params của lời gọi tools/call mà dòng này trả
   * lời, nếu có. Dòng không phải JSON thì ném lỗi: nơi gọi không được chuyển tiếp nó.
   */
  line(json, call = null) {
    const m = JSON.parse(json);
    const said = strings(call?.arguments ?? {});
    const media = (path) => path[0] === 'result' && path[1] === 'content' && path.length === 4 && path[3] === 'data';
    return edit(json, (path, text) => {
      const [top, kind, ...rest] = path;
      if (m.method !== undefined) return top === 'params' ? this.diagnostic(text) : text;
      if (top === 'error') return this.diagnostic(text, said);
      if (top !== 'result') return text;
      if (call && kind === 'structuredContent') return this.#field(call.name, m.result.structuredContent, rest, text, said);
      if (call && kind === 'content' && rest.length === 2 && rest[1] === 'text') return this.#text(call.name, text, m.result.isError === true, said);
      return this.knownFolders(text);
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
