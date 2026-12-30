# -*- coding: utf-8 -*-
"""Pure calculation rules used by analyze.py (no network), so they can be tested: tests/test_invest_checks.py.
22 Dec 2026: missing data never counts as good data; a signal at the close is entered at the NEXT open; gaps fill at the open."""
import datetime as dt

# field -> (short code, points if bad, is it bad?)
_CHECKS = (('de', 'debt', lambda v: v > 150), ('fcf', 'fcf', lambda v: v < 0), ('dilution_pct', 'dilut', lambda v: v > 20), ('beta', 'vol', lambda v: v > 1.6))


def _num(v):
    try: v = float(v)
    except (TypeError, ValueError): return None
    return v if v == v and abs(v) != float('inf') else None


def debt_ratio(de, debt, equity):
    """(debt / equity in %, own capital gone?). Price sources give no ratio when the equity is zero or below (McDonald's: 54.5 billion of debt, equity
    under zero after years of share buybacks) or when there is no debt at all (Intuitive Surgical). Neither is 'no data'."""
    de, debt, equity = _num(de), _num(debt), _num(equity)
    if de is not None: return de, False
    if debt is None: return None, False
    if debt == 0: return 0.0, False
    if equity is None: return None, False
    if equity <= 0: return None, True
    return round(100 * debt / equity), False


def business(sector, industry, tag):
    """'bank', 'insurer' or None. tag = sec10.lender(). A bank's debt is the money its customers put in, and its cash flow is that money moving:
    debt / equity and free cash flow say nothing about it. An insurer's cash flow is premiums that it will pay out later."""
    i = industry or ''
    if sector and sector != 'Financial Services': return None
    if i.startswith('Banks') or tag == 'bank': return 'bank'
    if i.startswith('Insurance') and 'Brokers' not in i: return 'insurer'
    return 'insurer' if sector and tag == 'insurer' and 'Brokers' not in i else None


def is_fund(quote_type, sector, n_years, name):
    """A fund (index fund, gold, bitcoin fund) is a basket: no profit, no debt of its own, no management to judge."""
    import re
    if quote_type: return str(quote_type).upper() in ('ETF', 'MUTUALFUND')
    return not sector and not n_years and bool(re.search(r'\b(ETF|Fund|SPDR|iShares|ProShares)\b', name or ''))


def risk_checks(F, is_crypto):
    """(codes that are bad, codes that could not be checked). A coin has no balance sheet: those checks do not apply to it, nor to a fund."""
    bad, missing = [], []
    if is_crypto or F.get('fund'):
        b = _num(F.get('beta')); return (['vol'] if b is not None and b > 1.6 else []), []
    skip = {'bank': ('de', 'fcf'), 'insurer': ('fcf',)}.get(F.get('lender'), ())
    for key, code, is_bad in _CHECKS:
        if key in skip: continue
        v = _num(F.get(key))
        if key == 'de' and v is None and F.get('no_equity'): bad.append(code)   # more debt than the company owns
        elif v is None: missing.append(code)
        elif is_bad(v): bad.append(code)
    if F.get('lender') == 'bank': missing.append('bank')   # what makes a bank safe (its loans, its own capital by the bank rules) is not in our data
    if not F.get('n_years') or F.get('profit_years') is None: missing.append('loss')
    elif F['profit_years'] < F['n_years'] - 1: bad.append('loss')
    return bad, missing


MEDIUM, HIGH = 25, 50   # where the words "medium" and "high" begin; the page (index.html, RISK_AT) uses the same two numbers


def risk_level(risk, warnings):
    """The score, never under "medium" once anything was found: a risk reason or a warning on the page's list of problems (the date of the next earnings
    report says nothing about the company). Points alone gave 10 of 100 beside "heavy debt", and 0 beside "loss-making years"."""
    found = risk > 0 or any(w != 'earnings_soon' for w in warnings or [])
    return max(risk, MEDIUM) if found else 0


def allocation(risk, missing):
    """Largest share of the money in %, or None when a risk check could not be done. It follows the word on the page: low, medium, high."""
    if missing: return None
    return 8 if risk < MEDIUM else 5 if risk < HIGH else 2.5


def answer(code, missing):
    """The first answer. "Undervalued: good" cannot stand beside "risk unknown" (JPMorgan): then it is neutral, 'norisk', and the page says what is not known."""
    return 'norisk' if missing and code in ('bargain', 'under') else code


def no_filings(listed, error, source):
    """A real value stands on the yearly reports filed with the SEC and on nothing else. 'nosec': the company files there, but the reports could not be read
    today; 'other': only a few years from another source. None: the reports are there. Four years from another source gave Fox 97.14 instead of 59.95."""
    if listed and error: return 'nosec'
    return None if str(source or '').startswith('SEC') else 'other'


def eps_fits(last, ttm):
    """Does the profit per share of the last yearly report still fit the last 12 months? None = cannot be checked. More than 1.5 times apart, or a profit
    that is now a loss: the yearly number no longer describes the company, so no value may be built on it."""
    last, ttm = _num(last), _num(ttm)
    if last is None or ttm is None: return None
    if last <= 0 or ttm <= 0: return last <= 0 and ttm <= 0
    return max(last, ttm) <= 1.5 * min(last, ttm)


def tax_profit(ni, tax):
    """True when the profit of the year is mostly a tax booking: more than 1.5 times the profit before tax (Nutanix 2026: 1.51 billion after a tax income
    of 1.18 billion, 0.33 before tax). Such a year does not come again, so no value may be built on it. The last 12 months hold the same booking, eps_fits cannot see it."""
    ni, tax = _num(ni), _num(tax)
    if ni is None or tax is None or ni <= 0 or tax >= 0: return False
    return ni > 1.5 * (ni + tax)


def dividend_yield(divs, last_day, px):
    """Dividends of the last 12 months / price, in %. divs: [(date, amount per share)]. None when nothing was paid.
    A payment that comes a few days earlier than last year must not count as a fifth quarter: at most 345 days before the newest one."""
    d = [(x, float(a)) for x, a in divs if a and dt.timedelta(0) <= last_day - x < dt.timedelta(days=365)]
    if not d or not px or px <= 0: return None
    newest = max(x for x, _ in d)
    return round(100 * sum(a for x, a in d if newest - x < dt.timedelta(days=345)) / px, 2)


def ma200w(close):
    """Average of the last 200 weekly closes. None when there are fewer than 200 weeks (never a shorter average under this name)."""
    w = close.resample('W').last().dropna()
    return float(w.iloc[-200:].mean()) if len(w) >= 200 else None


def price_status(last_day, today, is_crypto):
    """(days since the last price, too old?). Stocks: a long weekend is up to 4 days, so 5 or more is old. Coins trade every day."""
    age = (today - last_day).days
    return age, age > (2 if is_crypto else 4)


def separate_periods(n_days, horizon):
    """How many non-overlapping periods the history really holds (daily windows overlap and are not separate cases)."""
    return int(n_days // horizon)


def simulate(dates, op, hi, lo, cl, sig, rule, start):
    """Signal at the close of day i -> buy at the OPEN of day i+1. Stop and target from the entry day on; if the day opens beyond the level, the fill is
    that open. Both levels touched on one day -> the stop counts. After rule['mx'] days: out at the close. Returns buys, sells, open trade, pending signal."""
    n = len(cl); buys, sells, open_pos, pending = [], [], None, None; i = start; stop, tgt, mx = rule['stop'], rule['tgt'], rule['mx']
    while i < n:
        if not sig[i]: i += 1; continue
        ent = i + 1
        if ent >= n: pending = dict(d=dates[i], p=float(cl[i])); break
        e = float(op[ent]); sl = e * (1 - stop) if stop else None; tp = e * (1 + tgt); res = None
        for q in range(ent, min(n, ent + mx)):
            if q > ent and sl is not None and op[q] <= sl: res = (q, float(op[q]), 'stop-gap')
            elif q > ent and op[q] >= tp: res = (q, float(op[q]), 'target')
            elif sl is not None and lo[q] <= sl: res = (q, sl, 'stop')
            elif hi[q] >= tp: res = (q, tp, 'target')
            elif q == ent + mx - 1: res = (q, float(cl[q]), 'time')
            if res: break
        buys.append(dict(d=dates[ent], p=e, sig=dates[i]))
        if res is None: open_pos = dict(d=dates[ent], p=e, tgt=tp, stop=sl); break
        sells.append(dict(d=dates[res[0]], p=res[1], r=100 * (res[1] / e - 1 - rule['cost']), why=res[2])); i = res[0] + 1
    return buys, sells, open_pos, pending
