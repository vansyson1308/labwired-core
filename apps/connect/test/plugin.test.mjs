// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';
import { LINE, NAME, PROMPTS, SERVER, all, ownerProblems } from '../plugins/dung.mjs';

const made = (t, owner) => { const d = mkdtempSync(join(tmpdir(), 'pl-')); t.after(() => rmSync(d, { recursive: true, force: true })); return all(join(d, 'ra'), owner); };
const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(d, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const FULL = { publisherName: 'Mẫu', contactEmail: 'a@nha-mau.vn', supportUrl: 'https://nha-mau.vn/s', privacyPolicyUrl: 'https://nha-mau.vn/p', termsOfServiceUrl: 'https://nha-mau.vn/t', downloadPageUrl: 'https://nha-mau.vn/d', websiteUrl: 'https://nha-mau.vn', demoRecordingUrl: 'https://nha-mau.vn/v', installer: { url: 'https://nha-mau.vn/0.1.0/setup.exe', sha256: 'a'.repeat(64), signerSubject: 'CN=Mẫu' } };

test('mỗi plugin chỉ có mô tả, một mục máy chủ, một skill, hai README, giấy phép và biểu tượng', (t) => {
  const d = made(t);
  const common = ['LICENSE', 'README.md', 'README.vi.md', 'icon.png', 'skills/lightdock-lamp/SKILL.md'];
  assert.deepEqual(files(join(d, 'claude', NAME)), ['.claude-plugin/plugin.json', '.mcp.json', ...common].sort());
  assert.deepEqual(files(join(d, 'antigravity', NAME)), ['mcp_config.json', 'plugin.json', ...common].sort());
  assert.deepEqual(files(join(d, 'openai', NAME)), ['.codex-plugin/plugin.json', '.mcp.json', ...common].sort());
  for (const [host, f] of [['claude', '.mcp.json'], ['antigravity', 'mcp_config.json'], ['openai', '.mcp.json']]) {
    const root = join(d, host, NAME);
    assert.deepEqual(JSON.parse(readFileSync(join(root, f), 'utf8')), { mcpServers: { [SERVER]: { command: 'hardware-ai-studio-mcp', args: ['--from', host] } } });
    assert.ok(statSync(join(root, 'icon.png')).size < 256 * 1024);
    for (const name of files(root).filter((n) => /\.(md|json)$/.test(n))) {
      const text = readFileSync(join(root, name), 'utf8');
      assert.doesNotMatch(text, /\{\{|C:\\Users\\|\/home\/|\/tmp\/|localhost|127\.0\.0\.1|example\.com|TODO/i, `${host}/${name}`);
      assert.doesNotMatch(text, /certified|partner of|guaranteed/i, `${host}/${name}`);
    }
    const said = readFileSync(join(root, 'README.md'), 'utf8');
    assert.ok(said.includes(LINE) && said.includes('Technical preview') && said.includes('no public download yet'));
  }
});

test('tên công cụ sau khi trợ lý ghép không quá 64 ký tự', () => {
  const tools = [...readFileSync(new URL('../submissions/shared/permissions.en.md', import.meta.url), 'utf8').matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]);
  assert.equal(tools.length, 39);
  for (const before of [`mcp_${NAME}_${SERVER}_`, `mcp__plugin_${NAME}_${SERVER}__`]) for (const t of tools) assert.ok(`${before}${t}`.length <= 64, `${before}${t}`);
});

test('mô tả đúng khuôn của từng hãng, theo trang tài liệu đọc ngày 2026-12-30', (t) => {
  const d = made(t);
  const read = (...p) => JSON.parse(readFileSync(join(d, ...p), 'utf8'));
  const a = read('antigravity', NAME, 'plugin.json');
  assert.deepEqual(Object.keys(a).filter((k) => !['$schema', 'name', 'displayName', 'description', 'version', 'disabled', 'logo', 'suggestedPrompts', 'skills', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions'].includes(k)), []);
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(a.name) && a.suggestedPrompts.length <= 3 && a.displayName && a.version && a.logo && a.author.name);
  const o = read('openai', NAME, '.codex-plugin/plugin.json').interface;
  assert.ok(o.displayName.length <= 30 && o.shortDescription.length <= 30 && o.longDescription.length <= 4000 && o.defaultPrompt.length <= 3);
  assert.ok(PROMPTS.every((x) => x.length <= 128));
  const c = read('claude', NAME, '.claude-plugin/plugin.json');
  assert.doesNotMatch(c.name, /^(claude|anthropic)-|^(mcp|test|plugin)$/);
  assert.ok(existsSync(join(d, 'claude', NAME, c.icon)));
  const skill = readFileSync(join(d, 'claude', NAME, 'skills/lightdock-lamp/SKILL.md'), 'utf8');
  const [, name, description] = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skill);
  assert.equal(name, 'lightdock-lamp');
  assert.ok(description.length <= 1024);
});

test('bản nộp chỉ dựng được khi chủ dự án đã đưa đủ giá trị thật', (t) => {
  const none = JSON.parse(readFileSync(new URL('../submissions/shared/owner-values.json', import.meta.url), 'utf8'));
  assert.equal(ownerProblems(none).length, 11);
  assert.throws(() => made(t, none), /Chủ dự án còn phải đưa: publisherName, contactEmail/);
  assert.deepEqual(ownerProblems(FULL), []);
  for (const change of [{ supportUrl: 'http://nha-mau.vn' }, { websiteUrl: 'https://example.com' }, { installer: { ...FULL.installer, url: 'https://github.com/a/b/actions/runs/1' } }, { installer: { ...FULL.installer, url: 'https://github.com/a/b/releases/latest/x.exe' } }, { installer: { ...FULL.installer, signerSubject: null } }]) assert.equal(ownerProblems({ ...FULL, ...change }).length, 1, JSON.stringify(change));
  const d = made(t, FULL);
  const said = readFileSync(join(d, 'claude', NAME, 'README.md'), 'utf8');
  assert.ok(!said.includes('Technical preview') && said.includes('https://nha-mau.vn/d'));
});
