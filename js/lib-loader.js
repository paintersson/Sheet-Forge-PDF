/* Offline-first pdf-lib loader: tries local libs/pdf-lib.min.js first, falls back to CDN */
(function (App) {
  'use strict';

  var SOURCES = [
    { url: 'libs/pdf-lib.min.js', mode: 'local', label: 'Offline Ready (Local)' },
    { url: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', mode: 'cdn', label: 'Online CDN (Run get-libs for offline)' },
    { url: 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js', mode: 'cdn', label: 'Online CDN (Run get-libs for offline)' }
  ];

  var status = { ready: false, mode: 'loading' };

  function updateBadge(cls, text) {
    var el = document.getElementById('lib-status-badge');
    if (!el) return;
    el.className = 'status-pill ' + cls;
    el.textContent = text;
  }

  function tryLoad(index) {
    if (window.PDFLib) {
      status.ready = true;
      status.mode = 'local';
      updateBadge('status-local', 'Offline Ready (Local)');
      App.emit('lib:ready', status);
      return;
    }

    if (index >= SOURCES.length) {
      status.ready = false;
      status.mode = 'error';
      updateBadge('status-error', 'Missing libs/pdf-lib.min.js');
      App.emit('lib:error', status);
      return;
    }

    var src = SOURCES[index];
    var script = document.createElement('script');
    script.src = src.url;
    script.async = true;

    script.onload = function () {
      if (window.PDFLib) {
        status.ready = true;
        status.mode = src.mode;
        updateBadge(src.mode === 'local' ? 'status-local' : 'status-cdn', src.label);
        App.emit('lib:ready', status);
      } else {
        tryLoad(index + 1);
      }
    };

    script.onerror = function () {
      tryLoad(index + 1);
    };

    document.head.appendChild(script);
  }

  App.LibLoader = {
    init: function () { tryLoad(0); },
    isReady: function () { return status.ready && !!window.PDFLib; },
    getStatus: function () { return status; }
  };
})(window.SheetForge);
