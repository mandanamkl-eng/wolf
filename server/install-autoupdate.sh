#!/usr/bin/env bash
# WOLF server self-update installer (owner, 21 Dec 2026). Run ONCE on the server:
#   curl -fsSL https://raw.githubusercontent.com/mandanamkl-eng/wolf/<commit>/server/install-autoupdate.sh | sudo WOLF_COMMIT=<commit> bash
# What it adds (nothing else changes):
#   - /usr/local/bin/wolf-update : every 5 minutes it checks the chosen branch; if the server files changed it installs them, restarts
#     wolf-relay, checks /health and ROLLS BACK by itself if the server is not healthy. Only these files are ever replaced:
#     relay.js gate.js accounts.js mailer.js rooms.js vault.js tvhook.js sched.js newsalert.js (never keys, data, Caddy or package.json).
#   - a systemd timer (wolf-update.timer) and the log /var/lib/wolf/update/update.log
#   - /etc/wolf/update.conf with REF=<branch> (which branch to follow; after the merge to main change it to REF=main)
# Stop it any time: put AUTOUPDATE=off in /etc/wolf/update.conf.
# Security note: whoever can push to that branch on GitHub can change the code that runs here. Keep GitHub 2FA on and protect main.
set -euo pipefail
C="${WOLF_COMMIT:-claude/project-thread-x8vupq}"
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
[ -d /opt/wolf-server ] || { echo "WOLF server is not installed here"; exit 1; }
T="$(mktemp)"; trap 'rm -f "$T"' EXIT
curl -fsSL "https://raw.githubusercontent.com/mandanamkl-eng/wolf/$C/server/wolf-update.sh" -o "$T"; bash -n "$T"
install -m 755 "$T" /usr/local/bin/wolf-update
[ -f /etc/wolf/update.conf ] || echo "REF=claude/project-thread-x8vupq" > /etc/wolf/update.conf
mkdir -p /var/lib/wolf/update
cat > /etc/systemd/system/wolf-update.service <<EOF
[Unit]
Description=WOLF server self-update
[Service]
Type=oneshot
ExecStart=/usr/local/bin/wolf-update
EOF
cat > /etc/systemd/system/wolf-update.timer <<EOF
[Unit]
Description=WOLF server self-update every 5 minutes
[Timer]
OnBootSec=3min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload; systemctl enable -q --now wolf-update.timer
/usr/local/bin/wolf-update || true
echo "Self-update is on. Log: /var/lib/wolf/update/update.log"; tail -n 3 /var/lib/wolf/update/update.log 2>/dev/null || true
