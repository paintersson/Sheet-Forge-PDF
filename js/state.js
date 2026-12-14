/* Central lightweight state store — keeps only compact metadata + single raw Uint8Array per file */
(function (App) {
  'use strict';

  var uidCounter = 1;
  function nextId(prefix) { return prefix + '_' + (uidCounter++); }

  var state = {
    activeTab: 'pages',
    pdfFiles: {},        // fileId -> { id, name, bytes: Uint8Array, pageCount }
    fileOrder: [],       // [fileId, ...]
    pages: [],           // [{ id, fileId, fileName, pageIndex, widthPt, heightPt, rotation, isBlank, selected }]
    undoStack: [],       // shallow copies of pages arrays (tiny JSON objects)

    previewSheetIndex: 0,

    booklet: {
      sheetSize: 'A4',
      customWmm: 297,
      customHmm: 210,
      marginMm: 5,
      gutterMm: 4,
      binding: 'ltr',
      duplexFlip: 'short',
      sides: 'all',
      sheetsPerSig: 0,
      drawFoldLine: true,
      drawCropMarks: false,
      drawSpineShadow: true,
      spineShadowStrength: 22,
      spineShadowWidthMm: 22,
      previewMode: 'printer' // 'printer' (imposed PDF sheets) | 'book' (folded reader preview only)
    },

    grid: {
      mode: 'flow',       // 'flow' | 'repeat'
      sourcePageIdx: 0,
      copies: 10,
      repeatAllPages: false,
      sheetSize: 'A4',
      orientation: 'portrait',
      customWmm: 210,
      customHmm: 297,
      sizeMode: 'by-width', // 'by-width' | 'by-height' | 'auto-grid'
      itemWmm: 85.6,
      itemHmm: 54,
      cols: 2,
      rows: 4,
      maxPerSheet: 0,
      itemRotate: 0,
      gapXmm: 4,
      gapYmm: 4,
      linkGaps: true,
      marginMm: 8,
      align: 'center',
      drawCropMarks: true,
      drawCutBorder: false,
      mirrorEvenSheets: false
    },

    images: {
      items: [],          // [{ id, name, file, url, imgEl, natW, natH, settings }]
      selectedIndex: 0
    }
  };

  function pushUndo() {
    var snapshot = state.pages.map(function (p) { return Object.assign({}, p); });
    state.undoStack.push(snapshot);
    if (state.undoStack.length > 25) state.undoStack.shift();
  }

  function undoPages() {
    if (!state.undoStack.length) return false;
    state.pages = state.undoStack.pop();
    App.emit('pages:changed');
    return true;
  }

  function clearPdfs() {
    state.pdfFiles = {};
    state.fileOrder = [];
    state.pages = [];
    state.undoStack = [];
    state.previewSheetIndex = 0;
    if (App.PdfThumbs) App.PdfThumbs.clearAll();
    App.emit('files:changed');
    App.emit('pages:changed');
  }

  function clearImages() {
    state.images.items.forEach(function (item) {
      if (item.url) URL.revokeObjectURL(item.url);
    });
    state.images.items = [];
    state.images.selectedIndex = 0;
    App.emit('images:changed');
  }

  function getSelectedImage() {
    if (!state.images.items.length) return null;
    var idx = App.Units.clamp(state.images.selectedIndex, 0, state.images.items.length - 1);
    state.images.selectedIndex = idx;
    return state.images.items[idx];
  }

  App.State = {
    data: state,
    nextId: nextId,
    pushUndo: pushUndo,
    undoPages: undoPages,
    clearPdfs: clearPdfs,
    clearImages: clearImages,
    getSelectedImage: getSelectedImage
  };
})(window.SheetForge);
