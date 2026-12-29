#!/bin/sh
# tested_before.sh <repo> <tree> <this run>: prints green=yes when the newest finished wolf-tests run of exactly these files passed. No answer from GitHub, or anything else: green=no, so the tests run.
R="$1"; T="$2"; ME="$3"; for p in 1 2 3 4 5; do
  L="$(gh api "repos/$R/actions/workflows/test.yml/runs?status=completed&per_page=100&page=$p" -q '.workflow_runs[]|select(.event!="pull_request" and .head_repository.full_name=="'"$R"'")|[.id,.conclusion,.head_commit.tree_id]|@tsv')" || break
  [ -n "$L" ] || break
  H="$(printf '%s\n' "$L" | awk -F'\t' -v t="$T" -v me="$ME" '$3==t && $1!=me && $2!="cancelled" {print $2; exit}')"
  [ -z "$H" ] && continue; [ "$H" = success ] && { echo green=yes; exit 0; }; break
done; echo green=no
