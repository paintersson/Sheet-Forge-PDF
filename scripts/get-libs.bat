@echo off
echo Downloading pdf-lib v1.17.1 for 100%% offline use...
curl -L --fail "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js" -o "%~dp0..\libs\pdf-lib.min.js"
if %errorlevel% neq 0 (
  echo Download failed. Please download pdf-lib.min.js manually into the libs folder.
  exit /b 1
)
echo Done! Saved to libs\pdf-lib.min.js
