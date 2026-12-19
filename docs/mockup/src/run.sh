#!/usr/bin/env bash
# Bangun ulang mockup + PNG + HTML tinjauan. Butuh figcraft-cli, font PJS-*.ttf, dan ikon lucide-static.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="${OUT_DIR:-$(mktemp -d)}"
cd "$here"
python3 main.py "$out"
figcraft-cli run build.json --out ../mutabaah-tahfidz.figcraft \
  --automation-read-root "$FONT_DIR" --automation-read-root "$here" \
  --automation-write-root "$out" --automation-write-root "$here/.." | grep -v '"ok":true' || true
python3 review.py "$out" ../mutabaah-tahfidz.html
rm -f build.json
echo "PNG: $out"
