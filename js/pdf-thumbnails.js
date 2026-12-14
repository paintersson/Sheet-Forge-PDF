/* On-demand, low-RAM LRU PDF page thumbnail renderer (renders only visible pages, max 24 bitmaps cached) */
(function (App) {
  'use strict';

  var MAX_CACHE_ITEMS = 24; // Keeps total thumbnail canvas RAM under ~15–25 MB even on 200-page PDFs
  var docPromises = {};     // fileId -> Promise<PDFDocumentProxy>
  var cache = new Map();    // "fileId:pageIndex:bucket" -> HTMLCanvasElement
  var inflight = {};        // key -> true
  var renderQueue = [];
  var isProcessing = false;
  var enabled = true;

  function isEnabled() {
    return enabled && App.LibLoader.isPreviewReady();
  }

  function setEnabled(flag) {
    enabled = !!flag;
    if (!enabled) {
      clearCache();
    }
    App.emit('thumbnails:updated');
  }

  function sizeBucket(maxDimPx) {
    // Snap requested pixel dimension into 2 clean buckets so resizing/zooming reuses bitmaps
    return maxDimPx > 320 ? 640 : 260;
  }

  function makeKey(fileId, pageIndex, bucket) {
    return fileId + ':' + pageIndex + ':' + bucket;
  }

  function getDocProxy(fileId) {
    if (docPromises[fileId]) return docPromises[fileId];
    var fileRec = App.State.data.pdfFiles[fileId];
    if (!fileRec || !window.pdfjsLib) return Promise.resolve(null);

    // IMPORTANT: slice(0) copies bytes so PDF.js worker transfer never detaches pdf-lib's Uint8Array
    var task = window.pdfjsLib.getDocument({
      data: fileRec.bytes.slice(0),
      disableAutoFetch: true,
      disableStream: true
    });
    docPromises[fileId] = task.promise.catch(function (err) {
      console.warn('PDF.js preview load failed:', err);
      delete docPromises[fileId];
      return null;
    });
    return docPromises[fileId];
  }

  function touchCache(key, canvas) {
    if (cache.has(key)) cache.delete(key);
    cache.set(key, canvas);
    while (cache.size > MAX_CACHE_ITEMS) {
      var oldestKey = cache.keys().next().value;
      var oldCanvas = cache.get(oldestKey);
      if (oldCanvas) { oldCanvas.width = 0; oldCanvas.height = 0; }
      cache.delete(oldestKey);
    }
  }

  /**
   * Synchronously returns a cached page canvas if ready.
   * Otherwise queues an asynchronous on-demand render and returns null (caller shows subtle placeholder).
   */
  function getPageCanvas(pageRef, desiredMaxPx) {
    if (!isEnabled() || !pageRef || pageRef.isBlank || !pageRef.fileId) return null;
    var bucket = sizeBucket(desiredMaxPx || 640);
    var key = makeKey(pageRef.fileId, pageRef.pageIndex, bucket);

    if (cache.has(key)) {
      var hit = cache.get(key);
      // Refresh LRU recency
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }

    // Fallback: if the other bucket is already cached, return it immediately while upgrading if needed
    var altBucket = bucket === 640 ? 260 : 640;
    var altKey = makeKey(pageRef.fileId, pageRef.pageIndex, altBucket);
    var altHit = cache.get(altKey) || null;

    if (!inflight[key]) {
      inflight[key] = true;
      renderQueue.push({
        key: key,
        fileId: pageRef.fileId,
        pageIndex: pageRef.pageIndex,
        bucket: bucket
      });
      // Keep queue bounded so rapid page-flipping skips stale off-screen sheets
      if (renderQueue.length > 16) {
        var dropped = renderQueue.shift();
        delete inflight[dropped.key];
      }
      processQueue();
    }

    return altHit;
  }

  async function processQueue() {
    if (isProcessing) return;
    isProcessing = true;

    while (renderQueue.length > 0) {
      var job = renderQueue.shift();
      if (!enabled || !App.State.data.pdfFiles[job.fileId]) {
        delete inflight[job.key];
        continue;
      }

      try {
        var doc = await getDocProxy(job.fileId);
        if (!doc) {
          delete inflight[job.key];
          continue;
        }
        var page = await doc.getPage(job.pageIndex + 1);
        // Render at rotation 0 (unrotated native page) so preview-renderer applies exact user rotation cleanly
        var baseVp = page.getViewport({ scale: 1, rotation: 0 });
        var scale = Math.min(2.0, job.bucket / Math.max(baseVp.width, baseVp.height, 1));
        var vp = page.getViewport({ scale: scale, rotation: 0 });

        var off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(vp.width));
        off.height = Math.max(1, Math.round(vp.height));
        var ctx = off.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, off.width, off.height);

        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        page.cleanup();

        touchCache(job.key, off);
        delete inflight[job.key];
        App.emit('thumbnails:updated', { fileId: job.fileId, pageIndex: job.pageIndex });
      } catch (err) {
        console.warn('Thumbnail render error:', err);
        delete inflight[job.key];
      }
    }

    isProcessing = false;
  }

  function clearFile(fileId) {
    if (docPromises[fileId]) {
      docPromises[fileId].then(function (doc) {
        if (doc && doc.destroy) doc.destroy();
      });
      delete docPromises[fileId];
    }
    cache.forEach(function (canvas, key) {
      if (key.indexOf(fileId + ':') === 0) {
        canvas.width = 0;
        canvas.height = 0;
        cache.delete(key);
      }
    });
  }

  function clearCache() {
    renderQueue = [];
    inflight = {};
    cache.forEach(function (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    });
    cache.clear();
  }

  function clearAll() {
    clearCache();
    Object.keys(docPromises).forEach(function (fid) {
      docPromises[fid].then(function (doc) {
        if (doc && doc.destroy) doc.destroy();
      });
    });
    docPromises = {};
  }

  App.PdfThumbs = {
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    getPageCanvas: getPageCanvas,
    clearFile: clearFile,
    clearAll: clearAll
  };
})(window.SheetForge);
