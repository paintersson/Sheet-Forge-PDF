/* Grid / Multi-Up & Repeat Imposition engine (ID cards, student notices, step-and-repeat) */
(function (App) {
  'use strict';

  function getAspectRatioForGrid(pages, cfg) {
    var refPage = pages[0];
    if (cfg.mode === 'repeat' && !cfg.repeatAllPages && pages[cfg.sourcePageIdx]) {
      refPage = pages[cfg.sourcePageIdx];
    }
    if (!refPage) return 54 / 85.6;
    var eff = App.Units.effectivePageSize(refPage);
    var extra = App.Units.normalizeRot(cfg.itemRotate || 0);
    var w = (extra === 90 || extra === 270) ? eff.h : eff.w;
    var h = (extra === 90 || extra === 270) ? eff.w : eff.h;
    return h / Math.max(0.01, w); // height / width
  }

  function buildItemQueue(pages, cfg) {
    var queue = [];
    if (!pages.length) return queue;

    if (cfg.mode === 'flow') {
      for (var i = 0; i < pages.length; i++) {
        queue.push({ pageRef: pages[i], label: 'P' + (i + 1) });
      }
      return queue;
    }

    // Repeat mode
    var copies = Math.max(1, Math.min(2000, Math.floor(Number(cfg.copies) || 1)));
    if (cfg.repeatAllPages) {
      for (var p = 0; p < pages.length; p++) {
        for (var c = 0; c < copies; c++) {
          queue.push({ pageRef: pages[p], label: 'P' + (p + 1) + ' #' + (c + 1) });
        }
      }
    } else {
      var idx = App.Units.clamp(Number(cfg.sourcePageIdx) || 0, 0, pages.length - 1);
      var src = pages[idx];
      for (var k = 0; k < copies; k++) {
        queue.push({ pageRef: src, label: 'P' + (idx + 1) + ' #' + (k + 1) });
      }
    }
    return queue;
  }

  function computeGridPlan(pages, cfg) {
    var sheetSz = App.Units.getSheetSizePt(cfg.sheetSize, cfg.orientation, cfg.customWmm, cfg.customHmm);
    var sheetW = sheetSz.widthPt;
    var sheetH = sheetSz.heightPt;

    var marginPt = App.Units.mmToPt(Math.max(0, Number(cfg.marginMm) || 0));
    var gapXPt   = App.Units.mmToPt(Math.max(0, Number(cfg.gapXmm) || 0));
    var gapYPt   = App.Units.mmToPt(Math.max(0, Number(cfg.gapYmm) || 0));

    var availW = Math.max(10, sheetW - marginPt * 2);
    var availH = Math.max(10, sheetH - marginPt * 2);

    var ratio = getAspectRatioForGrid(pages, cfg); // H / W
    var itemWpt, itemHpt, cols, rows;

    if (cfg.sizeMode === 'auto-grid') {
      cols = Math.max(1, Math.floor(Number(cfg.cols) || 1));
      rows = Math.max(1, Math.floor(Number(cfg.rows) || 1));
      var cellW = Math.max(4, (availW - gapXPt * (cols - 1)) / cols);
      var cellH = Math.max(4, (availH - gapYPt * (rows - 1)) / rows);
      if (cellW * ratio <= cellH) {
        itemWpt = cellW;
        itemHpt = cellW * ratio;
      } else {
        itemHpt = cellH;
        itemWpt = cellH / ratio;
      }
    } else {
      if (cfg.sizeMode === 'by-height') {
        itemHpt = App.Units.mmToPt(Math.max(5, Number(cfg.itemHmm) || 54));
        itemWpt = itemHpt / ratio;
      } else {
        itemWpt = App.Units.mmToPt(Math.max(5, Number(cfg.itemWmm) || 85.6));
        itemHpt = itemWpt * ratio;
      }
      cols = Math.max(1, Math.floor((availW + gapXPt + 0.01) / (itemWpt + gapXPt)));
      rows = Math.max(1, Math.floor((availH + gapYPt + 0.01) / (itemHpt + gapYPt)));
    }

    var capacity = cols * rows;
    var maxCap = Math.floor(Number(cfg.maxPerSheet) || 0);
    var perSheet = (maxCap > 0 && maxCap < capacity) ? maxCap : capacity;

    var fitsWarning = (itemWpt > availW + 0.5) || (itemHpt > availH + 0.5);

    var queue = buildItemQueue(pages, cfg);
    var gridW = cols * itemWpt + (cols - 1) * gapXPt;
    var gridH = rows * itemHpt + (rows - 1) * gapYPt;

    var originX = cfg.align === 'center' ? (sheetW - gridW) / 2 : marginPt;
    var originY = cfg.align === 'center' ? (sheetH - gridH) / 2 : marginPt;

    var sheets = [];
    for (var start = 0; start < queue.length; start += perSheet) {
      var sheetIdx = sheets.length;
      var isEvenSheet = (sheetIdx % 2 === 1);
      var slice = queue.slice(start, start + perSheet);
      var cells = [];

      for (var i = 0; i < slice.length; i++) {
        var r = Math.floor(i / cols);
        var c = i % cols;
        if (cfg.mirrorEvenSheets && isEvenSheet) {
          c = (cols - 1) - c;
        }
        var x = originX + c * (itemWpt + gapXPt);
        var y = originY + r * (itemHpt + gapYPt);
        cells.push({
          x: x,
          y: y,
          width: itemWpt,
          height: itemHpt,
          pageRef: slice[i].pageRef,
          label: slice[i].label
        });
      }

      sheets.push({
        sheetIndex: sheetIdx,
        isMirrored: cfg.mirrorEvenSheets && isEvenSheet,
        cells: cells
      });
    }

    return {
      sheetWidthPt: sheetW,
      sheetHeightPt: sheetH,
      marginPt: marginPt,
      cols: cols,
      rows: rows,
      capacity: capacity,
      perSheet: perSheet,
      itemWpt: itemWpt,
      itemHpt: itemHpt,
      itemWmm: App.Units.round1(App.Units.ptToMm(itemWpt)),
      itemHmm: App.Units.round1(App.Units.ptToMm(itemHpt)),
      totalItems: queue.length,
      fitsWarning: fitsWarning,
      sheets: sheets
    };
  }

  async function exportGridPdf() {
    var state = App.State.data;
    var cfg = state.grid;
    var plan = computeGridPlan(state.pages, cfg);

    if (!plan.sheets.length) {
      throw new Error('Load a PDF first to generate a grid sheet.');
    }

    var PDFLib = window.PDFLib;
    var outDoc = await PDFLib.PDFDocument.create();
    var docsMap = await App.PdfLoader.loadSourceDocsMap(state.pages);
    var embedCache = {}; // Embeds each unique source page ONCE — tiny output file even for 500 copies!
    var markColor = PDFLib.rgb(0.35, 0.35, 0.35);
    var borderColor = PDFLib.rgb(0.65, 0.65, 0.65);

    for (var s = 0; s < plan.sheets.length; s++) {
      var sh = plan.sheets[s];
      var outPage = outDoc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);

      for (var i = 0; i < sh.cells.length; i++) {
        var cell = sh.cells[i];
        var pdfY = plan.sheetHeightPt - (cell.y + cell.height);

        if (cell.pageRef && !cell.pageRef.isBlank) {
          var embedded = await App.PdfLoader.embedPageCached(outDoc, docsMap, embedCache, cell.pageRef);
          if (embedded) {
            var totalRot = App.Units.normalizeRot((cell.pageRef.rotation || 0) + (Number(cfg.itemRotate) || 0));
            // Preserve aspect ratio cleanly if a multi-page PDF has mixed page sizes
            var eff = App.Units.effectivePageSize(cell.pageRef);
            var rot90 = (Number(cfg.itemRotate) === 90 || Number(cfg.itemRotate) === 270);
            var srcW = rot90 ? eff.h : eff.w;
            var srcH = rot90 ? eff.w : eff.h;
            var fit = Math.min(cell.width / srcW, cell.height / srcH);
            var dw = srcW * fit;
            var dh = srcH * fit;
            var dx = cell.x + (cell.width - dw) / 2;
            var dy = pdfY + (cell.height - dh) / 2;

            var drawP = App.Units.computeRotatedDrawParams(dx, dy, dw, dh, totalRot);
            outPage.drawPage(embedded, {
              x: drawP.x,
              y: drawP.y,
              width: drawP.width,
              height: drawP.height,
              rotate: PDFLib.degrees(drawP.ccwDeg)
            });
          }
        }

        if (cfg.drawCutBorder) {
          outPage.drawRectangle({
            x: cell.x,
            y: pdfY,
            width: cell.width,
            height: cell.height,
            borderColor: borderColor,
            borderWidth: 0.35,
            borderDashArray: [3, 3]
          });
        }

        if (cfg.drawCropMarks) {
          drawCellCropMarks(outPage, cell.x, pdfY, cell.width, cell.height, markColor);
        }
      }
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  function drawCellCropMarks(page, x, y, w, h, color) {
    var offset = 1.5;
    var len = 5.5;
    var pts = [
      [x,     y,     -1, -1],
      [x + w, y,      1, -1],
      [x,     y + h, -1,  1],
      [x + w, y + h,  1,  1]
    ];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      page.drawLine({
        start: { x: p[0] + p[2] * offset, y: p[1] },
        end:   { x: p[0] + p[2] * (offset + len), y: p[1] },
        thickness: 0.35,
        color: color
      });
      page.drawLine({
        start: { x: p[0], y: p[1] + p[3] * offset },
        end:   { x: p[0], y: p[1] + p[3] * (offset + len) },
        thickness: 0.35,
        color: color
      });
    }
  }

  App.EngineGrid = {
    getAspectRatioForGrid: getAspectRatioForGrid,
    computeGridPlan: computeGridPlan,
    exportGridPdf: exportGridPdf
  };
})(window.SheetForge);
