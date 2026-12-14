#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIBS_DIR="$SCRIPT_DIR/../libs"

echo "1/3 Downloading pdf-lib v1.17.1 (PDF editing & export)..."
curl -L --fail "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js" -o "$LIBS_DIR/pdf-lib.min.js"

echo "2/3 Downloading PDF.js v3.11.174 core (live page previews)..."
curl -L --fail "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js" -o "$LIBS_DIR/pdf.min.js"

echo "3/3 Downloading PDF.js v3.11.174 worker..."
curl -L --fail "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js" -o "$LIBS_DIR/pdf.worker.min.js"

echo "Done! All 3 offline libraries saved to $LIBS_DIR"
