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
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LAB_SERVER, dataHome, manifest, natives, servers, studioProgram, programsOf, workspace } from './layout.mjs';
import { claim } from './lock.mjs';

// Đầu ra có thể không có ai đọc; đó không phải lỗi của ứng dụng.
for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});

const { values } = parseArgs({ options: { cad: { type: 'string' } } });
/** Không còn trang nào mở và không ai dùng kho thì ứng dụng tự tắt sau ngần này. */
const IDLE_MS = (Number(process.env.HARDWARE_STUDIO_IDLE_SECONDS) || 300) * 1000;
/** Còn người dùng kho thì chờ thêm, nhưng không chạy ẩn mãi. */
const LONGEST_MS = 12 * 3600 * 1000;
/** Trang đang mở thì đọc lại kho theo nhịp này, để thấy việc client ngoài vừa làm. */
const LOOK_MS = 2000;

function show(url) {
  if (process.env.HARDWARE_STUDIO_NO_OPEN === '1') return;
  const [command, ...args] = { win32: ['rundll32', 'url.dll,FileProtocolHandler', url], darwin: ['open', url] }[process.platform] ?? ['xdg-open', url];
  spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => console.log(`Mở trình duyệt tại ${url}`)).unref();
}

/** Lỗi trước khi có trang: nói trong cửa sổ, và bằng một trang tĩnh. */
function giveUp(error) {
  if (['EACCES', 'EPERM', 'EROFS'].includes(error.code)) error = new Error(`Không ghi được ${error.path ?? 'vào kho'} (${error.code}): thư mục chỉ đọc hoặc thiếu quyền. Dự án đã lưu không bị đổi.`);
  console.error(`Không mở được Hardware Studio AI: ${error.message}`);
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
  const [{ Studio }, { serve }, { Workshop }, { Connect }, { atWork }, { Diagnosis }, { Trial }] = await Promise.all(['studio', 'http', 'workshop', 'connect', 'at-work', 'diagnose', 'thu-ket-noi'].map((n) => import(`./${n}.mjs`)));
  const session = join(home, `phien-${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}`);
  mkdirSync(session);
  // Mở xong thì chỉ ghi vào nhật ký: bôi chữ trong cửa sổ dòng lệnh Windows làm lệnh ghi ra đó
  // đứng lại, và cả ứng dụng đứng theo.
  let quiet = false;
  const log = createWriteStream(join(session, 'nhat-ky.txt'));
  const note = (text) => log.write(`${new Date().toISOString()} ${text}\n`);
  for (const level of ['log', 'error']) {
    const said = console[level];
    console[level] = (...args) => { note(args.map((a) => a?.stack ?? a).join(' ')); if (!quiet) said(...args); };
  }

  // Kho thiết kế mở thẳng máy chủ gốc; ứng dụng AI vào cùng kho đó qua relay.mjs. Bài mẫu có kho riêng trong phiên.
  const place = workspace();
  // Máy tắt đúng lúc bộ cài đang đổi chỗ kho: lập kho rỗng ở đây là che mất kho thật.
  if (!existsSync(join(home, 'workspaces')) && existsSync(join(home, 'workspaces.dang-chep'))) throw new Error(`Lần đổi bản trước dừng giữa chừng nên kho chưa về chỗ. Kho còn ở một thư mục workspaces- kèm ngày giờ trong ${home}. Đổi tên thư mục mới nhất đó thành workspaces rồi mở lại. Chưa có gì bị xóa.`);
  mkdirSync(place.cad, { recursive: true });
  const own = natives({ cad: values.cad });
  const studio = new Studio({
    home: session,
    servers: { lab: { command: process.execPath, args: [LAB_SERVER] }, cad: { ...own.cad, args: ['--data-dir', join(session, 'cad')] }, store: own.cad },
  });
  const workshop = new Workshop({ programs: programsOf(manifest()), studio, place, verifier: studioProgram(values.cad) });
  const made = manifest();
  const trial = new Trial({ workshop, studio, build: made ? `${made.labwired?.sha ?? ''} ${made.cad3d?.sha ?? ''}` : 'mã nguồn' });
  const connect = new Connect({ trial, workshop, servers: servers({ cad: values.cad }), native: own, home: session, program: studioProgram(values.cad) });
  const diagnosis = new Diagnosis({ studio, workshop, connect, verifier: studioProgram(values.cad) });
  let was = '';
  studio.on('change', () => {
    const now = studio.parts.store.status;
    if (now === was) return;
    was = now;
    if (['ready', 'lost', 'error', 'missing'].includes(now)) workshop.refresh();
  });
  let shown = '';
  studio.on('change', () => {
    const now = Object.entries(studio.parts).map(([k, p]) => `${k}=${p.status}`).join(' ') + (studio.state.run ? ` ${studio.state.run.id}=${studio.state.run.status}` : '');
    if (now !== shown) { shown = now; note(now); }
  });

  let ending = false;
  let web;
  let looking;
  const quit = async (why) => {
    if (ending) return;
    ending = true;
    note(`tắt: ${why}`);
    lock.release();
    clearInterval(looking);
    web?.close();
    connect.close();
    await studio.close();
    log.end(() => process.exit(0));
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => quit(signal));
  process.on('exit', () => lock.release());

  const { version, labwired, cad3d } = manifest() ?? { version: 'mã nguồn' };
  web = await serve({ studio, workshop, connect, diagnosis, instance, quit: () => quit('người dùng'), about: { version, labwired: labwired?.sha, cad3d: cad3d?.sha, dataFolder: session, storeFolder: place.cad, maxSamples: 24 } });
  let idle;
  let since;
  const wait = () => {
    idle = setTimeout(async () => {
      const ports = [workshop.url, studio.state.run?.series.at(-1)?.frames.at(-1)?.page].filter(Boolean).map((u) => Number(new URL(u).port));
      const who = await atWork({ own: ['cad', 'store'].map((n) => studio.pidOf(n)).filter(Boolean), ports });
      if (web.pages() || ending) return;
      if (who && Date.now() - since < LONGEST_MS) { note(`chưa tắt: ${who}`); wait(); } else quit('không có trang nào mở');
    }, IDLE_MS);
  };
  const leave = () => { since = Date.now(); wait(); };
  leave();
  web.server.on('pages', (count) => {
    clearTimeout(idle);
    clearInterval(looking);
    if (count) looking = setInterval(() => { if (studio.parts.store.status === 'ready') workshop.refresh().then(() => trial.waiting && trial.look()); }, LOOK_MS);
    else leave();
  });
  lock.ready(web.port);
  console.log(`Hardware Studio AI đang chạy tại ${web.url}\nNhật ký: ${join(session, 'nhat-ky.txt')}\n\nĐóng cửa sổ này, hoặc bấm “Tắt ứng dụng” trên trang, là tắt. Dự án đã lưu vẫn còn.`);
  quiet = true;
  show(connect.fresh ? `${web.url}#/ket-noi` : web.url);
  await studio.open();
} catch (error) {
  giveUp(error);
}
