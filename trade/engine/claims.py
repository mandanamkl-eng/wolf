# -*- coding: utf-8 -*-
"""ONE place for every claim the app makes about a model (data-QA review 1 + research-validity review, 19 Dec 2026).
Writes <data dir>/claims.json (per model: test period, sample size, win rate, average, worst trade, one of four tags, live record counts,
risk facts) and <data dir>/instruments.json (per symbol: stock / ETF / leveraged ETF / coin / index level, with the warning text).
The app must read every number about a model from claims.json and never keep its own copy.

Rules of this file:
  * A number is a past-price test (a simulation) unless it sits under "live".
  * tag is exactly one of: tested | too_few | shadow | paused.   Nothing is ever called verified or proven.
  * A live record below MIN_LIVE closed trades is marked enough=false and the app must not compare it with the test.
  * Model RULES are not in this file. Only outputs.
usage: python claims.py <data dir> [<engine dir>]"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as W

MIN_LIVE = 30    # closed live trades needed before a live win rate means anything
MIN_TEST = 30    # independent test cases needed before a test win rate means anything
# Owner, 23 Dec 2026: "when the certainty is low, do not say buy; say buy only where it is high, the others are an option to look at".
# The bar, written out (judge, same day: one bar must decide every rule). A rule may say BUY NOW only when ALL of these hold:
#   1. tag "tested" (costs in, sample recorded) and at least MIN_TEST trades
#   2. edge: the tested average beats buying the same things on any day (test.base) by at least EDGE_MIN points a trade.
#      A win rate alone is not enough: WOLF Swing won 68 of 100 and earned only 0.07 more than any stock on any day.
#   3. years: the test covers at least MIN_YEARS years (test.years), so it has seen more than one kind of market
#   4. episodes: at least MIN_EPISODES separate periods (test.episodes): 1,258 trades on 72 buy days in about 26 periods are 26 cases, not 1,258
# why_watch() gives the first condition a rule fails, in plain words; the app shows it beside the record.
EDGE_MIN = 0.25; MIN_YEARS = 5; MIN_EPISODES = 100
# REV: the revision of this table. Raise it whenever a tested number, the bar or a reason changes. The app has the same stamp beside its built-in copy
# and uses a served claims.json for the tested numbers only when the file's rev is at least its own: a preview can be newer than the engine that
# writes the served file, and must not show the engine's older numbers (design thread + coordinator, 23 Dec 2026).
REV = '2026-12-28.1'
def why_watch(o):
    t = o.get('test') or {}; b = t.get('base') or {}
    if o.get('tag') == 'paused': return 'This rule is paused.'
    if o.get('tag') == 'shadow': return 'This rule runs in the background only.'
    if t.get('n') is None or t.get('avg') is None: return 'Its test did not record its trades.'
    if t['n'] < 30: return 'Its test has too few trades to judge.'
    if b.get('avg') is None: return 'It was not compared with buying on any day.'
    if t['avg'] - b['avg'] < EDGE_MIN: return 'It did not clearly beat buying on any day.'
    if (t.get('years') or 0) < MIN_YEARS: return f"It is tested on {t.get('years') or 'too few'} years only."
    if (t.get('episodes') or 0) < MIN_EPISODES: return f"Its test has only about {t.get('episodes')} separate periods." if t.get('episodes') else 'Its separate test periods were not counted.'
    if o.get('tag') != 'tested': return 'Its test is not complete.'
    return None
def can_buy(o): return why_watch(o) is None
TAGS = {'tested': 'Past-price test', 'too_few': 'Too few cases', 'shadow': 'Shadow only', 'paused': 'Paused'}
SURV = "Tested on today's list of stocks: companies that went bankrupt or were delisted are missing, so the real past result was lower."
NOPROMISE = 'A past-price test is a simulation, not real trades, and not a promise.'

# WOLF 90 per fund: (trades, win %, avg % per trade on the money used, worst trade %, test line, why line).
# SPY / SMH / XLK: the engine's own re-test of 16 Dec 2026 (Yahoo daily 2005-2026, entry next open, 0.2% costs, no stop).
# QQQ: the independent re-test of the research-validity review (19 Dec 2026, 2005-2026): 84% and +0.88% (the engine's own run said 86% / +1.1%
# on 1999-2026; the lower, independent numbers are shown). The trade count 391 is from the engine's run: the re-test did not store its count.
TPS = {'QQQ': (391, 84, 0.88, -7.4, 'past-price test QQQ 2005–2026, costs in', 'the Nasdaq is in a long uptrend'),
       'SPY': (330, 81, 0.66, -7.7, 'past-price test SPY 2005–2026, 330 trades, costs in', 'the S&P 500 is in a long uptrend'),
       'SMH': (313, 84, 1.4, -8.5, 'past-price test SMH 2005–2026, 313 trades, costs in, no losing year', 'the chip / AI ETF is in a long uptrend'),
       'XLK': (322, 85, 0.95, -11.6, 'past-price test XLK 2005–2026, 322 trades, costs in, no losing year', 'the tech ETF is in a long uptrend')}

# ---- models whose engine is in this repo. Sources: the docstrings of m4.py / elcaro.py / gapradar.py, trade/strategies.json, tests/RESULTS.md.
# Where two numbers were published for the same version, the LOWER one is used and the conflict is written down.
PUBLIC = {
    'swing': dict(name='WOLF Swing', grp='STOCK', level='simple', tag='tested', hold='2–10 days', stop_pct=15,
                  test=dict(period='2006–2026', n=3143, win=68, avg=0.53, worst=-79.4, entry='next day open', cost_pct=0.2, universe='978 US stocks',
                            base=dict(avg=0.46, win=53, what='any of these stocks on any day and holding 10 days'), years=21, episodes=3143,
                            caveats=[SURV, 'Re-run and stored on 23 Dec 2026 (tests/swing_replay.py): 3,143 trades, 68% won, +0.53% a trade. Both halves of the years are positive (+0.53% and +0.54%).',
                                     'Buying any of these stocks on any day and holding 10 days gave +0.46% a trade (53% won) in the same data, so the rule adds little to the average; what it adds is the share of winners.',
                                     'Losing years: 2008, 2015, 2022, 2023 and 2026. The last four years together averaged +0.09% a trade.',
                                     'If only 3 or 4 more trades in 100 had ended at the stop, as they would for companies now gone from the list, the average would be zero.',
                                     'Worst trade −79%: in 2009 one stock opened 79% lower overnight, far past the 15% stop.']),
                  risk=['Safety stop 15% under the signal-day close. In a gap the loss can be bigger than 15%.']),
    'crypto': dict(name='WOLF Crypto', grp='CRYPTO', level='simple', tag='tested', hold='2–10 days', stop_pct=25,
                   test=dict(period='2018–2026', n=219, win=69, avg=0.68, worst=-26.1, entry='next daily open', cost_pct=0.2, at2=dict(avg=-1.12, win=62), universe='15 biggest coins',   # at2: the same 219 stored trades with 2% taken off
                             base=dict(avg=0.88, win=47, what='any of these coins on any day and holding 7 days'), years=9, episodes=219,
                             caveats=['Re-run and stored on 23 Dec 2026 with the engine\'s own rule (wolf-tech/crypto-replay-2018-2026.json): 219 trades, 69% won, +0.68% a trade at 0.2% costs. With 2% costs (1% to buy and 1% to sell, as on eToro) the same trades lost 1.12% on average. Earlier published results (273 trades, +3.0% and 190 trades, +1.5%) were not stored.',
                                      'Buying any of these coins on any day and holding 7 days gave +0.88% a trade (47% won), and +1.56% on days when the rule was switched on. The rule wins more often but earned less on average.',
                                      'Losing years: 2018, 2024 and 2026.',
                                      'Only 15 coins that are big today: coins that died are missing.']),
                   risk=['Safety stop 25%. Coins trade all night and weekend; a fast fall can pass the stop.']),
    'intense': dict(name='INTENSE BUY', grp='ETF', level='simple', tag='too_few', hold='1–3 months', stop_pct=None, no_stop=True,
                    test=dict(period='2004–2026', n=10, win=90, avg=8.0, worst=None, entry='next day open', cost_pct=0.2, universe='QQQ after a market crash',
                              caveats=['Only about 10 crashes in 22 years: far too few for a win probability.']),
                    risk=['No stop-loss by design: after a crash the price can fall much further first.']),
    'tps': dict(name='WOLF 90', grp='ETF', level='simple', tag='tested', hold='2–5 days', stop_pct=None, no_stop=True,
                test=dict(period='2005–2026', n=TPS['QQQ'][0], win=TPS['QQQ'][1], avg=TPS['QQQ'][2], avg_reserved=0.23, worst=TPS['QQQ'][3], entry='next day open', cost_pct=0.2, universe='QQQ (SPY, SMH, XLK run the same rule)',
                          base=dict(avg=-0.06, win=52, what='QQQ on any day and holding 3 days'), years=22, episodes=391, dip='12% to 24%',
                          per_symbol={k: dict(n=v[0], win=v[1], avg=v[2], worst=v[3]) for k, v in TPS.items()},
                          caveats=['84% and +0.88% are from the independent re-test (19 Dec 2026) and count only the money that was used. On the whole amount set aside the average is about +0.23% per trade.',
                                   'The trade count (391) is from the engine\'s own run on QQQ 1999–2026; the re-test 2005–2026 did not store its count.',
                                   'SPY and QQQ signals come at almost the same time: they are not two independent bets.']),
                risk=['No stop-loss: the ladder buys more on every lower close. Deepest dip inside a trade in the tests: about −12% to −24%.']),
    # hold, measured 25 Dec 2026 (tests/hold4h.py on the same walk as the re-test, 3,895 two-star trades): median 19 candles = 11 calendar days, middle half 7 to 15 days;
    # 62% ended by the sell signal, 33% by the 30-candle limit, 5% by the stop. Three stars has the same exits.
    '4h': dict(name='Trend 4h', stars=3, grp='STOCK', level='advanced', tag='tested', hold='about 1 to 2 weeks', stop_pct=20,
               # 23 Dec 2026: re-test at a price a user can get (tests/stop4hb_backtest.py: next 4h open, 0.2% cost, 293 stocks, 730 days of 1h candles). The earlier figures
               # (1,025 trades, 65%, +2.0%) were counted at the close of the signal candle itself. 28 Dec 2026: counted again on 4-hour candles cut right in summer time too
               # (before: 1,258 trades, 62%, +1.55%).
               test=dict(period='about 2 years (2024–2026)', n=876, win=60, avg=0.67, worst=-34.6, base=dict(avg=0.82, win=None, what='any of these stocks at any moment and holding as long'), years=2.7, episodes=23, entry='next 4h open', cost_pct=0.2, universe='293 stocks',
                         caveats=[SURV, 'Only about 2 years of 4-hour data: about 23 separate market periods.', 'Buying the same stocks at any moment for the same time gave about +0.82% a trade in these 2 years.']),
               risk=['Safety stop 20%. In a gap the loss can be bigger.']),
    '4hb': dict(name='Trend 4h', stars=2, grp='STOCK', level='advanced', tag='too_few', hold='about 1 to 2 weeks', stop_pct=20,
                # 23 Dec 2026: the sample was never written down (57%, +1.1%). Re-test, same run as the three-star rule: 3,895 trades at the next 4h open.
                test=dict(base=dict(avg=0.82, win=None, what='any of these stocks at any moment and holding as long'), years=2.7, period='about 2 years (2024–2026)', n=2805, win=57, avg=1.08, worst=-42.3, entry='next 4h open', cost_pct=0.2, universe='293 stocks',
                          caveats=[SURV, 'Only about 2 years of 4-hour data, one rising market period: not enough to act on.', 'Buying the same stocks at any moment for the same time gave about +0.82% a trade in these 2 years.']),
                risk=['Safety stop 20%. In a gap the loss can be bigger.']),
    '30m': dict(name='Scalp 30m', stars=3, grp='STOCK', level='pro', tag='paused', paused_since='2026-12-10', hold='about 1 trading day', stop_pct=10,
                test=dict(period='60 days only', n=828, win=59, avg=0.36, worst=None, entry='close of the signal candle', cost_pct=0.2, universe='267 stocks',
                          caveats=['Only 60 days of data: this is one short market period, not a test over years.', SURV]),
                risk=['Paused since 10 Dec 2026: 85 BUY alerts in one day and a live record far below the test.']),
    '30mb': dict(name='Scalp 30m', stars=1, grp='STOCK', level='pro', tag='paused', paused_since='2026-12-10', hold='about 1 trading day', stop_pct=10,
                 test=dict(period='60 days only', n=None, win=53, avg=0.3, worst=None, entry='close of the signal candle', cost_pct=0.2, universe='app stock list',
                           caveats=['The number of test trades was never written down.', 'Only 60 days of data.']),
                 risk=['Paused since 10 Dec 2026.']),
    '8h': dict(name='Crypto 8h', grp='CRYPTO', level='pro', tag='too_few', hold='2–3 weeks', stop_pct=25,
               test=dict(period='June 2025 to October 2026', n=75, n_indep=9, win=56, avg=0.85, worst=-27.0, entry='next 8h open', cost_pct=2.0, universe='coins in the app', years=1.3, episodes=9, base=dict(avg=-4.44, win=None, what='any of these coins at any moment with the same selling rule'),
                         caveats=['Experimental. Counted again on 28 Dec 2026: 75 trades in only 9 separate periods, far too few to judge.', 'The first test (451 trades on 89 signal days, 2020–2026, 2% cost) said 54% and +4.9%, with a loss in 2025; the lower count is shown.']),
               risk=['Safety stop 25%. Coins trade all night and weekend.']),
}
# ---- models whose rules are in the private engine. These are the public facts of the independent re-test (research-validity review, 19 Dec 2026:
# daily data 2005–2026, bought at the NEXT day's open, 0.15% cost). Used when models.json does not carry the fields itself.
PRIVATE = {
    'plus': dict(name='Bounce Plus', grp='STOCK', tag='tested', stop_pct=8, test=dict(period='2005–2026', n=None, win=68, avg=0.24, worst=-22.0, caveats=['With 0.3% cost the average falls to about +0.09%.', 'Lost money in 2022.'])),
    'dip': dict(name='Trend Dip Reversion', grp='STOCK', tag='tested', stop_pct=None, test=dict(period='2005–2026', n=None, win=65, avg=0.54, worst=-41.0, caveats=['Lost money in 2022.']),
                risk=['Stop 3×ATR under the entry. In a gap the loss can be much bigger (worst −41% in the test).']),
    'etfr': dict(name='ETF RSI Pullback', grp='ETF', tag='tested', stop_pct=8, test=dict(period='2005–2026', n=None, win=70, avg=0.15, worst=None, caveats=['With 0.3% cost the average is about zero.'])),
    'snap': dict(name='Index Snapback', grp='ETF', tag='too_few', stop_pct=8, test=dict(period='2005–2026', n=None, n_days=74, win=70, avg=0.57, worst=-8.2, caveats=['Only 74 signal days in 22 years.'])),
    'flush': dict(name='Market Flush Rebound', grp='STOCK', tag='shadow', stop_pct=8, test=dict(period='2005–2026', n=None, win=66, avg=0.06, worst=-17.8, caveats=['About zero after costs (−0.09% with 0.3% cost), so it sends no BUY: signals are only logged.'])),
    'cbs': dict(name='BTC/ETH Snapback', grp='CRYPTO', tag='too_few', stop_pct=15, test=dict(period='2017–2026', n=122, win=48, avg=1.27, worst=-17.0, entry='next daily open', cost_pct=2.0, years=9, episodes=82, base=dict(avg=-0.6, win=None, what='BTC or ETH on any day and holding as long'),
                          caveats=['Counted again on 28 Dec 2026, separately from the first test: 122 trades. With so few trades the average can still be zero by chance (likely range −0.8% to +3.3%).', 'The first test said 55% and +2.2%; its trades were never stored, so the lower count is shown.'])),
    'wash': dict(name='Momentum Washout 4H', grp='STOCK', tag='too_few', stop_pct=10, test=dict(period='2024–2026', n=423, n_indep=23, win=58, avg=0.68, worst=-26.7, entry='next 4h open', cost_pct=0.2, years=2.5, episodes=23, base=dict(avg=0.06, win=None, what='any of these stocks at any moment with the same selling rule'),
                          caveats=['Other stocks bought at the same moments gave about +0.9%: the choice of the stock added nothing.', 'Experimental. Counted again on 28 Dec 2026, separately from the first test: 423 trades in only 23 separate periods. The average can still be zero by chance (likely range −0.5% to +1.9%).', 'The first test said 65% and +1.48%; its trades were never stored, so the lower count is shown.'])),
    'hermes': dict(name='Hermes', grp='STOCK', tag='too_few', stop_pct=15, label='3-year test only',
                   test=dict(period='2024–2026', n=922, n_indep=23, win=89, avg=0.27, worst=-15.2, entry='limit 1% under the setup', cost_pct=0.2, years=2.5, episodes=23, base=dict(avg=-0.06, win=None, what='any of these stocks at any moment with the same selling rule'),
                             caveats=['3-year test only, counted again on 28 Dec 2026: 922 trades in 23 separate periods. The figures shown before (82%, +0.45%, 5,597 trades) mixed two different tests.',
                                      'None of these periods was a real crash (like 2008 or 2020). A 20-year daily version of the same idea lost money: 82% won, but the average was −0.50% per trade, and −1.2% per trade in 2008 and 2020.',
                                      'The high win rate comes from selling early (+1%). Losses are rare but large (stop −15%), and all stocks lose together.', SURV]),
                   risk=['Small wins, rare big losses: target +1%, stop −15%. One bad week can take the gains of many months.']),
}
for _k, _v in PRIVATE.items():
    _t = _v['test']; _t.setdefault('entry', 'next day open'); _t.setdefault('cost_pct', 0.15)
    if _k in ('plus', 'dip', 'etfr', 'snap', 'flush'): _t['retest'] = '2026-12-19'   # independent re-test of the live rules (research-validity review)
    if _v['grp'] == 'STOCK' and SURV not in _t['caveats']: _t['caveats'].append(SURV)
    _v.setdefault('risk', [f"Safety stop {_v['stop_pct']}%. In a gap the loss can be bigger."] if _v.get('stop_pct') else [])
ORDER = ['swing', 'tps', 'crypto', 'intense', 'hermes', 'plus', 'etfr', 'snap', 'dip', 'cbs', 'flush', 'wash', '4h', '4hb', '8h', '30m', '30mb']

def J(p, d=None):
    try: return json.load(open(p))
    except Exception: return d

def live_block(n, w, s, n_open=0, since=None, by=None, src=''):
    """Live record: counts first. win / avg are given, but enough=False (fewer than MIN_LIVE closed) tells the app to grey them out."""
    o = dict(n=int(n), n_open=int(n_open), won=int(w), win=round(100 * w / n) if n else None, avg=round(s / n, 2) if n else None, since=since, enough=bool(n >= MIN_LIVE), src=src)
    o['note'] = ('No closed live trade yet.' if not n else f"{n} closed: too few to judge yet (needs {MIN_LIVE})." if n < MIN_LIVE else f"{n} closed live trades.")
    if by: o['by_exit'] = by
    return o

def build(DD):
    mj = J(os.path.join(DD, 'models.json'), {}) or {}; jr = J(os.path.join(DD, 'journal.json'), {}) or {}
    m4 = J(os.path.join(DD, 'm4.json'), {}) or {}; pp = J(os.path.join(DD, 'paper.json'), {}) or {}; dp = J(os.path.join(DD, 'dip.json'), {}) or {}
    M = {}
    for k, v in PUBLIC.items(): M[k] = dict(json.loads(json.dumps(v)), key=k, engine='public')
    pm = mj.get('models') or {}
    for k, v in PRIVATE.items():
        o = dict(json.loads(json.dumps(v)), key=k, engine='private'); x = pm.get(k) or {}
        if x.get('status') in TAGS:   # the private engine publishes its own registry fields: they win over the fallback table
            o['tag'] = x['status']; o['name'] = x.get('name', o['name'])
            for a in ('win', 'avg', 'worst'):
                if x.get(a) is not None: o['test'][a] = x[a]
            for a in ('period', 'n', 'n_days', 'n_indep'):
                if x.get(a) is not None: o['test'][a] = x[a]
            if x.get('caveats'): o['test']['caveats'] = list(x['caveats'])
            if x.get('risk'): o['risk'] = list(x['risk'])
        for a in ('hold', 'freq'):
            if x.get(a): o[a] = x[a]
        if x.get('shadow'): o['tag'] = 'shadow'
        M[k] = o
    # ---------------- live records (counts first)
    rec = mj.get('rec') or {}; tr = mj.get('trades') or []
    for k in PRIVATE:
        r = rec.get(k) or {}; n = r.get('n', 0)
        M[k]['live'] = live_block(n, r.get('w', 0), r.get('sum', 0.0), sum(1 for t in tr if t.get('m') == k and t.get('status') == 'open'), mj.get('since'),
                                  {a: r.get(a, 0) for a in ('target', 'stop', 'time', 'rule')} if n else None, 'models.json rec')
        p = (pp.get('rec') or {}).get(k)
        if p and p.get('n'): M[k]['paper'] = dict(n=p['n'], won=p.get('w'), avg=p.get('avg'), enough=bool(p['n'] >= MIN_LIVE), src='Alpaca paper account (no real money)')
    jrec = jr.get('rec') or {}
    jo = {}
    for v in (jr.get('open') or {}).values():
        for k_ in [v.get('tf')] + list(v.get('also', [])): jo[k_] = jo.get(k_, 0) + 1   # a twin trade is open for both models that made it
    if not jrec:   # journal written by the old journal.py: merge the twin rows (4h + 4hb, 30m + 30mb) first, then count
        import journal as JN
        cl = JN.merge([dict(c) for c in (jr.get('closed') or []) if c.get('tf') and c.get('t') and 'at' in c], None)
        for c in cl: c.setdefault('exit', JN.EXIT.get(c.get('why'), 'rule'))
        jrec = JN.record(cl)
    for k in ('4h', '4hb', '30m', '30mb', '8h', 'tps'):
        r = jrec.get(k) or {}
        M[k]['live'] = live_block(r.get('n', 0), r.get('w', 0), r.get('sum', 0.0), jo.get(k, 0), jr.get('start_ts') or jr.get('start'), r.get('by'), 'journal.json (model signals at candle close, 0.2% cost; not real orders)')
    for k, kind in (('swing', 'stocks'), ('crypto', 'coins'), ('intense', 'intense')):
        cl = [c for c in (m4.get('closed') or []) if c.get('kind') == kind and not c.get('past')]
        by = {}
        for c in cl: by[c.get('why', '?')] = by.get(c.get('why', '?'), 0) + 1
        no = sum(1 for p in (m4.get('open') or {}).values() if p.get('kind', 'stocks') == kind and p.get('entry') is not None) if kind != 'intense' else int(bool((m4.get('intense') or {}).get('open')))
        M[k]['live'] = live_block(len(cl), sum(c['r'] > 0 for c in cl), sum(c['r'] for c in cl), no, m4.get('start'), by or None, 'm4.json closed (past=false)')
    # the replay rows of INTENSE BUY are the whole test: count them, do not quote a hard-coded number
    it = [c for c in (m4.get('closed') or []) if c.get('kind') == 'intense' and c.get('past')]
    if len(it) >= 5:
        M['intense']['test'].update(n=len(it), win=round(100 * sum(c['r'] > 0 for c in it) / len(it)), avg=round(sum(c['r'] for c in it) / len(it), 1), worst=min(c['r'] for c in it), src='m4.json replay rows')
    # shadow rules that only keep a log
    if dp.get('backtest'):
        b = dp['backtest']; s = dp.get('summary') or {}
        M['wolfdip'] = dict(key='wolfdip', name='WOLF Dip', engine='public', grp='STOCK', tag='shadow', stop_pct=None,
                            test=dict(period=str(b.get('period', '')).replace('-', '–'), n=b.get('trades'), win=b.get('win'), avg=b.get('avg'), worst=None, entry='next day open', cost_pct=0.2, caveats=[SURV, 'Shadow only: no alerts, no money.']),
                            risk=[], live=live_block(s.get('closed') or 0, s.get('won') or 0, (s.get('avg_r') or 0) * (s.get('closed') or 0), s.get('open') or 0, dp.get('start'), None, 'dip.json'))
    tt = (mj.get('trend_rec') or {})
    if tt.get('test'):
        M['trend'] = dict(key='trend', name='WOLF Trend', engine='private', grp='STOCK', tag='shadow', stop_pct=None, hold=tt['test'].get('hold'),
                          test=dict(period=None, n=None, win=tt['test'].get('win'), avg=None, pf=tt['test'].get('pf'), worst=None, caveats=['Shadow only. Wins less than half the time by design (few big winners).', SURV]),
                          risk=[], live=live_block(tt.get('n') or 0, round((tt.get('win') or 0) * (tt.get('n') or 0) / 100), (tt.get('avg') or 0) * (tt.get('n') or 0), tt.get('open') or 0, tt.get('since'), None, 'models.json trend_rec'))
    for k, o in M.items():
        t = o['test']; n = t.get('n_indep') or t.get('n_days') or t.get('n')
        t['n_known'] = n is not None                             # False: the test never stored its sample size -> the app writes "sample size not recorded"
        t['small'] = bool(n is not None and n < MIN_TEST)        # True: the app greys the win rate out and writes "small sample"
        t['kind'] = 'past-price test (simulation)'
        o['tag_text'] = o.get('label') or TAGS[o['tag']]
        o['no_stop'] = bool(o.get('no_stop') or (o.get('stop_pct') is None and k in ('tps', 'intense')))
        o['why'] = why_watch(o); o['buy'] = o['why'] is None   # may this rule say BUY NOW / send a BUY alert; otherwise it is shown as "take a look"
        o['paused'] = o['tag'] == 'paused'; o['alerts'] = o['tag'] in ('tested', 'too_few')   # shadow and paused models send no BUY
        lv = o.get('live') or {}
        vs = None   # live against test, only once the live record is big enough
        if lv.get('enough') and lv.get('win') is not None and t.get('win') is not None:
            vs = 'lower' if (lv['win'] <= t['win'] - 10 or (lv.get('avg') or 0) < 0 <= (t.get('avg') or 0)) else 'higher' if lv['win'] >= t['win'] + 10 else 'similar'
        if lv: lv['vs_test'] = vs
        if vs == 'lower': lv['note'] = f"{lv['n']} closed live signals: {lv['win']}% closed in profit, average {lv['avg']:+g}%. Much lower than the test ({t['win']}%)."
        o['line'] = line(o); o['live_line'] = lv.get('note', '')
    order = [k for k in ORDER if k in M] + [k for k in M if k not in ORDER]
    return dict(v=1, rev=REV, at=W.iso_utc(), min_live=MIN_LIVE, min_test=MIN_TEST, tags=TAGS, order=order, models=M,
                gap_radar=dict(kind='information, not a signal', period='2005–2026', universe='977 stocks', n=3024, win=52, avg=4.9, hold='up to 40 trading days', stop_pct=20,
                               ai=dict(n=317, avg=11.4), random_avg=2.2, caveats=['About half of the jumps fall back.', SURV, 'The AI-stock number (+11.4%, 317 cases) comes from a few very large winners of the last years.']),
                note=NOPROMISE + ' Model rules are private; this file holds outputs only.',
                src=dict(models=mj.get('at'), journal=jr.get('at'), m4=m4.get('at'), paper=pp.get('at')))

def line(o):
    """One honest sentence per model, built from the numbers above (so text and numbers can never disagree)."""
    t = o['test']; p = []
    if o['tag'] == 'paused': p.append('Paused')
    if o['tag'] == 'shadow': p.append('Shadow only, no alerts')
    s = 'Past-price test' + (f" {t['period']}" if t.get('period') else '')
    if t.get('n'): s += f", {t['n']:,} trades"
    elif t.get('n_days'): s += f", {t['n_days']} signal days"
    else: s += ', sample size not recorded'
    if t.get('n_indep'): s += f" in about {t['n_indep']} separate periods"
    p.append(s)
    few = t.get('n') is not None and t['n'] < 30   # judge 23 Dec 2026: "90% won" from 10 trades is not a win rate
    if few: p.append('too few trades for a win rate or an average')
    if not few and t.get('avg') is not None: p.append(f"average {t['avg']:+g}% a trade after {t.get('cost_pct', 0.2):g}% costs" + (f", {t['at2']['avg']:+g}% after 2% costs (1% to buy, 1% to sell, as on eToro)" if t.get('at2') else ''))   # 29 Dec 2026: the cost has a number; a coin rule also says what is left at 2%
    if not few and t.get('win') is not None: p.append(f"{t['win']}% closed in profit")
    if t.get('worst') is not None: p.append(f"worst {t['worst']:g}%")
    if t.get('small'): p.append('small sample')
    return ' · '.join(p) + '. ' + NOPROMISE

def instruments(DD, ENG):
    """Per symbol: what it is and which warning it needs. Plain stocks are not listed (default)."""
    seen = {}
    for f in ('symbols.txt', 'm4_symbols.txt', 'ai_symbols.txt'):
        p = os.path.join(ENG, f)
        if not os.path.exists(p): continue
        for y in open(p).read().split():
            if y.startswith('#'): continue
            seen.setdefault(y.replace('20947', '').replace('-USD', '').replace('^', ''), y)
    for y, s in (('^VIX', 'VIX'), ('^TNX', 'US10Y'), ('DX-Y.NYB', 'DXY'), ('CL=F', 'OIL')): seen.setdefault(s, y)
    for s in ('DXY',): seen[s] = '^' + s   # the dollar index is a level, whatever its Yahoo name
    items = {}
    for s, y in sorted(seen.items()):
        o = W.instrument(s, y)
        if o['type'] != 'stock': items[s] = {k: v for k, v in o.items() if v not in (None, [], '')}
    return dict(v=1, at=W.iso_utc(), default=dict(type='stock', tradable=True, hours='us', flags=[], risk=[]), gap_note=W.RISK_TEXT['gap'], items=items)

def main(DD, ENG=None):
    ENG = ENG or os.path.dirname(os.path.abspath(__file__))
    c = build(DD); json.dump(c, open(os.path.join(DD, 'claims.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    i = instruments(DD, ENG); json.dump(i, open(os.path.join(DD, 'instruments.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('claims', len(c['models']), 'models ·', {k: v['tag'] for k, v in c['models'].items()}, '· instruments', len(i['items']))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
