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


def risk_checks(F, is_crypto):
    """(codes that are bad, codes that could not be checked). A coin has no balance sheet: those checks do not apply to it."""
    bad, missing = [], []
    if is_crypto:
        b = _num(F.get('beta')); return (['vol'] if b is not None and b > 1.6 else []), []
    for key, code, is_bad in _CHECKS:
        v = _num(F.get(key))
        if v is None: missing.append(code)
        elif is_bad(v): bad.append(code)
    if not F.get('n_years') or F.get('profit_years') is None: missing.append('loss')
    elif F['profit_years'] < F['n_years'] - 1: bad.append('loss')
    return bad, missing


def allocation(risk, missing):
    """Largest share of the money in %, or None when a risk check could not be done."""
    if missing: return None
    return 8 if risk < 30 else 5 if risk < 55 else 2.5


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
