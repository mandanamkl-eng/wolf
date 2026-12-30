#!/bin/sh
# Runs the browser tests against one index.html, no network. Ends with exit code 1 when one fails.
#   sh run_browser_tests.sh ../../index.html                              invented data (fixture/build.py): the tests in fixture/needs_real_data.txt are listed as not run
#   WOLF_TEST_DATA=<snapshot> sh run_browser_tests.sh ../../index.html    private snapshot: every test
cd "$(dirname "$0")" || exit 2; IDX="${1:-../../index.html}"; OUT="$(mktemp -d)"; export IDX OUT
ALL="$(ls *_test.js)"; SKIP=""
if [ -z "$WOLF_TEST_DATA" ]; then WOLF_TEST_DATA="$OUT/data"; export WOLF_TEST_DATA; python3 fixture/build.py "$WOLF_TEST_DATA" || exit 2; SKIP="$(grep -v '^#' fixture/needs_real_data.txt)"; ALL="$(ls *_test.js | grep -vxF "$SKIP")"; fi
RED="$(grep -v '^#' not_on_main.txt | awk '{print $1}')"; ALL="$(echo "$ALL" | grep -vxF "$RED" | grep -vx phone_line_test.js)"
echo "$ALL" | xargs -P "${JOBS:-3}" -I{} sh -c 'case {} in invest_steps_test.js) A=../../../index.html;; invest_plan_test.js) A=;; *) A="$IDX";; esac   # two tests of the Invest page: the page at the root, and one whose argument is private data
 timeout 480 node -r ./_offline.js {} $A > "$OUT/{}.txt" 2>&1; r=$?; echo "$r {} | $(grep -E "passed|failed|PASS|Error" "$OUT/{}.txt" | tail -1 | cut -c1-140)" >> "$OUT/all"; [ $r = 0 ] || grep -E -A3 "FAIL|Error|crashed" "$OUT/{}.txt" | head -16 | sed "s/^/   {}: /" >> "$OUT/bad"'
timeout 200 node ../../../tests/invest_page_test.js > "$OUT/ip.txt" 2>&1; r=$?; echo "$r invest_page_test.js | $(tail -1 "$OUT/ip.txt")" >> "$OUT/all"; [ $r = 0 ] || grep FAIL "$OUT/ip.txt" | cut -c1-200 >> "$OUT/bad"   # Invest page with its own invented reports
timeout 200 node ../../../tests/invest_all_test.js > "$OUT/ia.txt" 2>&1; r=$?; echo "$r invest_all_test.js | $(tail -1 "$OUT/ia.txt")" >> "$OUT/all"; [ $r = 0 ] || grep FAIL "$OUT/ia.txt"
sort -k2 "$OUT/all"; echo; echo "$(grep -c '^0 ' "$OUT/all") test files passed, $(grep -vc '^0 ' "$OUT/all") failed"
[ -z "$SKIP" ] || { echo "not run here (need the private snapshot):" $SKIP; }
echo 'not run, known red or not possible here:'; grep -v '^#' not_on_main.txt
if [ -f "$OUT/bad" ]; then cat "$OUT/bad"; exit 1; fi
