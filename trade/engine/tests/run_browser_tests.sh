#!/bin/sh
# Runs every browser test against one index.html with local data and no network.  sh run_browser_tests.sh ../../index.html [out.txt]
cd "$(dirname "$0")"; IDX="$1"; OUT="${2:-/dev/stdout}"; : > "$OUT"
for t in *_test.js; do [ "$t" = trust_unit_test.js ] && continue
  r=$(timeout 240 node -r ./_offline.js "$t" "$IDX" 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$t | $r" >> "$OUT"; done
