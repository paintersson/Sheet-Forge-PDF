/* Page Manager tab UI bindings & virtual page card rendering */
(function (App) {
  'use strict';

  var $ = App.DOM.$;

  function renderPagesGrid() {
    var state = App.State.data;
    var grid = $('pages-grid');
    if (!grid) return;

    $('btn-pages-undo').disabled = state.undoStack.length === 0;
    var selectedCount = state.pages.filter(function (p) { return p.selected; }).length;
    $('btn-remove-selected').disabled = selectedCount === 0;
    $('btn-keep-selected').disabled = selectedCount === 0;
    $('pages-stage-title').textContent = 'Document Pages (' + state.pages.length + ')';

    if (!state.pages.length) {
      grid.innerHTML =
        '<div class="empty-state">' +
        '<h3>No PDFs loaded yet</h3>' +
        '<p>Drop one or more PDF files in the sidebar to manage pages, build a booklet, or arrange an ID-card / notice grid.</p>' +
        '</div>';
      return;
    }

    var frag = document.createDocumentFragment();

    state.pages.forEach(function (page, idx) {
      var card = document.createElement('div');
      card.className = 'page-card' + (page.selected ? ' selected' : '') + (page.isBlank ? ' is-blank' : '');

      var eff = App.Units.effectivePageSize(page);
      var wMm = App.Units.round1(App.Units.ptToMm(eff.w));
      var hMm = App.Units.round1(App.Units.ptToMm(eff.h));

      // Proportional tiny schematic sheet mock inside 96x96 box
      var mockScale = Math.min(88 / eff.w, 92 / eff.h);
      var mw = Math.max(26, Math.round(eff.w * mockScale));
      var mh = Math.max(26, Math.round(eff.h * mockScale));

      card.innerHTML =
        '<div class="page-card-top">' +
          '<label class="checkbox-inline">' +
            '<input type="checkbox" data-act="select" data-idx="' + idx + '"' + (page.selected ? ' checked' : '') + ' />' +
            '<span class="page-badge">P' + (idx + 1) + '</span>' +
          '</label>' +
          '<button class="btn btn-xs btn-danger-ghost" data-act="delete" data-idx="' + idx + '" title="Remove Page">✕</button>' +
        '</div>' +
        '<div class="page-thumb">' +
          '<div class="page-sheet-mock' + (page.isBlank ? ' blank-mock' : '') + '" style="width:' + mw + 'px;height:' + mh + 'px" data-thumb-idx="' + idx + '">' +
            '<span>' + (page.isBlank ? 'BLANK' : ('#' + (page.pageIndex + 1))) + '</span>' +
            (page.rotation ? '<small style="font-size:9px;opacity:.7">' + page.rotation + '°</small>' : '') +
          '</div>' +
        '</div>' +
        '<div class="page-meta">' +
          '<span class="page-source-name" title="' + escapeHtml(page.fileName) + '">' + escapeHtml(page.fileName) + '</span>' +
          '<span class="mono">' + wMm + ' × ' + hMm + ' mm</span>' +
        '</div>' +
        '<div class="page-card-actions">' +
          '<button class="btn btn-secondary" data-act="move-left" data-idx="' + idx + '" title="Move Back"' + (idx === 0 ? ' disabled' : '') + '>◀</button>' +
          '<button class="btn btn-secondary" data-act="blank-after" data-idx="' + idx + '" title="Insert Blank Page After">+B</button>' +
          '<button class="btn btn-secondary" data-act="rotate" data-idx="' + idx + '" title="Rotate 90° CW">↻</button>' +
          '<button class="btn btn-secondary" data-act="duplicate" data-idx="' + idx + '" title="Duplicate Page">⧉</button>' +
        '</div>';

      frag.appendChild(card);
    });

    grid.innerHTML = '';
    grid.appendChild(frag);
    hydrateVisiblePageThumbs();
  }

  var thumbObserver = null;

  function drawThumbIntoCard(box, page) {
    if (!box || !page || page.isBlank || !App.PdfThumbs || !App.PdfThumbs.isEnabled()) return;
    var thumb = App.PdfThumbs.getPageCanvas(page, 240);
    if (!thumb) return;

    var w = box.clientWidth || parseInt(box.style.width, 10) || 64;
    var h = box.clientHeight || parseInt(box.style.height, 10) || 88;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var c = box.querySelector('canvas.mini-thumb');
    if (!c) {
      box.innerHTML = '';
      c = document.createElement('canvas');
      c.className = 'mini-thumb';
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      c.style.display = 'block';
      box.appendChild(c);
    }
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var rot = App.Units.normalizeRot(page.rotation || 0);
    var swapped = (rot === 90 || rot === 270);
    var dw = swapped ? h : w;
    var dh = swapped ? w : h;
    ctx.translate(w / 2, h / 2);
    if (rot !== 0) ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(thumb, -dw / 2, -dh / 2, dw, dh);
  }

  function hydrateVisiblePageThumbs() {
    if (!App.PdfThumbs || !App.PdfThumbs.isEnabled()) return;
    var grid = $('pages-grid');
    if (!grid) return;

    if (thumbObserver) thumbObserver.disconnect();
    var boxes = grid.querySelectorAll('[data-thumb-idx]');
    if (!boxes.length) return;

    if ('IntersectionObserver' in window) {
      thumbObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var idx = Number(en.target.dataset.thumbIdx);
          var page = App.State.data.pages[idx];
          if (page) drawThumbIntoCard(en.target, page);
        });
      }, { root: grid, rootMargin: '120px' });

      boxes.forEach(function (b) { thumbObserver.observe(b); });
    } else {
      // Fallback: hydrate first 12 cards
      for (var i = 0; i < Math.min(12, boxes.length); i++) {
        var idx = Number(boxes[i].dataset.thumbIdx);
        drawThumbIntoCard(boxes[i], App.State.data.pages[idx]);
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function insertBlank(pos) {
    var state = App.State.data;
    var refMode = $('select-blank-ref').value;
    App.State.pushUndo();
    var idx = App.Units.clamp(pos, 0, state.pages.length);
    var blank = App.EnginePages.createBlankDescriptor(refMode, idx);
    state.pages.splice(idx, 0, blank);
    App.emit('pages:changed');
  }

  function init() {
    var grid = $('pages-grid');
    grid.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var act = btn.dataset.act;
      var idx = Number(btn.dataset.idx);
      var pages = App.State.data.pages;
      if (isNaN(idx) || !pages[idx]) return;

      if (act === 'delete') {
        App.State.pushUndo();
        pages.splice(idx, 1);
        App.emit('pages:changed');
      } else if (act === 'blank-after') {
        insertBlank(idx + 1);
      } else if (act === 'rotate') {
        App.State.pushUndo();
        pages[idx].rotation = App.Units.normalizeRot((pages[idx].rotation || 0) + 90);
        App.emit('pages:changed');
      } else if (act === 'duplicate') {
        App.State.pushUndo();
        var copy = Object.assign({}, pages[idx], { id: App.State.nextId('pg'), selected: false });
        pages.splice(idx + 1, 0, copy);
        App.emit('pages:changed');
      } else if (act === 'move-left' && idx > 0) {
        App.State.pushUndo();
        var item = pages.splice(idx, 1)[0];
        pages.splice(idx - 1, 0, item);
        App.emit('pages:changed');
      }
    });

    grid.addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-act="select"]');
      if (!cb) return;
      var idx = Number(cb.dataset.idx);
      if (App.State.data.pages[idx]) {
        App.State.data.pages[idx].selected = cb.checked;
        renderPagesGrid();
      }
    });

    $('btn-add-blank-start').addEventListener('click', function () { insertBlank(0); });
    $('btn-add-blank-end').addEventListener('click', function () { insertBlank(App.State.data.pages.length); });

    $('btn-insert-blank-at').addEventListener('click', function () {
      var pos = Math.max(1, parseInt($('input-blank-pos').value, 10) || 1) - 1;
      insertBlank(pos);
    });

    $('btn-pad-booklet').addEventListener('click', function () {
      var pages = App.State.data.pages;
      if (!pages.length) return;
      var rem = pages.length % 4;
      if (rem === 0) {
        App.DOM.showToast('Already a multiple of 4 pages.', 'ok');
        return;
      }
      var add = 4 - rem;
      var refMode = $('select-blank-ref').value;
      App.State.pushUndo();
      for (var i = 0; i < add; i++) {
        pages.push(App.EnginePages.createBlankDescriptor(refMode, pages.length));
      }
      App.DOM.showToast('Added ' + add + ' blank page(s) to reach ' + pages.length + '.', 'ok');
      App.emit('pages:changed');
    });

    $('btn-remove-blanks').addEventListener('click', function () {
      var pages = App.State.data.pages;
      var kept = pages.filter(function (p) { return !p.isBlank; });
      if (kept.length === pages.length) return;
      App.State.pushUndo();
      App.State.data.pages = kept;
      App.emit('pages:changed');
    });

    $('btn-select-all').addEventListener('click', function () {
      App.State.data.pages.forEach(function (p) { p.selected = true; });
      renderPagesGrid();
    });

    $('btn-select-none').addEventListener('click', function () {
      App.State.data.pages.forEach(function (p) { p.selected = false; });
      renderPagesGrid();
    });

    $('btn-remove-selected').addEventListener('click', function () {
      App.State.pushUndo();
      App.State.data.pages = App.State.data.pages.filter(function (p) { return !p.selected; });
      App.emit('pages:changed');
    });

    $('btn-keep-selected').addEventListener('click', function () {
      App.State.pushUndo();
      App.State.data.pages = App.State.data.pages.filter(function (p) { return p.selected; });
      App.State.data.pages.forEach(function (p) { p.selected = false; });
      App.emit('pages:changed');
    });

    $('btn-pages-undo').addEventListener('click', function () { App.State.undoPages(); });

    App.on('pages:changed', renderPagesGrid);
    App.on('thumbnails:updated', function () {
      if (App.State.data.activeTab === 'pages') hydrateVisiblePageThumbs();
    });
    App.on('preview-lib:ready', function () {
      if (App.State.data.activeTab === 'pages') hydrateVisiblePageThumbs();
    });
  }

  App.UiPages = { init: init, render: renderPagesGrid };
})(window.SheetForge);
