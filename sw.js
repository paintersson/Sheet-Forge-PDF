/* Offline Service Worker: Network-First for app files (fresh GitHub Pages updates), Cache-First for libs/icons */
var CACHE_NAME = 'sheetforge-pdf-v7';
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
      return Promise.all(ASSETS.map(function (url) {
        var req = new Request(url, { cache: 'reload' });
        return fetch(req).then(function (resp) {
          if (resp && resp.ok) return cache.put(url, resp);
        }).catch(function () {});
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

  var url = event.request.url;
  var isStaticLibOrIcon = url.indexOf('/libs/') !== -1 || url.indexOf('/icons/') !== -1;

  // Heavy libraries & icons: Cache-First for instant offline startup
  if (isStaticLibOrIcon) {
    event.respondWith(
      caches.match(event.request).then(function (cached) {
        return cached || fetch(event.request).then(function (resp) {
          if (resp && resp.ok) {
            var clone = resp.clone();
            caches.open(CACHE_NAME).then(function (c) { c.put(event.request, clone); });
          }
          return resp;
        });
      })
    );
    return;
  }

  // App code (HTML/CSS/JS): Network-First when online, seamless Cache fallback when offline
  event.respondWith(
    fetch(event.request).then(function (resp) {
      if (resp && resp.ok) {
        var clone = resp.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(event.request, clone); });
      }
      return resp;
    }).catch(function () {
      return caches.match(event.request);
    })
  );
});
