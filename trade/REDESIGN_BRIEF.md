# WOLF Trade — brief for the final professional redesign

Owner: Mandana (Oslo, eToro; reads Persian/Finglish, short answers). App is a gift for her husband.
Live: https://mandanamkl-eng.github.io/wolf/trade/  ·  Repo: github.com/mandanamkl-eng/wolf (folder `trade/`, GitHub Pages + Actions)
Sister app (investing): https://mandanamkl-eng.github.io/wolf/  (deep link `#a=TICKER`)

## Goal of the redesign
Make it look and feel like the most professional trading app in the world: unique, very strong design, very easy for a trader.
The one question the app answers: WHAT to buy, WHEN to buy, WHEN to sell, about HOW MUCH profit.

## Do NOT change (her explicit wish)
- Chart colours of the Mandana line chart (yellow line, red/green σ lines, white dynamic bands, white divergence lines, big red ▲ / green ▼ turn arrows).
- The 9 timeframe boxes (15m 30m 1h / 4h 8h 1d / 1w 2w 1M) in green (rising) / red (falling) / gray (neutral) with arrows.
If a clearly better option exists, SHOW it to her as a proposal first; do not replace silently.

## Other fixed rules
- Name on screen: "Mandana line" (never "Elcaro"). Wolf logo = she-wolf head, big. Do not copy any other app's logo, name or design.
- Bottom bar pages: Trade · News · Company · Watchlist. Simple mode is default, "Pro" button for full view. EN + FA (RTL).
- Every rule shown must be tested; show honest win rates. Analysis, not financial advice. Leverage X1. Never place trades, never enter credentials.
- Must work on iPhone from anywhere, no dependency on her Mac.

## What exists (files in `trade/`)
- `index.html` single-file app (all UI, JS).  `engine/elcaro.py` (data + signals → `data/elc.json`, `data/c/SYM.json`), `engine/live.py` (live watcher), `engine/notify.py` (ntfy push), `engine/info.py` (news + company → `data/news.json`, `data/company.json`), `engine/tests/RESULTS.md` (all test results).
- Workflows: `trade.yml` (boxes), `live.yml` (alerts ~1–2 min after candle close), `info.yml` (news hourly, company daily).
- Signals (stocks): ⭐⭐⭐ swing 4h (65% win, +2%, ~2 wks), ⭐⭐⭐ short 30m (60%), ⭐⭐ swing 4h without market filter (57%, +1.1%), ⭐ short 30m (53%, app only). Crypto 8h experimental (54%, ~+5%, only in bull trend).
- Forecast "Growth and decline phases": own survival model, ±2 candles about 2 of 3 times.

## Ideas still open
- Live results journal (every signal logged with real outcome), money management (max % per trade, max open trades).
- More politics/macro news sources. Invest notifications. Possible rename (FENRIR was proposed, not decided).
