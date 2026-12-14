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
   * Preview-only plan: builds the folded booklet in sequential reading order
   * (Front Cover -> Spread 2|3 -> Spread 4|5 -> ... -> Back Cover).
   * NEVER used by exportBookletPdf(), which always outputs print-ready imposed sheets.
   */
  function computeBookletReaderPlan(pages, cfg) {
    var sheetSz = resolveBookletSheetPt(pages, cfg);
    var sheetW = sheetSz.widthPt;
    var sheetH = sheetSz.heightPt;
    var margin = App.Units.mmToPt(Math.max(0, Number(cfg.marginMm) || 0));
    var gutter = App.Units.mmToPt(Math.max(0, Number(cfg.gutterMm) || 0));

    if (!pages.length) {
      return {
        sheetWidthPt: sheetW,
        sheetHeightPt: sheetH,
        marginPt: margin,
        gutterPt: gutter,
        paddedTotal: 0,
        spreads: []
      };
    }

    var paddedTotal = Math.ceil(pages.length / 4) * 4;
    var padded = pages.slice();
    while (padded.length < paddedTotal) padded.push(null);

    var halfW = sheetW / 2;
    var slotW = Math.max(10, halfW - margin - gutter / 2);
    var slotH = Math.max(10, sheetH - margin * 2);
    var leftSlot  = { x: margin, y: margin, w: slotW, h: slotH };
    var rightSlot = { x: halfW + gutter / 2, y: margin, w: slotW, h: slotH };
    var isRtl = (cfg.binding === 'rtl');

    var spreads = [];

    // 1. Front Cover (Page 1) — sits on right half for LTR, left half for RTL
    var frontSlotRect = isRtl ? leftSlot : rightSlot;
    var frontItem = fitPageIntoSlot(padded[0], padded[0] ? 1 : null, frontSlotRect);
    spreads.push({
      kind: 'cover-front',
      sidePlacement: isRtl ? 'left' : 'right',
      label: 'Front Cover (Page 1)',
      left: isRtl ? frontItem : null,
      right: isRtl ? null : frontItem
    });

    // 2. Interior 2-page spreads: (2, 3), (4, 5), ..., (T-2, T-1)
    for (var i = 1; i < paddedTotal - 1; i += 2) {
      var pFirst = padded[i];
      var pSecond = padded[i + 1];
      var nFirst = pFirst ? (i + 1) : null;
      var nSecond = pSecond ? (i + 2) : null;

      var leftRef  = isRtl ? pSecond : pFirst;
      var leftNum  = isRtl ? nSecond : nFirst;
      var rightRef = isRtl ? pFirst  : pSecond;
      var rightNum = isRtl ? nFirst  : nSecond;

      var lblA = nFirst ? ('Page ' + nFirst) : 'Blank';
      var lblB = nSecond ? ('Page ' + nSecond) : 'Blank';

      spreads.push({
        kind: 'spread',
        sidePlacement: 'both',
        label: lblA + ' – ' + lblB,
        left: fitPageIntoSlot(leftRef, leftNum, leftSlot),
        right: fitPageIntoSlot(rightRef, rightNum, rightSlot)
      });
    }

    // 3. Back Cover (Page T) — sits on left half for LTR, right half for RTL
    var lastIdx = paddedTotal - 1;
    var backRef = padded[lastIdx];
    var backNum = backRef ? paddedTotal : null;
    var backSlotRect = isRtl ? rightSlot : leftSlot;
    var backItem = fitPageIntoSlot(backRef, backNum, backSlotRect);
    spreads.push({
      kind: 'cover-back',
      sidePlacement: isRtl ? 'right' : 'left',
      label: backNum ? ('Back Cover (Page ' + backNum + ')') : 'Back Cover (Auto-Blank)',
      left: isRtl ? null : backItem,
      right: isRtl ? backItem : null
    });

    return {
      sheetWidthPt: sheetW,
      sheetHeightPt: sheetH,
      marginPt: margin,
      gutterPt: gutter,
      paddedTotal: paddedTotal,
      spreads: spreads
    };
  }

  App.EngineBooklet = {
    computeBookletPlan: computeBookletPlan,
    computeBookletReaderPlan: computeBookletReaderPlan,
    exportBookletPdf: exportBookletPdf
  };
})(window.SheetForge);
