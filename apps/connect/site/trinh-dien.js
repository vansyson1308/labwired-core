// SPDX-License-Identifier: MIT
// Hai cảnh đầu của trang: phát lại năm mẫu, và thử thu vỏ. Mọi con số, bật tắt, chỗ vướng và khối 3D lấy từ bản ghi trong
// mau.js. Bản ghi thiếu hoặc không khớp mã thì cảnh đó nói rõ và không cho bấm.
import { Khung } from './khoi-3d.js';

const $ = (id) => document.getElementById(id);
const hex = async (data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromText = (text) => new TextEncoder().encode(text);
const fromGlb = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Lý do không dùng được bản ghi, theo từng cảnh. Rỗng là dùng được. */
export function problems(d) {
  if (d?.schema !== 'hardware-studio.demo-recording-data' || d.version !== 1) return { signal: ['thiếu bản ghi'], shape: ['thiếu bản ghi'] };
  const signal = [];
  const shape = [];
  let trace = null;
  try { trace = JSON.parse(d.signal.text); } catch { signal.push('không đọc được trace'); }
  if (trace) {
    if (trace.elfSha256 !== d.elf?.sha256 || trace.engineSha256 !== d.engine?.sha256) signal.push('trace không nói về tệp ELF này');
    if (!Array.isArray(d.frames) || d.frames.length !== trace.samples.length || d.frames.some((f, i) => f.sample !== i + 1 || f.level !== trace.samples[i] || f.lamp !== trace.outputs[i])) signal.push('khung không khớp trace');
  }
  const need = ['goc', 'hep', 'sua'];
  if (need.some((id) => !d.states?.some((s) => s.id === id))) shape.push('thiếu một trạng thái của vỏ');
  for (const s of d.states ?? []) for (const p of [...s.parts, ...s.shared]) if (!d.meshes?.[p.mesh]) shape.push(`thiếu lưới ${s.id}/${p.id ?? p.a}`);
  // Tín hiệu được vẽ trên bản gốc nên thiếu khối của bản gốc thì cảnh đầu cũng không có gì để hiện.
  const first = d.states?.find((s) => s.id === 'goc');
  if (!first || first.parts.some((p) => !d.meshes?.[p.mesh]) || d.frames?.some((f) => f.cad !== first.contentHash)) signal.push('khung không khớp bản CAD');
  return { signal, shape };
}

/** Tính lại mọi mã ngay trong trình duyệt. null: trình duyệt không có bộ băm. */
export async function recheck(d) {
  if (!globalThis.crypto?.subtle) return null;
  const wrong = [];
  if (await hex(fromText(d.signal.text)) !== d.signal.sha256) wrong.push('trace');
  for (const [code, glb] of Object.entries(d.meshes)) if (await hex(fromGlb(glb)) !== code) wrong.push(code.slice(0, 8));
  return { wrong, count: 1 + Object.keys(d.meshes).length };
}

const ROOM = (level) => Math.max(0, Math.min(1, (level - 12) / 68));

export async function start({ demo, t, lang, h }) {
  const num = (v, digits = 1) => v.toLocaleString(lang, { maximumFractionDigits: digits });
  const fill = (text, all) => text.replace(/\{(\w+)\}/g, (_, k) => all[k]);
  const bad = problems(demo);
  const checked = demo && !bad.signal.length && !bad.shape.length ? await recheck(demo).catch(() => null) : null;
  if (checked?.wrong.length) { bad.signal.push(...checked.wrong); bad.shape.push(...checked.wrong); }
  const shut = (scene, notice) => { $(notice).hidden = false; for (const b of $(scene).querySelectorAll('button, input')) b.disabled = true; };
  const open = (scene) => { for (const b of $(scene).querySelectorAll('button, input')) b.disabled = false; };
  const views = [];
  /** Không vẽ được 3D thì ảnh chụp từ cùng mô hình thế chỗ, kèm một câu nói rõ. */
  const stage = (id, options, picture) => {
    const host = $(id);
    const view = new Khung(host, demo, options);
    const word = () => { host.parentElement.querySelector('.nogl').textContent = view.state === 'on' ? '' : view.state === 'lost' ? t.glLost : t.glNone; host.querySelector('img').src = picture(); };
    view.addEventListener('state', word);
    word();
    views.push(view);
    (globalThis.khung ??= {})[id] = view; // để chụp ảnh dự phòng và để phép thử hỏi đúng khung đang vẽ
    return { view, word };
  };
  const tools = (id, view) => { for (const [act, go] of Object.entries({ left: () => view.orbit(-0.26, 0), right: () => view.orbit(0.26, 0), reset: () => view.reset() })) $(id).querySelector(`[data-act=${act}]`).onclick = go; };
  const image = (name) => document.querySelector(`#anh [data-name="${name}"]`).src;

  if (bad.signal.length) { shut('mo-phong', 'mo-phong-thieu'); $('xem').setAttribute('aria-disabled', 'true'); $('hero-label').textContent = t.missing; } else {
    const base = demo.states.find((s) => s.id === 'goc');
    const { frames } = demo;
    const hero = stage('hero-stage', { label: t.modelLabel, home: { yaw: -0.52, pitch: 0.98 } }, () => image('sang-20'));
    hero.view.show({ state: base, lamp: frames[2].lamp, room: ROOM(frames[2].level) });
    $('hero-label').textContent = fill(t.frameLabel, { n: 3, all: frames.length, level: frames[2].level, lamp: frames[2].lamp ? t.on : t.off });

    let at = 2;
    let timer = null;
    const frame = () => frames[at - 1];
    const main = stage('mo-phong-stage', { label: t.modelLabel }, () => image(frame().lamp ? `sang-${frame().level}` : `tat-${frame().level}`));
    const twins = frames.filter((f) => f.level === 51).map((f) => f.sample);
    const draw = () => {
      const f = frame();
      const word = f.lamp ? t.on : t.off;
      const label = fill(t.frameLabel, { n: f.sample, all: frames.length, level: f.level, lamp: word });
      main.view.show({ state: base, lamp: f.lamp, room: ROOM(f.level) });
      main.word();
      const stageBox = $('mo-phong-stage');
      stageBox.dataset.level = f.level;
      main.view.canvas.setAttribute('aria-label', `${t.modelLabel} ${label}`);
      $('frame-label').textContent = label;
      $('frame-label').dataset.lamp = f.lamp;
      $('keo').value = f.sample;
      $('keo').setAttribute('aria-valuetext', label);
      for (const b of $('levels').children) b.setAttribute('aria-pressed', String(Number(b.dataset.sample) === f.sample));
      for (const g of document.querySelectorAll('#bieu-do [data-sample]')) g.classList.toggle('now', Number(g.dataset.sample) === f.sample);
      for (const b of document.querySelectorAll('[data-twin]')) b.setAttribute('aria-pressed', String(Number(b.dataset.twin) === f.sample));
      $('vi-sao').textContent = t.why[f.sample - 1];
      const rows = [[t.ev.frame, `${f.sample}/${frames.length}`], [t.ev.input, `ADC0 = ${f.level}`], [t.ev.output, `PB5 = ${f.lamp} (${word})`], [t.ev.trace, demo.signal.sha256], [t.ev.elf, `${demo.elf.name}, ${demo.elf.sha256}`], [t.ev.engine, demo.engine.sha256], [t.ev.cad, f.cad], [t.ev.source, `Mạch Lab ${demo.sources.lab}, CAD3D ${demo.sources.cad}`], [t.ev.recorded, `${demo.recorded.at.slice(0, 10)}, ${demo.recorded.platform}, ${demo.recorded.package}`]];
      $('chung-cu').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', {}, h('code', { textContent: v }))]));
    };
    const stop = () => { clearTimeout(timer); timer = null; $('phat').textContent = at === frames.length ? t.again : t.play; };
    const go = (n) => { at = Math.min(frames.length, Math.max(1, n)); draw(); };
    /** Phát từng mẫu và dừng ở mỗi mẫu 51 để người xem so. */
    const run = () => { if (at === frames.length) go(1); else go(at + 1); if (twins.includes(at) || at === frames.length) { stop(); if (twins.includes(at)) $('phat').textContent = t.goOn; return; } $('phat').textContent = t.pause; timer = setTimeout(run, 1500); };
    open('mo-phong');
    $('phat').onclick = () => { if (timer) stop(); else run(); };
    $('keo').oninput = () => { stop(); go(Number($('keo').value)); stop(); };
    for (const b of $('levels').children) b.onclick = () => { stop(); go(Number(b.dataset.sample)); stop(); };
    for (const b of document.querySelectorAll('[data-twin]')) b.onclick = () => { stop(); go(Number(b.dataset.twin)); stop(); };
    // “Xem mô phỏng”: xuống cảnh một và phát từ đầu.
    $('xem').onclick = () => { stop(); go(1); timer = setTimeout(run, 1300); $('phat').textContent = t.pause; };
    tools('mo-phong-tools', main.view);
    $('ma').textContent = checked ? fill(t.hashOk, { n: checked.count }) : t.hashNone;
    go(2);
    stop();
  }

  if (bad.shape.length) shut('thu-vo', 'thu-vo-thieu'); else {
    const by = Object.fromEntries(demo.states.map((s) => [s.id, s]));
    let at = 'goc';
    let lid = true;
    const { view, word } = stage('thu-vo-stage', { label: t.modelLabel, home: { yaw: 0.5, pitch: 0.86 } }, () => image(at === 'goc' ? 'vo-80' : at === 'hep' ? 'vo-70-vuong' : 'vo-70-sua'));
    const name = (id) => t.partNames[id];
    const middle = (p) => p[0].map((v, i) => (v + p[1][i]) / 2);
    const cap = (x) => x[0].toLocaleUpperCase(lang) + x.slice(1);
    const words = (f) => cap(f.code === 'interference' ? fill(t.clash, { a: name(f.elements[0]), b: name(f.elements[1]), v: num(f.value) }) : f.code === 'clearance' ? fill(t.close, { a: name(f.elements[0]), b: name(f.elements[1]), v: num(f.value), min: num(f.limit) }) : f.code);
    const draw = () => {
      const s = by[at];
      const ok = s.status === 'meetsRules' && s.blocking === 0;
      const hit = s.findings.find((f) => f.code === 'interference');
      view.show({ state: s, room: 1, lamp: 0, ghost: hit ? ['lid', 'base'] : ['lid'], hide: lid ? [] : ['lid'], marks: hit ? [{ at: middle(hit.span), text: fill(t.clashTag, { v: num(hit.value) }), kind: 'bad', up: 46 }] : [] });
      word();
      $('thu-vo-label').textContent = `${fill(t.shellLabel, { w: num(s.figures.width), x: num(s.figures.mountX) })}`;
      for (const b of document.querySelectorAll('[data-shell]')) { b.setAttribute('aria-pressed', String(b.dataset.shell === at)); }
      $('ket-luan').className = `verdict ${ok ? 'good' : 'bad'}`;
      $('ket-luan').replaceChildren(h('b', { textContent: ok ? t.fits : fill(t.breaks, { n: s.findings.length }) }), ...(ok ? [h('span', { textContent: at === 'goc' ? t.fitsBase : t.fitsFixed })] : [h('ul', {}, s.findings.map((f) => h('li', { textContent: words(f) })))]));
      const low = (a, b) => s.gaps.find((g) => g.a === a && g.b === b);
      const rows = [[t.sv.width, `${num(s.figures.width)} mm`], [t.sv.mount, `x = ${num(s.figures.mountX)} mm`], [t.sv.shared, `${num(s.findings.filter((f) => f.code === 'interference').reduce((v, f) => v + f.value, 0))} mm³`], [t.sv.lid, `${num(low('lid', 'light_sensor').gapMm, 2)} mm`], [t.sv.plug, `${num(low('base', 'plug').gapMm, 2)} mm`]];
      $('so-do').replaceChildren(...rows.flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', { textContent: v })]));
      $('vo-geometry').textContent = ok ? t.levels.geometryOk : t.levels.geometryBad;
      $('vo-geometry').closest('li').dataset.state = ok ? 'done' : 'bad';
      $('vo-chung-cu').replaceChildren(...[[t.ev.cad, s.contentHash], [t.ev.change, Object.keys(s.set).length ? Object.entries(s.set).map(([k, v]) => `${k} = ${v}`).join(', ') : t.ev.noChange], [t.ev.source, `CAD3D ${demo.sources.cad}`], [t.ev.meshes, s.parts.map((p) => `${name(p.id)} ${p.mesh.slice(0, 12)}`).join(', ')]].flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', {}, h('code', { textContent: v }))]));
    };
    open('thu-vo');
    for (const b of document.querySelectorAll('[data-shell]')) b.onclick = () => { at = b.dataset.shell; draw(); };
    $('dat-lai').onclick = () => { at = 'goc'; lid = true; $('nap').setAttribute('aria-pressed', 'false'); view.reset(); draw(); };
    $('nap').onclick = () => { lid = !lid; $('nap').setAttribute('aria-pressed', String(!lid)); draw(); };
    tools('thu-vo-tools', view);
    draw();
  }
  return { bad, views };
}
