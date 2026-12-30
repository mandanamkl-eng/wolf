# -*- coding: utf-8 -*-
"""10-year fundamentals straight from SEC XBRL (companyfacts) for any US-listed filer. Cached 7 days in app/cache/."""
import json, os, time, urllib.request, urllib.error
H = os.path.dirname(os.path.abspath(__file__)); CD = os.path.join(H, 'cache'); os.makedirs(CD, exist_ok=True)
UA = {'User-Agent': 'WOLF-app/1.0 (wolf-app@example.com)', 'Accept': 'application/json'}
TAGS = dict(eps=['EarningsPerShareDiluted', 'EarningsPerShareBasic'],
            rev=['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'TotalRevenuesAndOtherIncome'],
            tax=['IncomeTaxExpenseBenefit', 'IncomeTaxExpenseContinuingOperations'],
            ni=['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
            ocf=['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
            capex=['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
            eq=['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
            debt=['LongTermDebt', 'LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'DebtInstrumentCarryingAmount'],
            cash=['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
            sh=['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic'])

def cik_of(t):
    try:
        m = json.load(open(os.path.join(H, 'cik.json'))); v = m.get(t.upper().replace('.', '-')); return (v[0], v[1]) if v else (None, None)
    except Exception: return (None, None)

def facts(cik):
    f = os.path.join(CD, f'CIK{cik}.json')
    if os.path.exists(f) and time.time() - os.path.getmtime(f) < 7 * 86400:
        return json.load(open(f))
    rq = urllib.request.Request(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json', headers=UA)
    for wait in (2, 6, None):
        try: d = json.load(urllib.request.urlopen(rq, timeout=25)); break
        except urllib.error.HTTPError as e:
            if e.code == 404 or wait is None: raise   # 404: this company files no numbers there
        except Exception:
            if wait is None: raise
        time.sleep(wait)
    json.dump(d, open(f, 'w')); return d

def annual(gaap, tags, dur=True, unit='USD'):
    """{fiscal-year-end year: (value, end, filed)} from 10-K/20-F facts in ONE unit. Keyed by the period END (not the filing's fy), latest filing wins; tags merged."""
    import datetime as dt
    out = {}
    for tg in tags:
        node = gaap.get(tg)
        if not node: continue
        for r in node['units'].get(unit, ()):
            if r.get('form') not in ('10-K', '10-K/A', '20-F', '20-F/A', '40-F', '10-KT'): continue
            end = r.get('end', ''); start = r.get('start')
            if dur:
                if not start: continue
                days = (dt.date.fromisoformat(end) - dt.date.fromisoformat(start)).days
                if not 300 <= days <= 380: continue
            y = int(end[:4]) if int(end[5:7]) >= 2 else int(end[:4]) - 1   # Jan year-ends belong to the previous year
            filed = r.get('filed', '')
            if y not in out or (out[y][2] == tg and filed > out[y][1]): out[y] = (r['val'], filed, tg, end)
    return {k: (v[0], v[3], v[1]) for k, v in out.items()}

def newest(gaap, tags, cur='USD', today=None, days=500):
    """The newest filed amount of any of these tags, quarterly reports too, or None when it is older than `days` (a tag the company stopped using)."""
    import datetime as dt
    best = None; today = today or dt.date.today()
    for i, tg in enumerate(tags):
        for r in (gaap.get(tg) or {}).get('units', {}).get(cur, ()):
            if r.get('val') is None or not str(r.get('form', '')).startswith(('10-', '20-F', '40-F')) or r.get('start'): continue
            k = (r.get('end', ''), -i, r.get('filed', ''))
            if best is None or k > best[0]: best = (k, r['val'])
    return best[1] if best and (today - dt.date.fromisoformat(best[0][0])).days <= days else None

def lender(gaap):
    """'bank' when the company takes deposits, 'insurer' when it keeps reserves for policies, else None (only asked for financial companies)."""
    if newest(gaap, ['Deposits', 'InterestBearingDepositLiabilities']): return 'bank'
    if newest(gaap, ['LiabilityForFuturePolicyBenefits', 'LiabilityForClaimsAndClaimsAdjustmentExpense', 'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpense', 'LiabilityForFuturePolicyBenefitsAndUnpaidClaimsAndClaimsAdjustmentExpense']): return 'insurer'
    return None

def main_currency(gaap):
    """The currency the company really reports in: the one with the newest yearly profit, then the one with the most rows (Alibaba adds a dollar column for one year only)."""
    best = {}
    for tg in TAGS['ni']:
        for unit, rows in (gaap.get(tg) or {}).get('units', {}).items():
            e = [r['end'] for r in rows if str(r.get('form', '')).startswith(('10-K', '20-F', '40-F')) and r.get('start') and r.get('end')]
            if len(unit) == 3 and unit.isupper() and e: b = best.get(unit, ('', 0)); best[unit] = (max(b[0], max(e)), b[1] + len(e))
    return max(best, key=lambda u: best[u]) if best else 'USD'

def share_scale(v, ref):
    """What a share count must be multiplied by to be in single shares. Some companies file it in thousands or millions (McDonald's: 751,800,000 one year,
    751.8 the next). ref = the same number from another source (profit / profit per share, or the shares on the report's front page)."""
    if not v or not ref or v <= 0 or ref <= 0: return None
    for m in (1, 1e3, 1e6, 1e-3, 1e-6):
        if 0.2 <= v * m / ref <= 5: return m
    return None

def share_counts(sh, ni, eps, front, splits=()):
    """{year: shares in single units}. front = {year: shares on the report's front page, filed day}. A count that no other number of the company
    supports is left out, not guessed (Shift4 files only its smallest share class: 1.4 million of some 80 million shares)."""
    out = {}
    for y, r in sh.items():
        ref = None
        if y in ni and y in eps and abs(eps[y][0] or 0) >= 0.05 and abs(ni[y][0] or 0) >= 1e5: ref = abs(ni[y][0] / eps[y][0])
        m = share_scale(r[0], ref)
        if m is None and front:
            k = min(front, key=lambda z: (abs(z - y), -z))   # nearest year, brought to the same side of every split
            m = share_scale(r[0], front[k][0] * split_factor(front[k][1], splits) / split_factor(r[2], splits))
        if m is None and not front and ref is None and r[0] >= 1e6: m = 1
        if m is not None: out[y] = r[0] * m
    return out

def shares_in(y, known):
    """Shares for a year without a count: the count of the year next to it, or a line between two known counts that are close to each other (1.5 times at most)."""
    if y in known: return known[y]
    lo = max((k for k in known if k < y), default=None); hi = min((k for k in known if k > y), default=None)
    if lo is not None and hi is not None and max(known[lo], known[hi]) <= 1.5 * min(known[lo], known[hi]):
        return known[lo] + (known[hi] - known[lo]) * (y - lo) / (hi - lo)
    near = [k for k in (hi, lo) if k is not None and abs(k - y) <= 1]
    return known[near[0]] if near else None

def real_split(ratio):
    """True for a real share split (25:1, 3:2, 21:20). Price sources also list spin-offs as odd ratios (1281:1000): no new shares, so profit per share stays."""
    if not ratio or ratio <= 0 or ratio == 1: return False
    r = ratio if ratio > 1 else 1 / ratio
    return any(abs(r - round(r * q) / q) < 1e-5 for q in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 25, 50))

def split_factor(filed, splits):
    """New shares per old share for a number filed on this day: every real split AFTER the filing. A later filing already restates its older years."""
    f = 1.0
    for day, ratio in splits or ():
        if day > filed and real_split(ratio): f *= ratio
    return f

def ten_years(t, splits=None, shares_now=None):
    """splits: list of (date 'YYYY-MM-DD', ratio) from the price source, the same list the prices are adjusted by. shares_now: all shares today.
    Both may be a function that returns it."""
    cik, name = cik_of(t)
    if not cik: return None
    try: d = facts(cik)
    except urllib.error.HTTPError as e: return None if e.code == 404 else {'error': 'HTTP %d' % e.code}
    except Exception as e: return {'error': e.__class__.__name__}
    g = d.get('facts', {}).get('us-gaap', {}) or d.get('facts', {}).get('ifrs-full', {})
    if not g: return None
    try: sp = list((splits() if callable(splits) else splits) or [])
    except Exception: return {'error': 'NoSplitList'}
    cur = main_currency(g)
    UNIT = dict(eps='USD/shares', sh='shares')
    A = {k: annual(g, v, dur=k not in ('eq', 'debt', 'cash'), unit=UNIT.get(k, cur)) for k, v in TAGS.items()}
    if cur != 'USD': A['eps'] = {}; A['sh'] = {}; shares_now = None   # another currency, and one US share is often several home shares: no profit per share in dollars
    years = sorted(set(A['ni']) | set(A['rev']) | set(A['eps']))
    years = [y for y in years if y >= 2005][-11:]
    fr = {}   # shares on the front page of each yearly report
    for r in d.get('facts', {}).get('dei', {}).get('EntityCommonStockSharesOutstanding', {}).get('units', {}).get('shares', ()):
        e = r.get('end', '')
        if r.get('val') and len(e) == 10 and str(r.get('form', '')).startswith(('10-K', '20-F', '40-F')):
            y = int(e[:4]) - 1 if int(e[5:7]) <= 6 else int(e[:4])
            if y not in fr or r.get('filed', '') > fr[y][1]: fr[y] = (r['val'], r.get('filed', ''))
    SH = share_counts(A['sh'], A['ni'], A['eps'], fr, sp)
    # the splits of the price source, applied to every number that was filed before the split
    shs_known = {y: SH[y] * split_factor(A['sh'][y][2], sp) for y in SH}
    anchors = dict(shs_known)
    try: now = shares_now() if callable(shares_now) else shares_now
    except Exception: now = None
    if now and now > 0 and years: anchors.setdefault(years[-1] + 1, now)
    rows = []
    for y in years:
        v = lambda k: A[k][y][0] if y in A[k] else None
        ocf, cap = v('ocf'), v('capex'); fcf = (ocf - abs(cap)) if ocf is not None and cap is not None else ocf
        rev, ni, eq = v('rev'), v('ni'), v('eq')
        ep = v('eps'); fy_ = split_factor(A['eps'][y][2], sp) if ep is not None else 1.0
        if ep is not None and fy_ != 1.0: ep = round(ep / fy_, 2)
        if ep is None and ni is not None and shares_in(y, anchors): ep = round(ni / shares_in(y, anchors), 2)
        rows.append(dict(y=str(y), end=(A['ni'].get(y) or A['rev'].get(y) or A['eps'].get(y))[1], eps=ep, eps_raw=v('eps'), split_factor=round(fy_, 3), tax=round(v('tax') / 1e9, 3) if v('tax') is not None else None,
                         rev=round(rev / 1e9, 2) if rev is not None else None, ni=round(ni / 1e9, 2) if ni is not None else None,
                         margin=round(100 * ni / rev, 1) if rev and ni is not None else None, fcf=round(fcf / 1e9, 2) if fcf is not None else None,
                         roe=round(100 * ni / eq, 1) if eq and ni is not None else None, debt=round(v('debt') / 1e9, 2) if v('debt') is not None else None,
                         cash=round(v('cash') / 1e9, 2) if v('cash') is not None else None, shares=round(shs_known[y] / 1e6, 0) if y in shs_known else None))
    eq_now = newest(g, TAGS['eq'], cur)
    return dict(cik=cik, name=d.get('entityName') or name, years=rows, currency=cur, equity=round(eq_now / 1e9, 3) if eq_now is not None else None, lender=lender(g), source='SEC XBRL 10-K')

if __name__ == '__main__':
    import sys; print(json.dumps(ten_years(sys.argv[1]), indent=1))
