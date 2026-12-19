# -*- coding: utf-8 -*-
"""The whole per-symbol path of elcaro.py (one_yf) on synthetic candles, no network: a stock, an index level and a WOLF 90 fund.
Guards the new data fields (ISO times with zone, hours label, rough forecast windows, no signals on index levels) and, above all,
that one_yf does not die silently: it swallows every error and returns None, which would empty the whole app.
python3 test_data_engine.py [engine dir]"""
import json, sys, os, numpy as np, pandas as pd, traceback, inspect
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import elcaro as E
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
rng=np.random.default_rng(7); NY='America/New_York'; END=pd.Timestamp('2026-12-17 16:00',tz=NY)
def frame(ix, vol=0.004):
    c=100*np.exp(np.cumsum(rng.normal(0,vol,len(ix)))); o=np.r_[c[0],c[:-1]]
    return pd.DataFrame({'Open':o,'High':np.maximum(o,c)*1.002,'Low':np.minimum(o,c)*0.998,'Close':c,'Volume':rng.integers(1e4,1e6,len(ix)).astype(float)},index=ix)
def intr(days, freq, ext=False):
    out=[]
    for d in pd.bdate_range(end=END.normalize().tz_localize(None), periods=days):
        a,b=('04:00','19:59') if ext else ('09:30','15:59'); out.append(pd.date_range(f'{d.date()} {a}', f'{d.date()} {b}', freq=freq, tz=NY))
    return out[0].append(out[1:])
class FakeT:
    def __init__(s, sym): s.sym=sym
    def history(s, period=None, interval='1d', start=None, prepost=False, auto_adjust=True):
        if interval=='1d': return frame(pd.bdate_range(end='2026-12-17', periods=1500, tz=NY), 0.02)
        days={'5m':30,'15m':60,'30m':60,'1h':480}[interval]; return frame(intr(days, {'5m':'5min','15m':'15min','30m':'30min','1h':'60min'}[interval], prepost))
E.yf.Ticker=FakeT
src=inspect.getsource(E.one_yf).replace("    except Exception as e:\n        return sym, None","    except Exception as e:\n        traceback.print_exc(); return sym, None")
E.__dict__['traceback']=traceback; exec(src, E.__dict__)
R = {}
for s in ('NVDA', '^VIX', 'QQQ'):
    sym, r = E.one_yf(s); R[s] = r
    ok(bool(r) and bool(r['tf']), s + ': one_yf returns data (no silent failure)')
    if r: json.dumps(r, allow_nan=False)
n, v, q = R['NVDA'], R['^VIX'], R['QQQ']
if n and v and q:
    ok(n['inst'] == 'stock' and v['inst'] == 'index' and q['inst'] == 'etf', 'instrument type written per symbol')
    ok(v['sig'] == {} and '4hb' in n['sig'] and '30mb' in n['sig'], 'an index level (VIX) gets charts but never a trade signal')
    ok(all(n['tf'][k]['hrs'] == 'ext' for k in ('1h', '2h', '3h', '4h')) and all(n['tf'][k]['hrs'] == 'reg' for k in ('5m', '15m', '30m', '1d', '1w')), 'chart frames say which hours they hold: 1h-4h with pre/after-market, the rest regular')
    ok(all(x['ts'].endswith('Z') and x['ts'][10] == 'T' for x in n['tf'].values()), 'every frame time is ISO with a zone')
    s4 = n['sig']['4hb']; ok(s4['tz'] == 'America/New_York' and s4['bar_ts'].endswith('-05:00') and (not s4.get('last') or s4['last']['ts'].endswith('-05:00')) and 'small' in s4, 'signal times carry the New York offset; small-sample flag present')
    fc = n['tf']['4h']['fc']; ok(fc['turns'] and all(t['lo'] < fc['px'] < t['hi'] and abs(t['lo'] / fc['step'] - round(t['lo'] / fc['step'])) < 1e-9 for t in fc['turns']) and fc['kind'].startswith('rough'), 'forecast: rough windows on round steps: ' + str(fc['turns'][:2]))
    ok(q['sig']['tps']['no_stop'] is True and q['sig']['tps']['tz'] == 'America/New_York' and (not q['sig']['tps'].get('last') or q['sig']['tps']['last']['ts'].endswith(':00-05:00')), 'WOLF 90: no-stop flag and close time of its day')
    ok(n['lv']['b4ts'].endswith('Z'), 'levels: ISO time of the 4h base')
print(f'data engine: {P} passed, {F} failed'); sys.exit(1 if F else 0)
