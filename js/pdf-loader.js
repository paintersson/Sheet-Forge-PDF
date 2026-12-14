/* Reads PDF files once, extracts page dimensions into lightweight metadata, releases parser memory */
(function (App) {
  'use strict';

  async function loadPdfFiles(fileList) {
    if (!App.LibLoader.isReady()) {
      App.DOM.showToast('PDF engine not loaded yet. Place pdf-lib.min.js in libs/ for offline use.', 'error');
      return;
    }

    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;

    var state = App.State.data;
    var hadPages = state.pages.length > 0;
    var addedPages = 0;

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      try {
        var buffer = await file.arrayBuffer();
        var bytes = new Uint8Array(buffer);
        var doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        var pdfPages = doc.getPages();
        var fileId = App.State.nextId('pdf');

        state.pdfFiles[fileId] = {
          id: fileId,
          name: file.name,
          bytes: bytes,
          pageCount: pdfPages.length
        };
        state.fileOrder.push(fileId);

        for (var p = 0; p < pdfPages.length; p++) {
          var pg = pdfPages[p];
          var sz = pg.getSize();
          var rotObj = pg.getRotation();
          var intrinsicRot = rotObj ? App.Units.normalizeRot(rotObj.angle || 0) : 0;
          state.pages.push({
            id: App.State.nextId('pg'),
            fileId: fileId,
            fileName: file.name,
            pageIndex: p,
            widthPt: sz.width,
            heightPt: sz.height,
            rotation: intrinsicRot,
            isBlank: false,
            selected: false
          });
          addedPages++;
        }
        // doc goes out of scope immediately — frees parsed PDF object tree from RAM
      } catch (err) {
        console.error(err);
        App.DOM.showToast('Could not read "' + file.name + '": ' + err.message, 'error');
      }
    }

    if (addedPages > 0) {
      if (!hadPages && state.pages.length > 0) {
        syncDefaultGridDims(state.pages[0]);
      }
      App.DOM.showToast('Loaded ' + addedPages + ' page(s).', 'ok');
      App.emit('files:changed');
      App.emit('pages:changed');
    }
  }

  function syncDefaultGridDims(firstPage) {
    var eff = App.Units.effectivePageSize(firstPage);
    var wMm = App.Units.round1(App.Units.ptToMm(eff.w));
    var hMm = App.Units.round1(App.Units.ptToMm(eff.h));
    // If source page is small (e.g., ID card <= 120mm), use its native size; else default half-A4 width (~90mm)
    if (wMm <= 120 && hMm <= 140) {
      App.State.data.grid.itemWmm = wMm;
      App.State.data.grid.itemHmm = hMm;
    } else {
      var ratio = hMm / Math.max(1, wMm);
      App.State.data.grid.itemWmm = 90;
      App.State.data.grid.itemHmm = App.Units.round1(90 * ratio);
    }
  }

  function removePdfFile(fileId) {
    var state = App.State.data;
    App.State.pushUndo();
    delete state.pdfFiles[fileId];
    if (App.PdfThumbs) App.PdfThumbs.clearFile(fileId);
    state.fileOrder = state.fileOrder.filter(function (id) { return id !== fileId; });
    state.pages = state.pages.filter(function (p) { return p.fileId !== fileId; });
    App.emit('files:changed');
    App.emit('pages:changed');
  }

  /**
   * Safe helper shared by Booklet & Grid engines: embeds a source page once per unique (fileId, pageIndex).
   * Returns null if source page has an empty content stream (avoids pdf-lib crash on empty pages).
   */
  async function loadSourceDocsMap(pagesSubset) {
    var state = App.State.data;
    var neededIds = {};
    pagesSubset.forEach(function (p) {
      if (p && !p.isBlank && p.fileId) neededIds[p.fileId] = true;
    });

    var docsMap = {};
    var ids = Object.keys(neededIds);
    for (var i = 0; i < ids.length; i++) {
      var fid = ids[i];
      var fileRec = state.pdfFiles[fid];
      if (fileRec) {
        docsMap[fid] = await window.PDFLib.PDFDocument.load(fileRec.bytes, { ignoreEncryption: true });
      }
    }
    return docsMap;
  }

  async function embedPageCached(outDoc, docsMap, cache, pageRef) {
    if (!pageRef || pageRef.isBlank) return null;
    var key = pageRef.fileId + ':' + pageRef.pageIndex;
    if (Object.prototype.hasOwnProperty.call(cache, key)) {
      return cache[key];
    }
    var srcDoc = docsMap[pageRef.fileId];
    if (!srcDoc) {
      cache[key] = null;
      return null;
    }
    var srcPage = srcDoc.getPage(pageRef.pageIndex);
    try {
      var embedded = await outDoc.embedPage(srcPage);
      cache[key] = embedded;
      return embedded;
    } catch (e) {
      // Source page had no content stream (blank) — safely leave blank
      cache[key] = null;
      return null;
    }
  }

  App.PdfLoader = {
    loadPdfFiles: loadPdfFiles,
    removePdfFile: removePdfFile,
    loadSourceDocsMap: loadSourceDocsMap,
    embedPageCached: embedPageCached
  };
})(window.SheetForge);
