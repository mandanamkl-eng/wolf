#!/usr/bin/env bash
# WOLF permanent phone codes (owner, 21 Dec 2026). Run on the server:
#   curl -fsSL https://raw.githubusercontent.com/mandanamkl-eng/wolf/claude/project-thread-x8vupq/server/install-gate.sh | sudo bash
# What it changes (nothing else; keys, data, Caddy and the other services are not touched):
#   1. replaces /opt/wolf-server/gate.js with the version that supports permanent codes (old file saved as gate.js.bak)
#   2. restarts ONLY wolf-relay (about 2 seconds; phones that are already approved stay approved)
#   3. adds the command `wolf-code`:  sudo wolf-code "Name"          -> permanent code for a person (e.g. your husband)
#                                      sudo wolf-code "Mandana" owner -> permanent code for you (owner)
# A permanent code never expires, works on up to 5 phones/browsers of that person, is stored only as a hash, and can be taken back
# in the app (Settings > Phones & access), which also locks every phone that used it.
set -euo pipefail
BRANCH="${WOLF_BRANCH:-claude/project-thread-x8vupq}"; APP=/opt/wolf-server
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
[ -f "$APP/gate.js" ] || { echo "WOLF server is not installed here"; exit 1; }
T="$(mktemp --suffix=.js)"; trap 'rm -f "$T"' EXIT
curl -fsSL "https://raw.githubusercontent.com/mandanamkl-eng/wolf/$BRANCH/server/gate.js" -o "$T"
node --check "$T"
cp "$APP/gate.js" "$APP/gate.js.bak"; install -m 644 "$T" "$APP/gate.js"
printf '#!/bin/sh\n# permanent WOLF code:  wolf-code "Name" [owner]\nexec runuser -u wolf -- /usr/local/bin/node %s/gate.js perm-code "$@"\n' "$APP" > /usr/local/bin/wolf-code
chmod 755 /usr/local/bin/wolf-code
systemctl restart wolf-relay; sleep 2
systemctl is-active wolf-relay >/dev/null && echo "wolf-relay is running."
echo
echo "Now make the codes (each command prints one code):"
echo "  sudo wolf-code \"Husband\""
echo "  sudo wolf-code \"Mandana\" owner"
