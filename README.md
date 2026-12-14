# SheetForge PDF

A lightweight, modular, 100% client-side PDF imposition & layout utility built with zero frameworks and zero build steps. Runs directly from **GitHub Pages** or offline by double-clicking `index.html` (`file://`).

## Features
1. **Pages Manager** — Merge multiple PDFs, insert blank pages matching exact document dimensions (start, end, any position, or auto-pad to multiple of 4), remove pages, duplicate, reorder, and rotate.
2. **Booklet Imposition** — Saddle-stitch fold-in-half imposition with automatic multiple-of-4 padding, LTR/RTL binding, Short-Edge / Long-Edge duplex flip, manual duplex export (Fronts Only / Backs Only / Reversed Backs), signature chunking, center fold line, and trim marks.
3. **Grid / Multi-Up & Repeat** — Arrange multi-page PDFs (e.g., 30–50 student ID cards or notices) into custom grids OR duplicate a single-page PDF *N* times. Lock proportions by setting Width **or** Height, adjust horizontal/vertical gaps, sheet margins, max items per sheet, crop marks, cut borders, and duplex back-sheet column mirroring.
4. **Image to PDF** — Convert PNG, JPG, or WebP images into PDF with custom page sizes, independent or linked margins, fit modes (*Contain, Fit to Height, Fit to Width, Cover/Fill, Stretch*), scale slider, 9-point alignment, directional Up/Down/Left/Right nudges, direct drag-to-reposition on the preview canvas, rotation, background color, and margin clipping.

## Making It 100% Offline (1 Step)
Before publishing to GitHub Pages or sharing offline, download the single dependency (`pdf-lib.min.js`, ~500 KB) into `libs/`:

- **macOS / Linux:** `bash scripts/get-libs.sh`
- **Windows:** `scripts\get-libs.bat`

Commit `libs/pdf-lib.min.js` to your GitHub repository.
- **Offline ZIP download:** Users can unzip and double-click `index.html` — no server, no Node.js, no internet required.
- **GitHub Pages:** Enable Pages on the `main` branch (`/` root). The included `sw.js` Service Worker automatically caches all files for offline use.

## Modular Folder Structure
- `css/tokens.css`, `layout.css`, `components.css`, `preview.css`
- `js/namespace.js` — Shared `window.SheetForge` namespace & event bus
- `js/lib-loader.js` — Local-first `pdf-lib` loader with CDN fallback
- `js/constants.js` — Paper presets & defaults
- `js/units.js` — `mm <-> pt` conversions & exact rotation geometry
- `js/dom-helpers.js` — DOM helpers, toasts, Blob download & preview tab
- `js/state.js` — Minimal reactive metadata store
- `js/pdf-loader.js` — Multi-PDF loader & cached XObject embedding
- `js/engine-pages.js` — Page manager export engine
- `js/engine-booklet.js` — Saddle-stitch imposition math & exporter
- `js/engine-grid.js` — Multi-up grid & repeat layout engine
- `js/engine-image.js` — Image-to-PDF layout & clipping engine
- `js/preview-renderer.js` — Lightweight `requestAnimationFrame` 2D canvas preview
- `js/ui-pages.js`, `ui-booklet.js`, `ui-grid.js`, `ui-image.js` — Per-tab UI handlers
- `js/app.js` — Bootstrap, tab routing, theme toggle & export wiring
