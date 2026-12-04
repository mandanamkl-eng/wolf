# WOLF Trade — Elcaro signal tests (4 Dec 2026)
Exact Elcaro VOL (49-tap kernel), σ = stdev(VOL,100). Entry next bar open; costs: stocks 0.1%, crypto 2% (eToro) and 0.2%.
Rules chosen on the FIRST half of the data, then checked on the SECOND half. Baseline = buying at random with the same hold.

Stocks (267, Yahoo): 15m/30m = last 60 days, 1h/4h/1d = last 2 years.
- 15m: nothing survived the second half.
- 30m: turn-up from <=-1.5σ, sell turn-down >=+0.5σ: +0.28% / +0.36% (baseline ~0). With market filter SPY 30m <=-1.5σ: n=828, 59-60% win, +0.36% / +1.54%, ~6.5 trading hours.
- 1h: no edge over baseline.
- 4h: turn-up <=-2σ, sell turn-down >=+1.5σ: n=3458, +1.46% / +1.08% (baseline 20 bars +0.76% / +0.49%). With SPY 4h <=-1.5σ: n=1018, 65% / 65% win, +2.15% / +2.24%; safety stop 20%: +2.08% / +1.93%, ~9 trading days.
- 1d: no edge over baseline.
- Fast exits (sell if below entry after 2/4/8 bars) and tight stops lowered results in every test.
Crypto (40 coins Binance 2020-2026, 15m on 20 coins 2025-26): no rule held up on the second half, at 2% or 0.2% fees.

Crypto, second search (8h): coin turns up from <=-1.5σ, BTC 8h <=-1.5σ, BTC above its 200-day EMA, coin above its 200-bar EMA; sell turn-down >=+2σ; stop 25%; max 30 days; 2% fees.
n=451 (89 distinct signal days), 54% win, mean +4.9%, median +1.8%, ~18 days. By year: 2020 +6.8%, 2021 +9.1%, 2023 +1.4%, 2024 +9.3%, 2025 -8.8%, 2026 +5.3%. Experimental.
Dated turn forecast from wave statistics: no better than a simple guess (median error 8h on 4h, 48h on 1d).

## Levels (4 Dec 2026)
Classic support/resistance (daily swing highs/lows, clustered): walk-forward, 53,510 touches on 91 stocks 2012-2026 and 27,419 on 40 coins.
"Holds" (moves 1.5 ATR back before 1.5 ATR through): support 49.7% vs 52.5% at ordinary control prices; resistance 41.0% vs 42.4%; crypto 47.2% vs 50.7% and 45.4% vs 49.3%.
No edge at any strength (1 turn ... 8+ turns) -> not shown in the app.
Range levels (price x exp(q x sigma10), sigma10 = 20-day daily sigma x sqrt(10)); q fitted on the first half, checked on the second:
stocks (85,192 samples): closes inside 47.9% / 79.9% / 95.5% for the 50 / 80 / 95% bands; touches upper 42.9 / 17.9 / 4.4%, lower 59.4 / 21.9 / 4.6%.
crypto (26,989): 47.4% / 80.1% / 96.1%; touches upper 46.1 / 16.1 / 4.3%, lower 60.3 / 25.5 / 6.7%.

## Chance up / down (4 Dec 2026)
P(close higher after 10 trading days) by state (daily line direction x z zone x market z), fitted on the first half, checked on the second:
stocks (134k cases): predicted 57.3% / 58.8% buckets -> happened 54.6% / 53.3% (no discrimination; test base rate 53.9%). Crypto (38k): not calibrated either.
-> the app shows the tested win rate of an active BUY rule, else the plain base rate (stocks 54%, crypto 50%).
