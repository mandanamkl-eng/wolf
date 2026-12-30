#!/bin/sh
# The only way a change goes to main (= the live app): a red or missing test run stops it (judge, 29 Dec 2026).
#   sh trade/tools/move_to_main.sh <commit>          checks only, pushes nothing
#   GO=1 sh trade/tools/move_to_main.sh <commit>     checks, then moves main to <commit>
# It asks GitHub for the finished "wolf-tests" runs and accepts only a green one of exactly these files (same tree). No force, no merge: main must be an ancestor.
set -e; R="${REPO:-mandanamkl-eng/wolf}"; C="$(git rev-parse --verify "$1^{commit}")"; T="$(git rev-parse "$C^{tree}")"; stop(){ echo "STOPPED: $1"; exit 1; }
git fetch -q origin main; M="$(git rev-parse FETCH_HEAD)"; git merge-base --is-ancestor "$M" "$C" || stop "main has moved ($M): build the change on it and test again"
[ "$M" != "$C" ] || stop "main is this commit already"
# 30 Dec 2026: a merge had dropped PUSH_ALLOW_LEGACY from five alert jobs while every test was green; phones registered without an id (4 of 7) would have gone silent. Switching it off is a step of its own: LEGACY_OFF=1
leg(){ git grep -h -E '^ *PUSH_ALLOW_LEGACY:' "$1" -- .github/workflows | sed 's/ *#.*//;s/^ *//' | sort; }
L0="$(leg "$M")"; L1="$(leg "$C")"; [ "$L0" = "$L1" ] || [ "${LEGACY_OFF:-}" = 1 ] || stop "PUSH_ALLOW_LEGACY differs from main ($(printf '%s' "$L0" | grep -c .) lines there, $(printf '%s' "$L1" | grep -c .) here): phones without an id could lose their alerts"
# 30 Dec 2026: the live server installs server/ from its own branch, later from main. A line whose server/ is older than what the server runs (a join had lost the fault reports and the sealed backup) would put the old files back without any alarm. A move that leaves main's server/ as it is may pass; one that changes it must bring exactly the live files. New server code goes to the live branch first
V="${LIVE_SERVER:-claude/project-thread-x8vupq}"; if ! git diff --quiet "$M" "$C" -- server; then git fetch -q origin "$V" || stop "the branch of the live server ($V) could not be read"; W="$(git rev-parse FETCH_HEAD)"; D="$(git diff --name-only "$W" "$C" -- server)"; [ -z "$D" ] || stop "server/ differs from the files the live server runs ($V): $(echo $D)"; echo "server/ is the same as on the live server"; fi
S="$(git diff --name-status "$M" "$C" -- .github server trade/engine/push 'trade/engine/*.py' ':!trade/engine/tests')"; echo "jobs, server and engine files that this move changes:"; echo "${S:-none}"
runs="$(gh api "repos/$R/actions/workflows/test.yml/runs?per_page=100" -q '.workflow_runs[]|[.id,.status,(.conclusion//"-"),.head_sha,.head_commit.tree_id]|@tsv')" || stop "GitHub did not answer, so nothing is known about the tests"
same="$(printf '%s\n' "$runs" | awk -F'\t' -v t="$T" '$5==t')"; [ -n "$same" ] || stop "no test run of exactly these files (tree $T)"
last="$(printf '%s\n' "$same" | head -1)"; echo "newest test run of these files: $last"   # the newest run counts: an older green one does not cover a later red one
[ "$(printf '%s' "$last" | cut -f2)" = completed ] || stop "the test run is not finished"
[ "$(printf '%s' "$last" | cut -f3)" = success ] || stop "the test run is not green: $(printf '%s' "$last" | cut -f3)"
bad="$(gh api "repos/$R/actions/runs/$(printf '%s' "$last" | cut -f1)/jobs?per_page=100" -q '[.jobs[].steps[]|select(.conclusion!="success")|.name]|join(", ")')" || stop "GitHub did not list the test steps"; [ -z "$bad" ] || stop "a step did not pass: $bad"
echo "green: all test steps passed for $C"; [ "${GO:-}" = 1 ] || { echo "check only, nothing pushed"; exit 0; }
git push origin "$C:refs/heads/main"
