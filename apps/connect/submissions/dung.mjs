// SPDX-License-Identifier: MIT
// Lập các bảng của hồ sơ từ nguồn máy đọc được, để chữ trong hồ sơ không lệch với chương trình:
//
//   node dung.mjs --cong-cu tools.json [--ghi]     tools.json là danh mục công cụ đọc qua chính plugin
//
// --ghi viết vào shared/; thiếu nó thì chỉ báo tệp nào đang lệch, mã thoát 1.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const SHARED = join(import.meta.dirname, 'shared');
export const cases = () => JSON.parse(readFileSync(join(SHARED, 'test-cases.json'), 'utf8'));

export function casesText({ positive, negative } = cases()) {
  return `# Reviewer test cases

Generated from \`test-cases.json\`. Five requests that should work and three that must be refused or clarified. They need Hardware AI Studio installed on Windows; see \`install.en.md\`. Use a test Windows account or a store without your own drawings.

**What has been checked so far:** the tool calls and numbers below, run by an automated MCP client through the plugin's own command. **What has not:** how a signed-in assistant words its answer or chooses its tools.

## Should work

${positive.map((c) => `### ${c.id}. ${c.title}${c.readOnly ? ' (changes nothing)' : ''}\n\n> ${c.prompt}\n\nTools: ${c.tools.map((t) => `\`${t}\``).join(', ')}\n\nExpected: ${c.expect}`).join('\n\n')}

## Must be refused or clarified

${negative.map((c) => `### ${c.id}. ${c.title}\n\n> ${c.prompt}\n\nExpected: ${c.must}`).join('\n\n')}

## Checking without changing anything

P1, P4 and P5 write nothing. Every tool marked read only in \`permissions.en.md\` can be called on any project without changing it.

## Cleaning up

Studio has no tool that deletes a project, on purpose: an assistant cannot remove your work. To leave nothing behind, run the test in a separate Windows account and delete that account's \`%LOCALAPPDATA%\\HardwareStudioAI\` folder after uninstalling. Otherwise the drafts \`Review lamp\` and \`Review plate\` stay in the list and do no harm.
`;
}

export function toolsText(tools) {
  const words = (t) => t.description.split(/(?<=[.!?:])\s/)[0].replace(/\|/g, '/').replace(/:$/, '.');
  const effect = (t) => (t.annotations.readOnlyHint ? 'Reads only' : t.annotations.destructiveHint ? 'Changes, may remove' : t.annotations.destructiveHint === false ? 'Adds or changes, in Studio\'s own folder' : 'Changes');
  const count = tools.filter((t) => t.annotations.readOnlyHint).length;
  return `# Tools and permissions

Generated from \`tools/list\` as the plugin returns it. ${tools.length} tools: ${count} only read, ${tools.length - count} can write. None is marked destructive, none reaches the internet (\`openWorldHint\` is false for all), and none deletes a project.

"Writes" always means Studio's own store under \`%LOCALAPPDATA%\\HardwareStudioAI\`, or the export folder the user set in Studio. No tool takes a file path, runs a command the user or assistant types, or opens another program.

| Tool | Title | Effect | First line of its description |
|---|---|---|---|
${tools.map((t) => `| \`${t.name}\` | ${t.annotations.title ?? t.title} | ${effect(t)} | ${words(t)} |`).join('\n')}
`;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: v } = parseArgs({ options: { 'cong-cu': { type: 'string' }, ghi: { type: 'boolean' } } });
  const want = { 'test-cases.en.md': casesText(), ...(v['cong-cu'] && { 'permissions.en.md': toolsText(JSON.parse(readFileSync(resolve(v['cong-cu']), 'utf8'))) }) };
  for (const [name, text] of Object.entries(want)) {
    const file = join(SHARED, name);
    if (v.ghi) writeFileSync(file, text);
    else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) { console.error(`Lệch: ${name}`); process.exitCode = 1; }
  }
}
