/* Lightweight Cache-First Service Worker for 100% Offline GitHub Pages usage */
var CACHE_NAME = 'sheetforge-pdf-v4';
var ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/preview.css',
  './libs/pdf-lib.min.js',
  './libs/pdf.min.js',
  './libs/pdf.worker.min.js',
  './js/namespace.js',
  './js/lib-loader.js',
  './js/constants.js',
  './js/units.js',
  './js/dom-helpers.js',
  './js/state.js',
  './js/pdf-loader.js',
  './js/pdf-thumbnails.js',
  './js/engine-pages.js',
  './js/engine-booklet.js',
  './js/engine-grid.js',
  './js/engine-image.js',
  './js/preview-renderer.js',
  './js/ui-pages.js',
  './js/ui-booklet.js',
  './js/ui-grid.js',
  './js/ui-image.js',
  './js/app.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // Cache each asset individually so missing optional files don't break install
      return Promise.all(ASSETS.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k !== CACHE_NAME ? caches.delete(k) : null;
      }));
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request);
    })
  );
});
