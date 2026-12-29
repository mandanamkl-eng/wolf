# Long-term plan for a beginner (28 Dec 2026)

Code: `invest-plan.js`, card on the Invest page. Tests: `trade/engine/tests/invest_plan_test.js`, `invest_plan_page_test.js`.

**Verdict: no rule that waits, sells or picks was reliably better than buying a world index fund every month.** The plan is that baseline, with a sale by date at the end. It is not an edge and must not be sold as one.

## The rule
Buy one broad world index fund every month at any price (one sum: at once). Money needed in under 10 years: savings only. Never sell because of price. In the last 36 months sell one equal part a month; new money goes to savings. Size 100% or 60% (January rebalance when over 5 points off) is the person's choice by the fall they can stand.

## How it was tested
29 rules written down first, 3 added late (seen results first), 32 in all. Chosen on 1972-2006, judged on 2007-2026, stress on US 1927-79 and Japan 1985-. Trade the day after the decision, 0.1% cost. A second, separate implementation gave the same numbers.

| against buying every month, end value | 1972-2006 | 2007-2026 | worst fall |
|---|---|---|---|
| buy the world fund monthly | 10.6% a year | 10.7% a year | 49% / 58%, back after 5.8 years |
| wait for a 10% / 20% fall | +3% / -24% | -1% / -1% | 49% / 55%; 48% / 41% |
| sell under the 200-day average | +32% | -20% | 23% / 25% |
| sell under the 10-month average | +2% | -36% | 23% / 26% |
| sell when 12-month return is under cash | +34% | -37% | 23% / 38% |
| sell after a 20% fall | -12% | -28% | 43% / 36% |
| take profit at +20% | -46% | -33% | 44% / 58% |
| 60% fund, 40% savings | -36% | -32% | 30% / 38% |

US only and "stronger of US and world" beat it in both periods, but that is hindsight: the same switch with other regions lost in 5 of 6 pairs after 2007. Coins: 2% or 5% Bitcoin added nothing in 2020-2026 and made the 2014-2019 fall 20 to 36 points deeper; all coins of Nov 2017 bought equally lost money.

The plan, 1,000 a month, 1972-2026, end value / paid in, worst and middle start month: 10 years 1.07 / 1.48; 15 years 1.13 / 1.92; 20 years 1.47 / 2.22. At 60%: 1.07 / 1.37; 1.16 / 1.59; 1.44 / 1.80.

## Limits
- 10 years is the shortest time where at most 10% of starts ended below the money paid in, in all three histories. It rests mostly on 1929-32, and becomes 12 years after 2% inflation.
- Japan: about half of the 10-year starts ended below paid in. One sum for 10 years: worst 0.58 of paid in (US), 0.46 (Japan).
- Only 2 to 5 separate decades per history. World dividends (2% a year) are assumed; savings use a US rate. Dollars, before tax and inflation.
- Selling over the last 3 years protects the end and lowers the middle result 8 to 13% at 10 years.
- An app that names an amount for one person may need a licence. Get this checked before others use the card.
- Price data are not in the repo. `invest_plan_test.js <replay.json>` checks the code against 2,874 tested plans with the private file.
