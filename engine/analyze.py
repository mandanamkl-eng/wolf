# -*- coding: utf-8 -*-
"""Value Investing System analyzer:  python3 analyze.py TICKER [CAPITAL_USD]
Takes any stock or crypto and computes (by code, not guesswork):
1) 10 years of price: yearly high/low/drawdown, 25%+ crashes, all-time high, distance from ATH, 200-week MA
2) Fundamentals: earnings, revenue, margin, debt, cash, free cash flow, ROE, share dilution, profitable years
3) Real value: Graham (ch. 11) + the company's own historical P/E -> blended; no earnings -> "speculative"
4) Buy steps specific to the asset (value + historical drawdowns + Fibonacci) and money per step
5) Risk score (0 safe ... 100 risky), today's verdict, sell prices, big holders
Analysis only; never trades. Leverage always X1."""
import sys, json, math, datetime as dt, warnings
import numpy as np, pandas as pd, yfinance as yf
import checks as CK
warnings.filterwarnings('ignore')
T = sys.argv[1].upper(); CAP = float(sys.argv[2]) if len(sys.argv) > 2 else 41000.0
BOND = 5.3   # a FIXED number of the tested rule, not today's yield (Aaa 6.06 in Nov 2026). With the real yield of each month the rule was no better: retest_value_yield.json, 30 Dec 2026
IS_CRYPTO = T.endswith('-USD')
tk = yf.Ticker(T)
# fetch everything slow in parallel (history, info, statements, news, holders, SEC, VIX/QQQ, short interest)
from concurrent.futures import ThreadPoolExecutor
import os as _os, time as _time
def _mkt(sym):
    # VIX / QQQ cached 1 hour in a shared file (one Yahoo call per hour instead of one per ticker)
    f = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'mkt_%s.pkl' % sym.replace('^', ''))
    try:
        if _os.path.exists(f) and _time.time() - _os.path.getmtime(f) < 3600: return pd.read_pickle(f)
        s_ = yf.Ticker(sym).history(period='10d')['Close'].dropna(); s_.to_pickle(f); return s_
    except Exception: return None
try:
    _HAS_SEC = (not T.endswith('-USD')) and T.upper().replace('.', '-') in json.load(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'cik.json')))
except Exception: _HAS_SEC = False
def _safe(fn):
    try: return fn()
    except Exception: return None
_pool = ThreadPoolExecutor(8)
_fut = dict(h=_pool.submit(lambda: tk.history(period='max', auto_adjust=True)), info=_pool.submit(lambda: tk.info),
            inc=_pool.submit(lambda: None if _HAS_SEC else _safe(lambda: tk.income_stmt)), bs=_pool.submit(lambda: None if _HAS_SEC else _safe(lambda: tk.balance_sheet)), cf=_pool.submit(lambda: None if _HAS_SEC else _safe(lambda: tk.cashflow)),
            news=_pool.submit(lambda: _safe(lambda: tk.news)), ins=_pool.submit(lambda: _safe(lambda: tk.insider_transactions)), ih=_pool.submit(lambda: _safe(lambda: tk.institutional_holders)), cal=_pool.submit(lambda: _safe(lambda: tk.calendar)),
            vix=_pool.submit(lambda: _mkt('^VIX')), qqq=_pool.submit(lambda: _mkt('QQQ')))
if not IS_CRYPTO:
    import sec10 as _sec10
    def _splits():   # the price source's own list: the prices are adjusted by exactly these
        s_ = _fut['h'].result()['Stock Splits']; return [(str(d.date()), float(x)) for d, x in s_.items() if x and x > 0]
    def _shares_now():
        i_ = _fut['info'].result() or {}; return i_.get('impliedSharesOutstanding') or i_.get('sharesOutstanding')
    _fut['sec'] = _pool.submit(lambda: _sec10.ten_years(T, _splits, _shares_now))   # no _safe: a failure must be seen below, not read as 'files no reports'
    def _short():
        import urllib.request
        rq = urllib.request.Request(f'https://api.nasdaq.com/api/quote/{T}/short-interest?assetClass=stocks', headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'})
        return json.load(urllib.request.urlopen(rq, timeout=8))['data']['shortInterestTable']['rows']
    _fut['short'] = _pool.submit(lambda: _safe(_short))
    def _subs():
        import urllib.request
        cik = json.load(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'cik.json')))[T.upper().replace('.', '-')][0]
        rq = urllib.request.Request(f'https://data.sec.gov/submissions/CIK{cik}.json', headers={'User-Agent': 'WOLF-app/1.0 (wolf-app@example.com)', 'Accept': 'application/json'})
        return json.load(urllib.request.urlopen(rq, timeout=15))
    _fut['subs'] = _pool.submit(lambda: _safe(_subs) if _HAS_SEC else None)
h = _fut['h'].result()
if h.empty: print(json.dumps({'t': T, 'error': 'No data found'}, ensure_ascii=False)); sys.exit(0)
c = h['Close'].dropna(); c = c[c.index >= c.index[-1] - pd.Timedelta(days=3660)]
px = float(c.iloc[-1]); years_data = round((c.index[-1] - c.index[0]).days / 365, 1)
try: info = _fut['info'].result() or {}
except Exception: info = {}
px_day = c.index[-1].date(); px_age, px_old = CK.price_status(px_day, dt.datetime.now(dt.timezone.utc).date(), IS_CRYPTO)   # the day the price is FROM, not the day this ran
fa = lambda x, n=2: None if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))) else round(float(x), n)

# ---------- 1) price history ----------
yearly = []
for y, g in c.groupby(c.index.year):
    if len(g) >= 40:
        yearly.append(dict(y=int(y), hi=fa(g.max()), lo=fa(g.min()), drop=round(float((g / g.cummax() - 1).min()) * 100)))
dd_med = float(np.median([r['drop'] for r in yearly])) if yearly else None
dd_worst = float(min(r['drop'] for r in yearly)) if yearly else None
# 25%+ crashes from peak (with recovery)
crashes = []; peak = float(c.iloc[0]); pk_i = 0; i = 1; v = c.values; idx = c.index
while i < len(v):
    if v[i] >= peak: peak = v[i]; pk_i = i; i += 1; continue
    if v[i] / peak - 1 <= -0.25:
        j = i; tr = i
        while j < len(v) and v[j] < peak:
            if v[j] < v[tr]: tr = j
            j += 1
        rec = j if j < len(v) else None
        crashes.append(dict(peak=str(idx[pk_i].date()), trough=str(idx[tr].date()), depth=round((v[tr] / peak - 1) * 100),
                            days_down=int((idx[tr] - idx[pk_i]).days), recovered=str(idx[rec].date()) if rec else None,
                            after_1y=round((v[min(tr + 252, len(v) - 1)] / v[tr] - 1) * 100) if tr + 252 < len(v) else None))
        if rec is None: break
        peak = v[rec]; pk_i = rec; i = rec + 1
    else: i += 1
ath = float(c.max()); ath_d = str(c.idxmax().date()); from_ath = round((px / ath - 1) * 100)
ma200w = fa(CK.ma200w(c))
hi1y = float(c.iloc[-252:].max()); lo2y = float(c.iloc[-504:].min())
fib = {r: hi1y - r * (hi1y - lo2y) for r in (0.382, 0.5, 0.618)}
_w = c[(c.index <= c.idxmax()) & (c.index >= c.idxmax() - pd.Timedelta(days=1100))]; cyc_lo = float(_w.min()); fib_cycle = {r: ath - r * (ath - cyc_lo) for r in (0.618, 0.786, 0.886)}

# ---------- 2) fundamentals ----------
F = {}
if not IS_CRYPTO:
    try:
        inc = _fut['inc'].result(); bs = _fut['bs'].result(); cf = _fut['cf'].result()
        if inc is None and _HAS_SEC:
            _sv = _fut.get('sec').result() if _fut.get('sec') else None
            if not (_sv and _sv.get('years')):   # foreign / IFRS filer: SEC gives nothing -> use Yahoo statements
                inc = _safe(lambda: tk.income_stmt); bs = _safe(lambda: tk.balance_sheet); cf = _safe(lambda: tk.cashflow)
        if inc is None: raise ValueError('no statements')
        def row(df, *names):
            for n in names:
                if n in df.index: return df.loc[n].dropna()
            return pd.Series(dtype=float)
        ni = row(inc, 'Net Income Common Stockholders', 'Net Income'); rev = row(inc, 'Total Revenue', 'Operating Revenue')
        sh = row(inc, 'Diluted Average Shares', 'Basic Average Shares'); ocf = row(cf, 'Operating Cash Flow'); capex = row(cf, 'Capital Expenditure')
        eq = row(bs, 'Stockholders Equity', 'Total Equity Gross Minority Interest'); debt = row(bs, 'Long Term Debt', 'Total Debt')
        yrs = sorted(ni.index)
        F['years'] = [dict(y=str(y.date())[:4], rev=fa(rev.get(y, np.nan) / 1e9, 2), ni=fa(ni.get(y) / 1e9, 2),
                           margin=fa(100 * ni.get(y) / rev.get(y), 1) if rev.get(y) else None,
                           fcf=fa((ocf.get(y, np.nan) + capex.get(y, 0)) / 1e9, 2), roe=fa(100 * ni.get(y) / eq.get(y), 1) if eq.get(y) else None,
                           debt=fa(debt.get(y, np.nan) / 1e9, 2), shares=fa(sh.get(y, np.nan) / 1e6, 0)) for y in yrs]
        F['profit_years'] = int((ni > 0).sum()); F['n_years'] = int(len(ni))
        if len(sh) >= 2 and sh.iloc[-1] > 0: F['dilution_pct'] = round(100 * (sh.loc[yrs[-1]] / sh.loc[yrs[0]] - 1)) if yrs[0] in sh and yrs[-1] in sh else None
    except Exception as e: F['note'] = f'Incomplete financial statements ({e.__class__.__name__})'
    pct = lambda k: fa(100 * info[k]) if info.get(k) is not None else None
    bn = lambda k: fa(info[k] / 1e9, 2) if info.get(k) is not None else None
    F.update(dict(mcap=bn('marketCap'), pe=fa(info.get('trailingPE'), 1), fpe=fa(info.get('forwardPE'), 1),
                  eps=fa(info.get('trailingEps')), feps=fa(info.get('forwardEps')), gm=pct('grossMargins'), om=pct('operatingMargins'),
                  roe=pct('returnOnEquity'), rev_g=pct('revenueGrowth'), eps_g=pct('earningsGrowth'),
                  cash=bn('totalCash'), debt=bn('totalDebt'), fcf=bn('freeCashflow'),
                  de=fa(info.get('debtToEquity'), 0), beta=fa(info.get('beta')), target=fa(info.get('targetMeanPrice')), n_analysts=info.get('numberOfAnalystOpinions'),
                  sector=info.get('sector'), industry=info.get('industry'), name=info.get('shortName') or T, earnings=None))
    if F.get('years'):
        last = F['years'][-1]
        if F.get('fcf') is None: F['fcf'] = last.get('fcf')
        if F.get('debt') is None: F['debt'] = last.get('debt')
        if F.get('roe') is None: F['roe'] = last.get('roe')
        if F.get('om') is None: F['om'] = last.get('margin')
    try:
        cal = _fut['cal'].result(); d0 = cal.get('Earnings Date') if isinstance(cal, dict) else None
        if d0: F['earnings'] = str(pd.Timestamp(d0[0] if isinstance(d0, (list, tuple)) else d0).date())
    except Exception: pass
    try:
        ih = _fut['ih'].result()
        if ih is None: raise ValueError('no holders')
        F['big_holders'] = [dict(name=str(r['Holder']), pct=fa(100 * r.get('pctHeld', 0), 1), date=str(pd.Timestamp(r['Date Reported']).date()),
                                 price_then=fa(float(c[c.index <= pd.Timestamp(r['Date Reported'])].iloc[-1])) if len(c[c.index <= pd.Timestamp(r['Date Reported'])]) else None)
                            for _, r in ih.head(6).iterrows()]
    except Exception: F['big_holders'] = []

# ---------- 2b) SEC 10-year ledger for ANY US filer (replaces Yahoo's 4 years) ----------
SEC = None; SECALL = {}   # SECALL: also when there are fewer than 4 yearly reports (a young company has no ten years, but it has a balance sheet)
if not IS_CRYPTO:
    try:
        SEC = _fut['sec'].result(); SECALL = SEC or {}
        if SEC and SEC.get('years') and len(SEC['years']) >= 4:
            yrs10 = [y for y in SEC['years'] if y.get('ni') is not None]
            if yrs10:
                F['years_yahoo'] = F.get('years'); F['years'] = [dict(y=y['y'], rev=y['rev'], ni=y['ni'], margin=y['margin'], fcf=y['fcf'], roe=y['roe'], debt=y['debt'], shares=y['shares'], eps=y['eps']) for y in yrs10]
                F['profit_years'] = int(sum(1 for y in yrs10 if y['ni'] > 0)); F['n_years'] = len(yrs10)
                shs = [y['shares'] for y in yrs10 if y.get('shares')]
                if len(shs) >= 2 and shs[0]: F['dilution_pct'] = round(100 * (shs[-1] / shs[0] - 1))
                F['source'] = 'SEC 10-K (%d years)' % len(yrs10); F['sec_name'] = SEC.get('name'); F['fin_currency'] = SEC.get('currency')
                if F.get('fcf') is None: F['fcf'] = yrs10[-1].get('fcf')
                if F.get('roe') is None: F['roe'] = yrs10[-1].get('roe')
                if F.get('om') is None: F['om'] = yrs10[-1].get('margin')
        else: SEC = None
    except Exception as e: SEC = None; SECALL = {'error': e.__class__.__name__}
    F['equity'] = SECALL.get('equity'); F['lender'] = CK.business(F.get('sector'), F.get('industry'), SECALL.get('lender'))
    F['de'], F['no_equity'] = CK.debt_ratio(F.get('de'), F.get('debt'), F['equity'])
    F['fund'] = CK.is_fund(info.get('quoteType'), F.get('sector'), F.get('n_years'), F.get('name'))
    if F['fund']:   # a gold or silver trust files yearly reports too: its 'profit' is the change of the metal's price
        for k_ in ('years', 'years_yahoo', 'n_years', 'profit_years', 'dilution_pct', 'fcf', 'de', 'debt', 'lender', 'no_equity'): F[k_] = None
# ---------- 3) real value ----------
V = None; how = []; mode = 'crypto' if IS_CRYPTO else 'fund' if F.get('fund') else 'speculative'
if not IS_CRYPTO and not F.get('fin_currency'): F['fin_currency'] = info.get('financialCurrency')
_steady = bool(F.get('n_years') and F['n_years'] >= 4 and F['profit_years'] >= F['n_years'] - 1 and F['years'][-1].get('ni') and F['years'][-1]['ni'] > 0)
_foreign = bool(F.get('fin_currency') and F['fin_currency'] != (info.get('currency') or 'USD'))
if not IS_CRYPTO and F.get('years') and _foreign:
    # profit in euro, yuan or yen against a price in dollars, and one US share can be 5 or 8 home shares: no value is honest here
    if _steady: mode = 'unclear'; F['unclear_why'] = 'cur'; how.append('Value unclear: the company reports in %s, the price is in %s -> no single real value' % (F['fin_currency'], info.get('currency') or 'USD'))
    else: how.append('No stable earnings -> no Graham value (speculative)')
elif not IS_CRYPTO and F.get('years'):
    if F.get('source', '').startswith('SEC') and sum(1 for y in F['years'] if y.get('eps') is not None) >= 4:
        eps_hist = [(y['y'], float(y['eps'])) for y in F['years'] if y.get('eps') is not None]
    else:
        E = [y for y in F['years'] if y['ni'] is not None and y['shares']]
        eps_hist = [(y['y'], y['ni'] * 1e9 / (y['shares'] * 1e6)) for y in E]
    eps_hist = [(y, e) for y, e in eps_hist if e <= px or any(z['y'] == y and z.get('eps') == e for z in (SEC or {}).get('years', []) if z.get('eps_raw') is not None)]   # a profit per share we worked out ourselves and that is larger than the price is not used
    pos = [e for _, e in eps_hist if e > 0]
    _newest = max([y['y'] for y in F['years'] if y.get('ni') is not None], default=None)
    if _steady and (len(eps_hist) < 4 or eps_hist[-1][0] != _newest):
        # profit every year, but the filings carry no profit per share (Visa files it per share class): not known is not the same as not stable
        mode = 'unclear'; F['unclear_why'] = 'noeps'; how.append('Value unclear: the yearly reports give no profit per share we can use -> no single real value')
    elif len(pos) >= 2 and eps_hist[-1][1] > 0:
        e3 = float(np.mean([e for _, e in eps_hist[-3:] if e > 0]))
        g = ((eps_hist[-1][1] / pos[0]) ** (1 / max(1, len(eps_hist) - 1)) - 1) * 100 if pos[0] > 0 else 0
        gG = min(max(g, 0), 15)
        vA = e3 * (8.5 + 2 * gG) * 4.4 / BOND; how.append(f'Graham ch.11: {vA:.0f}')
        # own historical P/E: monthly price / fiscal-year EPS
        m = c.resample('ME').last(); pes = []
        for d, p in m.items():
            fy = str(d.year - 1 if d.month >= 4 else d.year - 2)
            e = dict(eps_hist).get(fy)
            if e and e > 0: pes.append(p / e)
        if len(pes) >= 12:
            pem = float(np.median(pes)); vB = eps_hist[-1][1] * min(pem, 35); how.append(f'Historical P/E ({pem:.0f}x): {vB:.0f}')
            V = 0.5 * vA + 0.5 * vB
        else: V = vA
        mode = 'investable'
        F['eps_hist'] = {y: round(e, 2) for y, e in eps_hist}; F['eps_3y'] = round(e3, 2); F['eps_growth_pct'] = round(g, 1)
    elif len(eps_hist) >= 7 and sum(1 for _, e in eps_hist[-10:] if e > 0) >= 7:
        # Graham ch.11/15: for a company losing money NOW but profitable in >=7 of the last 10 years, value on the 7-year AVERAGE earnings, no growth credit
        e7 = float(np.mean([e for _, e in eps_hist[-7:]]))
        if e7 > 0:
            vA = e7 * 8.5 * 4.4 / BOND; how.append(f'Turnaround: 7-year average EPS {e7:.2f} x 8.5 (no growth) = {vA:.0f}')
            m = c.resample('ME').last(); pes = []
            for d, p in m.items():
                fy = str(d.year - 1 if d.month >= 4 else d.year - 2); e = dict(eps_hist).get(fy)
                if e and e > 0: pes.append(p / e)
            pem = float(np.median(pes)) if len(pes) >= 12 else 12.0; vB = e7 * min(pem, 15); how.append(f'Historical P/E (capped 15x): {vB:.0f}')
            V = 0.5 * vA + 0.5 * vB; mode = 'turnaround'
            F['eps_hist'] = {y: round(e, 2) for y, e in eps_hist}; F['eps_7y_avg'] = round(e7, 2)
        else: how.append('No stable earnings -> no Graham value (speculative)')
    else:
        how.append('No stable earnings -> no Graham value (speculative)')

# ---------- 3b) is this value RELIABLE? (17 Dec 2026 fix) ----------
# Graham's formula assumes steady earnings. It breaks on (a) cyclical companies at a cycle peak (MU 2026: EPS 74 vs a
# 10-year median of ~5) and (b) very fast growers (growth capped at 15%). There we compute every method and, if they
# disagree by more than 2.5x, show NO single value: mode 'unclear' with the honest range. Old ledger (data.json) no longer
# overrides the live number (it was frozen and made MU 'worth' 276 at a price of 761).
VRANGE = None; VMETH = {}
_ly = next((y for y in reversed((SEC or {}).get('years') or []) if y.get('ni') is not None), {})
if mode in ('investable', 'turnaround') and CK.tax_profit(_ly.get('ni'), _ly.get('tax')):
    F['unclear_why'] = 'tax'; F['tax_part'] = round(-_ly['tax'], 2); V = None; mode = 'unclear'
    how = ['Value unclear: %.2f of the %.2f billion profit of the last yearly report is a one-time tax booking -> no single real value' % (-_ly['tax'], _ly['ni'])]
if mode in ('investable', 'turnaround') and CK.eps_fits(eps_hist[-1][1], F.get('eps')) is None:
    F['unclear_why'] = 'nocheck'; V = None; mode = 'unclear'
    how = ['Value unclear: no profit number for the last 12 months to check the yearly report against -> no single real value']
if mode in ('investable', 'turnaround') and CK.eps_fits(eps_hist[-1][1], F.get('eps')) is False:
    F['eps_last_report'] = round(eps_hist[-1][1], 2); F['unclear_why'] = 'eps'; V = None; mode = 'unclear'
    how = ['Value unclear: profit per share %.2f in the last yearly report, %.2f in the last 12 months -> no single real value' % (eps_hist[-1][1], F['eps'])]
if mode in ('investable', 'turnaround') and F.get('eps_hist'):
    eh = list(F['eps_hist'].values()); last_e = eh[-1]; e10 = eh[-10:]
    pos10 = [e for e in e10 if e > 0]; loss10 = sum(1 for e in e10 if e <= 0)
    med10 = float(np.median(pos10)) if pos10 else None
    avg10 = float(np.mean(e10)) if len(e10) >= 5 else None
    try: VMETH['graham'] = round(float(vA), 2)
    except NameError: pass
    try: VMETH['own_pe'] = round(float(vB), 2)
    except NameError: pass
    feps = F.get('feps')
    if feps and feps > 0: VMETH['analyst_fwd'] = round(feps * 15, 2)          # next-year analyst EPS x 15 (market-average P/E)
    falls = sum(1 for a, b in zip(e10, e10[1:]) if a > 0 and b < a * 0.7)        # years where EPS fell 30%+
    cyclical = loss10 >= 1 or falls >= 2
    peak = bool(cyclical and med10 and last_e > 2.5 * med10)
    if cyclical and avg10 and avg10 > 0: VMETH['normal_10y'] = round(avg10 * 15, 2)   # Graham ch.13: cyclical -> average earnings x 15
    fast = bool(F.get('eps_growth_pct') and F['eps_growth_pct'] > 25 and loss10 == 0)
    vals = [v for v in VMETH.values() if v and v > 0]
    spread = max(vals) / min(vals) if len(vals) >= 2 else 1
    F['value_methods'] = VMETH; F['value_spread'] = round(spread, 1)
    if peak or spread > 2.5:
        VRANGE = [round(min(vals), 2), round(max(vals), 2)] if vals else None
        why_u = ('cyclical: earnings now %.1fx their 10-year median' % (last_e / med10)) if peak else ('very fast growth (%.0f%%/yr)' % F['eps_growth_pct']) if fast else 'the value methods disagree %.1fx' % spread
        how = ['Value unclear: ' + why_u + ' -> no single real value', 'Range of methods: ' + ', '.join('%s %s' % (k, f'{v:,.0f}') for k, v in VMETH.items())]
        V = None; mode = 'unclear'; F['unclear_why'] = 'peak' if peak else 'fast' if fast else 'spread'
_gap = CK.no_filings(_HAS_SEC, SECALL.get('error'), F.get('source'))
if _gap == 'nosec' and mode not in ('crypto', 'fund') or _gap and mode in ('investable', 'turnaround'):   # also not 'speculative: no stable earnings', we have not read them
    F['unclear_why'] = _gap; V = None; VRANGE = None; mode = 'unclear'
    how = ['Value unclear: the yearly reports (SEC) could not be read in this update -> no single real value' if _gap == 'nosec' else 'Value unclear: only a few years of numbers from another source, no yearly reports at the SEC -> no single real value']
REF = None
try:
    import os
    _p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data.json')
    if os.path.exists(_p):
        REF = next((o for o in json.load(open(_p)) if o['t'] == T and o.get('Vg')), None)
except Exception: REF = None
if REF: F['ledger_value'] = REF.get('Vg')   # kept for reference only (frozen); never overrides the live value
if mode == 'investable' and not F.get('source', '').startswith('SEC'):
    how.append('⚠️ Only 4 years of Yahoo data — less reliable than the 10-year ledger')
elif mode in ('investable', 'turnaround') and F.get('source'):
    how.append(F['source'])
# ---------- 4) steps and money ----------
if mode in ('investable', 'turnaround'):
    dmed = abs(dd_med or 12) / 100; dw = abs(dd_worst or 35) / 100
    fibs = [fib[0.382], fib[0.5], fib[0.618]]; hist = [hi1y * (1 - dmed), hi1y * (1 - (dmed + dw) / 2), hi1y * (1 - dw)]
    cap = [V * .9, V * .78, V * .67] if mode == 'investable' else [V * .7, V * .55, V * .45]
    steps = [min(cap[k], (fibs[k] + hist[k]) / 2) for k in range(3)]
    sell = [round(V * 1.5, 2), round(V * 2, 2)] if mode == 'investable' else [round(V * 1.0, 2), round(V * 1.3, 2)]; sell_note = 'Sell 1/3 at 1.5x value, 1/3 at 2x; hold the rest while the company stays excellent' if mode == 'investable' else 'Turnaround: sell half at the 7-year-average value, the rest at 1.3x; do not fall in love'
elif mode in ('unclear', 'fund'):
    # no trustworthy value -> levels from the stock's own price history only (Fibonacci of the last cycle + its usual drawdowns)
    dmed = abs(dd_med or 12) / 100; dw = abs(dd_worst or 35) / 100
    fibs = [fib[0.382], fib[0.5], fib[0.618]]; hist = [hi1y * (1 - dmed), hi1y * (1 - (dmed + dw) / 2), hi1y * (1 - dw)]
    steps = [(fibs[k] + hist[k]) / 2 for k in range(3)]
    sell = [round(hi1y, 2)]; sell_note = 'Value unclear: the only sell reference is the 1-year high (not a tested target)'
    if mode == 'fund': sell = []; sell_note = 'A fund: WOLF has no sell price for it'
elif IS_CRYPTO:
    # Price below the 200-week average AND >=50% under ATH. Re-tested 22 Dec 2026 on 20 coins (retest_value.json): 2y later median +24%, 57% win, any month +28%, 58%: no edge. Steps: that line, then -60% and -70% from ATH.
    days_since_ath = (c.index[-1] - c.idxmax()).days
    s1 = min(ma200w or ath * .5, ath * .5); steps = [s1, min(ath * .40, s1 * .93), min(ath * .30, s1 * .85)]
    crypto_ok = (ma200w is not None and px < ma200w and px <= .5 * ath); crypto_time_ok = days_since_ath >= 365
    sell = [round(ath * 0.9, 2), round(ath * 1.5, 2)]; sell_note = 'Crypto: hold >= 2 years; sell 1/3 near the old ATH, 1/3 at 1.5x the old ATH, keep the rest'
else:
    bears = [cr['depth'] for cr in crashes if cr['depth'] <= -50]; bear = abs(np.median(bears)) / 100 if bears else 0.7
    steps = [(fib_cycle[0.618] + ath * .40) / 2, (fib_cycle[0.786] + ath * .30) / 2, (fib_cycle[0.886] + ath * (1 - bear)) / 2]
    sell = [round(px * 1.5, 2), round(fib_cycle[0.618], 2)]; sell_note = 'No Graham value: sell half at +50%, the rest near the 61.8% cycle Fibonacci'
for k in (1, 2): steps[k] = min(steps[k], steps[k - 1] * .93)
steps = [round(float(s), 2) for s in steps]
rebased = False
# a first step above the first sell price (a stock far below its old levels) would say 'buy at 88, sell at 45': such steps start from today's price too
if (all(px <= s for s in steps) or mode == 'speculative' and sell[0] <= steps[0]) and not IS_CRYPTO:
    steps = [round(px, 2), round(px * .85, 2), round(px * .70, 2)]; rebased = True

# ---------- 5) risk ----------
risk = 0; why = []; wcode = []
if mode == 'turnaround': risk += 20; why.append('losing money now (turnaround)'); wcode.append('turn')
elif mode == 'unclear': risk += 20; why.append('value unclear'); wcode.append('unclear')
elif IS_CRYPTO: risk += 35; why.append('no company profit behind it'); wcode.append('nocomp')
elif mode not in ('investable', 'fund'): risk += 35; why.append('no stable earnings'); wcode.append('noearn')
if dd_worst is not None and dd_worst <= -50: risk += 15; why.append(f'worst year {dd_worst}%'); wcode.append('worst')
_bad, risk_missing = CK.risk_checks(F, IS_CRYPTO)   # a number we do not have is 'not checked', never 'good'
_txt = dict(debt='heavy debt', fcf='negative free cash flow', dilut=f'share dilution {F.get("dilution_pct")}%', vol='high volatility', loss='loss-making years')
for _c in _bad: risk += 10; why.append(_txt[_c]); wcode.append(_c)
if years_data < 3: risk += 10; why.append('short history'); wcode.append('short')
risk = min(100, risk)   # the level and the share of the money follow after the warnings (CK.risk_level)
step_split = [0.3, 0.3, 0.4]
pv = px / V if V else None
vcode = ('crypto' if mode == 'crypto' else 'fund' if mode == 'fund' else 'unclear' if mode == 'unclear' else 'turn' if mode == 'turnaround' else 'spec' if mode != 'investable' else 'bargain' if pv <= .75 else 'under' if pv <= .9 else 'fair' if pv <= 1.1 else 'exp' if pv <= 1.35 else 'bubble')
verdict = (('Value unclear: no reliable real value (range %s–%s); buy levels come from price history only and are not a tested signal' % (f'{VRANGE[0]:,.0f}', f'{VRANGE[1]:,.0f}') if VRANGE else 'Value unclear') if mode == 'unclear' else 'Fund: a basket, no single real value and no buy signal' if mode == 'fund' else 'Turnaround: profitable most years but losing money now; value on 7-year average earnings — only step-buy far below it' if mode == 'turnaround' else ('Crypto: BELOW the 200-week average and >=50% under ATH -> accumulation zone (re-tested 22 Dec 2026: 2y median +24%, 57% win, about the same as any month)' if crypto_ok and crypto_time_ok else 'Crypto: below 200-week average, but less than 1 year since the ATH -> first third only, patience' if crypto_ok else 'Crypto: ABOVE the 200-week average or less than 50% under ATH -> not an accumulation zone; wait') if mode == 'crypto' else 'Speculative: no stable earnings; only with fun-money, in steps' if mode != 'investable' else
           'Bargain: the price is far below the real value' if pv <= .75 else 'Undervalued: good' if pv <= .9 else 'Fair price: wait' if pv <= 1.1 else 'Expensive: don\'t buy' if pv <= 1.35 else 'Bubble: don\'t buy')
hit = [px <= s for s in steps]
if rebased: hit[0] = True   # step 1 = today's price
if IS_CRYPTO: hit = [crypto_ok and px <= s * 1.02 for s in steps]
if CK.answer(vcode, risk_missing) != vcode: vcode = 'norisk'; verdict = 'Risk unknown: the price is below our real value, but the risk could not be checked -> no answer'
if px_old: hit = [False] * len(steps); verdict = f'Old price ({px_day}): no buy decision until a newer price arrives. ' + verdict
# 17 Dec 2026: no 'wait for step 1' verdict any more. Tested on 959 stocks 2011-2025 (retest_steps.json): waiting for the steps made +3.5% vs +16.6%
# buying at once (step 1 reached only 37% of the time). Steps are shown as optional limit orders only.
if rebased: verdict += ' — price is below all historical steps; steps rebased from today: now, -15% and -30%'
# ---------- 5b) quality score (Buffett/Fisher lens) and warning list ----------
Q = 0; qwhy = []
if not IS_CRYPTO and mode != 'fund' and F.get('n_years'):
    py_, ny_ = F['profit_years'], F['n_years']
    if py_ == ny_: Q += 25; qwhy.append('allprofit')
    elif py_ >= ny_ - 1: Q += 12
    om_ = F.get('om') or 0
    if om_ >= 25: Q += 20; qwhy.append('highmargin')
    elif om_ >= 12: Q += 10
    roe_ = F.get('roe') or 0
    if roe_ >= 20: Q += 15; qwhy.append('highroe')
    elif roe_ >= 10: Q += 7
    if (F.get('fcf') or 0) > 0 and not F.get('lender'): Q += 15; qwhy.append('posfcf')
    if F.get('de') is not None and F['de'] < 60 and F.get('lender') != 'bank': Q += 10; qwhy.append('lowdebt')
    if F.get('dilution_pct') is not None and F['dilution_pct'] <= 3: Q += 10; qwhy.append('nodilution')
    yrs_ = F.get('years') or []
    if len(yrs_) >= 3 and yrs_[0].get('rev') and yrs_[-1].get('rev') and yrs_[-1]['rev'] > yrs_[0]['rev'] * 1.3: Q += 5; qwhy.append('growth')
    if F.get('lender'): Q = round(Q * 100 / (75 if F['lender'] == 'bank' else 85))   # the points that do not apply to a bank or an insurer are not counted against it
elif not IS_CRYPTO: Q = None   # no yearly reports: not judged, not 'poor'
if Q is not None: Q = min(100, Q)
qgrade = None if Q is None else 'A' if Q >= 80 else 'B' if Q >= 60 else 'C' if Q >= 40 else 'D'
if IS_CRYPTO: Q = None; qgrade = None
# how often crashes happen
n_cr = len(crashes); cr_every = round(years_data / n_cr, 1) if n_cr else None
cr_rec = [ (pd.Timestamp(x['recovered']) - pd.Timestamp(x['trough'])).days for x in crashes if x.get('recovered')]
cr_rec_med = int(np.median(cr_rec)) if cr_rec else None
# ---------- 6) ID card: profile, management, news, short interest ----------
PR = {}
try:
    offs = [dict(name=o.get('name'), title=o.get('title'), age=o.get('age'), pay=fa((o.get('totalPay') or 0) / 1e6, 2)) for o in (info.get('companyOfficers') or [])[:6]]
    PR = dict(summary=info.get('longBusinessSummary'), employees=info.get('fullTimeEmployees'), hq=', '.join(x for x in [info.get('city'), info.get('country')] if x),
              website=info.get('website'), exchange=info.get('exchange'), officers=offs,
              short_pct_float=pct('shortPercentOfFloat') if not IS_CRYPTO else None, shares_short=info.get('sharesShort'), short_prev=info.get('sharesShortPriorMonth'),
              short_ratio=fa(info.get('shortRatio'), 1), insiders_pct=pct('heldPercentInsiders') if not IS_CRYPTO else None, inst_pct=pct('heldPercentInstitutions') if not IS_CRYPTO else None,
              rec=info.get('recommendationKey'), target_low=fa(info.get('targetLowPrice')), target_high=fa(info.get('targetHighPrice')),
              currency=info.get('currency') or 'USD', div_12m=CK.dividend_yield([(d.date(), x) for d, x in h['Dividends'].items() if x > 0], px_day, px) if 'Dividends' in h else None,
              payout=pct('payoutRatio') if not IS_CRYPTO else None)
    # insiders: net buying/selling in the last 6 months (strong signal when they BUY with their own money)
    try:
        it = _fut['ins'].result()
        if it is not None and len(it):
            it = it.copy(); it['Start Date'] = pd.to_datetime(it['Start Date']); it = it[it['Start Date'] >= pd.Timestamp.now() - pd.Timedelta(days=180)]
            txt = it['Text'].astype(str).str.lower() if 'Text' in it else pd.Series([''] * len(it))
            buys = it[txt.str.contains('purchase|buy', regex=True)]; sells = it[txt.str.contains('sale|sold', regex=True)]
            PR['insider_6m'] = dict(buys=int(len(buys)), sells=int(len(sells)), buy_value=fa(float(buys['Value'].fillna(0).sum()) / 1e6, 1) if 'Value' in buys else None, sell_value=fa(float(sells['Value'].fillna(0).sum()) / 1e6, 1) if 'Value' in sells else None,
                                   latest=[dict(who=str(r.get('Insider', '')), what=str(r.get('Text', ''))[:60], date=str(pd.Timestamp(r['Start Date']).date()), value=fa((r.get('Value') or 0) / 1e6, 2)) for _, r in it.head(5).iterrows()])
    except Exception: pass
except Exception: PR = {}
try:
    PR['news'] = [dict(title=(n.get('content') or n).get('title'), date=str((n.get('content') or n).get('pubDate') or '')[:10], src=((n.get('content') or n).get('provider') or {}).get('displayName'),
                       url=(((n.get('content') or n).get('canonicalUrl') or {}).get('url')) or (n.get('content') or n).get('link')) for n in (_fut['news'].result() or [])[:10]]
except Exception: PR['news'] = []
PR['short_hist'] = []
if not IS_CRYPTO:
    try:
        rows = _fut['short'].result()
        if rows is None: raise ValueError('no short data')
        PR['short_hist'] = [dict(date=r['settlementDate'], short=int(r['interest'].replace(',', '')), days=fa(r['daysToCover'], 1)) for r in rows[:24]][::-1]
    except Exception: pass
warn = []
try:
    if F.get('earnings'):
        _d = (pd.Timestamp(F['earnings']) - pd.Timestamp.now()).days
        if 0 <= _d <= 10: warn.append('earnings_soon'); F['earnings_in_days'] = int(_d)
except Exception: pass
if PR.get('insider_6m') and PR['insider_6m'].get('sells', 0) >= 5 and PR['insider_6m'].get('buys', 0) == 0: warn.append('insider_selling')
if PR.get('insider_6m') and PR['insider_6m'].get('buys', 0) >= 2 and PR['insider_6m']['buys'] > PR['insider_6m'].get('sells', 0): PR['insider_buying'] = True
if not IS_CRYPTO:
    if (F.get('dilution_pct') or 0) > 20: warn.append('dilution')
    if (F.get('fcf') or 0) < 0 and not F.get('lender'): warn.append('burn')
    if ((F.get('de') or 0) > 150 or F.get('no_equity')) and F.get('lender') != 'bank': warn.append('debt')
    if F.get('n_years') and F.get('profit_years', 0) < F['n_years']: warn.append('loss')
    if (PR.get('short_pct_float') or 0) > 15: warn.append('short')
    if PR.get('short_hist') and len(PR['short_hist']) >= 6 and PR['short_hist'][-1]['short'] > 1.3 * PR['short_hist'][-6]['short']: warn.append('shortrising')
    if PR.get('insiders_pct') is not None and PR['insiders_pct'] < 1 and F.get('mcap') is not None and F['mcap'] < 20: warn.append('noinsiders')
    if (F.get('pe') or 0) > 50: warn.append('pe')
if from_ath <= -60: warn.append('fallen')
if dd_worst is not None and dd_worst <= -60: warn.append('volatile')
if crashes and not crashes[-1].get('recovered'): warn.append('incrash')
risk = CK.risk_level(risk, warn)   # nothing found = low, anything found = at least medium
if risk and not why: why = [w_ for w_ in warn if w_ != 'earnings_soon']   # the warnings are then the reason, and the file names them
alloc_pct = None if mode == 'fund' else CK.allocation(risk, risk_missing)   # None = not all risk checks could be done -> no amount
# ---------- 6e) RESEARCH CARD (replaces "Ask Claude"): computed by code, every line dated with its source ----------
RS = dict(at=str(dt.date.today()), sources=[])
try:
    offs = PR.get('officers') or []
    ceo = next((o for o in offs if o.get('title') and ('CEO' in o['title'] or 'Chief Executive' in o['title'])), offs[0] if offs else None)
    if ceo: RS['ceo'] = dict(name=ceo.get('name'), title=ceo.get('title'), age=ceo.get('age'), pay_musd=ceo.get('pay')); RS['sources'].append('Yahoo Finance profile')
    if PR.get('insider_6m'): RS['insiders'] = {k: PR['insider_6m'].get(k) for k in ('buys', 'sells', 'buy_value', 'sell_value')}
    ITEMS = {'1.01': 'contract', '1.02': 'contract_end', '2.01': 'deal', '1.03': 'bankruptcy', '2.06': 'impairment', '4.01': 'auditor', '4.02': 'restatement',
             '5.02': 'management', '3.01': 'delisting', '2.05': 'layoffs', '8.01': 'other'}
    sub = _fut.get('subs').result() if _fut.get('subs') else None
    ev_ = []
    if sub:
        r_ = sub['filings']['recent']; cik_i = int(sub.get('cik') or 0); cut = str(dt.date.today() - dt.timedelta(days=180))
        for k in range(min(len(r_['form']), 400)):
            if r_['filingDate'][k] < cut: break
            if r_['form'][k] not in ('8-K', '6-K'): continue
            its = [x for x in (r_['items'][k] or '').split(',') if x in ITEMS]
            if not its: continue
            ev_.append(dict(d=r_['filingDate'][k], k=[ITEMS[x] for x in its], url=f"https://www.sec.gov/Archives/edgar/data/{cik_i}/{r_['accessionNumber'][k].replace('-', '')}/{r_['primaryDocument'][k]}"))
        RS['sources'].append('SEC EDGAR filings')
    RS['sec'] = ev_[:12]
    import re as _re
    KW = dict(legal=r'lawsuit|\bsues?\b|\bsued\b|class action|probe|investigat|antitrust|subpoena|settle|fine[sd]?\b|\bDOJ\b|\bFTC\b|\bSEC\b charges|court|ban\b|sanction',
              contract=r'contract|deal\b|agreement|partner|award|order[s]? from|supply|acqui|merger|buyout|invest[s]? \$',
              mgmt=r'\bCEO\b|chief executive|resign|steps down|appoint|names .* (CEO|CFO)|CFO')
    nw = []
    for n_ in PR.get('news') or []:
        tt = n_.get('title') or ''
        tags = [k for k, rx in KW.items() if _re.search(rx, tt, _re.I)]
        if tags: nw.append(dict(n_, tags=tags))
    RS['news_flags'] = nw[:8]
    if PR.get('news'): RS['sources'].append('Yahoo Finance news')
    RS['legal_flag'] = any('legal' in x['tags'] for x in nw) or any(set(e['k']) & {'bankruptcy', 'restatement', 'delisting', 'auditor'} for e in ev_)
except Exception as e: RS['note'] = e.__class__.__name__
PR['research'] = RS
# ---------- 6b) TRADE modes (rules tested 2005-2026 in the earlier trading system) ----------
TR = {}
try:
    d = h[['Open', 'High', 'Low', 'Close', 'Volume']].dropna(); cl = d['Close']
    hi20 = float(cl.iloc[-20:].max()); hi1y_ = float(cl.iloc[-252:].max())
    # RSI(2)
    dl = cl.diff(); up = dl.clip(lower=0).ewm(alpha=1/2, adjust=False).mean(); dn = (-dl.clip(upper=0)).ewm(alpha=1/2, adjust=False).mean()
    rsi2 = float((100 - 100 / (1 + up / dn)).iloc[-1]) if float(dn.iloc[-1]) > 0 else 100.0
    tr_ = pd.concat([d['High'] - d['Low'], (d['High'] - cl.shift()).abs(), (d['Low'] - cl.shift()).abs()], axis=1).max(axis=1); atr = float(tr_.rolling(14).mean().iloc[-1])
    ma50 = float(cl.rolling(50).mean().iloc[-1]); ma200 = float(cl.rolling(200).mean().iloc[-1]) if len(cl) >= 200 else None
    ret1 = float(cl.iloc[-1] / cl.iloc[-2] - 1) * 100; ret5 = float(cl.iloc[-1] / cl.iloc[-6] - 1) * 100
    vix = qqq = None
    try:
        vx = _fut['vix'].result(); vix = fa(vx.iloc[-1], 1)
        qq = _fut['qqq'].result(); qqq = fa((qq.iloc[-1] / qq.iloc[-2] - 1) * 100, 2)
    except Exception: pass
    vol_ratio = fa(float(d['Volume'].iloc[-1]) / float(d['Volume'].iloc[-21:-1].median() or 1), 1)
    step_lv = [round(hi20 * (1 - x), 2) for x in (.08, .15, .22)]
    TR = dict(hi20=fa(hi20), hi1y=fa(hi1y_), from_hi20=round((px / hi20 - 1) * 100, 1), from_hi1y=round((px / hi1y_ - 1) * 100, 1),
              rsi2=fa(rsi2, 1), atr=fa(atr), atr_pct=fa(100 * atr / px, 1), ma50=fa(ma50), ma200=fa(ma200), ret1=fa(ret1, 1), ret5=fa(ret5, 1), vix=vix, qqq_1d=qqq, vol_ratio=vol_ratio,
              step=dict(levels=step_lv, hit=[px <= x for x in step_lv], sell_pct=8, max_days=120, win=90, avg=5.5),
              swing=dict(ok=(vix is not None and vix >= 20 and rsi2 < 5 and not IS_CRYPTO), need_vix=20, need_rsi=5, buy=fa(px - .5 * atr), sell=fa(px + .5 * atr), max_days=5, win=72, avg=0.3),
              panic=dict(ok=(qqq is not None and qqq <= -3 and ret1 <= -8 and px / hi1y_ - 1 <= -.35 and not IS_CRYPTO), buy=fa(px), sell=fa(px * 1.15), max_days=30, win=78, avg=6.2),
              high_risk=(risk >= CK.HIGH or mode == 'fund' and (dd_worst or 0) <= -50 or bool(risk_missing)),
              quick=dict(ok=bool((not IS_CRYPTO) and ma200 is not None and px > ma200 and px <= 0.92 * float(cl.iloc[-21:-1].max()) and rsi2 < 10),
                         buy=fa(px), sell2=fa(px * 1.02), sell3=fa(px * 1.03), sell4=fa(px * 1.04), stop=fa(px * 0.90), max_days=10,
                         from_hi20=round((px / float(cl.iloc[-21:-1].max()) - 1) * 100, 1), win=73.6, avg=0.41, n=18937))
    if px_old:
        for _k in ('swing', 'panic', 'quick'): TR[_k]['ok'] = False
        TR['step']['hit'] = [False] * 3
except Exception as e: TR = {'note': e.__class__.__name__}
# ---------- 6c) FUTURE CONE: the asset's own distribution of past 3/6/12-month returns (not a prediction) ----------
FC = {}
try:
    cone = {}
    for lab, n in zip(('1w', '1m', '3m', '6m', '12m', '2y', '3y'), (7, 30, 91, 182, 365, 730, 1095) if IS_CRYPTO else (5, 21, 63, 126, 252, 504, 756)):   # coins trade every day of the year
        r = (c.shift(-n) / c - 1).dropna()
        if len(r) >= 250 or (lab in ('2y', '3y') and len(r) >= 120):
            q = np.percentile(r.values, [10, 25, 50, 75, 90])
            cone[lab] = dict(p10=fa(px * (1 + q[0])), p25=fa(px * (1 + q[1])), p50=fa(px * (1 + q[2])), p75=fa(px * (1 + q[3])), p90=fa(px * (1 + q[4])), n_sep=CK.separate_periods(len(c), n), up_prob=fa(100 * float((r > 0).mean()), 0))
    # conditional: when the asset was this far below its 1y high in the past, what happened 12 months later?
    hi252 = c.rolling(252, min_periods=120).max(); dd_now = px / float(hi252.iloc[-1]) - 1; dd_s = (c / hi252 - 1)
    fwd = (c.shift(-252) / c - 1); mask = (dd_s <= dd_now + .07) & (dd_s >= dd_now - .07) & fwd.notna()
    if mask.sum() >= 40:
        rr = fwd[mask]; FC['similar'] = dict(n=int(mask.sum()), n_sep=CK.separate_periods(int(mask.sum()), 252), dd=fa(100 * dd_now, 0), p25=fa(100 * np.percentile(rr, 25), 0), p50=fa(100 * np.percentile(rr, 50), 0), p75=fa(100 * np.percentile(rr, 75), 0), up_prob=fa(100 * float((rr > 0).mean()), 0))
    FC['cone'] = cone
    if V: FC['value_path'] = dict(target=round(V, 2), years_to_value=fa(math.log(V / px) / math.log(1.10), 1) if V > px else 0)
except Exception as e: FC = {'note': e.__class__.__name__}
# ---------- 6d) TRADE SIGNALS on daily candles (last ~1 year): red = buy, green = sell (same tested rules as the app) ----------
SG = {}
try:
    dd = h[['Open', 'High', 'Low', 'Close']].dropna()
    C_ = dd['Close']; ma200s = C_.rolling(200).mean(); ma50s = C_.rolling(50).mean(); h20p = C_.rolling(20).max().shift(1)
    dl_ = C_.diff(); up_ = dl_.clip(lower=0).ewm(alpha=.5, adjust=False).mean(); dn_ = (-dl_.clip(upper=0)).ewm(alpha=.5, adjust=False).mean(); rsi_ = 100 - 100 / (1 + up_ / dn_)
    try: _POP = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'popular.json'))))
    except Exception: _POP = set()
    tb = T.replace('-USD', '')
    if IS_CRYPTO: rule = dict(name='crypto', sig=(C_ > ma50s) & (C_ <= 0.80 * h20p), tgt=0.10, stop=None, mx=20, cost=0.02)
    elif tb in _POP: rule = dict(name='popular', sig=(C_ > ma200s) & (C_ <= 0.90 * h20p) & (rsi_ < 10), tgt=0.05, stop=0.12, mx=15, cost=0.002)
    else: rule = dict(name='all', sig=(C_ > ma200s) & (C_ <= 0.92 * h20p) & (rsi_ < 10), tgt=0.03, stop=0.10, mx=10, cost=0.002)
    P_ = C_.values; O_ = dd['Open'].values; H_ = dd['High'].values; L_ = dd['Low'].values; D_ = [str(x.date()) for x in dd.index]; sg = rule['sig'].values; n_ = len(P_)
    start = max(0, n_ - 260)
    buys, sells, open_pos, pend = CK.simulate(D_, O_, H_, L_, P_, sg, rule, start)
    for x in buys: x['p'] = fa(x['p'])
    for x in sells: x['p'] = fa(x['p']); x['r'] = fa(x['r'], 1)
    if open_pos: open_pos = {k: (fa(v) if k != 'd' else v) for k, v in open_pos.items()}
    if pend: pend['p'] = fa(pend['p'])
    rs_ = [x['r'] for x in sells]
    SG = dict(rule=rule['name'], tgt=rule['tgt'], stop=rule['stop'], mx=rule['mx'], buys=buys, sells=sells, open=open_pos, pending=None if px_old else pend, fill='next-open',
              n=len(rs_), win=fa(100 * sum(1 for x in rs_ if x > 0) / len(rs_), 0) if rs_ else None, avg=fa(sum(rs_) / len(rs_), 2) if rs_ else None, total=fa(100 * (np.prod([1 + x / 100 for x in rs_]) - 1), 1) if rs_ else None,
              candles=[[D_[k], fa(dd['Open'].values[k]), fa(H_[k]), fa(L_[k]), fa(P_[k])] for k in range(start, n_)])
except Exception as e: SG = {'note': e.__class__.__name__}
# ---------- 7) chart: weekly price/volume, price bands with the most volume (below / above today's price), heavy-volume weeks ----------
# Volume does not say who bought or sold: every trade has both. 'green'/'red' = below/above today's price; 'buy'/'sell' = the week closed up/down.
CH = {}
try:
    hh = h[h.index >= h.index[-1] - pd.Timedelta(days=1830)]
    wk = pd.DataFrame(dict(c=hh['Close'].resample('W').last(), hi=hh['High'].resample('W').max(), lo=hh['Low'].resample('W').min(), v=hh['Volume'].resample('W').sum())).dropna()
    wk['ret'] = wk['c'].pct_change() * 100; wk['vr'] = wk['v'] / wk['v'].rolling(26, min_periods=8).median()
    ev = []
    for d, r in wk.iterrows():
        if r['vr'] >= 1.8 and r['ret'] <= -6: ev.append(dict(d=str(d.date()), p=fa(r['c']), ret=fa(r['ret'], 1), vr=fa(r['vr'], 1), k='sell'))
        elif r['vr'] >= 1.8 and r['ret'] >= 6: ev.append(dict(d=str(d.date()), p=fa(r['c']), ret=fa(r['ret'], 1), vr=fa(r['vr'], 1), k='buy'))
    # zones: where most volume traded in the last 2 years -> green = below today's price, red = above
    h2 = hh[hh.index >= hh.index[-1] - pd.Timedelta(days=730)]
    lo_, hi_ = float(h2['Low'].min()), float(h2['High'].max()); nb = 30; edges = np.linspace(lo_, hi_, nb + 1)
    vap = np.zeros(nb)
    for pr_, vv in zip(h2['Close'].values, h2['Volume'].values):
        b = min(nb - 1, int((pr_ - lo_) / (hi_ - lo_ + 1e-9) * nb)); vap[b] += vv
    below = sorted([i for i in range(nb) if edges[i + 1] <= px], key=lambda i: -vap[i])[:3]
    above = sorted([i for i in range(nb) if edges[i] >= px], key=lambda i: -vap[i])[:3]
    zones = [dict(lo=fa(edges[i]), hi=fa(edges[i + 1]), vol_share=fa(100 * vap[i] / vap.sum(), 1), k='green' if i in below else 'red') for i in sorted(below + above)]
    CH = dict(weekly=[dict(d=str(d.date()), c=fa(r['c']), hi=fa(r['hi']), lo=fa(r['lo']), v=int(r['v'])) for d, r in wk.iterrows()], events=ev[-30:], zones=zones,
              yearly_hi=[dict(y=r['y'], p=r['hi']) for r in yearly[-5:]], yearly_lo=[dict(y=r['y'], p=r['lo']) for r in yearly[-5:]])
except Exception as e: CH = {'note': e.__class__.__name__}
out = dict(t=T, name=F.get('name', T), verdict_code=vcode, risk_codes=wcode, quality=Q, quality_grade=qgrade, quality_why=qwhy, warnings=warn, crash_count=n_cr, crash_every_years=cr_every, crash_recover_days=cr_rec_med, profile=PR, chart=CH, trade=TR, future=FC, signals=SG, crypto=dict(ok=crypto_ok, time_ok=crypto_time_ok, days_since_ath=days_since_ath, ma200w=ma200w) if IS_CRYPTO else None, date=str(dt.date.today()), px=round(px, 2), mode=mode, verdict=verdict,
           value=round(V, 2) if V else None, value_range=VRANGE, value_how=how, tested=False, price_to_value=round(pv, 2) if pv else None,
           steps=steps, steps_hit=hit, rebased=rebased, money_per_step_usd=[round(CAP * alloc_pct / 100 * s) if alloc_pct is not None else None for s in step_split], position_pct_of_capital=alloc_pct,
           sell=sell, sell_note=sell_note, calc=3, risk_score=None if mode == 'fund' else risk, risk_why=why, risk_missing=risk_missing, price_date=str(px_day), price_age_days=px_age, price_old=px_old,
           price=dict(ath=round(ath, 2), ath_date=ath_d, from_ath_pct=from_ath, hi_1y=round(hi1y, 2), lo_2y=round(lo2y, 2), ma_200w=ma200w,
                      years_of_data=years_data, yearly=yearly, drop_median=dd_med, drop_worst=dd_worst, crashes=crashes,
                      fib_1y=[round(x, 2) for x in fib.values()], fib_cycle=[round(x, 2) for x in fib_cycle.values()]),
           fundamentals=F)
json.dump(out, open(f'report_{T}.json', 'w'), ensure_ascii=False, indent=1, default=str)
# ---------- text report ----------
L = [f"📋 {out['name']} ({T}) — {out['date']}", f"Price: {px:,.2f} (from {px_day}{', OLD' if px_old else ''}) | ATH {ath:,.2f} ({ath_d}) | from ATH {from_ath}% | 200-week MA: {ma200w}",
     f"Verdict: {verdict}", f"Real value: {out['value']} ({' + '.join(how) if how else '—'}) | price/value: {out['price_to_value']}",
     f"Risk: {risk}/100 ({', '.join(why) if why else 'nothing found' if not risk else 'warnings below'}) " + (f'; not checked, no data: {", ".join(risk_missing)} -> risk unknown, no amount' if risk_missing else f' -> max share of capital: {alloc_pct}%' if alloc_pct is not None else ''),
     "Steps: " + " | ".join(f"Step {i+1}: {s:,.2f} ({'✅' if hit[i] else f'{(s/px-1)*100:+.0f}%'}) " + (f"~{out['money_per_step_usd'][i]}$" if alloc_pct is not None else '') for i, s in enumerate(steps)),
     "Sell: " + (str([x for x in sell if x > px]) if any(x > px for x in sell) else 'no target') + (f", the price is already above {[x for x in sell if x <= px]}" if any(x <= px for x in sell) else '') + f" — {sell_note}",
     f"Typical yearly drop: {dd_med}% | worst year: {dd_worst}% | 25%+ crashes: {len(crashes)}" + (" → " + "; ".join(f"{cr['peak'][:7]}→{cr['trough'][:7]} {cr['depth']}% (1y later {cr['after_1y']}%)" for cr in crashes[-4:]) if crashes else '')]
if F.get('years'):
    L.append("10 years: " + " | ".join(f"{y['y']}: revenue {y['rev']}B profit {y['ni']}B" for y in F['years'][-6:]))
    L.append(f"Operating margin {F.get('om')}% | ROE {F.get('roe')}% | cash {F.get('cash')}B debt {F.get('debt')}B | FCF {F.get('fcf')}B | share dilution {F.get('dilution_pct')}% | profitable years {F.get('profit_years')}/{F.get('n_years')} | next earnings {F.get('earnings')}")
if F.get('big_holders'):
    L.append("Big holders: " + "; ".join(f"{b['name']} {b['pct']}% (price then ~{b['price_then']})" for b in F['big_holders'][:4]))
L.append("Analysis, not financial advice. Limit orders, leverage X1.")
print("\n".join(L))
