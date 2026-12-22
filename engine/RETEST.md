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
