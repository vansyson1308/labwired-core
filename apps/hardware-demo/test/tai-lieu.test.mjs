// SPDX-License-Identifier: MIT
// Liên kết và neo trong tài liệu mà người dùng và người kiểm được bảo đọc. Chỉ xét liên kết trong repo.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const DOCS = ['PERSONAL-SETUP.md', 'apps/hardware-demo/README.md', 'apps/hardware-demo/ve-duong/README.md', 'apps/hardware-demo/ve-duong/CHAM-LAI.md', 'apps/machlab/mcp/README.md',
  'docs/truc-mo-phong.md', 'docs/tu-duong-ve.md', 'docs/chuyen-dong.md', 'docs/thiet-ke-tham-so.md', 'docs/freeze-checklist.md', 'docs/round11-results.md',
  'apps/connect/README-FIRST.vi.md', ...['DIEU-KIEN', 'NGUON', 'KIEM-TREN-WINDOWS', 'HUONG-DAN.vi', 'GUIDE.en', 'KET-QUA', 'PROGRESS', 'CONNECT-05', 'KET-QUA-05', 'KENH-GO-NOGO', 'THE-10-PHUT', 'pr/README', 'pr/PR-A-04', 'pr/PR-B-04', 'pr/DIFF-04-05', 'pr/VE-MAIN'].map((n) => `apps/connect/docs/${n}.md`)];
/** Neo của một tiêu đề theo cách GitHub làm. */
const slug = (t) => t.trim().toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = (text) => new Set([...text.replace(/```[\s\S]*?```/g, '').matchAll(/^>?\s*#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1])));
const fork = (text) => text.split('\n').filter((l) => l.startsWith('>')).join('\n');

test('mọi liên kết và neo trong tài liệu của fork đều có thật', () => {
  const bad = [];
  for (const doc of ['README.md', ...DOCS]) {
    const text = readFileSync(join(root, doc), 'utf8');
    for (const [, to] of (doc === 'README.md' ? fork(text) : text).replace(/```[\s\S]*?```/g, '').matchAll(/\]\((?!https?:|mailto:)([^)\s]+)\)/g)) {
      const [path, anchor] = to.split('#');
      const file = path ? join(root, dirname(doc), path) : join(root, doc);
      if (relative(root, file).startsWith('..') || !existsSync(file)) bad.push(`${doc}: ${to}`);
      else if (anchor && !anchors(readFileSync(file, 'utf8')).has(decodeURIComponent(anchor))) bad.push(`${doc}: ${to}, không có neo`);
    }
  }
  assert.deepEqual(bad, []);
});
test('tài liệu dùng hằng ngày không chỉ người đọc tới nhánh của vòng cũ', () => {
  for (const doc of ['PERSONAL-SETUP.md', ...DOCS.slice(1, 9)]) assert.doesNotMatch(readFileSync(join(root, doc), 'utf8'), /claude\/hardware-studio-r(?!11)/, doc);
  // Trang chủ đúng ở mọi nhánh: không nói main có hay không có ứng dụng, và không gửi ai tới một nhánh cũ.
  assert.doesNotMatch(fork(readFileSync(join(root, 'README.md'), 'utf8')), /`main` \*\*chưa có\*\*|claude\/hardware-studio-r\d/);
});
