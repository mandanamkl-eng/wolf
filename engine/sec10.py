# -*- coding: utf-8 -*-
"""10-year fundamentals straight from SEC XBRL (companyfacts) for any US-listed filer. Cached 7 days in app/cache/."""
import json, os, time, urllib.request
H = os.path.dirname(os.path.abspath(__file__)); CD = os.path.join(H, 'cache'); os.makedirs(CD, exist_ok=True)
UA = {'User-Agent': 'WOLF-app/1.0 (wolf-app@example.com)', 'Accept': 'application/json'}
TAGS = dict(eps=['EarningsPerShareDiluted', 'EarningsPerShareBasic'],
            rev=['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'TotalRevenuesAndOtherIncome'],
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
    d = json.load(urllib.request.urlopen(rq, timeout=25)); json.dump(d, open(f, 'w')); return d

def annual(gaap, tags, dur=True):
    """{fiscal-year-end year: (value, end)} from 10-K/20-F facts. Keyed by the period END (not the filing's fy), latest filing wins; tags merged."""
    import datetime as dt
    out = {}
    for tg in tags:
        node = gaap.get(tg)
        if not node: continue
        for unit, rows in node['units'].items():
            for r in rows:
                if r.get('form') not in ('10-K', '10-K/A', '20-F', '20-F/A', '40-F', '10-KT'): continue
                end = r.get('end', ''); start = r.get('start')
                if dur:
                    if not start: continue
                    days = (dt.date.fromisoformat(end) - dt.date.fromisoformat(start)).days
                    if not 300 <= days <= 380: continue
                y = int(end[:4]) if int(end[5:7]) >= 2 else int(end[:4]) - 1   # Jan year-ends belong to the previous year
                filed = r.get('filed', '')
                if y not in out or (out[y][2] == tg and filed > out[y][1]): out[y] = (r['val'], filed, tg, end)
    return {k: (v[0], v[3]) for k, v in out.items()}

def ten_years(t):
    cik, name = cik_of(t)
    if not cik: return None
    try: d = facts(cik)
    except Exception as e: return {'error': e.__class__.__name__}
    g = d.get('facts', {}).get('us-gaap', {}) or d.get('facts', {}).get('ifrs-full', {})
    if not g: return None
    A = {k: annual(g, v, dur=k not in ('eq', 'debt', 'cash')) for k, v in TAGS.items()}
    years = sorted(set(A['ni']) | set(A['rev']) | set(A['eps']))
    years = [y for y in years if y >= 2005][-11:]
    # split adjustment: old filings are not split-adjusted; detect jumps in the share count
    sh = {}
    for y in years:
        if y in A['sh'] and A['sh'][y][0]: sh[y] = A['sh'][y][0]
        elif y in A['ni'] and y in A['eps'] and A['eps'][y][0] and abs(A['eps'][y][0]) > 0.01: sh[y] = abs(A['ni'][y][0] / A['eps'][y][0])   # implied shares
    fac = {}; f = 1.0; ys = sorted(sh)
    for i in range(len(ys) - 1, -1, -1):
        y = ys[i]; fac[y] = f
        if i > 0:
            r = sh[y] / sh[ys[i - 1]]
            if r >= 1.45 or r <= 0.69: f *= r
    # fill missing EPS from net income / shares (nearest known share count, split-adjusted)
    shs_known = {y: A['sh'][y][0] * fac.get(y, 1.0) for y in years if y in A['sh'] and A['sh'][y][0]}
    def near_sh(y):
        if not shs_known: return None
        k = min(shs_known, key=lambda z: abs(z - y)); return shs_known[k]
    rows = []
    for y in years:
        v = lambda k: A[k][y][0] if y in A[k] else None
        ocf, cap = v('ocf'), v('capex'); fcf = (ocf - abs(cap)) if ocf is not None and cap is not None else ocf
        rev, ni, eq = v('rev'), v('ni'), v('eq')
        ep = v('eps'); fy_ = fac.get(y, 1.0)
        if ep is not None and fy_ != 1.0: ep = round(ep / fy_, 2)
        if ep is None and v('ni') is not None and near_sh(y): ep = round(v('ni') / near_sh(y), 2)
        rows.append(dict(y=str(y), end=(A['ni'].get(y) or A['rev'].get(y) or A['eps'].get(y))[1], eps=ep, eps_raw=v('eps'), split_factor=round(fy_, 3),
                         rev=round(rev / 1e9, 2) if rev is not None else None, ni=round(ni / 1e9, 2) if ni is not None else None,
                         margin=round(100 * ni / rev, 1) if rev and ni is not None else None, fcf=round(fcf / 1e9, 2) if fcf is not None else None,
                         roe=round(100 * ni / eq, 1) if eq and ni is not None else None, debt=round(v('debt') / 1e9, 2) if v('debt') is not None else None,
                         cash=round(v('cash') / 1e9, 2) if v('cash') is not None else None, shares=round(v('sh') * fac.get(y, 1.0) / 1e6, 0) if v('sh') else None))
    return dict(cik=cik, name=d.get('entityName') or name, years=rows, source='SEC XBRL 10-K')

if __name__ == '__main__':
    import sys; print(json.dumps(ten_years(sys.argv[1]), indent=1))
