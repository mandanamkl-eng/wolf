# -*- coding: utf-8 -*-
"""News + company info for WOLF Trade.  python info.py news symbols.txt out_dir   |   python info.py company symbols.txt out_dir
news.json   : market & politics headlines + per-symbol headlines (title, source, time, link) from Yahoo Finance.
company.json: per stock: earnings (EPS estimate vs reported, next date) from Yahoo; insider buys/sells (last 120 days) from SEC Form 4;
              ownership/analyst fields when Yahoo allows. Headlines only with links (no article text)."""
import sys, os, json, time, re, html, urllib.request, concurrent.futures as cf
import pandas as pd, yfinance as yf
mode, symf, out = sys.argv[1], sys.argv[2], sys.argv[3]
syms = [x.strip() for x in open(symf) if x.strip() and not x.startswith('#')]
key = lambda s: s.replace('20947', '').replace('-USD', '').replace('^', '')
def item(n):
    c = n.get('content') or n
    link = (c.get('canonicalUrl') or {}).get('url') if isinstance(c.get('canonicalUrl'), dict) else c.get('link')
    link = link or (c.get('clickThroughUrl') or {}).get('url') if isinstance(c.get('clickThroughUrl'), dict) else link
    t = c.get('pubDate') or c.get('displayTime')
    if not t and c.get('providerPublishTime'): t = pd.Timestamp(c['providerPublishTime'], unit='s', tz='UTC').isoformat()
    src = (c.get('provider') or {}).get('displayName') if isinstance(c.get('provider'), dict) else c.get('publisher')
    title = c.get('title')
    at = str(t)[:16].replace('T', ' ')   # UTC wall clock (kept for old app versions); ts = the same moment as ISO 8601 with its zone
    ts = at.replace(' ', 'T') + ':00Z' if len(at) == 16 and at[4] == '-' else None
    return dict(t=title, s=src, at=at, ts=ts, u=link) if title and link else None
if mode == 'news':
    Q = [('Trump', 'Trump tariffs economy'), ('Fed', 'Federal Reserve interest rates Powell'), ('Treasury', 'Treasury Bessent'), ('Commerce', 'Commerce Department chip export'),
         ('Crypto rules', 'SEC crypto regulation'), ('Bitcoin', 'Bitcoin price'), ('AI', 'AI chips data center spending'), ('Market', 'stock market today')]
    mk = []
    for tag, q in Q:
        try:
            for n in yf.Search(q, news_count=6).news:
                x = item(n)
                if x: x['g'] = tag; mk.append(x)
        except Exception as e: print('search', q, e)
        time.sleep(1.5)
    seen = set(); mk = [x for x in sorted(mk, key=lambda x: x['at'], reverse=True) if not (x['t'] in seen or seen.add(x['t']))][:60]
    def one(s):
        try: return key(s), [x for x in (item(n) for n in (yf.Ticker(s).news or [])[:8]) if x]
        except Exception: return key(s), []
    per = {}
    with cf.ThreadPoolExecutor(4) as ex:
        for k, v in ex.map(one, syms):
            if v: per[k] = v
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), market=mk, sym=per), open(os.path.join(out, 'news.json'), 'w'), separators=(',', ':'))
    print('news', len(mk), len(per))
else:
    UA = {'User-Agent': 'WOLF-app/1.0 (wolf-app@example.com)'}
    import threading
    LOCK = threading.Lock()
    def get(u):   # SEC allows ~10 requests/second: one at a time, spaced, with retries (a skipped filing = a missed insider buy)
        for k in range(5):
            with LOCK:
                try:
                    r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25).read(); time.sleep(0.13); return r
                except Exception as e:
                    err = e; time.sleep(1.5 + 2.5 * k)
        raise err
    try: cik = {v['ticker']: str(v['cik_str']).zfill(10) for v in json.loads(get('https://www.sec.gov/files/company_tickers.json')).values()}
    except Exception as e: cik = {}; print('cik', e)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import retired; FORMS = {}
    def insiders(t):
        c = cik.get(t.replace('.', '-'))
        if not c: return None
        sub = json.loads(get(f'https://data.sec.gov/submissions/CIK{c}.json'))['filings']['recent']
        cut = (pd.Timestamp.now() - pd.Timedelta(days=120)).strftime('%Y-%m-%d'); rows = []; c60 = (pd.Timestamp.now() - pd.Timedelta(days=60)).strftime('%Y-%m-%d')
        FORMS[t] = [f for i, f in enumerate(sub['form']) if sub['filingDate'][i] >= c60 and f in retired.LEFT]   # for the ticker check below
        idx = [i for i, f in enumerate(sub['form']) if f == '4' and sub['filingDate'][i] >= cut][:80]; miss = 0
        for i in idx:
            acc = sub['accessionNumber'][i].replace('-', ''); doc = sub['primaryDocument'][i].split('/')[-1]
            try: x = get(f'https://www.sec.gov/Archives/edgar/data/{int(c)}/{acc}/{doc}').decode('utf-8', 'ignore')
            except Exception: miss += 1; continue
            who = re.search(r'<rptOwnerName>(.*?)</rptOwnerName>', x); role = re.search(r'<officerTitle>(.*?)</officerTitle>', x)
            isdir = '<isDirector>1' in x or '<isDirector>true' in x
            for tx in re.findall(r'<nonDerivativeTransaction>(.*?)</nonDerivativeTransaction>', x, re.S):
                code = re.search(r'<transactionCode>(\w)</transactionCode>', tx); sh = re.search(r'<transactionShares>\s*<value>([\d.]+)', tx); px = re.search(r'<transactionPricePerShare>\s*<value>([\d.]+)', tx)
                if not code or code.group(1) not in ('P', 'S') or not sh: continue
                rows.append(dict(d=sub['filingDate'][i], who=(who.group(1) if who else '')[:40], role=(role.group(1) if role else ('Director' if isdir else ''))[:30],
                                 ty='buy' if code.group(1) == 'P' else 'sell', sh=round(float(sh.group(1))), v=round(float(sh.group(1)) * float(px.group(1))) if px else None, px=round(float(px.group(1)), 2) if px else None))
        agg = {}
        for r in rows:   # one line per person, day and side
            k = (r['d'], r['who'], r['ty']); a = agg.setdefault(k, dict(r, sh=0, v=0)); a['sh'] += r['sh']; a['v'] += r['v'] or 0
        rows = sorted(agg.values(), key=lambda r: r['d'], reverse=True)
        for r in rows: r['who'] = html.unescape(r['who']).title(); r['role'] = html.unescape(r['role'])
        b = [r for r in rows if r['ty'] == 'buy']; s_ = [r for r in rows if r['ty'] == 'sell']
        last = b[:6] + [r for r in rows if r['ty'] == 'sell'][:6]   # buys first: they are the rare, important ones
        return dict(buys=len(b), sells=len(s_), buyv=sum(r['v'] or 0 for r in b), sellv=sum(r['v'] or 0 for r in s_), last=last, n=len(idx), miss=miss)
    def one(s):
        if s.endswith('-USD') or s.startswith('^') or s in ('QQQ', 'SPY', 'IWM', 'SMH', 'TQQQ', 'SOXL', 'GLD', 'SLV', 'IBIT'): return None
        r = {}
        try:
            ed = yf.Ticker(s).earnings_dates
            if ed is not None and len(ed):
                ed = ed.reset_index(); ed.columns = ['d', 'est', 'rep', 'sur'][:len(ed.columns)]
                fut = ed[ed['rep'].isna()]; past = ed[ed['rep'].notna()].head(6)
                # 17 Dec 2026: only a FUTURE report (old rows without a result used to show 2021 dates) + its time (before open / after close)
                du = pd.to_datetime(ed['d'], utc=True); fu = du[ed['rep'].isna() & (du >= pd.Timestamp.now(tz='UTC') - pd.Timedelta(hours=20))]
                if len(fu):
                    m = fu.min(); r['next'] = str(pd.Timestamp(m).tz_convert('America/New_York'))[:10]; r['nt'] = pd.Timestamp(m).strftime('%Y-%m-%dT%H:%M:%SZ')
                else: r['next'] = None
                r['eps'] = [[str(a)[:10], None if pd.isna(b) else round(float(b), 2), round(float(c), 2), None if pd.isna(d) else round(float(d), 1)] for a, b, c, d in past[['d', 'est', 'rep', 'sur']].values]
        except Exception as e: pass
        try:
            i = yf.Ticker(s).info or {}
            r['own'] = {k: i.get(k) for k in ('heldPercentInsiders', 'heldPercentInstitutions', 'recommendationKey', 'targetMeanPrice', 'numberOfAnalystOpinions', 'revenueGrowth', 'earningsGrowth', 'fullTimeEmployees', 'longName', 'sector', 'industry') if i.get(k) is not None}
        except Exception: pass
        try: r['ins'] = insiders(s)
        except Exception as e: print('ins', s, e)
        return key(s), r
    res = {}
    with cf.ThreadPoolExecutor(3) as ex:
        for x in ex.map(one, syms):
            if x and x[1]: res[x[0]] = x[1]
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), co=res), open(os.path.join(out, 'company.json'), 'w'), separators=(',', ':'))
    print('company', len(res), sum(1 for v in res.values() if v.get('ins')), sum(1 for v in res.values() if v.get('own')))
    try:   # 30 Dec 2026: once a day, which tickers stopped or now belong to another company (EA stood in the list for five months after its last trade)
        t0 = time.time(); out_, bad = retired.look(syms, FORMS); print(retired.say(out_, bad, len(syms)), round(time.time() - t0), 's')
    except Exception as e: print('ticker check failed', type(e).__name__)
