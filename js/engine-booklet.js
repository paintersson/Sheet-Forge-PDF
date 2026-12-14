/* Saddle-stitch Booklet Imposition math & PDF generator */
(function (App) {
  'use strict';

  function resolveBookletSheetPt(pages, cfg) {
    if (cfg.sheetSize === 'auto' && pages.length > 0) {
      var eff = App.Units.effectivePageSize(pages[0]);
      return {
        widthPt: eff.w * 2 + App.Units.mmToPt(cfg.marginMm * 2 + cfg.gutterMm),
        heightPt: eff.h + App.Units.mmToPt(cfg.marginMm * 2)
      };
    }
    var sz = App.Units.getSheetSizePt(cfg.sheetSize, 'landscape', cfg.customWmm, cfg.customHmm);
    return { widthPt: sz.widthPt, heightPt: sz.heightPt };
  }

  /**
   * Builds the saddle-stitch imposition sheet list.
   * For a signature of T pages (multiple of 4), S = T / 4 sheets:
   *   Sheet i Front (LTR): Left = T - 2i,      Right = 2i + 1
   *   Sheet i Back  (LTR): Left = 2i + 2,      Right = T - 2i - 1
   * RTL swaps Left and Right.
   */
  function computeBookletPlan(pages, cfg) {
    var sheetSz = resolveBookletSheetPt(pages, cfg);
    var sheetW = sheetSz.widthPt;
    var sheetH = sheetSz.heightPt;

    if (!pages.length) {
      return {
        sheetWidthPt: sheetW,
        sheetHeightPt: sheetH,
        paddedTotal: 0,
        blankPadCount: 0,
        physicalSheets: 0,
        sheets: []
      };
    }

    var totalInput = pages.length;
    var paddedTotal = Math.ceil(totalInput / 4) * 4;
    var blankPadCount = paddedTotal - totalInput;

    // Build virtual 0-based padded list (null = auto blank pad)
    var padded = pages.slice();
    for (var b = 0; b < blankPadCount; b++) {
      padded.push(null);
    }

    // Split into signatures if requested
    var sigPages = cfg.sheetsPerSig > 0 ? cfg.sheetsPerSig * 4 : padded.length;
    var allSides = [];
    var physicalSheetNum = 0;

    for (var offset = 0; offset < padded.length; offset += sigPages) {
      var chunk = padded.slice(offset, offset + sigPages);
      while (chunk.length % 4 !== 0) chunk.push(null);
      var T = chunk.length;
      var S = T / 4;

      for (var s = 0; s < S; s++) {
        physicalSheetNum++;
        var fLeftIdx  = T - 2 * s - 1;
        var fRightIdx = 2 * s;
        var bLeftIdx  = 2 * s + 1;
        var bRightIdx = T - 2 * s - 2;

        var fLeft  = cfg.binding === 'rtl' ? fRightIdx : fLeftIdx;
        var fRight = cfg.binding === 'rtl' ? fLeftIdx  : fRightIdx;
        var bLeft  = cfg.binding === 'rtl' ? bRightIdx : bLeftIdx;
        var bRight = cfg.binding === 'rtl' ? bLeftIdx  : bRightIdx;

        allSides.push(buildSideLayout({
          sheetNum: physicalSheetNum,
          side: 'front',
          rotate180: false,
          leftPage: chunk[fLeft],
          leftNum: chunk[fLeft] ? (offset + fLeft + 1) : null,
          rightPage: chunk[fRight],
          rightNum: chunk[fRight] ? (offset + fRight + 1) : null
        }, sheetW, sheetH, cfg));

        allSides.push(buildSideLayout({
          sheetNum: physicalSheetNum,
          side: 'back',
          rotate180: cfg.duplexFlip === 'long',
          leftPage: chunk[bLeft],
          leftNum: chunk[bLeft] ? (offset + bLeft + 1) : null,
          rightPage: chunk[bRight],
          rightNum: chunk[bRight] ? (offset + bRight + 1) : null
        }, sheetW, sheetH, cfg));
      }
    }

    // Filter for manual duplex modes if selected
    var filtered = allSides;
    if (cfg.sides === 'fronts') {
      filtered = allSides.filter(function (x) { return x.side === 'front'; });
    } else if (cfg.sides === 'backs') {
      filtered = allSides.filter(function (x) { return x.side === 'back'; });
    } else if (cfg.sides === 'backs-rev') {
      filtered = allSides.filter(function (x) { return x.side === 'back'; }).reverse();
    }

    return {
      sheetWidthPt: sheetW,
      sheetHeightPt: sheetH,
      paddedTotal: paddedTotal,
      blankPadCount: blankPadCount,
      physicalSheets: physicalSheetNum,
      sheets: filtered
    };
  }

  function buildSideLayout(meta, sheetW, sheetH, cfg) {
    var margin = App.Units.mmToPt(Math.max(0, Number(cfg.marginMm) || 0));
    var gutter = App.Units.mmToPt(Math.max(0, Number(cfg.gutterMm) || 0));
    var halfW = sheetW / 2;

    var slotW = Math.max(10, halfW - margin - gutter / 2);
    var slotH = Math.max(10, sheetH - margin * 2);

    var leftSlot  = { x: margin, y: margin, w: slotW, h: slotH };
    var rightSlot = { x: halfW + gutter / 2, y: margin, w: slotW, h: slotH };

    var slots = [
      fitPageIntoSlot(meta.leftPage,  meta.leftNum,  leftSlot,  'right'), // flush toward spine or centered
      fitPageIntoSlot(meta.rightPage, meta.rightNum, rightSlot, 'left')
    ];

    // If long-edge duplex rotates back side 180°, reflect slots around sheet center for preview clarity
    if (meta.rotate180) {
      slots = slots.map(function (sl) {
        return Object.assign({}, sl, {
          x: sheetW - (sl.x + sl.width),
          y: sheetH - (sl.y + sl.height),
          extraRotate: 180
        });
      });
    }

    return {
      sheetNum: meta.sheetNum,
      side: meta.side,
      rotate180: meta.rotate180,
      marginPt: margin,
      gutterPt: gutter,
      slots: slots
    };
  }

  function fitPageIntoSlot(pageRef, pageNum, slot) {
    if (!pageRef || pageRef.isBlank) {
      return {
        pageRef: pageRef,
        pageNum: pageNum,
        isBlank: true,
        x: slot.x,
        y: slot.y,
        width: slot.w,
        height: slot.h,
        extraRotate: 0
      };
    }

    var eff = App.Units.effectivePageSize(pageRef);
    var scale = Math.min(slot.w / eff.w, slot.h / eff.h);
    var drawW = eff.w * scale;
    var drawH = eff.h * scale;
    var dx = slot.x + (slot.w - drawW) / 2;
    var dy = slot.y + (slot.h - drawH) / 2;

    return {
      pageRef: pageRef,
      pageNum: pageNum,
      isBlank: false,
      x: dx,
      y: dy,
      width: drawW,
      height: drawH,
      extraRotate: 0
    };
  }

  async function exportBookletPdf() {
    var state = App.State.data;
    var cfg = state.booklet;
    var plan = computeBookletPlan(state.pages, cfg);

    if (!plan.sheets.length) {
      throw new Error('Load a PDF first to generate a booklet.');
    }

    var PDFLib = window.PDFLib;
    var outDoc = await PDFLib.PDFDocument.create();
    var docsMap = await App.PdfLoader.loadSourceDocsMap(state.pages);
    var embedCache = {};
    var gray = PDFLib.rgb(0.55, 0.55, 0.55);

    for (var i = 0; i < plan.sheets.length; i++) {
      var sh = plan.sheets[i];
      var outPage = outDoc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);

      for (var s = 0; s < sh.slots.length; s++) {
        var sl = sh.slots[s];
        if (sl.isBlank || !sl.pageRef) continue;
        var embedded = await App.PdfLoader.embedPageCached(outDoc, docsMap, embedCache, sl.pageRef);
        if (!embedded) continue;

        var totalRot = App.Units.normalizeRot((sl.pageRef.rotation || 0) + (sl.extraRotate || 0));
        var pdfY = plan.sheetHeightPt - (sl.y + sl.height);
        var drawP = App.Units.computeRotatedDrawParams(sl.x, pdfY, sl.width, sl.height, totalRot);

        outPage.drawPage(embedded, {
          x: drawP.x,
          y: drawP.y,
          width: drawP.width,
          height: drawP.height,
          rotate: PDFLib.degrees(drawP.ccwDeg)
        });
      }

      // Optional subtle 3D book spine shadow along center crease
      if (cfg.drawSpineShadow) {
        var bounds = getShadowVerticalBounds(sh, plan.sheetHeightPt);
        var spanPt = Math.min(
          plan.sheetWidthPt * 0.25,
          App.Units.mmToPt(Math.max(4, Number(cfg.spineShadowWidthMm) || 14))
        );
        var peakAlpha = App.Units.clamp((Number(cfg.spineShadowStrength) || 22) / 100, 0.04, 0.5);
        var shadowPdfY = plan.sheetHeightPt - bounds.bottom;
        drawBookletSpineShadow(outPage, plan.sheetWidthPt / 2, shadowPdfY, bounds.height, spanPt, peakAlpha, PDFLib);
      }

      // Optional dashed center fold line
      if (cfg.drawFoldLine) {
        var cx = plan.sheetWidthPt / 2;
        outPage.drawLine({
          start: { x: cx, y: 6 },
          end: { x: cx, y: plan.sheetHeightPt - 6 },
          thickness: 0.45,
          color: gray,
          dashArray: [4, 4]
        });
      }

      // Optional corner trim marks
      if (cfg.drawCropMarks) {
        drawSheetCornerMarks(outPage, plan.sheetWidthPt, plan.sheetHeightPt, sh.marginPt, gray);
      }
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  function drawSheetCornerMarks(page, w, h, m, color) {
    if (m < 3) return;
    var len = Math.min(10, m - 1);
    var corners = [
      [m, m, -1, -1],
      [w - m, m, 1, -1],
      [m, h - m, -1, 1],
      [w - m, h - m, 1, 1]
    ];
    corners.forEach(function (c) {
      page.drawLine({ start: { x: c[0] + c[2] * 2, y: c[1] }, end: { x: c[0] + c[2] * (2 + len), y: c[1] }, thickness: 0.4, color: color });
      page.drawLine({ start: { x: c[0], y: c[1] + c[3] * 2 }, end: { x: c[0], y: c[1] + c[3] * (2 + len) }, thickness: 0.4, color: color });
    });
  }

  /**
   * Aligns the 3D spine shadow vertically with the top and bottom edges of the pages
   * on the sheet (in top-down coordinates), falling back to sheet margins if empty.
   */
  function getShadowVerticalBounds(sheet, sheetHeightPt) {
    var top = sheet.marginPt;
    var bottom = sheetHeightPt - sheet.marginPt;
    if (sheet.slots && sheet.slots.length) {
      var minY = Infinity;
      var maxY = -Infinity;
      for (var i = 0; i < sheet.slots.length; i++) {
        var sl = sheet.slots[i];
        if (sl.y < minY) minY = sl.y;
        if (sl.y + sl.height > maxY) maxY = sl.y + sl.height;
      }
      if (minY < maxY && isFinite(minY)) {
        top = minY;
        bottom = maxY;
      }
    }
    return { top: top, bottom: bottom, height: Math.max(4, bottom - top) };
  }

  /**
   * Draws a silky, zero-raster 3D book-fold shadow along the center crease using
   * thin translucent vector bands with curved cubic falloff and subtle left-light asymmetry.
   */
  function drawBookletSpineShadow(page, cx, yBottom, height, spanPt, peakAlpha, PDFLib) {
    var steps = 22;
    var black = PDFLib.rgb(0, 0, 0);
    var leftSpan = spanPt * 1.08;
    var rightSpan = spanPt * 0.92;
    var lw = leftSpan / steps;
    var rw = rightSpan / steps;

    for (var i = 0; i < steps; i++) {
      // Sample midpoint of each strip so opacity tapers cleanly to 0 at the outer edge
      var t = (i + 0.5) / steps;
      var falloff = Math.pow(1 - t, 2.35);

      // Left page slope (slightly deeper to mimic natural top-left directional light)
      var alphaL = peakAlpha * falloff;
      if (alphaL > 0.002) {
        page.drawRectangle({
          x: cx - (i + 1) * lw,
          y: yBottom,
          width: lw + 0.15, // tiny 0.15pt overlap prevents PDF viewer hairline seams
          height: height,
          color: black,
          opacity: alphaL
        });
      }

      // Right page slope (slightly softer)
      var alphaR = peakAlpha * 0.8 * falloff;
      if (alphaR > 0.002) {
        page.drawRectangle({
          x: cx + i * rw,
          y: yBottom,
          width: rw + 0.15,
          height: height,
          color: black,
          opacity: alphaR
        });
      }
    }

    // Subtle deep valley right at the physical binding crease
    page.drawRectangle({
      x: cx - 0.55,
      y: yBottom,
      width: 1.1,
      height: height,
      color: black,
      opacity: Math.min(0.45, peakAlpha * 0.55)
    });
  }

  App.EngineBooklet = {
    computeBookletPlan: computeBookletPlan,
    getShadowVerticalBounds: getShadowVerticalBounds,
    exportBookletPdf: exportBookletPdf
  };
})(window.SheetForge);
