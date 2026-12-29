#!/bin/sh
# The only way a change goes to main (= the live app): a red or missing test run stops it (judge, 29 Dec 2026).
#   sh trade/tools/move_to_main.sh <commit>          checks only, pushes nothing
#   GO=1 sh trade/tools/move_to_main.sh <commit>     checks, then moves main to <commit>
# It asks GitHub for the finished "wolf-tests" runs and accepts only a green one of exactly these files (same tree). No force, no merge: main must be an ancestor.
set -e; R="${REPO:-mandanamkl-eng/wolf}"; C="$(git rev-parse --verify "$1^{commit}")"; T="$(git rev-parse "$C^{tree}")"; stop(){ echo "STOPPED: $1"; exit 1; }
git fetch -q origin main; M="$(git rev-parse FETCH_HEAD)"; git merge-base --is-ancestor "$M" "$C" || stop "main has moved ($M): build the change on it and test again"
[ "$M" != "$C" ] || stop "main is this commit already"
runs="$(gh api "repos/$R/actions/workflows/test.yml/runs?per_page=100" -q '.workflow_runs[]|[.id,.status,(.conclusion//"-"),.head_sha,.head_commit.tree_id]|@tsv')" || stop "GitHub did not answer, so nothing is known about the tests"
same="$(printf '%s\n' "$runs" | awk -F'\t' -v t="$T" '$5==t')"; [ -n "$same" ] || stop "no test run of exactly these files (tree $T)"
last="$(printf '%s\n' "$same" | head -1)"; echo "newest test run of these files: $last"   # the newest run counts: an older green one does not cover a later red one
[ "$(printf '%s' "$last" | cut -f2)" = completed ] || stop "the test run is not finished"
[ "$(printf '%s' "$last" | cut -f3)" = success ] || stop "the test run is not green: $(printf '%s' "$last" | cut -f3)"
bad="$(gh api "repos/$R/actions/runs/$(printf '%s' "$last" | cut -f1)/jobs?per_page=100" -q '[.jobs[].steps[]|select(.conclusion!="success")|.name]|join(", ")')" || stop "GitHub did not list the test steps"; [ -z "$bad" ] || stop "a step did not pass: $bad"
echo "green: all test steps passed for $C"; [ "${GO:-}" = 1 ] || { echo "check only, nothing pushed"; exit 0; }
git push origin "$C:refs/heads/main"
