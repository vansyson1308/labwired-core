// SPDX-License-Identifier: MIT
// Gói trang đã dựng thành một tệp HTML cho mỗi ngôn ngữ, để mở bằng cách bấm đúp. Trình duyệt không cho mô-đun rời chạy từ ổ đĩa
// nên mã được nối lại theo đúng thứ tự phụ thuộc; chính sách nội dung chỉ cho đúng đoạn mã và đoạn kiểu này, theo mã băm.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const NAMES = { vi: 'Xem-demo.html', en: 'View-demo.en.html' };
const ORDER = ['ban.js', 'chu.js', 'loi-nhac.js', 'mau.js', 'khoi-3d.js', 'trinh-dien.js', 'trang.js'];
const id = (f) => `M_${f.replace(/\W/g, '_')}`;
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

/** Một mô-đun thành một hàm trả về những tên nó xuất. Chỉ hiểu các dạng import và export mà bốn tệp của trang này dùng. */
export function wrap(file, code) {
  const names = [...code.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
  const body = code
    .replace(/^import \{([^}]+)\} from '\.\/([\w.-]+)';$/gm, (_, what, from) => `const {${what}} = ${id(from)};`)
    .replace(/import\('\.\/([\w.-]+)'\)/g, (_, from) => `Promise.resolve(${id(from)})`)
    .replace(/^export (?=(?:async )?(?:const|function|class) )/gm, '');
  if (/^\s*(?:import|export)\b(?!\()/m.test(body)) throw new Error(`${file}: có dạng import hoặc export chưa hỗ trợ`);
  return `const ${id(file)} = await (async () => {\n${body}\nreturn { ${names.join(', ')} };\n})();`;
}

export function single(root, out) {
  mkdirSync(out, { recursive: true });
  const read = (f) => readFileSync(join(root, f));
  const code = `(async () => {\n'use strict';\n${ORDER.map((f) => wrap(f, read(f).toString('utf8'))).join('\n')}\n})();`.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const style = read('trang.css').toString('utf8');
  const picture = (f) => `data:image/${f.endsWith('.svg') ? 'svg+xml' : 'webp'};base64,${read(f).toString('base64')}`;
  for (const lang of ['vi', 'en']) {
    const up = lang === 'vi' ? './' : '../';
    const html = read(lang === 'vi' ? 'index.html' : 'en/index.html').toString('utf8')
      .replace(/(Content-Security-Policy" content=")[^"]+/, `$1default-src 'none'; script-src ${hash(code)}; style-src ${hash(style)}; img-src data:; base-uri 'none'; form-action 'none'`)
      .replace(`<link rel="stylesheet" href="${up}trang.css">`, () => `<style>${style}</style>`)
      .replace(`<script type="module" src="${up}trang.js"></script>`, () => `<script>${code}</script>`)
      .replace(/(src|href)="(?:\.\.?\/)((?:anh\/)?[\w-]+\.(?:webp|svg))"/g, (_, k, f) => `${k}="${picture(f)}"`)
      .replace(/(<a )href="[^"]*"( lang="\w+" id="lang")/, (_, a, b) => `${a}href="${NAMES[lang === 'vi' ? 'en' : 'vi']}"${b}`);
    if (/(?:src|href)="\.\.?\//.test(html)) throw new Error('Tệp đơn còn nhắc tới tệp rời');
    writeFileSync(join(out, NAMES[lang]), html);
  }
  return out;
}
