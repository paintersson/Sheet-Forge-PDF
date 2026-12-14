/* Ultra-lightweight 2D Canvas preview renderer (rAF-throttled, near-zero RAM, interactive drag for images) */
(function (App) {
  'use strict';

  var rafPending = false;
  var lastScale = 1; // pt -> css px scale used for canvas drag in image mode

  function scheduleRender() {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(function () {
      rafPending = false;
      renderNow();
    });
  }

  function renderNow() {
    var state = App.State.data;
    if (state.activeTab === 'pages') return;

    var canvas = App.DOM.$('preview-canvas');
    var wrap = App.DOM.$('canvas-wrap');
    if (!canvas || !wrap) return;

    var maxW = Math.max(200, wrap.clientWidth - 28);
    var maxH = Math.max(200, wrap.clientHeight - 28);

    if (state.activeTab === 'booklet') {
      renderBooklet(canvas, maxW, maxH);
    } else if (state.activeTab === 'grid') {
      renderGrid(canvas, maxW, maxH);
    } else if (state.activeTab === 'image') {
      renderImage(canvas, maxW, maxH);
    }
  }

  function setupCanvasSize(canvas, sheetWpt, sheetHpt, maxW, maxH) {
    var scale = Math.min(maxW / sheetWpt, maxH / sheetHpt);
    lastScale = scale;
    var cssW = Math.max(100, Math.round(sheetWpt * scale));
    var cssH = Math.max(100, Math.round(sheetHpt * scale));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, cssW: cssW, cssH: cssH, scale: scale };
  }

  function drawEmptyCanvas(canvas, maxW, maxH, msg) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.min(520, maxW);
    var h = Math.min(340, maxH);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.classList.remove('draggable');

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#475569';
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.setLineDash([]);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, w / 2, h / 2);
  }

  function updatePager(current, total, title, meta, unitLabel) {
    var unit = unitLabel || 'Sheet';
    App.DOM.$('canvas-stage-title').textContent = title;
    App.DOM.$('canvas-stage-meta').textContent = meta;
    App.DOM.$('sheet-counter').textContent = total > 0 ? (unit + ' ' + (current + 1) + ' / ' + total) : (unit + ' 0 / 0');
    App.DOM.$('btn-sheet-prev').disabled = current <= 0;
    App.DOM.$('btn-sheet-next').disabled = current >= total - 1;
  }

  /**
   * Draws a cached PDF.js page bitmap into [x, y, w, h] respecting clockwise rotation (0/90/180/270).
   * Returns true if the real page content was drawn, false if still loading or disabled.
   */
  function drawPagePreviewIntoRect(ctx, pageRef, x, y, w, h, totalCwRot, desiredPx) {
    if (!App.PdfThumbs || !App.PdfThumbs.isEnabled()) return false;
    var thumb = App.PdfThumbs.getPageCanvas(pageRef, desiredPx);
    if (!thumb) return false;

    var rot = App.Units.normalizeRot(totalCwRot || 0);
    var swapped = (rot === 90 || rot === 270);
    var dw = swapped ? h : w;
    var dh = swapped ? w : h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x + w / 2, y + h / 2);
    if (rot !== 0) ctx.rotate((rot * Math.PI) / 180);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(thumb, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    return true;
  }

  function drawCornerPageBadge(ctx, text, x, y, alignRight) {
    ctx.save();
    ctx.font = '700 10px monospace';
    var padX = 5;
    var tw = ctx.measureText(text).width + padX * 2;
    var bh = 16;
    var bx = alignRight ? (x - tw - 4) : (x + 4);
    var by = y + 4;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(bx, by, tw, bh);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  // ---- BOOKLET PREVIEW ----
  function renderBooklet(canvas, maxW, maxH) {
    var state = App.State.data;
    if (state.booklet.previewMode === 'book') {
      renderBookletFoldedBook(canvas, maxW, maxH);
      return;
    }
    var plan = App.EngineBooklet.computeBookletPlan(state.pages, state.booklet);
    canvas.classList.remove('draggable');

    if (!plan.sheets.length) {
      updatePager(0, 0, 'Booklet Preview', 'Load a PDF to preview saddle-stitch order');
      drawEmptyCanvas(canvas, maxW, maxH, 'Drop a PDF to preview Booklet imposition');
      return;
    }

    var idx = App.Units.clamp(state.previewSheetIndex, 0, plan.sheets.length - 1);
    state.previewSheetIndex = idx;
    var sh = plan.sheets[idx];

    var wMm = App.Units.round1(App.Units.ptToMm(plan.sheetWidthPt));
    var hMm = App.Units.round1(App.Units.ptToMm(plan.sheetHeightPt));
    var sideLabel = 'Physical Sheet ' + sh.sheetNum + ' — ' + sh.side.toUpperCase() + (sh.rotate180 ? ' (Rotated 180°)' : '');
    updatePager(idx, plan.sheets.length, 'Booklet: ' + sideLabel, wMm + ' × ' + hMm + ' mm');

    var view = setupCanvasSize(canvas, plan.sheetWidthPt, plan.sheetHeightPt, maxW, maxH);
    var ctx = view.ctx, sc = view.scale;

    // White sheet background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    // Center gutter shading
    if (sh.gutterPt > 0) {
      ctx.fillStyle = 'rgba(2, 132, 199, 0.08)';
      var gx = (plan.sheetWidthPt / 2 - sh.gutterPt / 2) * sc;
      ctx.fillRect(gx, 0, sh.gutterPt * sc, view.cssH);
    }

    // Slots (render actual PDF pages when available, fallback cleanly to blueprint)
    sh.slots.forEach(function (sl, slotIdx) {
      var x = sl.x * sc, y = sl.y * sc, w = sl.width * sc, h = sl.height * sc;
      var totalRot = sl.pageRef ? App.Units.normalizeRot((sl.pageRef.rotation || 0) + (sl.extraRotate || 0)) : 0;
      var drewReal = false;

      if (!sl.isBlank && sl.pageRef) {
        drewReal = drawPagePreviewIntoRect(ctx, sl.pageRef, x, y, w, h, totalRot, Math.max(w, h) * 1.4);
      }

      if (drewReal) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        // Compact outer-corner page badge so page order stays verifiable without obscuring content
        var isRightSide = (slotIdx === 1);
        drawCornerPageBadge(ctx, 'P' + sl.pageNum, isRightSide ? (x + w) : x, y, isRightSide);
      } else {
        ctx.fillStyle = sl.isBlank ? '#f8fafc' : '#e0f2fe';
        ctx.strokeStyle = sl.isBlank ? '#cbd5e1' : '#0284c7';
        ctx.lineWidth = 1.25;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);

        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        if (sh.rotate180) ctx.rotate(Math.PI);
        ctx.fillStyle = sl.isBlank ? '#94a3b8' : '#0c4a6e';
        ctx.font = '700 ' + Math.max(12, Math.min(20, w * 0.12)) + 'px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sl.isBlank ? 'BLANK' : ('Page ' + sl.pageNum), 0, -6);

        ctx.font = '600 11px sans-serif';
        ctx.fillStyle = '#64748b';
        var subText = sl.isBlank ? '(Auto-pad)' : (App.PdfThumbs && App.PdfThumbs.isEnabled() ? 'Rendering…' : '▲ Top');
        ctx.fillText(subText, 0, 14);
        ctx.restore();
      }
    });

    // Subtle 3D book spine shadow overlay (preview-only; spans full sheet height edge-to-edge)
    if (state.booklet.drawSpineShadow) {
      var spanPt = Math.min(
        plan.sheetWidthPt * 0.32,
        App.Units.mmToPt(Math.max(4, Number(state.booklet.spineShadowWidthMm) || 22))
      );
      var peak = App.Units.clamp((Number(state.booklet.spineShadowStrength) || 22) / 100, 0.04, 0.5);
      var cxPx = view.cssW / 2;
      var leftPx = spanPt * 1.08 * sc;
      var rightPx = spanPt * 0.92 * sc;

      var grad = ctx.createLinearGradient(cxPx - leftPx, 0, cxPx + rightPx, 0);
      var midStop = leftPx / (leftPx + rightPx);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
      grad.addColorStop(midStop * 0.52, 'rgba(15, 23, 42, ' + (peak * 0.16).toFixed(3) + ')');
      grad.addColorStop(midStop * 0.84, 'rgba(15, 23, 42, ' + (peak * 0.56).toFixed(3) + ')');
      grad.addColorStop(midStop, 'rgba(15, 23, 42, ' + Math.min(0.65, peak * 1.15).toFixed(3) + ')');
      grad.addColorStop(midStop + (1 - midStop) * 0.16, 'rgba(15, 23, 42, ' + (peak * 0.44).toFixed(3) + ')');
      grad.addColorStop(midStop + (1 - midStop) * 0.48, 'rgba(15, 23, 42, ' + (peak * 0.11).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

      ctx.fillStyle = grad;
      ctx.fillRect(cxPx - leftPx, 0, leftPx + rightPx, view.cssH);

      // Subtle paper crest highlight just right of the center crease (full sheet height)
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (peak * 0.25).toFixed(3) + ')';
      ctx.fillRect(cxPx + 1.5, 0, Math.max(1.5, rightPx * 0.08), view.cssH);
    }

    // Optional fold center line
    if (state.booklet.drawFoldLine) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(view.cssW / 2, 0);
      ctx.lineTo(view.cssW / 2, view.cssH);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawBookletSlot(ctx, sl, sc, isRightSide, rotate180) {
    var x = sl.x * sc, y = sl.y * sc, w = sl.width * sc, h = sl.height * sc;
    var totalRot = sl.pageRef ? App.Units.normalizeRot((sl.pageRef.rotation || 0) + (sl.extraRotate || 0)) : 0;
    var drewReal = false;

    if (!sl.isBlank && sl.pageRef) {
      drewReal = drawPagePreviewIntoRect(ctx, sl.pageRef, x, y, w, h, totalRot, Math.max(w, h) * 1.4);
    }

    if (drewReal) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(x, y, w, h);
      drawCornerPageBadge(ctx, 'P' + sl.pageNum, isRightSide ? (x + w) : x, y, isRightSide);
    } else {
      ctx.fillStyle = sl.isBlank ? '#f8fafc' : '#e0f2fe';
      ctx.strokeStyle = sl.isBlank ? '#cbd5e1' : '#0284c7';
      ctx.lineWidth = 1.25;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      if (rotate180) ctx.rotate(Math.PI);
      ctx.fillStyle = sl.isBlank ? '#94a3b8' : '#0c4a6e';
      ctx.font = '700 ' + Math.max(12, Math.min(20, w * 0.12)) + 'px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sl.isBlank ? 'BLANK' : ('Page ' + sl.pageNum), 0, -6);

      ctx.font = '600 11px sans-serif';
      ctx.fillStyle = '#64748b';
      var subText = sl.isBlank ? '(Auto-pad)' : (App.PdfThumbs && App.PdfThumbs.isEnabled() ? 'Rendering…' : '▲ Top');
      ctx.fillText(subText, 0, 14);
      ctx.restore();
    }
  }

  function renderBookletFoldedBook(canvas, maxW, maxH) {
    var state = App.State.data;
    if (!App.EngineBooklet || typeof App.EngineBooklet.computeBookletReaderPlan !== 'function') {
      App.DOM.showToast('js/engine-booklet.js is out of date — re-upload it and hard-refresh.', 'error');
      App.State.data.booklet.previewMode = 'printer';
      renderBooklet(canvas, maxW, maxH);
      return;
    }
    var plan = App.EngineBooklet.computeBookletReaderPlan(state.pages, state.booklet);
    canvas.classList.remove('draggable');

    if (!plan.spreads.length) {
      updatePager(0, 0, 'Folded Book Preview', 'Load a PDF to flip through the finished booklet', 'View');
      drawEmptyCanvas(canvas, maxW, maxH, 'Drop a PDF to preview the folded booklet');
      return;
    }

    var idx = App.Units.clamp(state.previewSheetIndex, 0, plan.spreads.length - 1);
    state.previewSheetIndex = idx;
    var sp = plan.spreads[idx];

    var halfWmm = App.Units.round1(App.Units.ptToMm(plan.sheetWidthPt / 2));
    var hMm = App.Units.round1(App.Units.ptToMm(plan.sheetHeightPt));
    updatePager(
      idx,
      plan.spreads.length,
      'Folded Book (Preview Only): ' + sp.label,
      'Folded page ' + halfWmm + ' × ' + hMm + ' mm • Export PDF outputs Print Sheets',
      'View'
    );

    // Reserve subtle outer padding for realistic 3D book drop shadow & page stack edges
    var pad = 16;
    var innerMaxW = Math.max(180, maxW - pad * 2);
    var innerMaxH = Math.max(180, maxH - pad * 2);
    var scale = Math.min(innerMaxW / plan.sheetWidthPt, innerMaxH / plan.sheetHeightPt);
    lastScale = scale;

    var bookW = Math.round(plan.sheetWidthPt * scale);
    var bookH = Math.round(plan.sheetHeightPt * scale);
    var cssW = bookW + pad * 2;
    var cssH = bookH + pad * 2;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var bx = pad;
    var by = pad;
    var halfPx = bookW / 2;
    var cx = bx + halfPx;

    // Determine visible paper rectangle (single half-sheet on covers, full spread inside)
    var paperX = bx;
    var paperW = bookW;
    if (sp.sidePlacement === 'right') {
      paperX = cx;
      paperW = halfPx;
    } else if (sp.sidePlacement === 'left') {
      paperX = bx;
      paperW = halfPx;
    }

    // Soft outer book shadow on desk
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(paperX, by, paperW, bookH);
    ctx.restore();

    // Subtle stacked-sheet thickness lines on outer open page edges
    var totalSheets = Math.max(1, Math.min(5, Math.floor(plan.paddedTotal / 4)));
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.75;
    if (sp.sidePlacement === 'both' || sp.sidePlacement === 'left') {
      var leftStack = sp.kind === 'cover-back' ? totalSheets : Math.max(1, Math.min(totalSheets, idx));
      for (var ls = 1; ls <= leftStack; ls++) {
        ctx.fillRect(paperX - ls * 1.4, by + ls * 0.5, 1.4, bookH - ls);
      }
    }
    if (sp.sidePlacement === 'both' || sp.sidePlacement === 'right') {
      var rightStack = sp.kind === 'cover-front' ? totalSheets : Math.max(1, Math.min(totalSheets, plan.spreads.length - 1 - idx));
      for (var rs = 1; rs <= rightStack; rs++) {
        ctx.fillRect(paperX + paperW + (rs - 1) * 1.4, by + rs * 0.5, 1.4, bookH - rs);
      }
    }

    // Crisp sheet surface
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(paperX, by, paperW, bookH);

    // Draw page contents translated into book coordinate origin
    ctx.save();
    ctx.translate(bx, by);
    if (sp.left)  drawBookletSlot(ctx, sp.left,  scale, false, false);
    if (sp.right) drawBookletSlot(ctx, sp.right, scale, true,  false);
    ctx.restore();

    // Subtle 3D book fold / spine shadow (full height of the booklet)
    if (state.booklet.drawSpineShadow) {
      var spanPt = Math.min(
        plan.sheetWidthPt * 0.32,
        App.Units.mmToPt(Math.max(4, Number(state.booklet.spineShadowWidthMm) || 22))
      );
      var peak = App.Units.clamp((Number(state.booklet.spineShadowStrength) || 22) / 100, 0.04, 0.5);

      if (sp.sidePlacement === 'both') {
        var leftPx = spanPt * 1.08 * scale;
        var rightPx = spanPt * 0.92 * scale;
        var grad = ctx.createLinearGradient(cx - leftPx, 0, cx + rightPx, 0);
        var midStop = leftPx / (leftPx + rightPx);
        grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
        grad.addColorStop(midStop * 0.52, 'rgba(15, 23, 42, ' + (peak * 0.16).toFixed(3) + ')');
        grad.addColorStop(midStop * 0.84, 'rgba(15, 23, 42, ' + (peak * 0.56).toFixed(3) + ')');
        grad.addColorStop(midStop, 'rgba(15, 23, 42, ' + Math.min(0.68, peak * 1.2).toFixed(3) + ')');
        grad.addColorStop(midStop + (1 - midStop) * 0.16, 'rgba(15, 23, 42, ' + (peak * 0.44).toFixed(3) + ')');
        grad.addColorStop(midStop + (1 - midStop) * 0.48, 'rgba(15, 23, 42, ' + (peak * 0.11).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

        ctx.fillStyle = grad;
        ctx.fillRect(cx - leftPx, by, leftPx + rightPx, bookH);

        // Paper crest highlight right of center crease
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (peak * 0.25).toFixed(3) + ')';
        ctx.fillRect(cx + 1.5, by, Math.max(1.5, rightPx * 0.08), bookH);
      } else {
        // Closed cover hinge shadow along bound spine edge
        var hingeW = Math.max(8, spanPt * 0.55 * scale);
        var isBoundLeft = (sp.sidePlacement === 'right');
        var hx0 = isBoundLeft ? paperX : (paperX + paperW);
        var hx1 = isBoundLeft ? (paperX + hingeW) : (paperX + paperW - hingeW);
        var cGrad = ctx.createLinearGradient(hx0, 0, hx1, 0);
        cGrad.addColorStop(0, 'rgba(15, 23, 42, ' + (peak * 0.72).toFixed(3) + ')');
        cGrad.addColorStop(0.28, 'rgba(15, 23, 42, ' + (peak * 0.22).toFixed(3) + ')');
        cGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = cGrad;
        ctx.fillRect(Math.min(hx0, hx1), by, hingeW, bookH);

        // Subtle cover fold groove line 4px from spine edge
        var grooveX = isBoundLeft ? (paperX + 5) : (paperX + paperW - 5);
        ctx.strokeStyle = 'rgba(15, 23, 42, ' + (peak * 0.35).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(grooveX, by);
        ctx.lineTo(grooveX, by + bookH);
        ctx.stroke();
      }
    }

    // Subtle crisp paper border
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(paperX + 0.5, by + 0.5, paperW - 1, bookH - 1);
  }

  // ---- GRID PREVIEW ----
  function renderGrid(canvas, maxW, maxH) {
    var state = App.State.data;
    var plan = App.EngineGrid.computeGridPlan(state.pages, state.grid);
    canvas.classList.remove('draggable');

    if (!plan.sheets.length) {
      updatePager(0, 0, 'Grid / Multi-Up Preview', 'Load a PDF to preview grid sheet');
      drawEmptyCanvas(canvas, maxW, maxH, 'Drop a PDF to arrange pages into a grid');
      return;
    }

    var idx = App.Units.clamp(state.previewSheetIndex, 0, plan.sheets.length - 1);
    state.previewSheetIndex = idx;
    var sh = plan.sheets[idx];

    var wMm = App.Units.round1(App.Units.ptToMm(plan.sheetWidthPt));
    var hMm = App.Units.round1(App.Units.ptToMm(plan.sheetHeightPt));
    var meta = wMm + '×' + hMm + 'mm • Item ' + plan.itemWmm + '×' + plan.itemHmm + 'mm • ' + plan.cols + '×' + plan.rows + ' (' + plan.perSheet + '/sheet)';
    updatePager(idx, plan.sheets.length, 'Grid Sheet ' + (idx + 1) + (sh.isMirrored ? ' (Mirrored Back)' : ''), meta);

    var view = setupCanvasSize(canvas, plan.sheetWidthPt, plan.sheetHeightPt, maxW, maxH);
    var ctx = view.ctx, sc = view.scale;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    // Margin guide
    var m = plan.marginPt * sc;
    ctx.strokeStyle = '#e2e8f0';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(m, m, view.cssW - m * 2, view.cssH - m * 2);
    ctx.setLineDash([]);

    // Cells (render actual PDF content inside each grid slot when available)
    sh.cells.forEach(function (cell) {
      var x = cell.x * sc, y = cell.y * sc, w = cell.width * sc, h = cell.height * sc;
      var isBlank = !cell.pageRef || cell.pageRef.isBlank;
      var drewReal = false;

      if (!isBlank) {
        var totalRot = App.Units.normalizeRot((cell.pageRef.rotation || 0) + (Number(state.grid.itemRotate) || 0));
        // Preserve aspect ratio inside cell if mixed page sizes exist
        var eff = App.Units.effectivePageSize(cell.pageRef);
        var rot90 = (Number(state.grid.itemRotate) === 90 || Number(state.grid.itemRotate) === 270);
        var srcW = rot90 ? eff.h : eff.w;
        var srcH = rot90 ? eff.w : eff.h;
        var fit = Math.min(w / srcW, h / srcH);
        var dw = srcW * fit, dh = srcH * fit;
        var dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
        drewReal = drawPagePreviewIntoRect(ctx, cell.pageRef, dx, dy, dw, dh, totalRot, Math.max(w, h) * 1.3);
      }

      if (!drewReal) {
        ctx.fillStyle = isBlank ? '#f8fafc' : '#e0f2fe';
        ctx.fillRect(x, y, w, h);
      }

      ctx.strokeStyle = state.grid.drawCutBorder ? '#64748b' : (drewReal ? 'rgba(148, 163, 184, 0.5)' : '#0284c7');
      ctx.lineWidth = 1;
      if (state.grid.drawCutBorder) ctx.setLineDash([3, 3]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);

      // Crop marks preview
      if (state.grid.drawCropMarks) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 0.9;
        var off = 2, len = 5;
        [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]].forEach(function (c) {
          ctx.beginPath();
          ctx.moveTo(c[0] + c[2] * off, c[1]);
          ctx.lineTo(c[0] + c[2] * (off + len), c[1]);
          ctx.moveTo(c[0], c[1] + c[3] * off);
          ctx.lineTo(c[0], c[1] + c[3] * (off + len));
          ctx.stroke();
        });
      }

      if (drewReal) {
        if (w >= 46 && h >= 30) {
          drawCornerPageBadge(ctx, cell.label, x, y, false);
        }
      } else {
        ctx.fillStyle = isBlank ? '#94a3b8' : '#0c4a6e';
        ctx.font = '700 ' + Math.max(9, Math.min(14, Math.min(w, h) * 0.22)) + 'px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isBlank ? 'BLANK' : cell.label, x + w / 2, y + h / 2);
      }
    });
  }

  // ---- IMAGE TO PDF LIVE PREVIEW ----
  function renderImage(canvas, maxW, maxH) {
    var state = App.State.data;
    var items = state.images.items;
    if (!items.length) {
      updatePager(0, 0, 'Image to PDF Preview', 'Drop PNG, JPG, or WebP images');
      drawEmptyCanvas(canvas, maxW, maxH, 'Drop images in the sidebar to resize & position');
      return;
    }

    var idx = App.Units.clamp(state.images.selectedIndex, 0, items.length - 1);
    state.images.selectedIndex = idx;
    var item = items[idx];
    var layout = App.EngineImage.computeImageLayout(item);

    var wMm = App.Units.round1(App.Units.ptToMm(layout.sheetWidthPt));
    var hMm = App.Units.round1(App.Units.ptToMm(layout.sheetHeightPt));
    updatePager(idx, items.length, 'Image: ' + item.name, wMm + ' × ' + hMm + ' mm • Drag image to reposition');

    var view = setupCanvasSize(canvas, layout.sheetWidthPt, layout.sheetHeightPt, maxW, maxH);
    var ctx = view.ctx, sc = view.scale;
    canvas.classList.add('draggable');

    // Page background
    ctx.fillStyle = item.settings.bgColor || '#ffffff';
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    var mBox = layout.marginBox;
    var dBox = layout.drawBox;

    // Draw actual image (clipped to margin box if enabled)
    ctx.save();
    if (item.settings.clipToMargins) {
      ctx.beginPath();
      ctx.rect(mBox.x * sc, mBox.y * sc, mBox.w * sc, mBox.h * sc);
      ctx.clip();
    }

    var cx = (dBox.x + dBox.w / 2) * sc;
    var cy = (dBox.y + dBox.h / 2) * sc;
    var rotRad = (layout.rotation * Math.PI) / 180;
    var swapped = (layout.rotation === 90 || layout.rotation === 270);
    var drawW = (swapped ? dBox.h : dBox.w) * sc;
    var drawH = (swapped ? dBox.w : dBox.h) * sc;

    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    ctx.drawImage(item.imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Margin box guide overlay
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.75)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(mBox.x * sc, mBox.y * sc, mBox.w * sc, mBox.h * sc);
    ctx.setLineDash([]);
  }

  // Interactive canvas drag to reposition image smoothly
  function initCanvasDrag() {
    var canvas = App.DOM.$('preview-canvas');
    if (!canvas) return;
    var dragging = false;
    var startX = 0, startY = 0;
    var startOffX = 0, startOffY = 0;

    canvas.addEventListener('pointerdown', function (e) {
      if (App.State.data.activeTab !== 'image') return;
      var item = App.State.getSelectedImage();
      if (!item) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startOffX = Number(item.settings.offsetXmm) || 0;
      startOffY = Number(item.settings.offsetYmm) || 0;
      canvas.classList.add('dragging');
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var item = App.State.getSelectedImage();
      if (!item) return;
      var dxPt = (e.clientX - startX) / Math.max(0.01, lastScale);
      var dyPt = (e.clientY - startY) / Math.max(0.01, lastScale);
      item.settings.offsetXmm = App.Units.round1(startOffX + App.Units.ptToMm(dxPt));
      item.settings.offsetYmm = App.Units.round1(startOffY + App.Units.ptToMm(dyPt));
      App.DOM.$('img-off-x').value = item.settings.offsetXmm;
      App.DOM.$('img-off-y').value = item.settings.offsetYmm;
      scheduleRender();
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      canvas.classList.remove('dragging');
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  App.Preview = {
    scheduleRender: scheduleRender,
    initCanvasDrag: initCanvasDrag
  };
})(window.SheetForge);
