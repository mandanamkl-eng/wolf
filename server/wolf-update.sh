#!/usr/bin/env bash
# WOLF server self-update (owner request 21 Dec 2026: "I should never have to run a command after a change").
# Every few minutes: download the chosen branch, and if the SERVER FILES changed, install them, restart the relay, check /health
# and roll back automatically if the server does not come up healthy. Never touches keys (/etc/wolf), data, Caddy or package.json.
# Settings (optional file /etc/wolf/update.conf):  REF=<branch or commit>   (default: claude/project-thread-x8vupq; later: main)
#                                                  AUTOUPDATE=off          (stops it without removing anything)
set -uo pipefail
APP="${APP:-/opt/wolf-server}"; STATE="${STATE:-/var/lib/wolf/update}"; CONF="${CONF:-/etc/wolf/update.conf}"
[ -f "$CONF" ] && . "$CONF"
REF="${REF:-claude/project-thread-x8vupq}"
SRC="${SRC:-https://codeload.github.com/mandanamkl-eng/wolf/tar.gz/$REF}"
FILES="relay.js gate.js accounts.js mailer.js rooms.js vault.js tvhook.js sched.js newsalert.js"   # nothing else is ever replaced
RESTART="${RESTART:-systemctl restart wolf-relay}"
HEALTH="${HEALTH:-curl -fsS -m 5 http://127.0.0.1:8080/health}"
log(){ mkdir -p "$STATE"; echo "$(date -u +%FT%TZ) $*" | tee -a "$STATE/update.log" >&2; }
[ "${AUTOUPDATE:-on}" = off ] && exit 0
mkdir -p "$STATE"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
curl -fsSL -m 60 "$SRC" -o "$T/s.tgz" || { log "download failed"; exit 0; }
mkdir "$T/x"; tar -xzf "$T/s.tgz" -C "$T/x" --wildcards '*/server/*' 2>/dev/null || { log "unpack failed"; exit 0; }
D="$(ls -d "$T"/x/*/server 2>/dev/null | head -1)"; [ -n "$D" ] || { log "no server folder"; exit 0; }
CH=""; for f in $FILES; do [ -f "$D/$f" ] || continue; if ! cmp -s "$D/$f" "$APP/$f"; then CH="$CH $f"; fi; done
[ -z "$CH" ] && exit 0
H="$(cat $(for f in $CH; do echo "$D/$f"; done) | sha256sum | cut -c1-16)"
if [ -f "$STATE/bad" ] && grep -qx "$H" "$STATE/bad"; then exit 0; fi          # this exact change already failed once: do not retry it
for f in $CH; do node --check "$D/$f" 2>/dev/null || { log "syntax error in $f ($H): not installed"; echo "$H" >> "$STATE/bad"; exit 0; }; done
B="$STATE/backup-$(date -u +%Y%m%dT%H%M%S)"; mkdir -p "$B"; for f in $CH; do [ -f "$APP/$f" ] && cp -p "$APP/$f" "$B/$f"; done
for f in $CH; do install -m 644 "$D/$f" "$APP/$f"; done
$RESTART >/dev/null 2>&1; OKH=0
for i in 1 2 3 4 5 6 7 8; do sleep 3; if $HEALTH >/dev/null 2>&1; then OKH=1; break; fi; done
if [ "$OKH" = 1 ]; then log "updated:$CH ($H) from $REF"; ls -dt "$STATE"/backup-* 2>/dev/null | tail -n +6 | xargs -r rm -rf
else for f in $CH; do [ -f "$B/$f" ] && install -m 644 "$B/$f" "$APP/$f"; done; $RESTART >/dev/null 2>&1; echo "$H" >> "$STATE/bad"; log "ROLLED BACK:$CH ($H): server was not healthy after the update"; fi
exit 0
