"""Turn alarm (owner 23 Dec 2026): closed candles only, one message per turn, daily must agree, only phones that asked and follow the name."""
import sys, os, json, types, numpy as np, pandas as pd
ENG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path.insert(0, ENG)
import turnalarm as T
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
# when a candle is finished
e = T._end
ok(str(e('2026-12-23 14:30', '4h', False)) == '2026-12-23 18:30:00+00:00', 'stock 4h candle ends 4 hours later')
ok(str(e('2026-12-23 18:30', '4h', False)) == '2026-12-23 21:00:00+00:00', 'the last stock candle of the day ends at the 16:00 New York close')
ok(str(e('2026-12-23 16:00', '4h', True)) == '2026-12-23 20:00:00+00:00', 'coin 4h candle')
ok(str(e(pd.Timestamp('2026-12-23'), '1d', False)) == '2026-12-23 21:00:00+00:00' and str(e(pd.Timestamp('2026-12-23', tz='America/New_York'), '1d', False)) == '2026-12-23 21:00:00+00:00', 'a daily stock candle is finished at the close of its own New York day')
ok(str(e('2026-12-23', '1d', True)) == '2026-12-24 00:00:00+00:00', 'a daily coin candle is finished at midnight UTC')
# the running candle is never counted: the same answer whatever the unfinished candle does
rng = np.random.default_rng(5); ix = pd.date_range('2026-06-01', periods=900, freq='4h', tz='UTC'); c = pd.Series(100 + np.cumsum(rng.normal(0, 1, 900)) + 8 * np.sin(np.arange(900) / 9), index=ix)
now = ix[-1] + pd.Timedelta(hours=1); a = T.turn(pd.DataFrame({'Close': c}), '4h', True, now=now); c2 = c.copy(); c2.iloc[-1] *= 1.5; b = T.turn(pd.DataFrame({'Close': c2}), '4h', True, now=now)
ok(a and b and a == b and a['at'] == ix[-2].strftime('%Y-%m-%d %H:%M'), 'running candle ignored: ' + str(a) + ' ' + str(b))
a3 = T.turn(pd.DataFrame({'Close': c}), '4h', True, now=ix[-1] + pd.Timedelta(hours=4)); ok(a3['at'] == ix[-1].strftime('%Y-%m-%d %H:%M'), 'a finished candle is counted')
ok(a['s'] == T.state(c.values[:-1]) and a['prev'] == T.state(c.values[:-2]) and a['s'] in (-1, 0, 1), 'state and the one before come from the engine cycle code on closed candles')
ok(T.turn(pd.DataFrame({'Close': c.iloc[:300]}), '4h', True) is None, 'too little history: no state')
# messages
it = lambda s4, p4, sd: {'tf': {'4h': {'turn': {'s': s4, 'prev': p4, 'at': '2026-12-23 16:00'}}, '1d': {'turn': {'s': sd, 'prev': sd, 'at': '2026-12-22 00:00'}}}}
items = {'UP': it(1, 0, 1), 'DN': it(-1, 1, -1), 'OLD': it(1, 1, 1), 'AGAINST': it(1, 0, -1), 'MIXED': it(0, 1, 1), 'DAYFLAT': it(1, -1, 0), 'NONE': {'tf': {}}}
m = T.msgs(items, []); keys = [k for k, _ in m]
ok(keys == ['UP|turn|up|2026-12-23 16:00', 'DN|turn|down|2026-12-23 16:00'], 'only a fresh 4h turn with the daily behind it: ' + str(keys))
ok(T.msgs(items, keys) == [], 'one message per turn')
txt = ' '.join(x['title'] + ' ' + x['body'] for _, x in m)
ok('turned up' in txt and 'turned down' in txt and 'You decide' in txt and 'not a buy signal' in txt and 'not a sell signal' in txt and not any(w in txt for w in ('BUY', 'SELL', 'Buy ', 'Sell ')), 'says what happened, never an order: ' + txt)
ok(all(x['kind'] == 'look' and x['turn'] in ('up', 'down') and '?turn=' in x['url'] and x['url'].endswith('#' + x['sym']) for _, x in m), 'opens the symbol with the note')
# routing (owner 25 Dec 2026): only a phone that switched the alarm on; AI stocks, coins and the names it follows; at most 3 a run; never in the shared inbox
src = open(os.path.join(ENG, 'notify.py')).read(); fn = src[src.index('def webpush_all'):src.index('\nnew = []')]
got = []; pw = types.ModuleType('pywebpush'); pw.webpush = lambda subscription_info, data, **k: got.append((subscription_info['endpoint'], json.loads(data))); pw.WebPushException = Exception; sys.modules['pywebpush'] = pw
subs = [dict(id='a', dev='da', sub={'endpoint': 'on+follows'}, pos=[], fav=['UP', 'DN', 'X1', 'X2'], np={'turn': True}), dict(id='b', dev='db', sub={'endpoint': 'on, other names'}, pos=[], fav=['KO'], np={'turn': True}),
        dict(id='c', dev='dc', sub={'endpoint': 'off'}, pos=[], fav=['UP'], np={}), dict(id='d', dev='dd', sub={'endpoint': 'old app'}, pos=None, fav=['UP'], np=None)]
import urllib.request, io
class R(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): pass
urllib.request.urlopen = lambda rq, timeout=0: R(json.dumps({'subs': subs}).encode())
os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p'); g = {'os': os, 'json': json, 'urllib': urllib, 'sys': sys, 'access': lambda: ({'da', 'db', 'dc', 'dd'}, True), 'no_id': len, 'own_only': lambda s, m: False}; exec(fn, g)
four = [x for _, x in T.msgs({k: it(1, 0, 1) for k in ('UP', 'DN', 'X1', 'X2')}, [])]
ok(all(x['grp'] is None for x in four), 'a name that is neither an AI stock nor a coin has no group')
scope = [x for _, x in T.msgs({'NVDA': it(1, 0, 1), 'BTC': dict(it(-1, 1, -1), sym='BTC-USD', inst='crypto'), 'KO': it(1, 0, 1)}, [])]
ok([(x['sym'], x['grp']) for x in scope] == [('NVDA', 'ai'), ('BTC', 'coin'), ('KO', None)] and 'NVDA' in T.ai_names() and len(T.ai_names()) >= 40, 'AI stocks come from ai_symbols.txt, coins from the price source: ' + str([(x['sym'], x['grp']) for x in scope]))
got.clear(); g['webpush_all'](scope[:2]); e2 = sorted(e for e, d in got if d.get('turn'))
ok(e2 == ['on+follows', 'on+follows', 'on, other names', 'on, other names'], 'AI stocks and coins reach every phone that switched the alarm on, also off its watchlist; never a phone that did not: ' + str(e2))
got.clear(); g['webpush_all'](scope[2:]); ok(sorted(e for e, d in got if d.get('turn')) == ['on, other names'], 'any other name only on a phone that follows it')
got.clear()
g['webpush_all'](four + [dict(kind='buy', sym='KO', title='BUY KO', body='b', pid='KO|4h|x', lv='A')])
ends = [e for e, d in got if d.get('turn')]
ok(ends == ['on+follows'] * 3, 'turn alarm: only the phone that asked and follows the name, at most 3 in a run: ' + str(ends))
ok(sorted(e for e, d in got if d.get('kind') == 'buy') == sorted(s['sub']['endpoint'] for s in subs), 'other alerts are untouched')
ok("log_alerts([m for m in PUSH if not m.get('turn')] + YINBOX)" in src and "if e['grp']])] if m]" in src, 'a turn alarm is personal: not written to the shared inbox')
wk = open(os.path.join(ENG, 'push', 'worker.js')).read(); ok('turn: !!b.np.turn' in wk, 'the push server keeps the switch of each phone')
print(f'turn alarm: {P} passed, {F} failed'); sys.exit(1 if F else 0)
