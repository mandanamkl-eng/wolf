#!/usr/bin/env bash
# WOLF private preview (owner, 21 Dec 2026). Run on the server:
#   curl -fsSL https://raw.githubusercontent.com/mandanamkl-eng/wolf/claude/project-thread-x8vupq/server/install-preview.sh | sudo bash
# What it changes (nothing else):
#   1. downloads the preview branch's trade/ folder (NO data, NO keys) into /var/www/wolf-preview
#   2. adds a /preview/ block to /etc/caddy/Caddyfile (the old file is saved as Caddyfile.bak) and reloads Caddy
#   3. adds this server's own address to ALLOW_ORIGINS in /etc/wolf/wolf.env and restarts ONLY wolf-relay
# The live app (GitHub Pages) and the relay code are not touched. Data still comes only through the phone lock (/data/), so the
# preview opens only for a phone that has an access code. Safe to run again (it refreshes the preview).
set -euo pipefail
BRANCH="${WOLF_BRANCH:-claude/project-thread-x8vupq}"
ENVF=/etc/wolf/wolf.env CF=/etc/caddy/Caddyfile DIR=/var/www/wolf-preview
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
[ -f "$ENVF" ] && [ -f "$CF" ] || { echo "WOLF server is not installed here (no $ENVF)"; exit 1; }
HOST="$(grep -E '^WOLF_HOST=' "$ENVF" | head -1 | cut -d= -f2-)"; [ -n "$HOST" ] || { echo "WOLF_HOST missing in $ENVF"; exit 1; }
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
curl -fsSL "https://codeload.github.com/mandanamkl-eng/wolf/tar.gz/refs/heads/$BRANCH" -o "$T/w.tgz"
tar -xzf "$T/w.tgz" -C "$T" --wildcards '*/trade/*' --exclude='*/trade/data' --exclude='*/trade/engine'
S="$(ls -d "$T"/wolf-*/trade | head -1)"
rm -rf "$DIR.new" && mkdir -p "$DIR.new" && cp -r "$S"/. "$DIR.new"/ && rm -rf "$DIR.new/data" "$DIR.new/engine"
rm -rf "$DIR" && mv "$DIR.new" "$DIR" && chmod -R a+rX "$DIR"
if ! grep -q 'wolf-preview' "$CF"; then
  cp "$CF" "$CF.bak"
  cat > "$CF" <<EOF
$HOST {
  encode gzip
  redir /preview /preview/
  handle_path /preview/* {
    root * $DIR
    file_server
  }
  handle {
    reverse_proxy 127.0.0.1:8080
  }
}
EOF
fi
O="https://$HOST"
if ! grep -E '^ALLOW_ORIGINS=' "$ENVF" | grep -q "$O"; then
  CUR="$(grep -E '^ALLOW_ORIGINS=' "$ENVF" | head -1 | cut -d= -f2-)"
  sed -i '/^ALLOW_ORIGINS=/d' "$ENVF"; echo "ALLOW_ORIGINS=${CUR:+$CUR,}$O" >> "$ENVF"
  systemctl restart wolf-relay
fi
caddy validate --config "$CF" --adapter caddyfile >/dev/null && systemctl reload caddy
echo "Preview ready: https://$HOST/preview/   (open it on your phone and type your access code)"
