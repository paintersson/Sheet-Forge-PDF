/* Offline-first loader for pdf-lib (editing/export) and PDF.js v3 (lightweight page previews) */
(function (App) {
  'use strict';

  var PDFLIB_SOURCES = [
    { url: 'libs/pdf-lib.min.js', mode: 'local' },
    { url: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', mode: 'cdn' },
    { url: 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js', mode: 'cdn' }
  ];

  var PDFJS_SOURCES = [
    {
      url: 'libs/pdf.min.js',
      workerUrl: 'libs/pdf.worker.min.js',
      mode: 'local'
    },
    {
      url: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js',
      workerUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js',
      mode: 'cdn'
    },
    {
      url: 'https://unpkg.com/pdfjs-dist@3.11.174/legacy/build/pdf.min.js',
      workerUrl: 'https://unpkg.com/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js',
      mode: 'cdn'
    }
  ];

  var status = {
    ready: false,
    mode: 'loading',
    previewReady: false,
    previewMode: 'loading'
  };

  function updateBadge() {
    var el = document.getElementById('lib-status-badge');
    if (!el) return;
    if (!status.ready) {
      if (status.mode === 'error') {
        el.className = 'status-pill status-error';
        el.textContent = 'Missing libs/pdf-lib.min.js';
      } else {
        el.className = 'status-pill status-loading';
        el.textContent = 'Loading PDF engine…';
      }
      return;
    }

    if (status.mode === 'local' && (!status.previewReady || status.previewMode === 'local')) {
      el.className = 'status-pill status-local';
      el.textContent = status.previewReady ? 'Offline Ready (Local)' : 'Offline Ready (Blueprint)';
    } else if (status.mode === 'local' && status.previewMode === 'cdn') {
      el.className = 'status-pill status-local';
      el.textContent = 'Offline Core • Preview CDN';
    } else {
      el.className = 'status-pill status-cdn';
      el.textContent = 'Online CDN (Save libs for offline)';
    }
  }

  function loadScript(url, onOk, onErr) {
    var s = document.createElement('script');
    s.src = url;
    s.async = true;
    s.onload = onOk;
    s.onerror = onErr;
    document.head.appendChild(s);
  }

  function tryLoadPdfLib(index) {
    if (window.PDFLib) {
      status.ready = true;
      status.mode = 'local';
      updateBadge();
      App.emit('lib:ready', status);
      return;
    }
    if (index >= PDFLIB_SOURCES.length) {
      status.ready = false;
      status.mode = 'error';
      updateBadge();
      App.emit('lib:error', status);
      return;
    }
    var src = PDFLIB_SOURCES[index];
    loadScript(src.url, function () {
      if (window.PDFLib) {
        status.ready = true;
        status.mode = src.mode;
        updateBadge();
        App.emit('lib:ready', status);
      } else {
        tryLoadPdfLib(index + 1);
      }
    }, function () {
      tryLoadPdfLib(index + 1);
    });
  }

  function finishPdfJs(src) {
    var lib = window.pdfjsLib;
    if (!lib) return;

    // On file:// protocol, browsers block Web Workers; load worker script directly for main-thread fake worker
    if (window.location.protocol === 'file:') {
      loadScript(src.workerUrl, function () {
        status.previewReady = true;
        status.previewMode = src.mode;
        updateBadge();
        App.emit('preview-lib:ready', status);
      }, function () {
        // Still mark ready; PDF.js can fall back or we gracefully fall back to blueprint
        status.previewReady = true;
        status.previewMode = src.mode;
        updateBadge();
        App.emit('preview-lib:ready', status);
      });
    } else {
      lib.GlobalWorkerOptions.workerSrc = src.workerUrl;
      status.previewReady = true;
      status.previewMode = src.mode;
      updateBadge();
      App.emit('preview-lib:ready', status);
    }
  }

  function tryLoadPdfJs(index) {
    if (window.pdfjsLib) {
      finishPdfJs(PDFJS_SOURCES[0]);
      return;
    }
    if (index >= PDFJS_SOURCES.length) {
      status.previewReady = false;
      status.previewMode = 'none';
      updateBadge();
      return;
    }
    var src = PDFJS_SOURCES[index];
    loadScript(src.url, function () {
      if (window.pdfjsLib) {
        finishPdfJs(src);
      } else {
        tryLoadPdfJs(index + 1);
      }
    }, function () {
      tryLoadPdfJs(index + 1);
    });
  }

  App.LibLoader = {
    init: function () {
      tryLoadPdfLib(0);
      tryLoadPdfJs(0);
    },
    isReady: function () { return status.ready && !!window.PDFLib; },
    isPreviewReady: function () { return status.previewReady && !!window.pdfjsLib; },
    getStatus: function () { return status; }
  };
})(window.SheetForge);
