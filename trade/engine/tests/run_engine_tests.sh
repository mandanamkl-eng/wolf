#!/bin/sh
# Engine, alert, server and lens tests (no browser, no network). Needs WOLF_TEST_DATA (invented data from fixture/build.py is enough) and `npm ci` in server/.
cd "$(dirname "$0")" || exit 2; R="$(cd ../../.. && pwd)"; export PYTHONPATH="$R/trade/engine" NODE_PATH="$R/server/node_modules:$NODE_PATH" WOLF_ACCESS_FILE="$(mktemp -d)/access.json"; bad=0
t(){ n="$1"; shift; o="$(timeout 200 "$@" 2>&1)"; r=$?; echo "$r $n | $(echo "$o" | grep -Ei "passed|pass|ok|failed|Error" | tail -1 | cut -c1-120)"; [ $r = 0 ] || { bad=1; echo "$o" | grep -E "FAIL|Error" | head -8 | sed 's/^/   /'; }; }
for f in *_test.py test_data_*.py; do grep -q "^$f " not_on_main.txt && continue; case $f in fm_momentum_test.py) continue;; own_test.py|own_line_test.py) t $f python3 $f "$WOLF_TEST_DATA/trade/data";; *) t $f python3 $f;; esac; done   # fm_momentum_test.py is a study on years of market data, not a check
t phone_line_test.js node phone_line_test.js
for f in *_test.mjs; do grep -q "^$f " not_on_main.txt || t $f node $f; done   # the push worker (phone lock, eToro bridge)
cd "$R" || exit 2; 
t tests/lens_offline_test.cjs node tests/lens_offline_test.cjs trade/lens.js
t tests/test_invest_checks.py python3 tests/test_invest_checks.py   # Invest page: missing data is never low risk, next-open entry, old price
t tests/security_release.test.mjs node --test --test-name-pattern='device export|secure-store|broker worker|service worker never' tests/security_release.test.mjs
ROOMS_FILE="$(mktemp -d)/rooms.json"; export ROOMS_FILE   # never the server path
for f in server/*.test.js; do t $f node $f; done
grep -v '^#' trade/engine/tests/not_on_main.txt | sed 's/^/NOT RUN: /'
exit $bad
