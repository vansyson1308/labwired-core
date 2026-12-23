#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Máy chủ tĩnh nhỏ cho dist/, có nén gzip. PORT, mặc định 8080. HOST, mặc định 127.0.0.1.
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

export function serve(root = resolve(import.meta.dirname, '../dist'), port = 0, host = '127.0.0.1') {
  const cache = new Map();
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    let body;
    try {
      if (!file.startsWith(root + sep)) throw new Error('ngoài thư mục');
      const { mtimeMs } = statSync(file);
      body = cache.get(file);
      if (body?.mtimeMs !== mtimeMs) {
        const raw = readFileSync(file);
        body = { mtimeMs, raw, gzip: gzipSync(raw) };
        cache.set(file, body);
      }
    } catch {
      res.writeHead(404).end('Không có tệp này');
      return;
    }
    const zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const data = zip ? body.gzip : body.raw;
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': data.length, 'cache-control': 'no-cache', vary: 'accept-encoding', ...(zip && { 'content-encoding': 'gzip' }) });
    res.end(data);
  });
  return new Promise((done) => { server.listen(port, host, () => done({ server, url: `http://${host}:${server.address().port}/` })); });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { url } = await serve(undefined, Number(process.env.PORT ?? 8080), process.env.HOST ?? '127.0.0.1');
  console.log(`Mạch Lab: ${url}`);
}
