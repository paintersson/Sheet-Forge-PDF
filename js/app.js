/* Application entry point: tab routing, shared PDF loader UI, theme toggle, export & Service Worker */
(function (App) {
  'use strict';

  var $ = App.DOM.$;

  function renderLoadedFilesList() {
    var state = App.State.data;
    var list = $('loaded-files-list');
    var clearBtn = $('btn-clear-pdfs');
    var summaryBar = $('pdf-summary-bar');

    list.innerHTML = '';
    clearBtn.hidden = state.fileOrder.length === 0;
    summaryBar.hidden = state.pages.length === 0;

    state.fileOrder.forEach(function (fid) {
      var rec = state.pdfFiles[fid];
      if (!rec) return;
      var pill = document.createElement('div');
      pill.className = 'file-pill';
      pill.innerHTML =
        '<span class="file-pill-name" title="' + rec.name + '">' + rec.name + ' (' + rec.pageCount + 'p)</span>' +
        '<button type="button" class="btn btn-xs btn-danger-ghost" title="Remove PDF">✕</button>';
      pill.querySelector('button').addEventListener('click', function () {
        App.PdfLoader.removePdfFile(fid);
      });
      list.appendChild(pill);
    });

    if (state.pages.length > 0) {
      var eff = App.Units.effectivePageSize(state.pages[0]);
      $('pdf-total-pages').textContent = state.pages.length + ' active page(s)';
      $('pdf-first-dims').textContent =
        App.Units.round1(App.Units.ptToMm(eff.w)) + ' × ' + App.Units.round1(App.Units.ptToMm(eff.h)) + ' mm';
    }
  }

  function switchTab(tabName) {
    App.State.data.activeTab = tabName;
    App.State.data.previewSheetIndex = 0;

    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      var active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + tabName);
    });

    $('shared-pdf-loader').hidden = (tabName === 'image');
    $('stage-pages').classList.toggle('active', tabName === 'pages');
    $('stage-canvas').classList.toggle('active', tabName !== 'pages');
    if ($('wrap-live-preview')) $('wrap-live-preview').hidden = (tabName === 'image');
    if ($('bk-view-toggle')) $('bk-view-toggle').hidden = (tabName !== 'booklet');

    if (tabName === 'booklet') App.UiBooklet.updateSummary();
    if (tabName === 'grid') App.UiGrid.updateSummary();
    if (tabName !== 'pages') App.Preview.scheduleRender();
  }

  async function runExport(previewOnly) {
    if (!App.LibLoader.isReady()) {
      App.DOM.showToast('PDF engine missing. Run scripts/get-libs.sh (or .bat) to bundle pdf-lib.min.js.', 'error');
      return;
    }

    var tab = App.State.data.activeTab;
    var btn = previewOnly ? $('btn-preview-pdf') : $('btn-export-pdf');
    var prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Building…';

    try {
      var bytes, filename;
      if (tab === 'pages') {
        bytes = await App.EnginePages.exportManagedPdf();
        filename = 'edited-pages.pdf';
      } else if (tab === 'booklet') {
        bytes = await App.EngineBooklet.exportBookletPdf();
        filename = 'booklet-imposed.pdf';
      } else if (tab === 'grid') {
        bytes = await App.EngineGrid.exportGridPdf();
        filename = 'grid-multi-up.pdf';
      } else {
        bytes = await App.EngineImage.exportImagesPdf();
        filename = 'images-converted.pdf';
      }

      if (previewOnly) {
        App.DOM.openPdfPreviewTab(bytes);
      } else {
        App.DOM.triggerPdfDownload(bytes, filename);
        App.DOM.showToast('Exported ' + filename + ' (' + Math.round(bytes.length / 1024) + ' KB)', 'ok');
      }
    } catch (err) {
      console.error(err);
      App.DOM.showToast(err.message || 'Failed to generate PDF.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  }

  function initPager() {
    $('btn-sheet-prev').addEventListener('click', function () {
      var st = App.State.data;
      if (st.activeTab === 'image') {
        st.images.selectedIndex = Math.max(0, st.images.selectedIndex - 1);
        App.emit('images:changed');
      } else {
        st.previewSheetIndex = Math.max(0, st.previewSheetIndex - 1);
        App.Preview.scheduleRender();
      }
    });

    $('btn-sheet-next').addEventListener('click', function () {
      var st = App.State.data;
      if (st.activeTab === 'image') {
        st.images.selectedIndex = Math.min(st.images.items.length - 1, st.images.selectedIndex + 1);
        App.emit('images:changed');
      } else {
        st.previewSheetIndex++;
        App.Preview.scheduleRender();
      }
    });

    // Keyboard Left/Right arrow navigation for turning spreads/sheets quickly
    document.addEventListener('keydown', function (e) {
      if (App.State.data.activeTab === 'pages') return;
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && !$('btn-sheet-prev').disabled) {
        $('btn-sheet-prev').click();
      } else if (e.key === 'ArrowRight' && !$('btn-sheet-next').disabled) {
        $('btn-sheet-next').click();
      }
    });
  }

  function initTheme() {
    var saved = localStorage.getItem('sf-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);

    $('btn-theme').addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme');
      var next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('sf-theme', next); } catch (e) {}
    });
  }

  function initInstallPrompt() {
    var deferredPrompt = null;
    var installBtn = $('btn-install-pwa');
    if (!installBtn) return;

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.hidden = false;
    });

    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') {
          App.DOM.showToast('SheetForge PDF installed for offline use!', 'ok');
          installBtn.hidden = true;
        }
        deferredPrompt = null;
      });
    });

    window.addEventListener('appinstalled', function () {
      installBtn.hidden = true;
      deferredPrompt = null;
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  }

  function bootstrap() {
    App.LibLoader.init();
    initTheme();
    initPager();
    App.Preview.initCanvasDrag();

    App.UiPages.init();
    App.UiBooklet.init();
    App.UiGrid.init();
    App.UiImage.init();

    // Shared PDF upload
    $('input-pdf-files').addEventListener('change', function (e) {
      App.PdfLoader.loadPdfFiles(e.target.files);
      e.target.value = '';
    });
    App.DOM.bindDropzone($('pdf-dropzone'), function (files) {
      App.PdfLoader.loadPdfFiles(files);
    });
    $('btn-clear-pdfs').addEventListener('click', function () { App.State.clearPdfs(); });

    // Tab clicks
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
    });

    // Export & Inspect buttons
    $('btn-export-pdf').addEventListener('click', function () { runExport(false); });
    $('btn-preview-pdf').addEventListener('click', function () { runExport(true); });

    // Redraw canvas neatly on window resize
    window.addEventListener('resize', function () {
      if (App.State.data.activeTab !== 'pages') App.Preview.scheduleRender();
    });

    // Live page preview toggle (real PDF thumbnails vs blueprint mode)
    var liveChk = $('chk-live-preview');
    if (liveChk) {
      liveChk.addEventListener('change', function () {
        App.PdfThumbs.setEnabled(liveChk.checked);
        if (App.State.data.activeTab === 'pages') App.UiPages.render();
        else App.Preview.scheduleRender();
      });
    }

    App.on('thumbnails:updated', function () {
      if (App.State.data.activeTab === 'booklet' || App.State.data.activeTab === 'grid') {
        App.Preview.scheduleRender();
      }
    });
    App.on('preview-lib:ready', function () {
      if (App.State.data.activeTab === 'booklet' || App.State.data.activeTab === 'grid') {
        App.Preview.scheduleRender();
      }
    });

    App.on('files:changed', renderLoadedFilesList);
    App.on('pages:changed', renderLoadedFilesList);

    initInstallPrompt();
    registerServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window.SheetForge);
