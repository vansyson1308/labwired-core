#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Mở Hardware Studio AI trên máy này.
//
//   node start.mjs --cad duong/dan/cad3d-mcp     khi chạy từ mã nguồn
//
// Trong gói Windows, Start-Hardware-Studio.cmd gọi tệp này. Biến môi trường, dùng khi kiểm thử:
// HARDWARE_STUDIO_DATA là chỗ ghi dữ liệu, HARDWARE_STUDIO_NO_OPEN=1 để không mở trình duyệt,
// HARDWARE_STUDIO_IDLE_SECONDS đổi thời gian chờ trước khi tự tắt.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LAB_SERVER, cadProgram, dataHome, manifest } from './layout.mjs';
import { claim } from './lock.mjs';

// Chạy ẩn thì đầu ra có thể không có ai đọc; đó không phải lỗi của ứng dụng.
for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});

const { values } = parseArgs({ options: { cad: { type: 'string' } } });
/** Không còn trang nào mở thì ứng dụng tự tắt sau ngần này. */
const IDLE_MS = (Number(process.env.HARDWARE_STUDIO_IDLE_SECONDS) || 300) * 1000;

function show(url) {
  if (process.env.HARDWARE_STUDIO_NO_OPEN === '1') return;
  const [command, ...args] = { win32: ['rundll32', 'url.dll,FileProtocolHandler', url], darwin: ['open', url] }[process.platform] ?? ['xdg-open', url];
  spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => console.log(`Mở trình duyệt tại ${url}`)).unref();
}

/** Lỗi trước khi có trang: ứng dụng chạy ẩn, nên phải nói bằng một trang tĩnh. */
function giveUp(error) {
  console.error(error);
  const page = join(tmpdir(), 'hardware-studio-loi.html');
  const text = String(error.message).replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' })[c]);
  try { writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Không mở được Hardware Studio AI</title><body style="font:18px/1.6 system-ui;max-width:40rem;margin:4rem auto"><h1>Không mở được Hardware Studio AI</h1><p>${text}</p>`); show(pathToFileURL(page).href); } catch { /* đã ghi ra stderr */ }
  process.exit(1);
}

try {
  const home = dataHome();
  mkdirSync(home, { recursive: true });
  const instance = randomUUID();
  const lock = await claim(home, instance);
  if (!lock.mine) {
    show(`http://127.0.0.1:${lock.port}/`);
    console.log(`Đang chạy sẵn tại http://127.0.0.1:${lock.port}/`);
    process.exit(0);
  }
  // Chỉ nạp phần còn lại sau khi có khóa, để lần mở thứ hai trả lời ngay.
  const [{ Studio }, { serve }] = await Promise.all([import('./studio.mjs'), import('./http.mjs')]);
  const session = join(home, `phien-${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}`);
  mkdirSync(session);
  const log = createWriteStream(join(session, 'nhat-ky.txt'));
  const note = (text) => log.write(`${new Date().toISOString()} ${text}\n`);
  for (const level of ['log', 'error']) {
    const said = console[level];
    console[level] = (...args) => { note(args.map((a) => a?.stack ?? a).join(' ')); said(...args); };
  }

  const cad = cadProgram(values.cad);
  const studio = new Studio({
    home: session,
    servers: { lab: { command: process.execPath, args: [LAB_SERVER] }, cad: { command: cad, args: ['--data-dir', join(session, 'cad')] } },
  });
  let shown = '';
  studio.on('change', () => {
    const now = Object.entries(studio.parts).map(([k, p]) => `${k}=${p.status}`).join(' ') + (studio.state.run ? ` ${studio.state.run.id}=${studio.state.run.status}` : '');
    if (now !== shown) { shown = now; note(now); }
  });

  let ending = false;
  let web;
  const quit = async (why) => {
    if (ending) return;
    ending = true;
    note(`tắt: ${why}`);
    lock.release();
    web?.close();
    await studio.close();
    log.end(() => process.exit(0));
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => quit(signal));
  process.on('exit', () => lock.release());

  const { version, labwired, cad3d } = manifest() ?? { version: 'mã nguồn' };
  web = await serve({ studio, instance, quit: () => quit('người dùng'), about: { version, labwired: labwired?.sha, cad3d: cad3d?.sha, dataFolder: session, maxSamples: 24 } });
  let idle = setTimeout(quit, IDLE_MS, 'không có trang nào mở');
  web.server.on('pages', (count) => {
    clearTimeout(idle);
    if (!count) idle = setTimeout(quit, IDLE_MS, 'không có trang nào mở');
  });
  lock.ready(web.port);
  console.log(`Hardware Studio AI: ${web.url}`);
  show(web.url);
  await studio.open();
} catch (error) {
  giveUp(error);
}
