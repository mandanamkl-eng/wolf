#!/usr/bin/env bash
# WOLF server installer (Ubuntu 24.04 / 26.04). Run on the new server:
#   curl -fsSL https://raw.githubusercontent.com/mandanamkl-eng/wolf/main/server/install.sh | sudo bash
# It asks for the keys itself (typing is hidden). Keys are stored only on the server in /etc/wolf/wolf.env (root only).
# Safe to run again: it updates the code and keeps the saved keys (press Enter to keep each one).
set -euo pipefail
BRANCH="${WOLF_BRANCH:-main}"
RAW="https://raw.githubusercontent.com/mandanamkl-eng/wolf/${BRANCH}/server"
APP=/opt/wolf-server ENVF=/etc/wolf/wolf.env
say(){ printf '\n\033[1;33m== %s\033[0m\n' "$*"; }
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
export DEBIAN_FRONTEND=noninteractive

say "1/6 system packages"
apt-get update -qq
apt-get install -y -qq curl ca-certificates ufw xz-utils gnupg >/dev/null
if ! apt-get install -y -qq caddy >/dev/null 2>&1; then   # not in this Ubuntu: use Caddy's official repo
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi

say "2/6 Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) echo "unknown CPU $(uname -m)"; exit 1;; esac
  F=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | awk -v a="linux-$A.tar.xz" '$2 ~ a"$" {print $2; exit}')
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$F" -o /tmp/node.tar.xz
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep " $F\$" | sed "s#$F#/tmp/node.tar.xz#" | sha256sum -c -
  rm -rf /opt/node && mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1
  ln -sf /opt/node/bin/node /usr/local/bin/node; ln -sf /opt/node/bin/npm /usr/local/bin/npm
fi
node -v

say "3/6 WOLF server code"
id wolf >/dev/null 2>&1 || useradd --system --home /var/lib/wolf --create-home --shell /usr/sbin/nologin wolf
mkdir -p "$APP" /etc/wolf
for f in relay.js sched.js gate.js accounts.js mailer.js vault.js tvhook.js newsalert.js package.json package-lock.json; do curl -fsSL "$RAW/$f" -o "$APP/$f"; done
(cd "$APP" && npm ci --omit=dev --silent)
chown -R root:root "$APP"

say "4/6 keys (typing is hidden; press Enter to keep a saved one)"
touch "$ENVF"; chmod 600 "$ENVF"
get(){ grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- || true; }
# owner, 18 Dec 2026: a stray character (e.g. "@") once replaced the saved Alpaca key. Typed keys are now checked for shape;
# a key that does not look right is refused and asked again (Enter keeps the saved one). Spaces around a pasted key are removed.
okfmt(){ case "$1" in
  ALPACA_KEY_ID)      [[ "$2" =~ ^[A-Z0-9]{16,40}$ ]] ;;
  ALPACA_SECRET_KEY)  [[ "$2" =~ ^[A-Za-z0-9]{30,80}$ ]] ;;
  GH_DISPATCH_TOKEN)  [[ "$2" =~ ^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$ ]] ;;
  NTFY_TOPIC)         [[ "$2" =~ ^[A-Za-z0-9_-]{22,64}$ ]] ;;   # security review 3: only a long random name (anyone who knows the name reads the alerts)
  MASSIVE_KEY)        [[ "$2" =~ ^[A-Za-z0-9_-]{16,80}$ ]] ;;
  *) true ;; esac; }
ask(){ local k="$1" q="$2" cur v; cur="$(get "$k")"
  if [ -n "$cur" ]; then q="$q [saved, Enter = keep]"; fi
  for try in 1 2 3; do
    read -r -s -p "$q: " v </dev/tty; echo
    v="$(printf '%s' "$v" | tr -d '[:space:]')"
    [ -z "$v" ] && break
    if okfmt "$k" "$v"; then break; fi
    echo "   That does not look like a valid key (wrong length or characters). Try again, or press Enter to keep the saved one."; v=""
  done
  v="${v:-$cur}"; sed -i "/^$k=/d" "$ENVF"; [ -n "$v" ] && echo "$k=$v" >> "$ENVF" || true; }
# checks the saved Alpaca pair against Alpaca itself and says OK / NOT OK
alpaca_check(){ local id sec code; id="$(get ALPACA_KEY_ID)"; sec="$(get ALPACA_SECRET_KEY)"
  [ -z "$id" ] && { echo "   Alpaca keys: none saved"; return; }
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "APCA-API-KEY-ID: $id" -H "APCA-API-SECRET-KEY: $sec" "https://data.alpaca.markets/v2/stocks/snapshots?symbols=SPY&feed=iex" || echo 000)
  if [ "$code" = 200 ]; then echo "   Alpaca keys: OK"; else echo "   Alpaca keys: NOT OK (Alpaca answered $code). Run the installer again and paste the Key ID and Secret from the SAME pair."; fi; }
ask ALPACA_KEY_ID      "Alpaca API Key ID"
ask ALPACA_SECRET_KEY  "Alpaca Secret Key"
ask GH_DISPATCH_TOKEN  "GitHub token for the scheduler (optional, Enter = skip)"
ask NTFY_TOPIC         "ntfy topic for instant news alerts: a LONG RANDOM name, 22+ letters and digits (optional, Enter = skip)"
ask MASSIVE_KEY        "Massive key for paid Benzinga news (optional, Enter = skip)"
alpaca_check
IP="$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')"
HOST="${WOLF_HOST:-$(get WOLF_HOST)}"; HOST="${HOST:-${IP//./-}.sslip.io}"
sed -i '/^WOLF_HOST=/d;/^PORT=/d;/^ALLOW_ORIGINS=/d;/^SCHED_STATE=/d' "$ENVF"
{ echo "WOLF_HOST=$HOST"; echo "PORT=8080"; echo "ALLOW_ORIGINS=https://mandanamkl-eng.github.io,https://$HOST"; echo "SCHED_STATE=/var/lib/wolf/sched.json"; } >> "$ENVF"

say "5/6 services"
unit(){ cat > "/etc/systemd/system/$1.service" <<EOF
[Unit]
Description=$2
After=network-online.target
Wants=network-online.target
[Service]
User=wolf
EnvironmentFile=$ENVF
WorkingDirectory=$APP
ExecStart=/usr/local/bin/node $APP/$3
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/wolf
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOF
}
unit wolf-relay "WOLF live price relay" relay.js
unit wolf-sched "WOLF market-hours scheduler" sched.js
unit wolf-news "WOLF instant news + big-move alerts" newsalert.js
cat > /etc/caddy/Caddyfile <<EOF
$HOST {
  encode gzip
  redir /preview /preview/
  handle_path /preview/* {
    header Cache-Control "no-cache"
    root * /var/www/wolf-preview
    file_server
  }
  handle {
    reverse_proxy 127.0.0.1:8080
  }
}
EOF
systemctl daemon-reload
systemctl enable -q --now wolf-relay wolf-sched wolf-news
systemctl restart wolf-relay wolf-sched wolf-news caddy

say "6/6 firewall"
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

# owner, 17 Dec 2026: device gate. Only phones with an access code may use WOLF; the owner's phone joins with this code.
printf '#!/bin/sh\n# prints a new one-time WOLF owner code (for a new or lost owner phone)\nexec runuser -u wolf -- /usr/local/bin/node %s/gate.js owner-code\n' "$APP" > /usr/local/bin/wolf-owner-code
chmod 755 /usr/local/bin/wolf-owner-code

sleep 8
say "Done"
if runuser -u wolf -- /usr/local/bin/node -e "process.exit(require('$APP/gate.js').hasOwner()?0:1)"; then
  echo "WOLF phone lock: ON (owner phone already set). New owner code if ever needed: sudo wolf-owner-code"
else
  echo "WOLF phone lock: ON. Open WOLF on YOUR phone and type this code:"
  /usr/local/bin/wolf-owner-code
fi
echo "Server address: https://$HOST"
echo "Check:          https://$HOST/health"
systemctl --no-pager --lines=0 status wolf-relay wolf-sched wolf-news caddy | grep -E '●|Active:'
echo
echo "Send Claude ONLY this address: https://$HOST   (never the keys)"
