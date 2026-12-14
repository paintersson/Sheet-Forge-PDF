/* Exact mm <-> PDF pt math, sheet sizing, and rotation anchor geometry */
(function (App) {
  'use strict';

  var MM_TO_PT = 72 / 25.4;
  var PT_TO_MM = 25.4 / 72;

  function mmToPt(mm) { return mm * MM_TO_PT; }
  function ptToMm(pt) { return pt * PT_TO_MM; }
  function round1(n) { return Math.round(n * 10) / 10; }
  function round2(n) { return Math.round(n * 100) / 100; }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function normalizeRot(deg) {
    var r = ((Math.round(deg) % 360) + 360) % 360;
    return r;
  }

  function effectivePageSize(page) {
    var rot = normalizeRot(page.rotation || 0);
    if (rot === 90 || rot === 270) {
      return { w: page.heightPt, h: page.widthPt };
    }
    return { w: page.widthPt, h: page.heightPt };
  }

  function getSheetSizePt(presetKey, orientation, customWmm, customHmm) {
    var wMm, hMm;
    if (presetKey === 'custom') {
      wMm = Math.max(10, Number(customWmm) || 210);
      hMm = Math.max(10, Number(customHmm) || 297);
    } else {
      var p = App.Constants.PAPER_MM[presetKey] || App.Constants.PAPER_MM.A4;
      wMm = p.w;
      hMm = p.h;
    }

    var isLand = orientation === 'landscape';
    if (presetKey !== 'custom') {
      var longSide = Math.max(wMm, hMm);
      var shortSide = Math.min(wMm, hMm);
      wMm = isLand ? longSide : shortSide;
      hMm = isLand ? shortSide : longSide;
    }

    return { widthPt: mmToPt(wMm), heightPt: mmToPt(hMm), widthMm: wMm, heightMm: hMm };
  }

  /**
   * Computes exact pdf-lib drawPage / drawImage parameters so that a graphic
   * rotated clockwise by cwRotDeg (0, 90, 180, 270) lands inside the PDF-space
   * rectangle [boxX, boxX + boxW] x [boxY, boxY + boxH] (bottom-left origin).
   */
  function computeRotatedDrawParams(boxX, boxY, boxW, boxH, cwRotDeg) {
    var rot = normalizeRot(cwRotDeg);
    if (rot === 90) {
      return { x: boxX, y: boxY + boxH, width: boxH, height: boxW, ccwDeg: -90 };
    }
    if (rot === 180) {
      return { x: boxX + boxW, y: boxY + boxH, width: boxW, height: boxH, ccwDeg: 180 };
    }
    if (rot === 270) {
      return { x: boxX + boxW, y: boxY, width: boxH, height: boxW, ccwDeg: 90 };
    }
    return { x: boxX, y: boxY, width: boxW, height: boxH, ccwDeg: 0 };
  }

  function hexToRgb01(hex) {
    var clean = (hex || '#ffffff').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return { r: 1, g: 1, b: 1 };
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255
    };
  }

  App.Units = {
    MM_TO_PT: MM_TO_PT,
    PT_TO_MM: PT_TO_MM,
    mmToPt: mmToPt,
    ptToMm: ptToMm,
    round1: round1,
    round2: round2,
    clamp: clamp,
    normalizeRot: normalizeRot,
    effectivePageSize: effectivePageSize,
    getSheetSizePt: getSheetSizePt,
    computeRotatedDrawParams: computeRotatedDrawParams,
    hexToRgb01: hexToRgb01
  };
})(window.SheetForge);
