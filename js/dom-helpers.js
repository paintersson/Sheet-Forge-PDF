/* Lightweight DOM utilities, toasts, and safe Blob download/preview helpers */
(function (App) {
  'use strict';

  var activePreviewUrl = null;

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, type) {
    var box = $('toast-container');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  function triggerPdfDownload(pdfBytes, filename) {
    var blob = new Blob([pdfBytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function openPdfPreviewTab(pdfBytes) {
    if (activePreviewUrl) {
      URL.revokeObjectURL(activePreviewUrl);
      activePreviewUrl = null;
    }
    var blob = new Blob([pdfBytes], { type: 'application/pdf' });
    activePreviewUrl = URL.createObjectURL(blob);
    var win = window.open(activePreviewUrl, '_blank');
    if (!win) {
      showToast('Pop-up blocked — downloading PDF instead.', 'warn');
      triggerPdfDownload(pdfBytes, 'sheetforge-preview.pdf');
    }
  }

  function bindDropzone(el, onFiles) {
    if (!el) return;
    ['dragenter', 'dragover'].forEach(function (ev) {
      el.addEventListener(ev, function (e) {
        e.preventDefault();
        el.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      el.addEventListener(ev, function (e) {
        e.preventDefault();
        el.classList.remove('dragover');
      });
    });
    el.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        onFiles(e.dataTransfer.files);
      }
    });
  }

  App.DOM = {
    $: $,
    showToast: showToast,
    triggerPdfDownload: triggerPdfDownload,
    openPdfPreviewTab: openPdfPreviewTab,
    bindDropzone: bindDropzone
  };
})(window.SheetForge);
