// SPDX-License-Identifier: MIT
// Dựng ba thư mục plugin, mỗi thư mục tách ra kho riêng được, từ một nguồn chung:
//
//   node dung.mjs --out THƯ_MỤC_MỚI                         bản nháp, tự nói là chưa công khai
//   node dung.mjs --out THƯ_MỤC_MỚI --cong-khai [--chu TỆP]  từ chối khi chủ dự án chưa điền đủ ../submissions/shared/owner-values.json
//
// Plugin không có mã chạy: chỉ có mô tả, một mục MCP gọi lệnh mà bộ cài Studio đã đặt sẵn, một skill, README và giấy phép.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { COMMAND } from '../installer/lenh.mjs';

const HERE = import.meta.dirname;
const REPO = resolve(HERE, '../../..');
export const NAME = 'hardware-ai-studio';
/** Tên mục máy chủ. Trợ lý ghép tên plugin, tên này và tên công cụ, tối đa 64 ký tự; Antigravity bỏ hẳn công cụ có tên dài hơn. */
export const SERVER = 'studio';
export const VERSION = '0.1.0';
export const LINE = 'Design a device enclosure, simulate its firmware, and inspect the result in 3D.';
/** Trang Marketplace của Antigravity khuyên 120 đến 160 ký tự. */
export const LINE_LONG = 'Design a small device, run its firmware in simulation and check the 3D enclosure on your own Windows PC. Needs the Hardware AI Studio app.';
const KEYWORDS = ['cad', 'electronics', 'firmware', 'simulation', 'prototyping', 'arduino'];
const REPOSITORY = 'https://github.com/vansyson1308/labwired-core';
export const PROMPTS = [
  'Check which Hardware AI Studio tools are available without changing my projects.',
  'Create a LightDock draft. Run light levels 80, 51, 20, 51, 80 with thresholds 40/60. Why do samples 2 and 4 differ?',
  'Preview a 70 mm enclosure for my draft. Show where the board interferes, then preview moving it in by 5 mm.',
];

const FAKE = /example\.|\.test\b|\.invalid|localhost|127\.0\.0\.1|placeholder|todo|your-/i;
const https = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && u.hostname.includes('.') && !FAKE.test(v); } catch { return false; } };
/** Mọi giá trị chủ dự án còn phải đưa trước khi dựng bản nộp. */
export function ownerProblems(o) {
  const no = [];
  if (!o.publisherName?.trim()) no.push('publisherName');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.contactEmail ?? '') || FAKE.test(o.contactEmail)) no.push('contactEmail');
  for (const k of ['supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl', 'downloadPageUrl', 'websiteUrl', 'demoRecordingUrl']) if (!https(o[k])) no.push(k);
  if (!https(o.installer?.url) || /latest|\/main\/|\/actions\//.test(o.installer.url)) no.push('installer.url');
  if (!/^[0-9a-f]{64}$/.test(o.installer?.sha256 ?? '')) no.push('installer.sha256');
  if (!o.installer?.signerSubject) no.push('installer.signerSubject');
  return no;
}

const block = (...lines) => ['```', ...lines, '```'].join('\n');
const HOSTS = {
  claude: {
    host: 'Claude', service: { en: 'Anthropic', vi: 'Anthropic' }, manifest: '.claude-plugin/plugin.json', servers: '.mcp.json',
    need: { en: 'Claude Code (terminal, IDE or the Code tab of the desktop app), or Cowork when its session runs on this computer. The Chat tab does not load local servers from plugins; use the `.mcpb` extension there instead.', vi: 'Claude Code (cửa sổ lệnh, IDE hoặc tab Code của ứng dụng), hoặc Cowork khi phiên chạy trên chính máy này. Tab Chat không nạp máy chủ cục bộ từ plugin; ở đó hãy dùng tiện ích `.mcpb`.' },
    install: { en: ['From a folder, before this plugin is listed anywhere. Put it in a folder with a `.claude-plugin/marketplace.json` that points to it, then run:', block('claude plugin marketplace add ./that-folder', `claude plugin install ${NAME}@hardware-ai-studio-local`)], vi: ['Cài từ thư mục, khi plugin chưa có trên danh mục nào. Đặt nó trong một thư mục có `.claude-plugin/marketplace.json` trỏ tới nó, rồi chạy:', block('claude plugin marketplace add ./thu-muc-do', `claude plugin install ${NAME}@hardware-ai-studio-local`)] },
    remove: { en: block(`claude plugin uninstall ${NAME}@hardware-ai-studio-local`), vi: block(`claude plugin uninstall ${NAME}@hardware-ai-studio-local`) },
  },
  antigravity: {
    host: 'Antigravity', service: { en: 'Google', vi: 'Google' }, manifest: 'plugin.json', servers: 'mcp_config.json',
    need: { en: 'Antigravity, the app or the `agy` command line, running on this computer. Remote agents cannot reach a local Studio.', vi: 'Antigravity, bản ứng dụng hoặc lệnh `agy`, chạy trên chính máy này. Tác tử chạy từ xa không tới được Studio cục bộ.' },
    install: { en: ['From a folder, before this plugin is listed anywhere:', block(`agy plugin install ./${NAME}`, 'agy plugin list')], vi: ['Cài từ thư mục, khi plugin chưa có trên danh mục nào:', block(`agy plugin install ./${NAME}`, 'agy plugin list')] },
    remove: { en: block(`agy plugin uninstall ${NAME}`), vi: block(`agy plugin uninstall ${NAME}`) },
  },
  openai: {
    host: 'Codex', service: { en: 'OpenAI', vi: 'OpenAI' }, manifest: '.codex-plugin/plugin.json', servers: '.mcp.json',
    need: { en: 'Codex running on this computer.', vi: 'Codex chạy trên chính máy này.' },
    install: { en: ['This folder is an internal compatibility check, not a package for submission. OpenAI accepts local servers only from approved partners. To use Studio with Codex today, choose **Connect** next to Codex in Studio\'s connection screen; that needs no plugin.'], vi: ['Thư mục này chỉ để thử tương thích nội bộ, không phải gói để nộp. OpenAI chỉ nhận máy chủ cục bộ từ đối tác đã được duyệt. Muốn dùng Studio với Codex ngay, bấm **Nối** cạnh Codex trong màn Kết nối của Studio; cách đó không cần plugin.'] },
    remove: { en: 'Remove the folder from the place you added it.', vi: 'Bỏ thư mục khỏi nơi bạn đã thêm.' },
  },
};

const json = (o) => `${JSON.stringify(o, null, 2)}\n`;
const manifests = {
  claude: (o) => ({ name: NAME, displayName: 'Hardware AI Studio', version: VERSION, description: LINE, author: { name: o?.publisherName ?? 'vansyson1308' }, homepage: o?.websiteUrl ?? REPOSITORY, repository: REPOSITORY, license: 'MIT', keywords: KEYWORDS, icon: './icon.png', ...(o && { documentationUrl: o.downloadPageUrl, supportUrl: o.supportUrl, privacyPolicyUrl: o.privacyPolicyUrl, termsOfServiceUrl: o.termsOfServiceUrl }) }),
  antigravity: (o) => ({ $schema: 'https://antigravity.google/schemas/v1/plugin.json', name: NAME, displayName: 'Hardware AI Studio', description: LINE_LONG, version: VERSION, logo: 'icon.png', suggestedPrompts: PROMPTS, author: { name: o?.publisherName ?? 'vansyson1308' }, homepage: o?.websiteUrl ?? REPOSITORY, repository: REPOSITORY, license: 'MIT', keywords: KEYWORDS }),
  openai: (o) => ({ name: NAME, version: VERSION, description: LINE, author: { name: o?.publisherName ?? 'vansyson1308' }, homepage: o?.websiteUrl ?? REPOSITORY, repository: REPOSITORY, license: 'MIT', keywords: KEYWORDS, skills: './skills/', mcpServers: './.mcp.json', interface: { displayName: 'Hardware AI Studio', shortDescription: 'CAD and firmware simulation', longDescription: LINE, developerName: o?.publisherName ?? 'vansyson1308', category: 'Productivity', capabilities: ['Read', 'Write'], defaultPrompt: PROMPTS, logo: './icon.png' } }),
};

/** Dựng một plugin vào `to`. `owner` null là bản nháp. */
export function plugin(which, to, owner = null) {
  const h = HOSTS[which];
  const put = (path, text) => { const file = join(to, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  put(h.manifest, json(manifests[which](owner)));
  put(h.servers, json({ mcpServers: { [SERVER]: { command: COMMAND, args: ['--from', which] } } }));
  put('skills/lightdock-lamp/SKILL.md', readFileSync(join(HERE, 'nguon/SKILL.md'), 'utf8'));
  for (const [lang, name] of [['en', 'README.md'], ['vi', 'README.vi.md']]) {
    const say = {
      HOST: h.host, ROUTE: which, APP: VERSION, SERVICE: h.service[lang], NEED: h.need[lang], INSTALL: [h.install[lang]].flat().join('\n\n'), REMOVE: h.remove[lang],
      STATUS: owner ? '' : { en: '**Technical preview.** This folder is a draft. It is not listed in any directory and has not been reviewed by the maker of the assistant.', vi: '**Bản xem trước kỹ thuật.** Thư mục này là bản nháp. Nó chưa có trên danh mục nào và chưa được hãng làm trợ lý xem xét.' }[lang],
      DOWNLOAD: owner ? { en: `Get it from [the download page](${owner.downloadPageUrl}).`, vi: `Tải ở [trang tải](${owner.downloadPageUrl}).` }[lang] : { en: 'It has no public download yet; ask the project owner for the installer.', vi: 'Chưa có nơi tải công khai; hãy hỏi chủ dự án để có bộ cài.' }[lang],
    };
    put(name, readFileSync(join(HERE, `nguon/README.${lang}.md`), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in say)) throw new Error(`Thiếu chữ ${k}`); return say[k]; }).replace(/\n{3,}/g, '\n\n'));
  }
  copyFileSync(join(REPO, 'LICENSE'), join(to, 'LICENSE'));
  copyFileSync(join(HERE, '../hinh/icon.png'), join(to, 'icon.png'));
  return to;
}

/**
 * Hai phương án thử, không nằm trong bản giao: đường vào là một tệp trong plugin, do Node của máy chạy (`vao-node`), và khuôn
 * gói di động mà tài liệu OpenAI mô tả cho máy chủ cục bộ (`openai-di-dong`). So sánh ở ../docs/SO-SANH-PLUGIN.md.
 */
export function trials(out) {
  const entry = (route) => readFileSync(join(HERE, 'nguon/start.mjs'), 'utf8').replace('{{ROUTE}}', route);
  const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  const c = plugin('claude', join(out, 'vao-node/claude', NAME));
  write(join(c, 'server/start.mjs'), entry('claude'));
  write(join(c, '.mcp.json'), json({ mcpServers: { [SERVER]: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server/start.mjs'] } } }));
  write(join(out, 'vao-node/claude/.claude-plugin/marketplace.json'), json({ name: 'hardware-ai-studio-thu', description: 'Entry file trial', owner: { name: 'vansyson1308' }, plugins: [{ name: NAME, source: `./${NAME}` }] }));
  const o = plugin('openai', join(out, 'openai-di-dong', NAME));
  write(join(o, 'server/start.mjs'), entry('openai'));
  write(join(o, 'mcp.json'), json({ mcpServers: { [SERVER]: { type: 'stdio', command: 'node', args: ['${PLUGIN_ROOT}/server/start.mjs'], cwd: '${PLUGIN_ROOT}' } } }));
  const { skills, mcpServers, ...portable } = manifests.openai(null);
  write(join(o, 'plugin.json'), json({ ...portable, extensions: { 'com.openai': { requires_local_executor: true } } }));
  return out;
}

export function all(out, owner = null) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} đã có tệp. Chọn thư mục mới.`);
  if (owner) { const no = ownerProblems(owner); if (no.length) throw Object.assign(new Error(`Chưa dựng được bản nộp. Chủ dự án còn phải đưa: ${no.join(', ')}`), { problems: no }); }
  for (const which of Object.keys(HOSTS)) plugin(which, join(out, which, NAME), owner);
  // Danh mục cục bộ để cài thử bằng claude plugin marketplace add và codex plugin marketplace add. Nằm ngoài plugin, không phải thứ đem nộp.
  mkdirSync(join(out, 'claude/.claude-plugin'), { recursive: true });
  writeFileSync(join(out, 'claude/.claude-plugin/marketplace.json'), json({ name: 'hardware-ai-studio-local', description: 'Local test of the Hardware AI Studio plugin', owner: { name: owner?.publisherName ?? 'vansyson1308' }, plugins: [{ name: NAME, source: `./${NAME}` }] }));
  mkdirSync(join(out, 'openai/.agents/plugins'), { recursive: true });
  writeFileSync(join(out, 'openai/.agents/plugins/marketplace.json'), json({ name: 'hardware-ai-studio-local', interface: { displayName: 'Hardware AI Studio, local test' }, plugins: [{ name: NAME, source: { source: 'local', path: `./${NAME}` }, policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity' }] }));
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: v } = parseArgs({ options: { out: { type: 'string' }, 'cong-khai': { type: 'boolean' }, chu: { type: 'string' } } });
  try {
    if (!v.out) throw new Error('Thiếu --out');
    console.log(all(resolve(v.out), v['cong-khai'] ? JSON.parse(readFileSync(v.chu ? resolve(v.chu) : join(HERE, '../submissions/shared/owner-values.json'), 'utf8')) : null));
  } catch (error) { console.error(error.message); process.exitCode = error.problems ? 3 : 1; }
}
