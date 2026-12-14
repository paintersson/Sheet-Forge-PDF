/* Image-to-PDF tab UI bindings: upload, margins, fit modes, scale, directional nudge & alignment */
(function (App) {
  'use strict';

  var $ = App.DOM.$;

  function loadImageFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;

    var pending = files.length;
    files.forEach(function (file) {
      if (!file.type || !file.type.startsWith('image/')) {
        pending--;
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        App.State.data.images.items.push({
          id: App.State.nextId('img'),
          name: file.name,
          file: file,
          url: url,
          imgEl: img,
          natW: img.naturalWidth,
          natH: img.naturalHeight,
          settings: App.Constants.defaultImageSettings()
        });
        pending--;
        if (pending <= 0) {
          App.State.data.images.selectedIndex = App.State.data.images.items.length - 1;
          App.emit('images:changed');
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        pending--;
        App.DOM.showToast('Failed to load image: ' + file.name, 'error');
      };
      img.src = url;
    });
  }

  function renderImageList() {
    var items = App.State.data.images.items;
    var list = $('img-list');
    $('btn-clear-images').hidden = items.length === 0;
    list.innerHTML = '';

    items.forEach(function (it, idx) {
      var row = document.createElement('div');
      row.className = 'img-item-row' + (idx === App.State.data.images.selectedIndex ? ' active' : '');
      row.innerHTML =
        '<span class="img-item-name" title="' + it.name + '">' + (idx + 1) + '. ' + it.name + '</span>' +
        '<span class="mono" style="font-size:10.5px;color:var(--text-muted)">' + it.natW + '×' + it.natH + '</span>' +
        '<button type="button" class="btn btn-xs btn-danger-ghost" data-del="' + idx + '" title="Remove">✕</button>';

      row.addEventListener('click', function (e) {
        if (e.target.dataset.del !== undefined) {
          var delIdx = Number(e.target.dataset.del);
          var removed = items.splice(delIdx, 1)[0];
          if (removed && removed.url) URL.revokeObjectURL(removed.url);
          App.State.data.images.selectedIndex = Math.max(0, Math.min(App.State.data.images.selectedIndex, items.length - 1));
          App.emit('images:changed');
          return;
        }
        App.State.data.images.selectedIndex = idx;
        renderImageList();
        syncControlsToSelected();
        App.Preview.scheduleRender();
      });
      list.appendChild(row);
    });
  }

  function syncControlsToSelected() {
    var item = App.State.getSelectedImage();
    var s = item ? item.settings : App.Constants.defaultImageSettings();

    $('img-page-size').value     = s.pageSize;
    $('img-orient').value        = s.orientation;
    $('img-custom-w').value      = s.customWmm;
    $('img-custom-h').value      = s.customHmm;
    $('img-link-margins').checked= s.linkMargins;
    $('img-m-top').value         = s.marginTopMm;
    $('img-m-right').value       = s.marginRightMm;
    $('img-m-bottom').value      = s.marginBottomMm;
    $('img-m-left').value        = s.marginLeftMm;
    $('img-fit-mode').value      = s.fitMode;
    $('img-scale-range').value   = App.Units.clamp(s.scalePct, 10, 300);
    $('img-scale-num').value     = s.scalePct;
    $('img-scale-val').textContent = s.scalePct + '%';
    $('img-off-x').value         = s.offsetXmm;
    $('img-off-y').value         = s.offsetYmm;
    $('img-nudge-step').value    = s.nudgeStepMm;
    $('img-rotate').value        = String(s.rotation);
    $('img-bg').value            = s.bgColor;
    $('img-clip').checked        = s.clipToMargins;

    $('img-custom-size-row').hidden = (s.pageSize !== 'custom');
    $('img-orient').disabled = (s.pageSize === 'fit-image' || s.pageSize === 'custom');

    var btns = $('img-align-grid').querySelectorAll('button');
    btns.forEach(function (b) {
      b.classList.toggle('active', b.dataset.ax === s.alignX && b.dataset.ay === s.alignY);
    });
  }

  function syncSelectedFromControls(changedId) {
    var item = App.State.getSelectedImage();
    if (!item) return;
    var s = item.settings;

    s.pageSize    = $('img-page-size').value;
    s.orientation = $('img-orient').value;
    s.customWmm   = Number($('img-custom-w').value) || 210;
    s.customHmm   = Number($('img-custom-h').value) || 297;
    s.linkMargins = $('img-link-margins').checked;

    var marginIds = ['img-m-top', 'img-m-right', 'img-m-bottom', 'img-m-left'];
    if (s.linkMargins && marginIds.indexOf(changedId) !== -1) {
      var v = $(changedId).value;
      marginIds.forEach(function (id) { $(id).value = v; });
    }
    s.marginTopMm    = Math.max(0, Number($('img-m-top').value) || 0);
    s.marginRightMm  = Math.max(0, Number($('img-m-right').value) || 0);
    s.marginBottomMm = Math.max(0, Number($('img-m-bottom').value) || 0);
    s.marginLeftMm   = Math.max(0, Number($('img-m-left').value) || 0);

    s.fitMode = $('img-fit-mode').value;

    if (changedId === 'img-scale-range') {
      s.scalePct = Number($('img-scale-range').value) || 100;
      $('img-scale-num').value = s.scalePct;
    } else if (changedId === 'img-scale-num') {
      s.scalePct = Math.max(5, Number($('img-scale-num').value) || 100);
      $('img-scale-range').value = App.Units.clamp(s.scalePct, 10, 300);
    }
    $('img-scale-val').textContent = s.scalePct + '%';

    s.offsetXmm    = Number($('img-off-x').value) || 0;
    s.offsetYmm    = Number($('img-off-y').value) || 0;
    s.nudgeStepMm  = Math.max(0.5, Number($('img-nudge-step').value) || 5);
    s.rotation     = parseInt($('img-rotate').value, 10) || 0;
    s.bgColor      = $('img-bg').value || '#ffffff';
    s.clipToMargins= $('img-clip').checked;

    $('img-custom-size-row').hidden = (s.pageSize !== 'custom');
    $('img-orient').disabled = (s.pageSize === 'fit-image' || s.pageSize === 'custom');

    App.Preview.scheduleRender();
  }

  function nudge(dxSign, dySign) {
    var item = App.State.getSelectedImage();
    if (!item) return;
    var step = Math.max(0.5, Number($('img-nudge-step').value) || 5);
    item.settings.offsetXmm = App.Units.round1((Number(item.settings.offsetXmm) || 0) + dxSign * step);
    item.settings.offsetYmm = App.Units.round1((Number(item.settings.offsetYmm) || 0) + dySign * step);
    $('img-off-x').value = item.settings.offsetXmm;
    $('img-off-y').value = item.settings.offsetYmm;
    App.Preview.scheduleRender();
  }

  function init() {
    $('input-image-files').addEventListener('change', function (e) {
      loadImageFiles(e.target.files);
      e.target.value = '';
    });
    App.DOM.bindDropzone($('img-dropzone'), loadImageFiles);

    $('btn-clear-images').addEventListener('click', function () { App.State.clearImages(); });

    var ids = [
      'img-page-size', 'img-orient', 'img-custom-w', 'img-custom-h',
      'img-link-margins', 'img-m-top', 'img-m-right', 'img-m-bottom', 'img-m-left',
      'img-fit-mode', 'img-scale-range', 'img-scale-num',
      'img-off-x', 'img-off-y', 'img-nudge-step', 'img-rotate', 'img-bg', 'img-clip'
    ];
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', function () { syncSelectedFromControls(id); });
      el.addEventListener('change', function () { syncSelectedFromControls(id); });
    });

    // 9-point alignment grid
    $('img-align-grid').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-ax]');
      var item = App.State.getSelectedImage();
      if (!btn || !item) return;
      item.settings.alignX = btn.dataset.ax;
      item.settings.alignY = btn.dataset.ay;
      item.settings.offsetXmm = 0;
      item.settings.offsetYmm = 0;
      syncControlsToSelected();
      App.Preview.scheduleRender();
    });

    $('btn-nudge-up').addEventListener('click', function () { nudge(0, -1); });
    $('btn-nudge-down').addEventListener('click', function () { nudge(0, 1); });
    $('btn-nudge-left').addEventListener('click', function () { nudge(-1, 0); });
    $('btn-nudge-right').addEventListener('click', function () { nudge(1, 0); });
    $('btn-nudge-reset').addEventListener('click', function () {
      var item = App.State.getSelectedImage();
      if (!item) return;
      item.settings.offsetXmm = 0;
      item.settings.offsetYmm = 0;
      $('img-off-x').value = 0;
      $('img-off-y').value = 0;
      App.Preview.scheduleRender();
    });

    $('btn-img-apply-all').addEventListener('click', function () {
      var sel = App.State.getSelectedImage();
      if (!sel) return;
      App.State.data.images.items.forEach(function (it) {
        it.settings = Object.assign({}, sel.settings);
      });
      App.DOM.showToast('Applied layout settings to all ' + App.State.data.images.items.length + ' image(s).', 'ok');
    });

    App.on('images:changed', function () {
      renderImageList();
      syncControlsToSelected();
      if (App.State.data.activeTab === 'image') App.Preview.scheduleRender();
    });
  }

  App.UiImage = { init: init, syncControlsToSelected: syncControlsToSelected };
})(window.SheetForge);
