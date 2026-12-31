// SPDX-License-Identifier: MIT
// Trang điều khiển, chỉ nghe ở 127.0.0.1. Yêu cầu phải tới từ chính trang này: trang web
// khác mở trong cùng trình duyệt không ra lệnh được. Không nhận đường dẫn, lệnh hay URL.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_IMAGE } from './drawings.mjs';
import { MAX_PACKAGE, MAX_TRACE } from './evidence.mjs';
import { Problem } from './problem.mjs';
import { packageReport } from './report.mjs';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', json: 'application/json; charset=utf-8', png: 'image/png', csv: 'text/csv; charset=utf-8', zip: 'application/zip' };
const WEB = new Map(['index.html', 'app.js', 'demo.js', 'design.js', 'parametric.js', 'motion.js', 'drive.js', 'way.js', 'pham-vi.js', 'ask-pose.js', 'curve.js', 'connect.js', 'ket-noi.js', 'loi-nhac.js', 'evidence.js', 'diagnose.js', 'dom.js', 'style.css', 'icon.svg'].map((f) => [f === 'index.html' ? '/' : `/${f}`, f]));
const SAFE = {
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store',
};
const MAX_BODY = 200 * 1024;
/** Những lệnh ghi vào kho CAD: trang phải đang đứng trên đúng lần đọc mới nhất. */
const WRITES = new Set(['/api/link', '/api/create', '/api/revision', '/api/export', '/api/import', '/api/travel']);

async function bytesOf(req, most) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= most) parts.push(chunk); // phần thừa đọc rồi bỏ, để câu trả lời còn tới được trang
  }
  if (size > most) throw new Problem('input', 'Dữ liệu gửi lên quá lớn.');
  return Buffer.concat(parts);
}
async function bodyOf(req) {
  const text = (await bytesOf(req, MAX_BODY)).toString('utf8');
  let value;
  try { value = JSON.parse(text); } catch { /* báo ở dưới */ }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Problem('input', 'Yêu cầu không đọc được.');
  return value;
}

/** @param {{studio: import('./studio.mjs').Studio, workshop?: import('./workshop.mjs').Workshop, connect?: import('./connect.mjs').Connect, about: object, instance: string, port?: number, quit: () => void}} options */
export function serve({ studio, workshop, connect, diagnosis, about, instance, port = 0, quit }) {
  const pages = new Set();
  const whole = () => ({ about, ...studio.state, ...(workshop && { workshop: workshop.state }), ...(connect && { connect: connect.state }), ...(diagnosis && { diagnosis: diagnosis.state }) });
  const state = () => `data: ${JSON.stringify(whole())}\n\n`;
  let queued = false;
  const changed = () => {
    if (queued) return;
    queued = true;
    setImmediate(() => { queued = false; const s = state(); for (const page of pages) page.write(s); });
  };
  for (const source of [studio, workshop, connect, diagnosis]) source?.on('change', changed);

  const actions = {
    '/api/run': (body) => ({ run: studio.run(body).id }),
    '/api/stop': () => { studio.stop(); return {}; },
    '/api/restart': ({ part }) => {
      if (!['lab', 'cad', ...(workshop ? ['store'] : [])].includes(part)) throw new Problem('input', 'Không có phần này.');
      studio.start(part);
      return {};
    },
    '/api/quit': () => { setTimeout(quit, 50); return {}; },
    ...(workshop && {
      '/api/refresh': async () => { await workshop.refresh(); return {}; },
      '/api/link': async (body) => { await workshop.link(body); return {}; },
      '/api/create': (body) => workshop.create(body),
      '/api/revision': (body) => workshop.saveRevision(body),
      '/api/export': (body) => workshop.export(body),
      '/api/check': (body) => workshop.check(body),
      '/api/compare': (body) => workshop.compare(body),
      '/api/pose': (body) => workshop.pose(body),
      '/api/path': (body) => workshop.path(body),
      '/api/sweep': (body) => workshop.sweep(body),
      '/api/travel': (body) => workshop.travel(body),
      '/api/axis': (body) => workshop.axis(body),
    }),
    ...(diagnosis && { '/api/diagnose': () => diagnosis.run() }),
    ...(connect && {
      '/api/self-test': () => connect.selfTest(),
      '/api/client': (body) => connect.check(body),
      '/api/way': (body) => connect.choose(body),
      '/api/ready': () => connect.ready(),
      '/api/noi': (body) => connect.join(body),
      '/api/thu': (body) => connect.tryOut(body),
      '/api/old': () => connect.findOld(),
      '/api/import': (body) => connect.import(body),
      '/api/open-old': (body) => connect.openOld(body),
    }),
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
        if (workshop && path === '/api/drawing') {
          let name = '';
          try { name = decodeURIComponent(req.headers['x-ten-tep'] ?? ''); } catch { /* tên hỏng thì dùng tên chung */ }
          json(200, { drawing: workshop.addDrawing(name, await bytesOf(req, MAX_IMAGE)).id });
          return;
        }
        if (workshop && path === '/api/package') { json(200, { package: (await workshop.examine(await bytesOf(req, MAX_PACKAGE))).packageSha256 }); return; }
        if (workshop && path === '/api/trace') { json(200, { package: (await workshop.addTrace(req.headers['x-goi'], await bytesOf(req, MAX_TRACE))).packageSha256 }); return; }
        if (!Object.hasOwn(actions, path)) { json(404, { error: 'Không có lệnh này.' }); return; }
        const body = await bodyOf(req);
        if (WRITES.has(path)) await workshop.hold(req.headers['x-kho']);
        json(200, await actions[path](body));
        return;
      }
      if (req.method !== 'GET') { json(405, { error: 'Không hỗ trợ.' }); return; }
      if (path === '/api/ping') { json(200, { app: 'hardware-studio', instance }); return; }
      if (path === '/api/state') { json(200, { pages: pages.size, ...whole() }); return; }
      if (path === '/api/events') {
        res.writeHead(200, { ...SAFE, 'content-type': 'text/event-stream' });
        res.write(state());
        pages.add(res);
        server.emit('pages', pages.size);
        res.on('close', () => { pages.delete(res); server.emit('pages', pages.size); });
        return;
      }
      if (WEB.has(path)) { const file = WEB.get(path); send(200, file.split('.')[1], readFileSync(join(import.meta.dirname, 'web', file))); return; }
      const own = workshop && /^\/(?:ban-ve\/(bv-[0-9a-f]+)|hinh\/([a-z]-[0-9a-f]+)\/([0-9a-f]{64})|ho-so\/([a-z]-[0-9a-f]+)\/(R\d+))$/.exec(path);
      if (own) {
        const [, drawing, project, hash, packed, revision] = own;
        if (drawing) {
          const bytes = workshop.drawings.read(workshop.drawings.get(drawing));
          if (!bytes) throw new Problem('altered', 'Tệp ảnh đã bị xóa hoặc đã khác ảnh đã nhận.');
          send(200, 'png', bytes);
        } else if (project) send(200, 'png', await workshop.picture(project, hash));
        else {
          const { name, bytes } = await workshop.packageOf(packed, revision);
          send(200, 'zip', bytes, { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
        }
        return;
      }
      const tried = connect?.trial && /^\/thu-ket-noi\/(claude|desktop|codex)-(\d)\.png$/.exec(path);
      if (tried) { send(200, 'png', await connect.trial.picture(tried[1], Number(tried[2]))); return; }
      const travel = workshop && /^\/hanh-trinh\/([0-9a-f]{24})\.(csv|json)$/.exec(path);
      const table = travel && (travel[2] === 'csv' ? workshop.csv(travel[1]) : workshop.schedule(travel[1]));
      if (table) { send(200, travel[2], table.text, { 'content-disposition': `attachment; filename="${table.name}"` }); return; }
      const driven = workshop && /^\/truc\/([0-9a-f]{64})\.(csv|trace|config|integration)$/.exec(path);
      const pulses = driven && workshop.axisFile(driven[1], driven[2]);
      if (pulses) { send(200, driven[2] === 'csv' ? 'csv' : 'json', pulses.text, { 'content-disposition': `attachment; filename="${pulses.name}"` }); return; }
      const examined = workshop && /^\/kiem-ho-so\/([0-9a-f]{64})\.html$/.exec(path);
      const result = examined && workshop.evidence.get(examined[1]);
      if (result) { send(200, 'html', packageReport(result)); return; }
      const asked = /^\/runs\/([\w-]+)\/([\w-]+\.(png|json|html))$/.exec(path);
      const run = asked && studio.runs.get(asked[1]);
      if (run) { send(200, asked[3], readFileSync(join(run.folder, asked[2])), asked[3] === 'json' ? { 'content-disposition': `attachment; filename="${asked[2]}"` } : {}); return; }
      json(404, { error: 'Không có trang này.' });
    } catch (error) {
      if (req.method === 'POST' && !(error instanceof Problem && error.code === 'input')) diagnosis?.error(req.url, error instanceof Problem ? error.code : ['EACCES', 'EPERM', 'EROFS', 'ENOSPC'].includes(error.code) ? 'disk' : 'crash');
      if (res.headersSent) { res.destroy(); return; }
      if (error instanceof Problem) json(error.code === 'input' ? 400 : 409, { error: error.message, code: error.code });
      else if (error.code === 'ENOENT') json(404, { error: 'Không có tệp này.' });
      else if (['EACCES', 'EPERM', 'EROFS', 'ENOSPC'].includes(error.code)) {
        // CAD3D có thể đã ghi xong trước khi ứng dụng hỏng ở phần ghi của mình, nên không nói là chưa lưu gì.
        const why = `Không ghi được ${error.path ?? 'xuống đĩa'}: ${error.code === 'ENOSPC' ? 'đĩa đầy' : 'thư mục chỉ đọc hoặc thiếu quyền'}.`;
        json(409, WRITES.has(req.url) ? { error: why, code: 'unsure' } : { error: `${why} Lệnh này chưa làm xong.`, code: 'disk' });
      }
      else { console.error(error); json(500, { error: 'Ứng dụng gặp lỗi. Xem nhật ký.' }); }
    }
  });
  return new Promise((done, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', () => {
      const at = server.address().port;
      done({ server, port: at, pages: () => pages.size, url: `http://127.0.0.1:${at}/`, close: () => { for (const page of pages) page.end(); server.close(); server.closeAllConnections(); } });
    });
  });
}
