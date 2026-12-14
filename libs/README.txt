OFFLINE LIBRARY FOLDER
======================
For 100% offline use (both GitHub Pages and local ZIP downloads), place these 3 files in libs/:

1. pdf-lib.min.js (Required — PDF generation & imposition)
   https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js

2. pdf.min.js (Optional — real PDF page previews in Booklet, Grid & Pages tabs)
   https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js

3. pdf.worker.min.js (Companion worker for pdf.min.js)
   https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js

Or run the automatic download script:
  - macOS / Linux:  bash scripts/get-libs.sh
  - Windows:        scripts\get-libs.bat

Note: If pdf.min.js is not present offline, the app falls back seamlessly to blueprint boxes while keeping full PDF export working.
