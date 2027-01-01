// 配布ファイルを変更したらリリースごとに VERSION を更新する。
const VERSION = '0.7.11';
const PREFIX = 'koto-editor:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const files = ['index.html', 'script.js', 'symbols.js', 'style.css', 'install.js', 'scores.js', 'meter.js',
  'manifest.webmanifest', 'icon-32.png', 'icon-192.png', 'icon-512.png'];
const urls = files.map(file => new URL(file, self.registration.scope).href);

self.addEventListener('message', event => {
  if (event.data === 'APPLY_UPDATE') event.waitUntil(self.skipWaiting());
  if (event.data === 'VERSION') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(urls.map(url => new Request(url, {cache: 'reload'})))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const key = url.href === self.registration.scope ? urls[0] : url.href;
  if (!urls.includes(key)) return;
  event.respondWith(caches.match(key, {cacheName: CACHE}).then(hit => hit || fetch(event.request)));
});
