# -*- coding: utf-8 -*-
"""Applies the trust (P0/P1/P2) changes to trade/index.html with exact, counted replacements.
Every replacement must match exactly the expected number of times, otherwise nothing is written.
Usage: python3 tools/apply_trust_patch.py trade/index.html"""
import sys, io
p = sys.argv[1]; s = io.open(p, encoding='utf8').read(); orig = s
def rep(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: raise SystemExit(f'expected {n} match(es), found {c}: {old[:120]!r}')
    s = s.replace(old, new)

# ---------- copy: remove universal stop claims and contradictions (03, 04) ----------
rep('Every BUY comes with a safety stop. Keep every trade small (5–10% of your trading money), no leverage.',
    'Stop rules differ: WOLF Swing and WOLF Crypto have a fixed stop level that WOLF does not place for you; WOLF 90 and INTENSE BUY use no stop-loss by design. No order or stop is ever placed by WOLF. Keep every trade small, no leverage.')
rep('as_q2b:"Every trade has a safety stop. In a weak market I tell you to use half. You can change this any time."',
    'as_q2b:"Stop rules differ by strategy, and WOLF never places a stop for you. In a weak market the amount shown is already reduced, so do not reduce it again. You can change this any time."')
rep('Max 2 new stock trades a day. Tap ✅ I bought so the SELL alert comes to you.',
    'WOLF Swing (version v5, since 14 Dec 2026): at most 1 new stock idea a day and 3 a week, bought at the next US open. Tap ✅ I bought so the SELL alert comes to you.')
rep('New buys come only while the S&P 500 is above its long-term trend (EMA 200): in the test, buying below it added almost no profit but the deepest losses.',
    'That test describes version v4 (9–14 Dec 2026), which paused new buys while the S&P 500 was below its EMA 200. The current version v5 (since 14 Dec 2026) keeps buying in a weak market at half size; two different trade counts are published for v5 (3,141 and 3,296), see Evidence. Each stock also has to be above its own EMA 200 to give a signal.')
rep('sz_lose:"If the safety stop is hit you lose about"', 'sz_lose:"Loss if filled at the stop level (the actual loss may be larger):"')
rep('m_risk:"max loss if stop is hit"', 'm_risk:"loss if filled at the stop level (may be larger)"')
rep('QQQ & SPY only: buy in up to 4 small steps when the index is washed out. Safest, fewest.', 'QQQ & SPY only: buy in up to 4 small steps when the index is washed out. Fewest signals. No stop-loss by design.')
rep('Four tested systems. Each alert tells you which one it is, what to buy and when to sell. You do not have to choose: follow the alerts.',
    'Four rules with historical tests. Each alert names its rule and version. A new idea is optional: skipping it is a valid decision.')
rep('sb_d:"Every WOLF signal, counted automatically by the engine. Nothing is ever edited or deleted."',
    'sb_d:"Counted automatically from the engine record. Tested figures are historical simulations; live figures start on the date shown. Different rules are never pooled."')
rep('📒 <b>Journal:</b> every finished signal is logged — win rate, profit factor, worst trade. Nothing is ever deleted.',
    '📒 <b>Journal:</b> every finished signal is logged — win rate, profit factor, worst trade. The public file keeps the latest 1,500 closed rows.')
rep('mk_half:"Weak market: buy with half money"', 'mk_half:"Weak market: reduced size (already included in the amounts shown)"')
rep('but use half of your usual money.', 'at half size. Every amount WOLF shows already includes this reduction: do not halve it again.')
rep('as_half:"The market is weak, so this is half of your usual amount."', 'as_half:"Weak market: this amount already includes the half-size reduction. Do not halve it again."')
# guide: no "Ding", no "you do not need to know anything", no implied certainty
rep('"🔔 <b>1. Turn on the bell once.</b> That is all the setup. You do not need to know anything about trading."',
    '"🔔 <b>1. Look at the status on top.</b> It says whether anything needs review, until when, and that WOLF has placed no order."')
rep('"🟢 <b>2. Ding — \\"BUY\\".</b> Buy that stock at your broker with a small amount (for example $100) and set the stop-loss written in the alert. Then tap <b>✅ I bought</b> and write how much money you put in."',
    '"🟢 <b>2. A new idea is optional.</b> Read why it appeared, the costs and what cancels it. If you buy at your own broker, log it with <b>✅ I bought</b>. You can also try it with practice money, or skip it."')
rep('"🔴 <b>3. Ding — \\"SELL\\".</b> Sell it. The app shows how much you earned, in dollars. Tap <b>✓ I sold</b>."',
    '"🔴 <b>3. Exit alerts are only for trades you logged.</b> When the rule\'s exit condition is met, review your position at your broker and log the sale with <b>✓ I sold</b>."')
rep('"😌 <b>No ding = do nothing.</b> WOLF watches 1,000 stocks for you every day."',
    '"😌 <b>A quiet week is normal.</b> No alert is not the same as no risk: open positions still move. The status on top shows the last verified price time."')
rep('"🛡️ About 7 of 10 trades win and each is small (often around +1%), some lose. Use small amounts, never borrowed money. Tested rules, not financial advice."',
    '"🛡️ Historical tests are simulations, not a promise. Losses happen and are shown in the record. Use small amounts, never borrowed money. Not financial advice."')
rep('📏 <b>Levels:</b> the main support and resistance for each timeframe, with the tested chance of reaching them.', '📏 <b>Levels:</b> the main support and resistance for each timeframe (research view).')
rep('🔮 <b>Growth and decline phases:</b> the dates where the cycle line bottoms and tops. Read them as rhythm, not a promise about price.',
    '🔮 <b>Growth and decline phases:</b> a descriptive research picture of the cycle line. In walk-forward tests these windows did not predict better prices, so they are not shown as dates or prices to act on.')
rep('mt_wait:"WOLF is watching 1,000 stocks for you. You get a ding when there is something to buy or sell."', 'mt_wait:"No new idea right now. Open positions and their exit rules are listed here."')
# data timing: observation frequency vs vendor delay vs model run vs push (09)
rep('Crypto live from Binance, stocks every ~15 min (Yahoo, may lag 15 min). Not financial advice.</p>',
    'Timing: the engine fetches prices about every 5 minutes (coins from Binance, stocks from Yahoo, whose quotes can be up to 15 minutes old). Signals are computed when each candle closes. A push usually arrives 1–2 minutes after that, but can be late or missing. Not financial advice.</p>')
rep('Step 1 shows the state only, no buy/sell rule yet.</p>', 'These boxes show the state of the line only; they are not a buy or sell rule.</p>')
rep('Checked every 5 minutes (stocks in pre-market, market and after-hours; coins 24/7). Each alert comes once.',
    'Prices are fetched about every 5 minutes (stocks in pre-market, market and after-hours; coins 24/7); stock quotes can be up to 15 minutes old. Each alert is sent once; delivery can be late or fail, so check the app.')
# broker: shortcut, not account connection (D, 09)
rep('br_h:"Connect your trading account"', 'br_h:"Choose a broker shortcut"')
rep('br_sub:"Pick where you trade. BUY and SELL alerts then open your own app on the right stock."', 'br_sub:"A shortcut opens your broker\'s own app or website on the right symbol. It is not a connection: WOLF never sees your account and never places orders."')
rep('br_nn:"Opens Nordnet. You search the symbol there (WOLF copies it for you)."', 'br_nn:"Copy symbol and open Nordnet: WOLF copies the symbol, you search for it in Nordnet. If copying fails, the symbol is shown to copy by hand."')
rep('br_keys:"One-tap buy and sell on eToro (your own account, you confirm every order)"', 'br_keys:"eToro order sending (turned off in this version)"')
rep('br_then:"Buy there, set the stop-loss, come back and tap ✅ I bought."', 'br_then:"If you buy there, come back and log it with ✅ I bought. WOLF has placed no order or stop."')
# "To do now" wording: an idea is never an overdue task
rep('mt_todo:"To do now"', 'mt_todo:"Needs review"') if 'mt_todo:"To do now"' in s else None
io.open(p, 'w', encoding='utf8').write(s); print('copy patch ok', len(orig), '->', len(s))
