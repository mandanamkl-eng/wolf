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
Rule search for direction (10 trading days, 91 stocks 2010-2026, 134k cases; each rule on 1st / 2nd half of the years; base 57.4% / 54.2%):
VIX>=30: 63.7 / 67.6 (avg +2.4 / +4.5%) · VIX>=25: 61.5 / 59.6 · RSI2<5 & VIX>=25: 62.7 / 64.1 · dip>=15% & VIX>=25: 64.6 / 61.5 ·
SPY 5% under 20d high: 63.1 / 59.7 · weekly line <=-2: 61.4 / 57.5. Gradient-boosting model (20 features, walk-forward 2016-26): best decile 58.9%, worst 53.5%, over-confident.
Calm markets (VIX<25, SPY dip<5%): 2,453 one- and two-condition rules searched (data-mined, treat as hints): SPY z>=0.8 & VIX>=17.6: +8.7 / +6.7 pts ·
stock within 1.2% of 20d high & SPY<=3.9% above 200d: +6.6 / +6.7 · SPY z<=-0.73 & SPY>=9% above 200d: -15.6 / -7.8 · dip>=5.3% & 12-1 momentum<=-23%: -6.0 / -8.0 ·
ATR%>=3.2 & SPY z<=-0.73: -6.6 / -8.0.
Crypto (37k cases; base 49.9 / 42.7): coin 30% under 20d high: 56.6 / 52.9 · RSI2<5: 56.7 / 52.7; nothing else consistent.

## One-day levels (4 Dec 2026)
base = last finished daily close, s1 = 20-day daily sigma; levels base*exp(±k*s1), k = 0.5 / 1.0 / 1.75. Share of days the day's high / low reaches the level (1st half / 2nd half):
stocks (258,072 days): +0.5σ 55.7 / 54.2 · +1σ 28.5 / 28.2 · +1.75σ 9.4 / 9.5 · −0.5σ 50.7 / 52.0 · −1σ 26.3 / 26.9 · −1.75σ 9.9 / 9.4.
crypto (82,102 days): + 57.1 / 55.5 · 29.3 / 27.2 · 11.5 / 9.9 · − 59.5 / 60.5 · 30.6 / 31.9 · 11.9 / 11.8.
Levels are kept from the previous day when the close moved less than 0.33 s1 (and s1 changed less than 25%).

## 4-hour levels (4 Dec 2026)
base = last finished 4h close, s4 = sigma of the last 40 4h moves; levels base*exp(±k*s4), k = 0.5 / 1.0 / 1.75; share of next 4h candles whose high / low reaches the level (1st / 2nd half):
stocks (496k candles): + 47.9 / 47.6 · 23.4 / 23.7 · 8.4 / 9.0 · − 46.0 / 47.4 · 22.4 / 23.6 · 8.4 / 9.0.  crypto (500k): + 55.8 / 54.9 · 27.1 / 26.7 · 9.7 / 9.4 · − 57.6 / 57.3 · 28.8 / 28.6 · 10.8 / 10.4.

## 5 Dec 2026 · ELC-FM cycle forecast (our TradingView code) + "which level first"
**ELC-FM in the app** = fm.py (engine) and fmPriceJ / fmMomJ (live crypto in the app), line-for-line from ELC_FM_Price.pine v26 (price, per-timeframe + crypto/stock settings, near-term start) and ELC_FM.pine momentum mode (exact VOL, W 1001, K 8, pMax 100).
Walk-forward (refit every 5–7 bars, only past data):
- Price cycle direction +5/+10/+20 bars: BTC/ETH/SOL 4h 44–48% (base ~50) · AMD/NVDA/MU/SPY/TSLA/AAPL daily 45–57% → no skill (coin flip). Shown as a picture of the rhythm only.
- Momentum cycle direction of the Mandana line +3/+5/+10: BTC 61/61/57, ETH 56/60/56, AMD 62/67/67, NVDA 60/61/65, SPY 57/58/65 (base ~50) → real but modest skill. Next-turn timing within ±2 bars only 19–29% (our TURNS table: ~2 of 3) → keep the tested turn dates card.
**Which level (R1 / S1 at ±0.5σ of a 4h candle) is touched first** — 6 coins, 1 year of 15m paths, 10,893 candles:
- R1 first 48.2% overall. By Mandana line up/down 48.4/48.0, trend 49.5/47.3, last candle 48.5/48.0, 6-candle move 49.5/47.0, z ≥ +2: 60.5% (n 339 only). → nothing predicts direction at the candle open.
- Mid-candle, position u between S1 (0) and R1 (1) → R1 first: u≤0.2 9% · 0.2–0.35 22% · 0.35–0.5 39% · 0.5–0.65 55% · 0.65–0.8 72% · >0.8 88% → the distance alone is calibrated (random-walk). App shows this as "which comes first right now" = 100·u − 2, with the note that it is not an up/down forecast. The old sentence "the closer one is more likely today" was removed.

## 5 Dec 2026 (later) · the cycle line in the app = Mandana · Goertzel (Elcaro-exact), not ELC-FM
Replaced the ELC-FM port by a line-for-line port of Mandana_Goertzel.pine (ZLMA 10 · window 1001 · max period 200 · top 10 cycles · strength a²/k · subtract noise · 200 bars ahead; fm.goertzel / goertzelJ). Only the future is drawn.
Walk-forward (refit every 7 bars): price-cycle direction +5/+10/+20: BTC 47/43/47, ETH 49/49/47 (4h) · AMD 55/54/55, NVDA 47/49/46, MU 48/46/51, SPY 47/49/49, TSLA 47/51/53 (daily) → coin flip.
Momentum-cycle direction of the Mandana line +3/+5/+10: BTC 56/58/52, ETH 53/56/55, AMD 53/51/57, NVDA 51/48/52, MU 52/50/54, SPY 54/53/53, TSLA 50/51/53 → marginal.
**Price move between two turns of the Mandana line** (turn bar → next turn bar, in units of σ·√bars, σ = stdev of the last 40 log returns): crypto 1h/4h/1d up-phase median +0.83/+0.90/+0.87 (positive 93–94%), down-phase −0.90/−0.92/−0.86 (negative 93–94%); stocks 1h/4h/1d up +0.85/+1.02/+1.09 (93–95%), down −0.79/−0.80/−0.89 (89–90%). The app uses 0.85·σ·√bars for the rough prices in the growth / decline list (turn dates themselves: ~2 of 3 within ±2 candles, so the prices are rough).

## 7 Dec 2026 · System search on 1,880 US stocks, 2004–2026 (daily) — scripts in tests/system_search/
Universe: every US stock > $2B market cap TODAY (1,966 symbols, 1,880 with ≥ 400 days), plus liquidity ≥ $5M/day and price > $3 at the signal.
Signal on the close, buy at the next open, 0.1% cost per side. Train = 2004–2016, test = 2017–2026.
22 entry rules (Mandana line turn-up from −1 / −1.5 / −2σ, RSI(14) 30/35, RSI(2) < 5/10, EMA 9/21 cross, pullback to EMA 21/50, and blends) × 30 exits.
**Best exit for every rule: sell when RSI(14) > 70, stop 4×ATR, max 60 days** (fixed targets were worse).
Per trade, test 2017–26 (train in brackets): avg return / win % / profit factor
- Mandana line up from ≤ −2σ AND RSI(14) < 30: **+7.5% / 58% / PF 2.33** (+0.5% / 55% / 1.08) · 9,693 trades · hold ~41 days
- Mandana line up from ≤ −1.5σ in a DOWN-trend (EMA50 < EMA200): +5.7% / 59% / 2.05 (+0.9% / 53% / 1.12)
- Mandana line up from ≤ −2σ: +3.8% / 57% / 1.75 (+0.9% / 56% / 1.18)
- Mandana line up from ≤ −1.5σ: +3.1% / 57% / 1.62 (+1.2% / 56% / 1.25)
- line −1σ + RSI < 35 + up-trend: +2.9% / 55% / 1.56 (+1.6% / 56% / 1.35)
- RSI(2) < 10 above EMA200: +2.0% / 55% / 1.43 (+1.7% / 56% / 1.42)
- EMA 9/21 cross above EMA50: +1.5% / 59% / 1.35 (+1.0% / 59% / 1.26)
- **random day (baseline, same exit): +2.1% / 58% / 1.48 (+1.3% / 58% / 1.32)**
By year: every rule (and the baseline) lost in 2007, 2008 and 2015; the panic rules gain most after crashes (2009, 2020).
Market filter (SPY > its 200 EMA) made the panic rules WORSE (6–8 losing years instead of 2–3): their best trades are inside the panics.
**Account simulation** (10 slots × 10% of equity, 2006–2026): random-day baseline ×72.9 (max drawdown −53%) · Mandana line −1.5σ ×38.6 (−41%) · −2σ ×43.5 (−38%) · line+RSI30 ×5.4 (−55%) · SPY buy & hold ×8.4 (10.7%/yr).
**Honest reading:** the universe is today's survivors (companies that are big NOW), so every long-only rule looks great, even random entries. This bias is larger than the edge of any entry rule. Per trade the panic-turn rules beat the random baseline in the test years (3.1–7.5% vs 2.1%), but in the account test they did not beat random entries. Before any rule is sold as "the WOLF system" it must be re-tested on a survivor-free universe (incl. delisted stocks, e.g. Norgate / Sharadar data) and on crypto (download running).

## 7 Dec 2026 · Same system search on Binance crypto (434 USDT pairs with ≥ 400 days; 1d and 4h)
Signal on the close, buy at the next open, 0.4% round-trip cost (+0.2% extra slippage). Train < 2024, test 2024–2026. Liquidity ≥ $2M/day (1d) / $0.3M per 4h.
**Every rule lost money in the test years on both timeframes.** Best daily: EMA 9/21 cross above EMA50 −1.3% per trade (PF 0.88); random day −3.8…−5.7%; RSI(2) / pullbacks −5…−8%. Best 4h: line turn-up at the 50 EMA −0.5% (PF 0.90), EMA 9/21 cross −0.5% (0.87).
In train (< 2024) a few were mildly positive (RSI(2)<5 above EMA200 daily +4.8%, PF 1.33) but did not hold up.
Reading: 2024–26 was a falling market for most coins (only BTC and a few large coins held up), so long-only rules on the whole coin list cannot win; any crypto rule must be limited to BTC / a handful of large coins and to rising-market periods (the app's tested 8h BTC-filter rule is the only crypto rule kept, marked experimental).

## 7 Dec 2026 · Priority tests from the research report (scripts in system_search/etf_test.py, deep.py)
**WOLF 90 candidate — TPS ladder on QQQ/SPY** (RSI(2)<25 above the 200-day MA, scale 1/2/3/4 on each lower close; costs 0.2% RT):
entry at the NEXT OPEN (how the app alert trades), exit RSI(2)>70: QQQ 2015–26: **92.3% win, +1.20%/trade, PF 8.7, 15 tr/yr, worst −4.4%**, hold ~5 days; 1998–2014: 90.7% / +1.36% / PF 10.0. SPY 2015–26: 91.5% / +0.82% / PF 9.0. Exit close>MA5 similar (QQQ 90.4% / +1.03% / PF 13.3). Adding +3% / +5% targets changes nothing (MA5/RSI fires first). Both halves of 28 years agree → robust. These are index ETFs, so no survivorship bias.
**Deep limit orders on stocks** (close at a 10-day low above the 200-day MA → limit 5/7/10% lower, next day only; exit close>MA5 / RSI2>70 / 10 days):
2004–16: −7%: 73% win +2.85%; −10%: 73% win +4.59%. 2017–26: −5%: 65% win +1.18%; −7%: 64.4% +1.47%; −10%: 63.3% +1.83% (edge decayed; avg loss −6 to −9%). Universe = today's >$2B stocks (optimistic).
**Two honest product profiles:** WOLF 90 = 90–93% win, ~+1%/trade, 2–5 days, ~30 signals/yr (QQQ+SPY), no stop (worst trade −4 to −9%, sized small). WOLF Profit = Mandana-line −2σ + RSI<30 (58% win, +7.5%/trade test years) and/or deep limits (63–65% win, +1.2–1.8%). Stops stay out per evidence (see 5 Dec + research report).

## 7 Dec 2026 · Elcaro Platinum "Growth and decline phases" decoded + tested
Compared her Platinum screenshots (BTC 4h & 1d, SOL 4h & 1d, NVDA 4h) with our own Goertzel engine (fm.gprice): **identical dates to the hour** (BTC 4h: 7 Dec 21:00 / 15 Dec 01:00 / 20 Dec 09:00 / 31 Dec 09:00 all match). Their card = extrema of the same Goertzel future wave (cycle low = growth start, cycle high = decline start) with small wiggles (< ~3% of the wave range) removed; "Optimal dates" = the wave shaded green/red between those extrema. App now builds the card the same way (gdSeq in index.html) for all timeframes + phase bands on the cycle chart.
**Walk-forward test of those phase windows** (refit every 7 bars, first windows within 70 bars; scripts /tmp phasetest → tests): BTC 4h growth windows avg −0.78%/43% positive vs decline −0.07%/49% negative; ETH 4h 55% vs 56%; AMD 1d +4.5%/57% vs +3.5%/54%; NVDA 1d +2.4%/53% vs +4.96%/42% neg; SPY 1d +1.37%/66% pos vs decline windows POSITIVE 69% of the time. **Conclusion: the Elcaro-style growth/decline windows have no directional edge** — shown honestly under the card. Their app's own footer: "Marketing communication only — not investment advice… ELCARO is not authorised as an investment firm."
