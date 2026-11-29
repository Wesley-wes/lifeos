// 《逆袭系统 · LifeOS》轻量级 Network-First Service Worker
const CACHE_NAME = 'lifeos-pwa-v2';
const CORE_SHELL_URLS = ['./', './index.html', './manifest.webmanifest'];

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    CORE_SHELL_URLS.map((url) =>
      fetch(url)
        .then((resp) => (resp && resp.ok ? cache.put(url, resp) : undefined))
        .catch(() => {}),
    ),
  );

  // 解析 index.html 中的构建产物（./assets/*.js, ./assets/*.css 等），确保首次安装后立即离线可用
  try {
    const htmlResp = (await cache.match('./index.html')) || (await cache.match('./'));
    if (htmlResp) {
      const html = await htmlResp.text();
      const assetUrls = new Set();
      const attrRegex = /(?:src|href)=["'](\.\/[^"']+)["']/gi;
      let match;
      while ((match = attrRegex.exec(html)) !== null) {
        assetUrls.add(match[1]);
      }
      await Promise.all(
        Array.from(assetUrls).map((url) =>
          cache
            .match(url)
            .then((existing) => {
              if (existing) return undefined;
              return fetch(url)
                .then((resp) => (resp && resp.ok ? cache.put(url, resp) : undefined))
                .catch(() => {});
            })
            .catch(() => {}),
        ),
      );
    }
  } catch {
    // 忽略预缓存解析异常
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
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
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, cloned))
            .catch(() => {});
        }
        return networkResp;
      })
      .catch(async () => {
        const cachedExact = await caches.match(request, { ignoreVary: true });
        if (cachedExact) return cachedExact;

        if (request.mode === 'navigate') {
          const cachedIgnoreSearch = await caches.match(request, {
            ignoreSearch: true,
            ignoreVary: true,
          });
          if (cachedIgnoreSearch) return cachedIgnoreSearch;

          const fallbackShell =
            (await caches.match('./', { ignoreVary: true })) ||
            (await caches.match('./index.html', { ignoreVary: true }));
          if (fallbackShell) return fallbackShell;
        }

        return Response.error();
      }),
  );
});
