// SPDX-License-Identifier: MIT
// Trang kết nối. Không gọi mạng, không dò máy, không tự mở ứng dụng: chỉ soạn chữ và chờ người dùng bấm.
import { RELEASE, KIND } from './ban.js';
import { TEXT } from './chu.js';
import { clientName, openLink, prompt } from './loi-nhac.js';

const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
const t = TEXT[lang];
const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'data') Object.assign(el.dataset, v); else if (k.includes('-')) el.setAttribute(k, v); else el[k] = v; }
  el.append(...kids.flat(Infinity).filter(Boolean));
  return el;
};

const CLIENTS = ['codex', 'claude', 'claude-code', 'claude-chat', 'codex-cli', 'claude-cli', 'manual'];
const TASKS = ['new', 'have', 'check', 'remove'];
const hasPackage = Boolean(RELEASE.installer.sha256);
const at = { client: null, task: 'new', way: hasPackage ? 'package' : 'source' };

/** Chỉ nhận đúng các chữ đã biết trong #; mọi tham số ? đều bỏ. */
function read() {
  const [client, task] = location.hash.slice(1).split('/');
  at.client = CLIENTS.includes(client) ? client : null;
  at.task = TASKS.includes(task) ? task : 'new';
}
const go = (client, task = 'new') => { location.hash = client ? `${client}/${task}` : ''; };

const say = (text) => { $('say').textContent = text; clearTimeout(say.timer); say.timer = setTimeout(() => { $('say').textContent = ''; }, 6000); };
async function copy(field) {
  try { await navigator.clipboard.writeText(field.value); say(t.copied); } catch { field.focus(); field.select(); say(t.copyFailed); }
}

/** Lời nhắc đọc được trước, nút mở và nút chép. Liên kết chưa thử thì nút chép đứng trước. */
function filled(id, text, { copyName = t.copyText, brief = false } = {}) {
  const field = h('textarea', { id, readOnly: true, value: text, rows: Math.ceil(text.length / 62) + text.split('\n').length, spellcheck: false });
  const link = !text.includes('.invalid/') && openLink(at.client, text); // gói mẫu thì không đưa cho trợ lý
  const first = link && at.client === 'codex';
  const open = link && h('a', { className: first ? 'button primary' : 'button', href: link, rel: 'noreferrer', data: { open: at.client }, textContent: t.open[at.client] });
  const take = h('button', { type: 'button', className: first ? '' : 'primary', data: { copy: id }, textContent: copyName, onclick: () => copy(field) });
  return h('div', {}, h('label', { htmlFor: id, textContent: t.promptLabel }), !brief && h('p', { className: 'hint', textContent: t.promptHint }), field,
    h('div', { className: 'row' }, first ? [open, take] : [take, open]),
    link && !brief && h('p', { className: 'hint', textContent: `${!first && RELEASE.clients[at.client].status !== 'PASS' ? `${t.linkUntried} ` : ''}${t.openHint}` }));
}

const mb = (bytes) => `${(bytes / 1e6).toLocaleString(lang, { maximumFractionDigits: bytes < 1e6 ? 2 : 0 })} MB`;
const outside = (url, text) => h('a', { href: url, rel: 'noreferrer', textContent: text });
const file = (f) => [h('code', { textContent: f.name }), f.sha256 && [h('br'), 'SHA-256 ', h('code', { textContent: f.sha256 }), `, ${f.signature ? t.signed : t.unsigned}`], f.url && [h('br'), KIND === 'fixture' ? h('span', { textContent: f.url }) : outside(f.url, t.download)]];

function facts() {
  const { client, task, way } = at;
  const making = task === 'new';
  const source = making && way === 'source';
  const rows = [[t.facts.status, t.status[RELEASE.clients[client].status]]];
  rows.push([t.facts.need, making ? `${source ? t.needSource : t.needNew}${source && client.startsWith('codex') ? ` ${t.needSourceCodex}` : ''}` : t.needHave]);
  if (source) rows.push([t.facts.from, [outside(`${RELEASE.lab.repo}/tree/${RELEASE.lab.sha}`, 'Mạch Lab'), ' ', h('code', { textContent: RELEASE.lab.sha }), h('br'), outside(`${RELEASE.cad.repo}/tree/${RELEASE.cad.sha}`, 'CAD3D'), ' ', h('code', { textContent: RELEASE.cad.sha })]], [t.facts.size, t.sizeSource]);
  else if (making) rows.push([t.installerFile, file(RELEASE.installer)], [t.facts.size, mb(RELEASE.installer.bytes)]);
  if (making && client === 'claude-chat') rows.push([t.extension, RELEASE.extension.url ? file(RELEASE.extension) : [file(RELEASE.extension), h('br'), t.extensionNone]]);
  rows.push([t.facts.version, RELEASE.id], [t.facts.permission, making ? t.permNew : task === 'check' ? t.permCheck : t.permHave], [t.facts.client, outside(RELEASE.official[client.endsWith('cli') ? client : client.split('-')[0]].url, t.official)]);
  return h('dl', {}, rows.map(([k, v]) => [h('dt', { textContent: k }), h('dd', {}, v)]));
}

const steps = (list) => h('ol', {}, list.map((s) => h('li', { textContent: s })));
const pick = (label, names, now, onpick, key) => h('div', { className: `pick ${key}`, role: 'group', 'aria-label': label }, key === 'way' && h('span', { className: 'hint', textContent: label }), Object.entries(names).map(([k, name]) => h('button', { type: 'button', data: { [key]: k }, 'aria-pressed': String(k === now), textContent: name, onclick: () => onpick(k) })));

const bodies = {
  new() {
    const { client, way } = at;
    const text = prompt(way === 'package' ? 'install' : 'source', { lang, client, release: RELEASE });
    // Chat không có dòng lệnh: lời nhắc cài thuộc về tab Code, ở đây chỉ còn các bước và tệp tiện ích.
    return [
      client !== 'claude-chat' && pick(t.sourcesAria, t.sources, way, (k) => { at.way = k; draw(); }, 'way'),
      h('div', { className: 'work' },
        h('div', {}, client === 'claude-chat' ? [h('h3', { textContent: t.after }), steps(t.steps[client]), h('div', { className: 'row' }, h('button', { type: 'button', className: 'primary', textContent: t.viaCode, onclick: () => go('claude-code') }))]
          : [text ? filled('prompt', text, { copyName: t.copyPrompt }) : h('p', { className: 'notice', textContent: t.noPrompt }), h('h3', { className: 'small', textContent: t.after }), steps(t.steps[client])]),
        facts()),
    ];
  },
  have: () => [h('div', { className: 'work' }, h('div', {}, at.client === 'claude-chat' ? steps(t.steps['claude-chat'].slice(1)) : [filled('prompt', prompt('connect', { lang, client: at.client, release: RELEASE })), steps(t.steps[at.client])]), facts())],
  check: () => [h('p', { className: 'notice', textContent: t.checkStatus }), h('div', { className: 'work' },
    h('div', {},
      h('div', { className: 'step' }, h('h3', { textContent: t.checkTitle }), h('p', { textContent: t.checkSteps }), at.client === 'claude-chat' && h('p', { textContent: t.checkChat }), filled('check', prompt('check', { lang }))),
      h('div', { className: 'step' }, h('h3', { textContent: t.tryTitle }), h('p', { textContent: t.trySteps }), filled('try', prompt('tryout', { lang }), { brief: true }))),
    facts())],
  remove: () => [h('p', { textContent: t.removeSteps }), at.client === 'claude-chat' && h('p', { className: 'notice', textContent: t.removeChat }), h('div', { className: 'work' }, filled('prompt', prompt('disconnect', { lang, client: at.client, release: RELEASE })), facts())],
};

function draw() {
  const { client, task } = at;
  for (const b of document.querySelectorAll('[data-client]')) b.setAttribute('aria-expanded', String(Boolean(client) && (b.dataset.client === client || (b.dataset.client === 'claude' && ['claude-code', 'claude-chat'].includes(client)))));
  const panel = $('panel');
  panel.hidden = !client;
  if (!client) return panel.replaceChildren();
  if (client === 'claude') {
    return panel.replaceChildren(h('h2', { textContent: t.askClaude }), h('div', { className: 'ask' }, [['claude-code', t.viaCode, t.viaCodeNote], ['claude-chat', t.viaChat, t.viaChatNote]].map(([k, name, note]) => h('button', { type: 'button', data: { go: k }, onclick: () => go(k) }, h('b', { textContent: name }), h('span', { className: 'hint', textContent: note })))));
  }
  if (client === 'manual') {
    return panel.replaceChildren(h('h2', { textContent: t.manualTitle }), h('p', { textContent: t.manualSay }), h('table', {}, h('thead', {}, h('tr', {}, t.manualHead.map((x) => h('th', { scope: 'col', textContent: x })))), h('tbody', {}, t.manualRows.map((r) => h('tr', {}, h('td', {}, h('code', { textContent: r[0] })), h('td', { textContent: r[1] }), h('td', { textContent: r[2] }))))), steps(t.manualSteps));
  }
  return panel.replaceChildren(h('h2', { textContent: clientName(client, lang) }), pick(t.tasksAria, t.tasks, task, (k) => go(client, k), 'task'), ...bodies[task]().filter(Boolean));
}

function lamp(button) {
  const on = button.classList.contains('on');
  $('lamp-on').hidden = !on;
  $('lamp-off').hidden = on;
  for (const b of $('levels').children) b.setAttribute('aria-pressed', String(b === button));
}

if (location.search) history.replaceState(null, '', location.pathname + location.hash);
for (const b of document.querySelectorAll('[data-client]')) b.onclick = () => go(b.dataset.client);
for (const b of $('levels').children) b.onclick = () => lamp(b);
$('lang').addEventListener('click', (e) => { e.currentTarget.hash = location.hash; });
window.addEventListener('hashchange', () => {
  const before = at.client;
  read();
  draw();
  if (at.client && at.client !== before) { $('panel').scrollIntoView({ block: 'start' }); $('panel').focus({ preventScroll: true }); }
});
read();
draw();
