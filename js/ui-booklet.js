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
    box.innerHTML =
      '<strong>' + plan.physicalSheets + ' physical sheet(s)</strong> to print double-sided (' +
      plan.sheets.length + ' output PDF side(s)).<br>' +
      'Document: ' + state.pages.length + ' pages' + padNote + ' → ' + plan.paddedTotal + ' booklet pages.';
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
    bk.spineShadowWidthMm = App.Units.clamp(Number($('bk-shadow-width').value) || 14, 4, 40);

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

    App.on('pages:changed', function () {
      updateSummary();
      if (App.State.data.activeTab === 'booklet') App.Preview.scheduleRender();
    });
  }

  App.UiBooklet = { init: init, updateSummary: updateSummary };
})(window.SheetForge);
