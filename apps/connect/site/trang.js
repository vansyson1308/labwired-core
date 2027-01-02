// SPDX-License-Identifier: MIT
// Trang kết nối. Không gọi mạng, không dò máy, không tự mở ứng dụng: chỉ soạn chữ và chờ người dùng bấm.
import { RELEASE, KIND } from './ban.js';
import { TEXT } from './chu.js';
import { clientName, openLink, prompt } from './loi-nhac.js';
import { start } from './trinh-dien.js';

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
/** Có tệp .exe để tải thì nó là đường chính; gói ZIP vẫn còn cho người muốn xem từng tệp. */
const exe = Boolean(RELEASE.setup?.url);
const at = { client: null, task: 'new', way: 'package' };
/** Tên trên nút Nối của Studio. */
const IN_STUDIO = { codex: 'Codex', 'codex-cli': 'Codex', 'claude-code': 'Claude Desktop', 'claude-chat': 'Claude Desktop', 'claude-cli': 'Claude Code' };

/** Chỉ nhận đúng các chữ đã biết trong #; mọi tham số ? đều bỏ. */
function read() {
  const [client, task] = location.hash.slice(1).split('/');
  at.client = CLIENTS.includes(client) ? client : null;
  at.task = TASKS.includes(task) ? task : 'new';
}
const go = (client, task = 'new') => { location.hash = client ? `${client}/${task}` : ''; };

const say = (text) => { $('say').textContent = text; clearTimeout(say.timer); say.timer = setTimeout(() => { $('say').textContent = ''; }, 6000); };
/** Lời nhắc hẹn sẵn khi bấm mở ứng dụng. Đã sao chép thì không còn gì để nhắc, và nó không được đè lên dòng báo đã sao chép. */
let reminder = null;
async function copy(field) {
  clearTimeout(reminder);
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

/** Commit chưa có trên GitHub thì chỉ dẫn tới kho. */
const tree = (r) => (r.public === false ? r.repo : `${r.repo}/tree/${r.sha}`);

function facts() {
  const { client, task, way } = at;
  const making = task === 'new';
  const source = making && way === 'source' && client !== 'claude-chat';
  const main = exe ? RELEASE.setup : RELEASE.installer;
  const rows = [[t.facts.status, t.status[RELEASE.clients[client].status]]];
  rows.push([t.facts.need, making ? `${source ? t.needSource : t.needNew}${source && client.startsWith('codex') ? ` ${t.needSourceCodex}` : ''}` : t.needHave]);
  if (source) rows.push([t.facts.from, [outside(tree(RELEASE.lab), 'Mạch Lab'), ' ', h('code', { textContent: RELEASE.lab.sha }), h('br'), outside(tree(RELEASE.cad), 'CAD3D'), ' ', h('code', { textContent: RELEASE.cad.sha })]], [t.facts.size, t.sizeSource]);
  else if (making) rows.push(...(exe ? [[t.setupFile, file(RELEASE.setup)]] : []), [t.installerFile, file(RELEASE.installer)], [t.facts.size, main.bytes ? mb(main.bytes) : t.sizeNone], [t.facts.publisher, main.signature?.subject ?? t.publisherNone]);
  if (making && client === 'claude-chat') rows.push([t.extension, RELEASE.extension.url ? file(RELEASE.extension) : [file(RELEASE.extension), h('br'), t.extensionNone]]);
  rows.push([t.facts.version, RELEASE.id], [t.facts.permission, making ? (source ? t.permNew : t.permPackage) : task === 'check' ? t.permCheck : t.permHave], ...(making ? [[t.facts.cost, t.cost]] : []), [t.facts.client, outside(RELEASE.official[client.endsWith('cli') ? client : client.split('-')[0]].url, t.official)]);
  return h('dl', {}, rows.map(([k, v]) => [h('dt', { textContent: k }), h('dd', {}, v)]));
}

const steps = (list) => h('ol', {}, list.map((s) => h('li', { textContent: s })));
const pick = (label, names, now, onpick, key) => h('div', { className: `pick ${key}`, role: 'group', 'aria-label': label }, key === 'way' && h('span', { className: 'hint', textContent: label }), Object.entries(names).map(([k, name]) => h('button', { type: 'button', data: { [key]: k }, 'aria-pressed': String(k === now), textContent: name, onclick: () => onpick(k) })));

/** Đường ngắn: mọi thứ làm trong Studio, trợ lý chỉ cần khi thử. */
const short = (client, making) => {
  const app = client === 'claude-code' || client === 'claude-chat' ? 'claude' : client;
  return [making && (exe ? t.short.getExe : t.short.get), making ? (exe ? t.short.installExe : t.short.install) : t.short.open, t.short.connect(IN_STUDIO[client]), t.short.restart[app], t.short.trial].filter(Boolean);
};
const more = (name, ...kids) => h('details', { className: 'more' }, h('summary', { textContent: name }), kids);
const ofChat = () => at.client === 'claude-chat' && more(t.orExtension, steps(t.steps['claude-chat']));

const bodies = {
  new() {
    const { client } = at;
    const way = client === 'claude-chat' ? 'package' : at.way; // Chat không có dòng lệnh nên không dựng từ nguồn được
    const text = way === 'package' ? (client === 'claude-chat' ? null : prompt('install', { lang, client, release: RELEASE })) : prompt('source', { lang, client, release: RELEASE });
    const get = exe ? RELEASE.setup : RELEASE.installer;
    const left = way === 'package'
      ? [get.url && KIND !== 'fixture' ? h('div', { className: 'row' }, h('a', { className: 'button primary', href: get.url, rel: 'noreferrer', textContent: `${t.download} ${get.name}` })) : h('p', { className: 'notice', textContent: t.noPackage }),
        steps(short(client, true)), ofChat(), text && more(t.helpInstall, filled('prompt', text, { copyName: t.copyPrompt }), steps(t.steps[client]))]
      : !text ? [h('p', { className: 'notice', textContent: t.noSource })] : [filled('prompt', text, { copyName: t.copyPrompt }), h('h3', { className: 'small', textContent: t.after }), steps(t.steps[client])];
    return [client !== 'claude-chat' && pick(t.sourcesAria, t.sources, way, (k) => { at.way = k; draw(); }, 'way'), h('div', { className: 'work' }, h('div', {}, left), facts())];
  },
  have: () => [h('div', { className: 'work' }, h('div', {}, steps(short(at.client, false)), ofChat(), at.client !== 'claude-chat' && more(t.helpConnect, filled('prompt', prompt('connect', { lang, client: at.client, release: RELEASE })), steps(t.steps[at.client]))), facts())],
  check: () => [h('p', { className: 'notice', textContent: t.checkStatus }), h('div', { className: 'work' },
    h('div', {},
      h('div', { className: 'step' }, h('h3', { textContent: t.checkTitle }), h('p', { textContent: t.checkSteps }), at.client === 'claude-chat' && h('p', { textContent: t.checkChat }), filled('check', prompt('check', { lang }))),
      h('div', { className: 'step' }, h('h3', { textContent: t.tryTitle }), h('p', { textContent: t.trySteps }), filled('try', prompt('tryout', { lang }), { brief: true }))),
    facts())],
  remove: () => [h('p', { textContent: t.removeSteps }), at.client === 'claude-chat' && h('p', { className: 'notice', textContent: t.removeChat }), h('div', { className: 'work' }, h('div', {}, steps([t.short.remove(IN_STUDIO[at.client])]), more(t.helpRemove, filled('prompt', prompt('disconnect', { lang, client: at.client, release: RELEASE })))), facts())],
};

function draw() {
  const { client, task } = at;
  for (const b of document.querySelectorAll('[data-client]')) b.setAttribute('aria-expanded', String(Boolean(client) && (b.dataset.client === client || (b.dataset.client === 'claude' && ['claude-code', 'claude-chat'].includes(client)))));
  if (hostOf(client) && hostOf(client) !== shown) host(hostOf(client));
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

/** Mỗi trợ lý là một đường riêng; chỉ hiện nút làm được thật. */
const HOSTS = { chat: 'claude-chat', code: 'claude-code', codex: 'codex', antigravity: null };
const hostOf = (client) => ({ 'claude-chat': 'chat', 'claude-code': 'code', 'claude-cli': 'code', codex: 'codex', 'codex-cli': 'codex' })[client];
export const samplePrompt = (host, x = t) => `${x.hosts.start[host]}\n\n${x.hosts.prompt}\n\n${x.hosts.guard}`;
let shown = 'chat';
function host(id) {
  shown = id;
  const x = t.hosts.list[id];
  const w = t.hosts;
  for (const b of document.querySelectorAll('[data-host]')) b.setAttribute('aria-pressed', String(b.dataset.host === id));
  const client = HOSTS[id];
  const field = h('textarea', { id: 'cau-thu', readOnly: true, value: samplePrompt(id), rows: 11, spellcheck: false });
  const get = exe ? RELEASE.setup : RELEASE.installer;
  const row = (state, name, text) => h('li', { data: { state } }, h('b', { textContent: name }), h('span', { textContent: text }));
  $('host').replaceChildren(h('div', { className: 'work' },
    h('div', {}, h('h3', { textContent: x.name }),
      h('ul', { className: 'checks wide' }, row('way', w.way, x.way), row('done', w.tried, x.tried), row('none', w.untried, x.untried), row('need', w.need, x.need), row('gone', w.remove, x.remove)),
      x.stepsList && h('div', {}, h('h4', { textContent: w.steps }), steps(x.stepsList)),
      h('div', { className: 'row' },
        client && h('button', { type: 'button', className: 'primary', data: { client }, 'aria-expanded': String(at.client === client), 'aria-controls': 'panel', textContent: w.steps, onclick: () => go(client) }),
        get.url && KIND !== 'fixture' ? h('a', { className: 'button', href: get.url, rel: 'noreferrer', textContent: w.get }) : h('button', { type: 'button', disabled: true, 'aria-describedby': 'chua-tai', textContent: w.get })),
      !(get.url && KIND !== 'fixture') && h('p', { className: 'hint', id: 'chua-tai', textContent: w.noGet }),
      h('p', { className: 'hint', textContent: w.confirm })),
    h('div', {}, h('label', { htmlFor: 'cau-thu', textContent: w.ask }), h('p', { className: 'hint', textContent: w.askHint }), field, h('div', { className: 'row' }, h('button', { type: 'button', data: { copy: 'cau-thu' }, textContent: w.copy, onclick: () => copy(field) })))));
}

if (location.search) history.replaceState(null, '', location.pathname + location.hash);
for (const b of document.querySelectorAll('[data-client]')) b.onclick = () => go(b.dataset.client);
for (const b of document.querySelectorAll('[data-host]')) b.onclick = () => host(b.dataset.host);
$('lang').addEventListener('click', (e) => { e.currentTarget.hash = location.hash; });
window.addEventListener('hashchange', () => {
  const before = at.client;
  read();
  draw();
  if (at.client && at.client !== before) { $('panel').scrollIntoView({ block: 'start' }); $('panel').focus({ preventScroll: true }); }
});
// Không mở được ứng dụng thì trình duyệt không báo gì. Sau vài giây mà trang vẫn đang ở trước mặt thì nhắc đường sao chép.
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('a[data-open]')) return;
  let left = false;
  const gone = () => { left = true; };
  window.addEventListener('blur', gone, { once: true });
  clearTimeout(reminder);
  reminder = setTimeout(() => { window.removeEventListener('blur', gone); if (!left && !document.hidden) say(t.hosts.openFailed); }, 2500);
});
read();
host('chat');
draw();
const demo = await import('./mau.js').then((m) => m.DEMO, () => null);
await start({ demo, t: t.demo, lang, h });
document.documentElement.dataset.ready = '1';
