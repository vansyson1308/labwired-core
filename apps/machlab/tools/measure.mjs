#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Đo trên bản dist/ trong Chromium: dung lượng, thời gian tới lần chạy đầu, độ
// trễ mỗi mẫu, bộ nhớ, và so với một máy trạng thái JS (chỉ để biết giá của
// engine; máy trạng thái này không có trong ứng dụng).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, release as osRelease, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const APP = resolve(import.meta.dirname, '..');
const DUSK = [80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80];
const stats = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const q = (p) => +s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)].toFixed(2);
  return { n: s.length, p50: q(0.5), p95: q(0.95), max: q(1) };
};

const { server, url } = await serve();
const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });

/** Mỗi lần là một ngữ cảnh mới: không có bộ đệm HTTP hay localStorage. */
async function coldStart(slowdown, network) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  if (network) await cdp.send('Network.enable').then(() => cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (network * 1e6) / 8, uploadThroughput: 1e6 }));
  await page.goto(url);
  await page.waitForFunction(() => performance.getEntriesByName('machlab-ready').length, null, { timeout: 90000 });
  const readyMs = await page.evaluate(() => performance.getEntriesByName('machlab-ready')[0].startTime);
  // Từ lúc bấm tới khi mẫu đầu tiên hiện ra, gồm khởi động ELF.
  await page.getByLabel(/mấy lần/).fill('3');
  await page.getByRole('button', { name: 'Chốt dự đoán' }).click();
  const firstSampleMs = await page.evaluate(() => new Promise((done) => {
    const t0 = performance.now();
    const o = new MutationObserver(() => { if (document.querySelector('.run-state').textContent.includes('Mẫu 1')) { o.disconnect(); done(performance.now() - t0); } });
    o.observe(document.querySelector('.run-state'), { childList: true, characterData: true, subtree: true });
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Bước một mẫu').click();
  }));
  await context.close();
  return { readyMs, firstSampleMs };
}

async function latency() {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  const r = await page.evaluate(async (dusk) => {
    const [lab, wasm] = await Promise.all([fetch('lab.json').then((x) => x.json()), fetch('labwired.wasm').then((x) => x.arrayBuffer())]);
    const elfs = Object.fromEntries(Object.entries(lab.elfs).map(([k, v]) => [k, Uint8Array.from(atob(v), (c) => c.charCodeAt(0))]));
    const w = new Worker('worker.js');
    let id = 0;
    const send = (m) => new Promise((ok, no) => { const me = ++id; const h = ({ data }) => { if (data.id !== me) return; w.removeEventListener('message', h); data.ok ? ok(data.result) : no(new Error(data.message)); }; w.addEventListener('message', h); w.postMessage({ id: me, ...m }); });
    await send({ op: 'init', release: lab.release, systemYaml: lab.systemYaml, chipYaml: lab.chipYaml, elfs, wasm });
    const roundTrip = []; const inWorker = []; const open = [];
    for (let k = 0; k < 60; k += 1) {
      let t = performance.now();
      const { sessionId } = await send({ op: 'open', presetId: 'bat40-tat60' });
      open.push(performance.now() - t);
      for (const pct of dusk) {
        t = performance.now();
        const s = await send({ op: 'sample', sessionId, pct });
        roundTrip.push(performance.now() - t);
        inWorker.push(s.workerMs);
      }
      await send({ op: 'close', sessionId });
    }
    // Đối chứng: máy trạng thái JS, cùng quyết định.
    let on = 0; let sink = 0; const N = 5e6;
    const t0 = performance.now();
    for (let k = 0; k < N; k += 1) { const v = dusk[k % dusk.length]; on = v < 40 ? 1 : v >= 60 ? 0 : on; sink += on; }
    const controlNs = ((performance.now() - t0) / N) * 1e6;
    return { roundTrip, inWorker, open, controlNs, sink };
  }, DUSK);
  await context.close();
  return r;
}

async function memory() {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => performance.getEntriesByName('machlab-ready').length);
  const cdp = await browser.newBrowserCDPSession();
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  const rss = processInfo.filter((p) => p.type === 'renderer').map((p) => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${p.id}/status`, 'utf8'))[1]) / 1024);
  await context.close();
  return Math.round(Math.max(...rss));
}

const rssMb = await memory().catch(() => null);
const run = async (n, ...args) => { const out = []; for (let i = 0; i < n; i += 1) out.push(await coldStart(...args)); return { ready: stats(out.map((x) => x.readyMs)), firstSample: stats(out.map((x) => x.firstSampleMs)) }; };
const normal = await run(10, 1, null);
const slow = await run(5, 6, 20);
const l = await latency();
const { engine, buildId, files } = JSON.parse(readFileSync(join(APP, 'dist/release.json'), 'utf8'));
const report = {
  date: new Date().toISOString().slice(0, 10), buildId, engineCommit: engine.commit,
  machine: { cpu: cpus()[0].model, cores: cpus().length, ramGb: Math.round(totalmem() / 2 ** 30), os: `Linux ${osRelease()}`, node: process.version, chromium: browser.version() },
  sizeBytes: { wasm: engine.wasmBytes, wasmGzip: engine.wasmGzipBytes, standaloneHtml: files['mach-lab-mot-tep.html'].bytes },
  coldStartMs: { 'máy đo, mạng nội bộ': normal, 'giả lập: CPU chậm 6 lần, mạng 20 Mbit/s': slow },
  bootMs: stats(l.open), sampleRoundTripMs: stats(l.roundTrip), sampleInWorkerMs: stats(l.inWorker),
  rendererRssMb: rssMb, controlStateMachineNsPerSample: +l.controlNs.toFixed(1),
};
mkdirSync(join(APP, 'reports'), { recursive: true });
writeFileSync(join(APP, 'reports/do-hieu-nang.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 1));
await browser.close();
server.closeAllConnections();
server.close();
