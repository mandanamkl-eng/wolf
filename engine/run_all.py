# -*- coding: utf-8 -*-
"""WOLF cloud engine: python3 run_all.py tickers.txt [workers]  -> out/<T>.json (trimmed reports), out/_index.json, out/_market.json"""
import json, os, subprocess, sys, time, concurrent.futures as cf
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out'); os.makedirs(OUT, exist_ok=True)
PY = sys.executable
CRYPTO = {'BTC','ETH','SOL','XRP','ADA','DOGE','BNB','AVAX','LINK','DOT','LTC'}
def trim(d):
    ch = d.get('chart') or {}
    if ch.get('weekly'): ch['weekly'] = ch['weekly'][-156:]
    pr = d.get('profile') or {}
    if pr.get('news'): pr['news'] = pr['news'][:8]
    if pr.get('summary'): pr['summary'] = pr['summary'][:600]
    return d
import signal
T0 = time.time(); BUDGET = float(os.environ.get('WOLF_BUDGET', '4800'))   # seconds for the whole run
def _run(sym):
    # own process group + hard kill: a stuck network call can never block the run
    p = subprocess.Popen([PY, os.path.join(H, 'analyze.py'), sym, '10000'], cwd=H, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
    try: out, err = p.communicate(timeout=90); return p.returncode, err or ''
    except subprocess.TimeoutExpired:
        try: os.killpg(p.pid, signal.SIGKILL)
        except Exception: pass
        try: p.communicate(timeout=5)
        except Exception: pass
        return -9, 'timeout'
def one(t):
    if time.time() - T0 > BUDGET: return t, None
    time.sleep(0.8)
    sym = t + '-USD' if t in CRYPTO else t
    f = os.path.join(H, f'report_{sym}.json')
    try:
        if os.path.exists(f): os.remove(f)
        rc, err = _run(sym)
        if (rc != 0 or not os.path.exists(f)) and 'Rate limited' in err and time.time() - T0 < BUDGET:
            time.sleep(30); rc, err = _run(sym)
        if rc != 0 or not os.path.exists(f): return t, None
        d = json.load(open(f, encoding='utf-8')); d['t'] = t; d['sym'] = sym; d['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
        d = trim(d); json.dump(d, open(os.path.join(OUT, f'{t}.json'), 'w'), ensure_ascii=False, allow_nan=False)
        os.remove(f); return t, os.path.getsize(os.path.join(OUT, f'{t}.json'))
    except Exception: return t, None
if __name__ == '__main__':
    ts = [x.strip().upper() for x in open(sys.argv[1]) if x.strip()]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    if '--missing' in sys.argv: ts = [t for t in ts if not os.path.exists(os.path.join(OUT, f'{t}.json'))]
    t0 = time.time(); ok = {}
    with cf.ThreadPoolExecutor(W) as ex:
        futs = [ex.submit(one, t) for t in ts]
        for fu in cf.as_completed(futs):
            t, sz = fu.result()
            if sz: ok[t] = sz
            print(f'{t}: {sz}', flush=True)
    idx = dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), n=len(ok), tickers=sorted(ok)); json.dump(idx, open(os.path.join(OUT, '_index.json'), 'w'))
    try:
        import yfinance as yf
        d = yf.download(['^VIX', 'SPY', 'QQQ', 'BTC-USD'], period='1y', auto_adjust=True, progress=False)['Close'].dropna(how='all')
        vix = float(d['^VIX'].dropna().iloc[-1]); spy = d['SPY'].dropna(); qqq = d['QQQ'].dropna(); btc = d['BTC-USD'].dropna()
        m = dict(vix=round(vix, 1), spy=round(float(spy.iloc[-1]), 2), spy_from_high=round(100 * (float(spy.iloc[-1]) / float(spy.max()) - 1), 1), spy_vs_200=round(100 * (float(spy.iloc[-1]) / float(spy.rolling(200).mean().iloc[-1]) - 1), 1) if len(spy) >= 200 else None,
                 qqq_1d=round(100 * (float(qqq.iloc[-1]) / float(qqq.iloc[-2]) - 1), 2), btc=round(float(btc.iloc[-1])), btc_from_high=round(100 * (float(btc.iloc[-1]) / float(btc.max()) - 1)),
                 regime=('panic' if vix >= 30 else 'fear' if vix >= 20 else 'calm' if vix >= 13 else 'greed'), date=time.strftime('%Y-%m-%d %H:%M'))
        json.dump(m, open(os.path.join(OUT, '_market.json'), 'w'))
    except Exception as e: print('market', e)
    print(f'done {len(ok)}/{len(ts)} in {time.time()-t0:.0f}s')
