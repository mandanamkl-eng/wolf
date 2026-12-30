# Re-test of the quick-trade rule (22 Dec 2026)

Run: `python retest_dip.py CACHE_DIR` (pandas, numpy). Result: `retest_dip.json` with the hashes of the code and lists used.

| Rule, 0.2% cost taken off | Trades | In profit | Average | Likely range of the average |
|---|---|---|---|---|
| All stocks, next-open entry | 41,670 | 72.6% | +0.33% | +0.12% to +0.54% |
| Popular list, next-open entry | 3,180 | 70.2% | +0.64% | +0.14% to +1.14% |
| All stocks, old way (same close, exact stop) | 41,854 | 73.5% | +0.31% | +0.11% to +0.49% |
| Same exits, no dip needed (comparison) | 428,348 | 65.0% | +0.05% | |

- Cost decides: all stocks +0.33% at 0.2%, +0.03% at 0.5%, −0.47% at 1.0% total cost.
- Weaker in the newer half: +0.45% before 2018, +0.23% from 2018. Four years lost money: 2008, 2011, 2020 and 2022.
- The worst trade was −38%: a gap jumps past a 10% stop.
- The old published count (18,937) used another, smaller stock list, so the counts differ.
- Not proof of an edge: companies that disappeared are missing, the popular list was picked today, prices are free daily data, and the 2018 split is a stability check, not an untouched sample, because the rule was chosen with this history known.

# The rare, high-win rules (22 Dec 2026)

`python engine/retest_rare.py CACHE_DIR` writes `retest_rare.json`. Signal at the close, buy at the next open, gaps fill at the open. 983 stocks, 2005 to 22 Dec 2026.

| Rule | Old claim | Won | Average at 0.2% / 0.5% / 1% cost | Trades | Separate events |
|---|---|---|---|---|---|
| Intense Buy (QQQ) | 90% | 90.0% | +8.07 / +7.77 / +7.27 | 10 | 10 |
| WOLF 90 (4 funds) | 81 to 86% | 83.7% | +1.00 / +0.70 / +0.20 | 1,359 | 275 |
| Fear Swing | 79% | 78.9% | +0.23 / −0.07 / −0.57 | 67,402 | 66 |
| Panic Buy | 74 to 78% | 68.5% | +3.15 / +2.85 / +2.35 | 3,923 | 62 |
| Step Ladder (not rare) | 91% | 90.3% | +5.49 / +5.19 / +4.69 | 67,542 | |
| Quick +2% (not rare) | 81% | 80.2% | +0.19 / −0.11 / −0.61 | 43,700 | |

Index Snapback (73.5%, +0.62%) and the 22-year daily version of Hermes (82.4%, −0.48%) were re-tested in the private engine repo; only results are kept here.
Limits: companies that no longer exist are missing, which flatters rules without a stop. Trades of one market fall move together, so count events, not trades.

# The value rule and the crypto rule (22 Dec 2026)

`python engine/retest_value.py CACHE_DIR` writes `retest_value.json`. 882 stocks, filings as they were known on each date, a buy every month from Oct 2010, 0.2% cost.

| Rule | Old claim, 1 year / 3 years | 1 year: middle, won | 3 years: middle, won | More than any stock, 1 / 3 years | Beat the index, 1 / 3 years |
|---|---|---|---|---|---|
| Price ≤0.75 of value | +16.5%, 74% / +48.7%, 86% | +15.6%, 70.1% | +44.5%, 82.7% | +4.6 (−1.1 to +11.5) / +9.5 (+1.7 to +15.6) points on average | 48.5% / 44.8% |
| Any month | +13.6% / +42% | +12.9%, 69.4% | +40.6%, 81.2% | | 47.2% / 44.9% |

| Crypto, 20 coins, 2 years later | Old claim | Every month: middle, won | First signals only |
|---|---|---|---|
| Below the 200-week average and 50% under the top | +196%, 73% | +24%, 57% | +23%, 51% |
| 60% under the top and a year after it | +117%, 79% | +56%, 63% | +75%, 65% |
| Any month | | +28%, 58% | +19%, 52% |

The value edge is small and the 1-year part could be zero. The old crypto numbers did not hold.
Limits: only companies and coins that still exist, months overlap, bond yield fixed as in the app.

## Limit-order steps and the 12-month range (30 Dec 2026)
`retest_steps.py` -> `retest_steps.json`: 959 stocks, 11 coins, month-ends 2011 to 2025, 12 months after each. The sentences on the Invest page are compared with this file by `tests/invest_all_test.js`.
- Step 1 reached within 6 months: 37.1% of 114,692 cases; waiting for the three steps +3.5% on average, buying at once +16.6%.
- 12-month range: the middle band held 47.1% (50% would be right), the outer band 75.3% (80%). 2018 to 2025 worse than 2011 to 2017: 41.4% against 54.6%. Coins: 42.8% and 73.0% of 827 cases.
Limits: only names that still trade, no costs, the cap by real value is left out.

## Real value: fixed 5.3% bond yield or the real one? (30 Dec 2026)
`retest_value_yield.json`: the test of retest_value.py twice, 882 stocks, 2010 to 2026, once with the app's fixed 5.3%, once with the Aaa yield of the month before (2.1% to 6.1%).
| Bought at 0.75 of value or less | months | 1 year: middle, won | more than any stock, 1 year | 3 years: middle, won | more than any stock, 3 years |
|---|---|---|---|---|---|
| fixed 5.3 | 25,326 | +15.6%, 70.1% | +4.6 points (-1.1 to +11.5) | +44.5%, 82.7% | +9.5 (+1.7 to +15.6) |
| real yield | 36,907 | +15.1%, 70.4% | +3.3 points (-1.6 to +8.5) | +42.4%, 82.4% | +5.0 (-0.7 to +9.7) |

The real yield is not better, so the fixed number stays. It is part of the rule, not a statement about today. With the yield of 24 Dec 2026 (6.12) today's 371 values would be about 6.5% lower (13% at most) and 100 names would read another verdict.
