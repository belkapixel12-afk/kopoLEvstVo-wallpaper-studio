// Limit the cache and fetch handling to this installation's own app shell.
const CACHE = 'kopolevstvo-shell-v3';
const SHELL = ['./', './index.html', './vendor/live-photo/mediabunny.min.js', './vendor/live-photo/live-photo-package.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/favicon-48.png', './src/heic-worker.js', './vendor/heic/heic-encoder.mjs', './vendor/heic/heic-encoder.wasm'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('kopolevstvo-shell-') && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const root = new URL('./', self.registration.scope);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  if (event.request.mode === 'navigate' && (url.pathname === root.pathname || url.pathname === new URL('./index.html', root).pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(new URL('./index.html', root))));
    return;
  }
  if (SHELL.some(path => new URL(path, root).href === url.href)) {
    event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request)));
  }
});
