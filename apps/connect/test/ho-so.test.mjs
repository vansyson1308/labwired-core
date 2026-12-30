// SPDX-License-Identifier: MIT
// Hồ sơ nộp: đủ phần cho từng kênh, không khai quá điều đã đo, không lộ máy dựng.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { casesText, cases } from '../submissions/dung.mjs';

const ROOT = join(import.meta.dirname, '../submissions');
const pages = readdirSync(ROOT, { recursive: true }).filter((f) => /\.(md|json|srt)$/.test(f)).map((f) => [f.replaceAll('\\', '/'), readFileSync(join(ROOT, f), 'utf8')]);
const page = (f) => pages.find(([n]) => n === f)[1];

test('mỗi kênh có checklist gắn ngày, trạng thái đúng và hướng đi nếu bị từ chối', () => {
  for (const [host, state] of [['claude', 'PORTAL_VALIDATION_NOT_RUN'], ['antigravity', 'DRAFT'], ['openai', 'ELIGIBILITY_BLOCKED']]) {
    const text = page(`${host}/checklist.en.md`);
    assert.match(text, /read 2026-12-30/);
    assert.match(text, /\*\*State: /);
    assert.ok(text.includes(state), host);
    assert.match(text, /## If .*(refused|answered)/);
  }
  for (const f of ['listing.en.md', 'permissions.en.md', 'privacy.en.md', 'support.en.md', 'install.en.md', 'troubleshooting.en.md', 'license-notices.en.md', 'compatibility.en.md', 'data-map.en.md', 'owner-actions.vi.md']) assert.ok(existsSync(join(ROOT, 'shared', f)), f);
});

test('đúng năm ca nên chạy, ba ca phải từ chối, và chữ khớp nguồn máy đọc', () => {
  const { positive, negative } = cases();
  assert.deepEqual([positive.length, negative.length], [5, 3]);
  assert.equal(page('shared/test-cases.en.md'), casesText());
});

test('không lộ đường dẫn máy dựng, khóa, chỗ trống quên điền hay lời khai không có chứng cứ', () => {
  for (const [name, text] of pages) {
    assert.doesNotMatch(text, /\/home\/|\/root\/|\/tmp\/|C:\\Users\\|\{\{|gmail\.com|org-[A-Za-z0-9]{8}|BEGIN [A-Z ]*PRIVATE/, name);
    assert.doesNotMatch(text.split(/^(?:## Do not write|\*\*Do not add:\*\*)/m)[0], /\b(certified by|trusted by|official partner|approved by (OpenAI|Google|Anthropic)|ready to manufacture)\b/i, name);
  }
  const blank = (v) => v === null || (typeof v === 'object' && Object.values(v).every(blank));
  const { $comment, ...values } = JSON.parse(page('shared/owner-values.json'));
  assert.ok(Object.keys(values).length && blank(values), 'Giá trị của chủ dự án phải để chủ dự án điền');
});

test('ba ảnh thật và phụ đề của clip có trong hồ sơ', () => {
  const images = readdirSync(join(ROOT, 'shared/images'));
  assert.equal(images.filter((f) => f.endsWith('.png')).length, 3);
  const subtitle = page('shared/images/demo.en.srt');
  for (const said of ['lamp is OFF', 'lamp is ON', '76.8 mm³', 'not a signed-in one', 'Nominal simulation']) assert.ok(subtitle.includes(said), said);
});
