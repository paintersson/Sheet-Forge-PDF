/* Booklet tab UI bindings and live summary calculation */
(function (App) {
  'use strict';

  var $ = App.DOM.$;

  function updateSummary() {
    var state = App.State.data;
    var box = $('bk-stats-box');
    if (!box) return;

    if (!state.pages.length) {
      box.textContent = 'Load a PDF to view booklet sheet plan.';
      return;
    }

    var plan = App.EngineBooklet.computeBookletPlan(state.pages, state.booklet);
    var padNote = plan.blankPadCount > 0 ? (' (+' + plan.blankPadCount + ' auto-blank pad)') : '';
    var viewNote = state.booklet.previewMode === 'book'
      ? '<br><span style="color:var(--accent)">Previewing folded book order — Export PDF still outputs print-ready imposed sheets.</span>'
      : '';
    box.innerHTML =
      '<strong>' + plan.physicalSheets + ' physical sheet(s)</strong> to print double-sided (' +
      plan.sheets.length + ' output PDF side(s)).<br>' +
      'Document: ' + state.pages.length + ' pages' + padNote + ' → ' + plan.paddedTotal + ' booklet pages.' + viewNote;
  }

  function syncFromInputs() {
    var bk = App.State.data.booklet;
    bk.sheetSize    = $('bk-sheet-size').value;
    bk.customWmm    = Number($('bk-custom-w').value) || 297;
    bk.customHmm    = Number($('bk-custom-h').value) || 210;
    bk.marginMm     = Math.max(0, Number($('bk-margin').value) || 0);
    bk.gutterMm     = Math.max(0, Number($('bk-gutter').value) || 0);
    bk.binding      = $('bk-binding').value;
    bk.duplexFlip   = $('bk-duplex').value;
    bk.sides        = $('bk-sides').value;
    bk.sheetsPerSig = parseInt($('bk-signature').value, 10) || 0;
    bk.drawFoldLine       = $('bk-fold-line').checked;
    bk.drawCropMarks      = $('bk-crop-marks').checked;
    bk.drawSpineShadow    = $('bk-spine-shadow').checked;
    bk.spineShadowStrength= App.Units.clamp(Number($('bk-shadow-strength').value) || 22, 5, 45);
    bk.spineShadowWidthMm = App.Units.clamp(Number($('bk-shadow-width').value) || 22, 4, 60);

    $('bk-shadow-val').textContent = bk.spineShadowStrength + '%';
    $('bk-shadow-opts').hidden     = !bk.drawSpineShadow;
    $('bk-custom-size-row').hidden = (bk.sheetSize !== 'custom');
    updateSummary();
    if (App.State.data.activeTab === 'booklet') {
      App.Preview.scheduleRender();
    }
  }

  function init() {
    var ids = [
      'bk-sheet-size', 'bk-custom-w', 'bk-custom-h', 'bk-margin', 'bk-gutter',
      'bk-binding', 'bk-duplex', 'bk-sides', 'bk-signature',
      'bk-fold-line', 'bk-crop-marks', 'bk-spine-shadow', 'bk-shadow-strength', 'bk-shadow-width'
    ];
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', syncFromInputs);
      el.addEventListener('change', syncFromInputs);
    });

    function syncViewToggleUI() {
      var toggle = $('bk-view-toggle');
      if (!toggle) return;
      var cur = App.State.data.booklet.previewMode || 'printer';
      var btns = toggle.querySelectorAll('button[data-bk-view]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-bk-view') === cur);
      }
    }

    var toggle = $('bk-view-toggle');
    if (toggle) {
      var viewBtns = toggle.querySelectorAll('button[data-bk-view]');
      for (var j = 0; j < viewBtns.length; j++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var mode = btn.getAttribute('data-bk-view') === 'book' ? 'book' : 'printer';
            App.State.data.booklet.previewMode = mode;
            App.State.data.previewSheetIndex = 0;
            syncViewToggleUI();
            updateSummary();
            if (App.State.data.activeTab === 'booklet') {
              App.Preview.scheduleRender();
            }
          });
        })(viewBtns[j]);
      }
      syncViewToggleUI();
    }

    App.on('pages:changed', function () {
      updateSummary();
      if (App.State.data.activeTab === 'booklet') App.Preview.scheduleRender();
    });
  }

  App.UiBooklet = { init: init, updateSummary: updateSummary };
})(window.SheetForge);
