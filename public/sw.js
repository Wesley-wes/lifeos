// 《逆袭系统 · LifeOS》轻量级 Network-First Service Worker
const CACHE_NAME = 'lifeos-pwa-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // 仅处理同源 GET 静态资源与页面导航；外部 LLM 接口直通网络绝不拦截
  if (request.method !== 'GET') return;
  const reqUrl = new URL(request.url);
  if (reqUrl.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((networkResp) => {
        if (networkResp && networkResp.ok) {
          const cloned = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
        }
        return networkResp;
      })
      .catch(() => caches.match(request)),
  );
});
