#!/bin/sh
# Rebuild trade/index.html from the stage-1 copy fix: stage 2 (trust UI) + stage 3. Run from the repo root.
set -e
cp "${1:-/tmp/index.stage1.html}" trade/index.html
python3 trade/tools/apply_trust_patch2.py trade/index.html trade/tools/trust_ui.js
python3 trade/tools/apply_trust_patch3.py trade/index.html
