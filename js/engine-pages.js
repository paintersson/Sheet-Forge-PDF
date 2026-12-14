/* Page Manager engine: merge, insert exact-size blank pages, delete, duplicate & rotate */
(function (App) {
  'use strict';

  function getReferenceDimensions(refMode, insertIndex) {
    var pages = App.State.data.pages;
    if (refMode === 'A4') {
      return { widthPt: App.Units.mmToPt(210), heightPt: App.Units.mmToPt(297) };
    }
    if (refMode === 'Letter') {
      return { widthPt: App.Units.mmToPt(215.9), heightPt: App.Units.mmToPt(279.4) };
    }
    if (pages.length === 0) {
      return { widthPt: App.Units.mmToPt(210), heightPt: App.Units.mmToPt(297) };
    }
    var target = pages[0];
    if (refMode === 'prev' && insertIndex > 0) {
      target = pages[Math.min(insertIndex - 1, pages.length - 1)];
    } else if (refMode === 'prev' && insertIndex === 0) {
      target = pages[0];
    }
    var eff = App.Units.effectivePageSize(target);
    return { widthPt: eff.w, heightPt: eff.h };
  }

  function createBlankDescriptor(refMode, insertIndex) {
    var dims = getReferenceDimensions(refMode, insertIndex);
    return {
      id: App.State.nextId('blk'),
      fileId: null,
      fileName: 'Blank Page',
      pageIndex: -1,
      widthPt: dims.widthPt,
      heightPt: dims.heightPt,
      rotation: 0,
      isBlank: true,
      selected: false
    };
  }

  async function exportManagedPdf() {
    var pages = App.State.data.pages;
    if (!pages.length) {
      throw new Error('No pages available to export.');
    }

    var PDFLib = window.PDFLib;
    var outDoc = await PDFLib.PDFDocument.create();
    var docsMap = await App.PdfLoader.loadSourceDocsMap(pages);

    for (var i = 0; i < pages.length; i++) {
      var p = pages[i];
      if (p.isBlank) {
        outDoc.addPage([p.widthPt, p.heightPt]);
      } else {
        var srcDoc = docsMap[p.fileId];
        if (!srcDoc) continue;
        var copied = await outDoc.copyPages(srcDoc, [p.pageIndex]);
        var outPage = copied[0];
        outPage.setRotation(PDFLib.degrees(App.Units.normalizeRot(p.rotation || 0)));
        outDoc.addPage(outPage);
      }
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  App.EnginePages = {
    createBlankDescriptor: createBlankDescriptor,
    exportManagedPdf: exportManagedPdf
  };
})(window.SheetForge);
