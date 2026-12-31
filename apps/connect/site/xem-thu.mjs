// SPDX-License-Identifier: MIT
// Xem trang đã dựng trên máy này: node xem-thu.mjs THƯ_MỤC [CỔNG]. Chỉ nghe loopback, chỉ đọc đúng các tệp đã dựng.
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
export async function serve(folder, port = 0) {
  const root = resolve(folder);
  const files = new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).map((f) => [`/${relative(root, f).replaceAll('\\', '/')}`, f]));
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const file = files.get(path.endsWith('/') ? `${path}index.html` : path);
    if (!file || req.method !== 'GET') { res.writeHead(path === '/' ? 302 : 404, path === '/' ? { location: '/connect/' } : {}).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }).end(readFileSync(file));
  });
  await new Promise((done, fail) => { server.once('error', fail).listen(port, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${server.address().port}/connect/`, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log((await serve(process.argv[2], Number(process.argv[3] ?? 4180))).url);
