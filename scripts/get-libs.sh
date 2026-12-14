#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
OUT_FILE="$SCRIPT_DIR/../libs/pdf-lib.min.js"

echo "Downloading pdf-lib v1.17.1 for 100% offline use..."
curl -L --fail "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js" -o "$OUT_FILE"
echo "Done! Saved to $OUT_FILE"
