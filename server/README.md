# WOLF server (always-on helper, ~€5/month)

Two small services. Neither holds model formulas: the private engine still runs in GitHub Actions.

| Service | What it does |
|---|---|
| `wolf-relay` (`relay.js`) | Live prices for the app over `wss://<host>/ws`. Stocks from Alpaca's free IEX feed (websocket for 30 hot symbols, REST snapshots every ~3 s for the rest), coins from Binance. `/health` shows status, `/px` gives all prices as JSON. Only the app's origin may connect. |
| `wolf-sched` (`sched.js`) | Starts `models.yml` (plan, 4h scans, reminder, 15:30/15:40/15:52 New York scans, 15-min watch, crypto, Friday review) at the exact New York time with `workflow_dispatch`, using the NYSE calendar (holidays, early closes). Restarts the `wolf-live` chain if it stopped during market hours. GitHub crons stay as a safety net; the engine de-duplicates. |

## Phone lock (gate.js, 17 Dec 2026)
Only phones with their own access code can open WOLF and get live prices. A code works once, on one phone. The owner's phone
joins with the code the installer prints (`sudo wolf-owner-code` prints a new one). In the app the owner sees
Settings > 👥 Phones & access: make a code, take access back, give it back. Data: `/var/lib/wolf/gate.json` (hashes only).

## Closed data (vault.js, 17 Dec 2026)
The GitHub jobs no longer commit app data to the public repo. They pull the current files from this server, run, and push
back only what changed (`trade/engine/vault.py`, proof = GitHub Actions OIDC token for this repo + branch main, no secret).
The app reads `https://<host>/data/trade|root|wide/...` with its phone key (gate.js). Files: `/var/lib/wolf/data/`.

## Install (Ubuntu 24.04)

```
curl -fsSL https://raw.githubusercontent.com/mandanamkl-eng/wolf/main/server/install.sh | sudo bash
```
(before this is merged, use the branch: replace `main` with the branch name and add `WOLF_BRANCH=<branch>` after `sudo`.)

It asks for `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` and the optional `GH_DISPATCH_TOKEN` (fine-grained, repo `wolf` only,
permission *Actions: Read and write*). Keys stay in `/etc/wolf/wolf.env` (root only). HTTPS is automatic (Caddy +
Let's Encrypt) on `<ip>.sslip.io`, or set `WOLF_HOST=your.domain` first. Re-run the same command to update.

## Turn it on in the app
Set `const WSRV='https://<host>'` in `trade/index.html` (and bump BUILD). Empty = off; the direct Binance/Yahoo feeds stay as backup.

## Useful commands
`journalctl -u wolf-relay -f` · `journalctl -u wolf-sched -f` · `systemctl restart wolf-relay wolf-sched`

## wolf-news (instant news + big-move alerts, 17 Dec 2026)
`newsalert.js` watches the AI funnel names + main coins and pushes INFO alerts (never a BUY):
- 📰 headline younger than 90 s (`NEWS_MAX_AGE`) from Alpaca news websocket (free), PR Newswire / GlobeNewswire / Business Wire RSS (free),
  Benzinga via Massive (`MASSIVE_KEY`, paid) and SEC 8-K (`SEC_UA`, off until the owner gives a contact for SEC's User-Agent rule).
- ⚡ stock +5% (vol 2x) / +10% (vol 3x) / -7% vs last close, once per level per day; coin ±4% in 60 min. Includes newest headline + tested stats.
- 🔻 watched stock drops >= 2% within ~5 min of its own headline (sell warning for holders). 🌍 big-picture news (China, export rules, White House, Iran/Hormuz, Fed...) max 1 per 10 min.
- Push: `NTFY_TOPIC` = instant ntfy; `GH_DISPATCH_TOKEN` = app Web Push via workflow `newspush.yml` (~20-40 s). Max 25 alerts/hour.
Logs: `journalctl -u wolf-news -f`. Update = run the installer again (Enter keeps saved keys).
