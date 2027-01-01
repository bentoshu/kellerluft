// Keeps the app's own files for offline use. Weather requests are never handled or stored here.

// Fingerprint of the files below. `npm test` fails with the new value when a file changed.
const VERSION = '556afa8a13';
const PREFIX = 'kellerluft-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'info.html',
  'style.css',
  'js/app.js',
  'js/chart.js',
  'js/forecast.js',
  'js/i18n.js',
  'js/info.js',
  'js/laundry.js',
  'js/info-texts.js',
  'js/rules.js',
  'js/store.js',
  'js/weather.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];
const URLS = new Set(FILES.map((file) => new URL(file, self.registration.scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([...URLS].map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // Other sites on the same address have their own caches: delete only ours.
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (url.href.endsWith('/index.html')) url.href = url.href.slice(0, -'index.html'.length);
  if (!URLS.has(url.href)) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(url.href))
      .then((cached) => cached ?? fetch(request)),
  );
});
