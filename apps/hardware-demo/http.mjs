// SPDX-License-Identifier: MIT
// Trang điều khiển, chỉ nghe ở 127.0.0.1. Yêu cầu phải tới từ chính trang này: trang web
// khác mở trong cùng trình duyệt không ra lệnh được. Không nhận đường dẫn, lệnh hay URL.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Problem } from './studio.mjs';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', json: 'application/json; charset=utf-8', png: 'image/png' };
const WEB = new Map(['index.html', 'app.js', 'style.css', 'icon.svg'].map((f) => [f === 'index.html' ? '/' : `/${f}`, f]));
const SAFE = {
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store',
};
const MAX_BODY = 200 * 1024;

async function bodyOf(req) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY) parts.push(chunk); // phần thừa đọc rồi bỏ, để câu trả lời còn tới được trang
  }
  if (size > MAX_BODY) throw new Problem('input', 'Dữ liệu gửi lên quá lớn.');
  let value;
  try { value = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { /* báo ở dưới */ }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Problem('input', 'Yêu cầu không đọc được.');
  return value;
}

/** @param {{studio: import('./studio.mjs').Studio, about: object, instance: string, port?: number, quit: () => void}} options */
export function serve({ studio, about, instance, port = 0, quit }) {
  const pages = new Set();
  const state = () => `data: ${JSON.stringify({ about, ...studio.state })}\n\n`;
  let queued = false;
  studio.on('change', () => {
    if (queued) return;
    queued = true;
    setImmediate(() => { queued = false; const s = state(); for (const page of pages) page.write(s); });
  });

  const actions = {
    '/api/run': (body) => ({ run: studio.run(body).id }),
    '/api/stop': () => { studio.stop(); return {}; },
    '/api/restart': ({ part }) => {
      if (!['lab', 'cad'].includes(part)) throw new Problem('input', 'Không có phần này.');
      studio.start(part);
      return {};
    },
    '/api/quit': () => { setTimeout(quit, 50); return {}; },
  };

  const server = createServer(async (req, res) => {
    const here = `127.0.0.1:${server.address().port}`;
    const send = (status, type, data, extra = {}) => res.writeHead(status, { ...SAFE, 'content-type': TYPES[type], ...extra }).end(data);
    const json = (status, value) => send(status, 'json', JSON.stringify(value));
    try {
      // Tên miền trỏ về 127.0.0.1 vẫn bị chặn, vì Host khi đó là tên miền ấy.
      if (req.headers.host !== here) { json(403, { error: 'Chỉ nhận yêu cầu từ trang của ứng dụng.' }); return; }
      const path = new URL(req.url, `http://${here}`).pathname;
      if (req.method === 'POST') {
        if (req.headers.origin !== `http://${here}`) { json(403, { error: 'Chỉ nhận yêu cầu từ trang của ứng dụng.' }); return; }
        if (!Object.hasOwn(actions, path)) { json(404, { error: 'Không có lệnh này.' }); return; }
        json(200, actions[path](await bodyOf(req)));
        return;
      }
      if (req.method !== 'GET') { json(405, { error: 'Không hỗ trợ.' }); return; }
      if (path === '/api/ping') { json(200, { app: 'hardware-studio', instance }); return; }
      if (path === '/api/state') { json(200, { about, pages: pages.size, ...studio.state }); return; }
      if (path === '/api/events') {
        res.writeHead(200, { ...SAFE, 'content-type': 'text/event-stream' });
        res.write(state());
        pages.add(res);
        server.emit('pages', pages.size);
        res.on('close', () => { pages.delete(res); server.emit('pages', pages.size); });
        return;
      }
      if (WEB.has(path)) { const file = WEB.get(path); send(200, file.split('.')[1], readFileSync(join(import.meta.dirname, 'web', file))); return; }
      const asked = /^\/runs\/([\w-]+)\/([\w-]+\.(png|json|html))$/.exec(path);
      const run = asked && studio.runs.get(asked[1]);
      if (run) { send(200, asked[3], readFileSync(join(run.folder, asked[2])), asked[3] === 'json' ? { 'content-disposition': `attachment; filename="${asked[2]}"` } : {}); return; }
      json(404, { error: 'Không có trang này.' });
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      if (error instanceof Problem) json(error.code === 'input' ? 400 : 409, { error: error.message, code: error.code });
      else if (error.code === 'ENOENT') json(404, { error: 'Không có tệp này.' });
      else { console.error(error); json(500, { error: 'Ứng dụng gặp lỗi. Xem nhật ký.' }); }
    }
  });
  return new Promise((done, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', () => {
      const at = server.address().port;
      done({ server, port: at, url: `http://127.0.0.1:${at}/`, close: () => { for (const page of pages) page.end(); server.close(); server.closeAllConnections(); } });
    });
  });
}
