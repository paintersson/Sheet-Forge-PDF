/* Image-to-PDF engine: resize (contain/height/width/cover/stretch + scale), reposition, custom margins & clipping */
(function (App) {
  'use strict';

  function computeImageLayout(item) {
    var s = item.settings;
    var rot = App.Units.normalizeRot(s.rotation || 0);
    var rotatedDims = (rot === 90 || rot === 270);
    var imgW = rotatedDims ? item.natH : item.natW;
    var imgH = rotatedDims ? item.natW : item.natH;

    var sheetW, sheetH;
    var mTop    = App.Units.mmToPt(Math.max(0, Number(s.marginTopMm) || 0));
    var mRight  = App.Units.mmToPt(Math.max(0, Number(s.marginRightMm) || 0));
    var mBottom = App.Units.mmToPt(Math.max(0, Number(s.marginBottomMm) || 0));
    var mLeft   = App.Units.mmToPt(Math.max(0, Number(s.marginLeftMm) || 0));

    if (s.pageSize === 'fit-image') {
      // Standard 96 CSS px -> 72 PDF pt (0.75) so high-res images map cleanly
      var baseW = imgW * 0.75;
      var baseH = imgH * 0.75;
      sheetW = baseW + mLeft + mRight;
      sheetH = baseH + mTop + mBottom;
    } else {
      var sz = App.Units.getSheetSizePt(s.pageSize, s.orientation, s.customWmm, s.customHmm);
      sheetW = sz.widthPt;
      sheetH = sz.heightPt;
    }

    var boxW = Math.max(4, sheetW - mLeft - mRight);
    var boxH = Math.max(4, sheetH - mTop - mBottom);
    var marginBox = { x: mLeft, y: mTop, w: boxW, h: boxH };

    var ratio = imgW / Math.max(1, imgH);
    var baseDrawW, baseDrawH;

    if (s.fitMode === 'stretch') {
      baseDrawW = boxW;
      baseDrawH = boxH;
    } else if (s.fitMode === 'fit-height') {
      baseDrawH = boxH;
      baseDrawW = boxH * ratio;
    } else if (s.fitMode === 'fit-width') {
      baseDrawW = boxW;
      baseDrawH = boxW / ratio;
    } else if (s.fitMode === 'cover') {
      var scCover = Math.max(boxW / imgW, boxH / imgH);
      baseDrawW = imgW * scCover;
      baseDrawH = imgH * scCover;
    } else {
      // contain
      var scContain = Math.min(boxW / imgW, boxH / imgH);
      baseDrawW = imgW * scContain;
      baseDrawH = imgH * scContain;
    }

    var scale = Math.max(0.05, (Number(s.scalePct) || 100) / 100);
    var drawW = baseDrawW * scale;
    var drawH = baseDrawH * scale;

    var x = marginBox.x;
    if (s.alignX === 'center') x = marginBox.x + (marginBox.w - drawW) / 2;
    else if (s.alignX === 'right') x = marginBox.x + (marginBox.w - drawW);

    var y = marginBox.y;
    if (s.alignY === 'center') y = marginBox.y + (marginBox.h - drawH) / 2;
    else if (s.alignY === 'bottom') y = marginBox.y + (marginBox.h - drawH);

    x += App.Units.mmToPt(Number(s.offsetXmm) || 0);
    y += App.Units.mmToPt(Number(s.offsetYmm) || 0);

    return {
      sheetWidthPt: sheetW,
      sheetHeightPt: sheetH,
      marginBox: marginBox,
      drawBox: { x: x, y: y, w: drawW, h: drawH },
      rotation: rot
    };
  }

  async function convertImageToPngBytes(imgEl) {
    var c = document.createElement('canvas');
    c.width = imgEl.naturalWidth;
    c.height = imgEl.naturalHeight;
    var ctx = c.getContext('2d');
    ctx.drawImage(imgEl, 0, 0);
    var blob = await new Promise(function (resolve) { c.toBlob(resolve, 'image/png'); });
    c.width = 0; c.height = 0; // release canvas memory immediately
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function exportImagesPdf() {
    var items = App.State.data.images.items;
    if (!items.length) {
      throw new Error('Add at least one image first.');
    }

    var PDFLib = window.PDFLib;
    var outDoc = await PDFLib.PDFDocument.create();

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var s = item.settings;
      var layout = computeImageLayout(item);
      var page = outDoc.addPage([layout.sheetWidthPt, layout.sheetHeightPt]);

      // Background fill if not pure white
      if (s.bgColor && s.bgColor.toLowerCase() !== '#ffffff') {
        var bg = App.Units.hexToRgb01(s.bgColor);
        page.drawRectangle({
          x: 0,
          y: 0,
          width: layout.sheetWidthPt,
          height: layout.sheetHeightPt,
          color: PDFLib.rgb(bg.r, bg.g, bg.b)
        });
      }

      // Embed PNG / JPEG natively; convert WebP / GIF via offscreen canvas
      var embedded;
      var mime = (item.file && item.file.type) ? item.file.type.toLowerCase() : '';
      if (mime === 'image/jpeg' || mime === 'image/jpg') {
        embedded = await outDoc.embedJpg(new Uint8Array(await item.file.arrayBuffer()));
      } else if (mime === 'image/png') {
        embedded = await outDoc.embedPng(new Uint8Array(await item.file.arrayBuffer()));
      } else {
        var pngBytes = await convertImageToPngBytes(item.imgEl);
        embedded = await outDoc.embedPng(pngBytes);
      }

      var mBox = layout.marginBox;
      var mBoxPdfY = layout.sheetHeightPt - (mBox.y + mBox.h);

      if (s.clipToMargins) {
        page.pushOperators(
          PDFLib.pushGraphicsState(),
          PDFLib.rectangle(mBox.x, mBoxPdfY, mBox.w, mBox.h),
          PDFLib.clip(),
          PDFLib.endPath()
        );
      }

      var dBox = layout.drawBox;
      var dBoxPdfY = layout.sheetHeightPt - (dBox.y + dBox.h);
      var drawP = App.Units.computeRotatedDrawParams(dBox.x, dBoxPdfY, dBox.w, dBox.h, layout.rotation);

      page.drawImage(embedded, {
        x: drawP.x,
        y: drawP.y,
        width: drawP.width,
        height: drawP.height,
        rotate: PDFLib.degrees(drawP.ccwDeg)
      });

      if (s.clipToMargins) {
        page.pushOperators(PDFLib.popGraphicsState());
      }
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  App.EngineImage = {
    computeImageLayout: computeImageLayout,
    exportImagesPdf: exportImagesPdf
  };
})(window.SheetForge);
