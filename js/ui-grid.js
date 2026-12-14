/* Grid / Multi-Up & Repeat tab UI bindings with proportional Width/Height locking */
(function (App) {
  'use strict';

  var $ = App.DOM.$;

  function refreshSourcePageDropdown() {
    var sel = $('gr-source-page');
    if (!sel) return;
    var pages = App.State.data.pages;
    var prev = sel.value;
    sel.innerHTML = '';
    if (!pages.length) {
      sel.innerHTML = '<option value="0">Page 1</option>';
      return;
    }
    pages.forEach(function (p, i) {
      var opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = 'Page ' + (i + 1) + (p.isBlank ? ' (Blank)' : '');
      sel.appendChild(opt);
    });
    if (Number(prev) < pages.length) sel.value = prev;
    App.State.data.grid.sourcePageIdx = Number(sel.value) || 0;
  }

  function syncProportionalInputs() {
    var gr = App.State.data.grid;
    var ratio = App.EngineGrid.getAspectRatioForGrid(App.State.data.pages, gr); // H / W

    var wIn = $('gr-item-w');
    var hIn = $('gr-item-h');

    if (gr.sizeMode === 'by-width') {
      wIn.disabled = false;
      hIn.disabled = true;
      gr.itemWmm = Math.max(5, Number(wIn.value) || 85.6);
      gr.itemHmm = App.Units.round1(gr.itemWmm * ratio);
      hIn.value = gr.itemHmm;
    } else if (gr.sizeMode === 'by-height') {
      wIn.disabled = true;
      hIn.disabled = false;
      gr.itemHmm = Math.max(5, Number(hIn.value) || 54);
      gr.itemWmm = App.Units.round1(gr.itemHmm / Math.max(0.01, ratio));
      wIn.value = gr.itemWmm;
    }
  }

  function updateSummary() {
    var state = App.State.data;
    var box = $('gr-stats-box');
    if (!box) return;

    if (!state.pages.length) {
      box.textContent = 'Load a PDF to calculate grid layout.';
      return;
    }

    var plan = App.EngineGrid.computeGridPlan(state.pages, state.grid);
    var warn = plan.fitsWarning ? '<br><span style="color:var(--warn)">⚠ Item size exceeds printable sheet area!</span>' : '';
    box.innerHTML =
      '<strong>' + plan.sheets.length + ' output sheet(s)</strong> • ' +
      plan.cols + ' × ' + plan.rows + ' grid (' + plan.perSheet + ' per sheet)<br>' +
      'Item: ' + plan.itemWmm + ' × ' + plan.itemHmm + ' mm • Total items: ' + plan.totalItems + warn;
  }

  function syncFromInputs(changedId) {
    var gr = App.State.data.grid;

    gr.sourcePageIdx    = Number($('gr-source-page').value) || 0;
    gr.copies           = Math.max(1, parseInt($('gr-copies').value, 10) || 1);
    gr.repeatAllPages   = $('gr-repeat-all').checked;
    gr.sheetSize        = $('gr-sheet-size').value;
    gr.orientation      = $('gr-orient').value;
    gr.customWmm        = Number($('gr-custom-w').value) || 210;
    gr.customHmm        = Number($('gr-custom-h').value) || 297;
    gr.sizeMode         = $('gr-size-mode').value;
    gr.cols             = Math.max(1, parseInt($('gr-cols').value, 10) || 2);
    gr.rows             = Math.max(1, parseInt($('gr-rows').value, 10) || 4);
    gr.maxPerSheet      = Math.max(0, parseInt($('gr-max-per-sheet').value, 10) || 0);
    gr.itemRotate       = parseInt($('gr-item-rotate').value, 10) || 0;

    gr.linkGaps = $('gr-link-gaps').checked;
    if (gr.linkGaps && changedId === 'gr-gap-x') {
      $('gr-gap-y').value = $('gr-gap-x').value;
    } else if (gr.linkGaps && changedId === 'gr-gap-y') {
      $('gr-gap-x').value = $('gr-gap-y').value;
    }
    gr.gapXmm           = Math.max(0, Number($('gr-gap-x').value) || 0);
    gr.gapYmm           = Math.max(0, Number($('gr-gap-y').value) || 0);
    gr.marginMm         = Math.max(0, Number($('gr-margin').value) || 0);
    gr.align            = $('gr-align').value;
    gr.drawCropMarks    = $('gr-crop-marks').checked;
    gr.drawCutBorder    = $('gr-cut-border').checked;
    gr.mirrorEvenSheets = $('gr-mirror-even').checked;

    $('gr-custom-size-row').hidden  = (gr.sheetSize !== 'custom');
    $('gr-dim-inputs').hidden       = (gr.sizeMode === 'auto-grid');
    $('gr-auto-grid-inputs').hidden = (gr.sizeMode !== 'auto-grid');
    $('gr-cap-row').hidden          = (gr.sizeMode === 'auto-grid');

    syncProportionalInputs();
    updateSummary();
    if (App.State.data.activeTab === 'grid') {
      App.Preview.scheduleRender();
    }
  }

  function init() {
    // Segmented Mode Switch: All Pages Flow vs Repeat/Copies
    $('grid-mode-seg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-grid-mode]');
      if (!btn) return;
      var mode = btn.dataset.gridMode;
      App.State.data.grid.mode = mode;

      var all = $('grid-mode-seg').querySelectorAll('.seg-btn');
      all.forEach(function (b) { b.classList.toggle('active', b === btn); });
      $('grid-repeat-controls').hidden = (mode !== 'repeat');
      syncFromInputs();
    });

    // Quick button: Fill 1 Sheet
    $('btn-gr-fill-sheet').addEventListener('click', function () {
      var plan = App.EngineGrid.computeGridPlan(App.State.data.pages, App.State.data.grid);
      $('gr-copies').value = Math.max(1, plan.perSheet);
      syncFromInputs();
    });

    var ids = [
      'gr-source-page', 'gr-copies', 'gr-repeat-all', 'gr-sheet-size', 'gr-orient',
      'gr-custom-w', 'gr-custom-h', 'gr-size-mode', 'gr-item-w', 'gr-item-h',
      'gr-cols', 'gr-rows', 'gr-max-per-sheet', 'gr-item-rotate',
      'gr-gap-x', 'gr-gap-y', 'gr-link-gaps', 'gr-margin', 'gr-align',
      'gr-crop-marks', 'gr-cut-border', 'gr-mirror-even'
    ];
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', function () { syncFromInputs(id); });
      el.addEventListener('change', function () { syncFromInputs(id); });
    });

    App.on('pages:changed', function () {
      refreshSourcePageDropdown();
      // Sync default width/height into inputs when first PDF loads
      $('gr-item-w').value = App.State.data.grid.itemWmm;
      $('gr-item-h').value = App.State.data.grid.itemHmm;
      syncProportionalInputs();
      updateSummary();
      if (App.State.data.activeTab === 'grid') App.Preview.scheduleRender();
    });
  }

  App.UiGrid = { init: init, updateSummary: updateSummary };
})(window.SheetForge);
