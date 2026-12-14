OFFLINE LIBRARY FOLDER
======================
To make SheetForge PDF 100% offline (both for GitHub Pages and when downloaded as a ZIP):

Run one of the helper scripts in /scripts/:
  - macOS / Linux:  bash scripts/get-libs.sh
  - Windows:        scripts\get-libs.bat

Or manually download:
  https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js
and save it right here as:
  libs/pdf-lib.min.js

Once placed here, commit libs/pdf-lib.min.js to your GitHub repo.
Anyone who downloads the repo or visits your GitHub Pages link can use the entire app with zero internet connection.
