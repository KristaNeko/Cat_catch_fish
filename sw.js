/* 猫猫吃鱼 · Service Worker
 * 发布新版本时把 VERSION 加一即可清掉旧缓存。开发时若资源有变动，可在 DevTools 里 Unregister 后刷新。
 */
'use strict';

const VERSION = 'v1.4.1';
const CACHE = 'catfish-' + VERSION;

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './js/config.js',
  './js/assets.js',
  './js/body.js',
  './js/world.js',
  './js/logic.js',
  './js/storage.js',
  './js/audio.js',
  './js/bgm.js',
  './js/input.js',
  './js/render.js',
  './js/main.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './assets/starcat-head.png',
  './assets/starcat-tail.png',
  './assets/dragoncat-head.png',
  './assets/dragoncat-tail.png',
  './assets/dragoncat-wing.png',
  './assets/fish-whale.png',
  './assets/fish-whale-gold.png',
  './assets/fish-whale-puffer.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('catfish-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// 页面导航：网络优先，断网回退到缓存的 index.html。
// 其他同源静态资源：缓存优先并后台更新，保证断网时游戏仍能完整启动和游玩。
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    let cacheWrite = Promise.resolve();
    const responsePromise = fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          cacheWrite = caches.open(CACHE).then((cache) => cache.put('./index.html', copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')));
    event.respondWith(responsePromise);
    event.waitUntil(responsePromise.then(() => cacheWrite));
    return;
  }

  const fromCache = caches.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        return caches.open(CACHE)
          .then((cache) => cache.put(request, copy))
          .catch(() => undefined)
          .then(() => response);
      }
      return response;
    })
    .catch(() => null);
  // 后台更新缓存；waitUntil 必须在事件分发期间同步登记并等待 cache.put 完成。
  event.waitUntil(network.then(() => undefined));
  event.respondWith(
    fromCache.then((cached) => {
      if (cached) return cached;
      return network.then((response) => response || new Response('离线时找不到这个文件', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
    })
  );
});
