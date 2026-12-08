# WOLF M4 – MACD + RSI + Fibonacci + EMA (test results, 8 Dec 2026)

Data: daily candles of the 981 largest US stocks 2004–Dec 2026, and 361 coins 2017–Dec 2026.
Rules: long only, buy at the NEXT day's open after the signal, 0.1% cost each side. 1,344 rule combinations tested on stocks.
Chosen on 2005–2015 only, then checked on 2016–2026 (never seen while choosing).

## The winning rule (stocks)
BUY when all are true:
1. Uptrend: price above EMA 200 and EMA 50 above EMA 200
2. Fibonacci pullback: price has given back at least 38.2% of the last 60-day up-swing
3. MACD histogram below zero (momentum has cooled)
4. RSI(2) below 10 (short-term washed out)

Take the 4 strongest signals of the week (lowest RSI(2)).
SELL at the next open after the first close above EMA 20, or after 20 trading days.

| Period | Trades | Per week | Win | Avg per trade | Profit factor |
|---|---|---|---|---|---|
| 2005–2015 (chosen here) | 2,153 | 3.8 | 72.5% | +0.95% | 1.63 |
| 2016–2026 (out of sample) | 2,232 | 3.9 | 72.1% | +1.06% | 1.67 |
| Random entries in an uptrend, same exits | ~2,250 | 3.9 | 54–57% | +0.0–0.1% | 1.0–1.1 |

20 of 22 years positive (2008: −1.7% avg, 2022: 0.0%). Worst single trade −47% to −74% (gap after bad news): keep each trade small.
A −10% safety stop cuts the worst trade to about −26% but costs win rate (69–70%) and profit (+0.8%).

Independent check: a second program written separately (plain pandas) gave 72.2% / +0.95% (2005–15) and 71.8% / +1.01% (2016–26).

## Crypto (same rule)
- All 361 coins: good 2018–21, LOSING 2022–26 (−0.7% per trade). Not used.
- Only the 15 big coins (BTC, ETH, SOL, XRP, BNB, ADA, DOGE, AVAX, LINK, LTC, DOT, TRX, BCH, XLM, NEAR) and only when BTC is above its EMA 200:
  273 trades, 0.6 per week, 74% win, +3.0% per trade, PF 1.72 (2022–26: 76% win, +2.7%).

## INTENSE BUY (market crash)
When SPY is 10%+ below its 1-year high, RSI(14) of SPY under 30 and VIX above 30: buy QQQ (or SPY) next open,
sell when SPY RSI(14) goes above 60 in profit, or after 60 days.
- 11 times since 2004 (about once every two years): QQQ 91% win, +9.5% avg, worst −2.2%. SPY 91%, +7.6%.
- It can still fall a lot after buying (2008: −22% before recovering). Only 11 cases: few, so treat as strong but not certain.

## Honest limits
- Stock list = today's big companies (companies that died are missing). This makes every test look better;
  the random-entry check shows the rule's edge is still clear (72% vs 55%), but real numbers may be a bit lower.
- Past results, not a promise. Not financial advice. X1, small size per trade.
