// SPDX-License-Identifier: MIT
// Lưu trọn bộ bài để dùng khi mất mạng. Chỉ lưu khi giáo viên hoặc học sinh bấm
// nút tải; không chặn, không ghi lại, không gửi đi yêu cầu nào.
const CACHE = 'machlab-__BUILD__';
const FILES = __FILES__;

self.addEventListener('message', (event) => {
  if (event.data?.op !== 'save') return;
  event.waitUntil((async () => {
    const port = event.ports[0];
    try {
      const cache = await caches.open(CACHE);
      let done = 0;
      for (const file of FILES) {
        const response = await fetch(file, { cache: 'reload' });
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        await cache.put(file, response);
        done += 1;
        port.postMessage({ done, total: FILES.length });
      }
      // Bản cũ chỉ bị xóa sau khi bản mới đã đủ.
      for (const key of await caches.keys()) if (key.startsWith('machlab-') && key !== CACHE) await caches.delete(key);
      port.postMessage({ complete: true, total: FILES.length });
    } catch (error) {
      await caches.delete(CACHE);
      port.postMessage({ error: String(error.message ?? error) });
    }
  })());
});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Bộ đã lưu là một bản nhất quán: ưu tiên nó, để không trộn hai phiên bản.
    const saved = await cache.match(event.request, { ignoreSearch: true });
    if (saved) return saved;
    try {
      return await fetch(event.request);
    } catch (error) {
      // Mất mạng sau khi có bản mới nhưng chưa tải lại bộ bài: dùng bản đã lưu trước.
      const older = await caches.match(event.request, { ignoreSearch: true });
      if (older) return older;
      throw error;
    }
  })());
});
