# -*- coding: utf-8 -*-
"""Rules of the Invest engine (engine/checks.py): python3 tests/test_invest_checks.py   (needs pandas + numpy)"""
import datetime as dt, os, sys, unittest
from unittest import mock
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine'))
import pandas as pd, checks as CK, sec10 as SEC
GOOD = dict(de=40, fcf=5.0, dilution_pct=1, beta=1.0, n_years=10, profit_years=10)
RULE = dict(tgt=.03, stop=.10, mx=10, cost=.002)


def sim(bars, sig, rule=RULE):
    o, h, l, c = zip(*bars); return CK.simulate([f'd{i}' for i in range(len(bars))], o, h, l, c, sig, rule, 0)


class Risk(unittest.TestCase):
    def test_complete(self): self.assertEqual(CK.risk_checks(GOOD, False), ([], [])); self.assertEqual(CK.allocation(0, []), 8)

    def test_each_missing_number_is_reported_and_stops_the_amount(self):
        for k, code in (('de', 'debt'), ('fcf', 'fcf'), ('dilution_pct', 'dilut'), ('beta', 'vol'), ('n_years', 'loss')):
            for empty in (None, float('nan')) if k != 'n_years' else (None, 0):
                bad, miss = CK.risk_checks({**GOOD, k: empty}, False)
                self.assertEqual((bad, miss), ([], [code])); self.assertIsNone(CK.allocation(0, miss))

    def test_zero_is_a_number(self): self.assertEqual(CK.risk_checks({**GOOD, 'de': 0, 'beta': 0}, False), ([], []))

    def test_bad(self): self.assertEqual(CK.risk_checks(dict(de=200, fcf=-1, dilution_pct=30, beta=2, n_years=10, profit_years=5), False), (['debt', 'fcf', 'dilut', 'vol', 'loss'], []))

    def test_coin_has_no_balance_sheet(self): self.assertEqual(CK.risk_checks({}, True), ([], []))

    def test_steps(self): self.assertEqual([CK.allocation(r, []) for r in (0, 24, 25, 49, 50)], [8, 8, 5, 5, 2.5])
    def test_answer(self): self.assertEqual([CK.answer(c, m) for c, m in (('under', ['bank']), ('bargain', ['debt']), ('under', []), ('exp', ['bank']), ('fair', ['bank']))], ['norisk', 'norisk', 'under', 'exp', 'fair'])
    def test_no_filings(self):
        S = 'SEC 10-K (10 years)'
        self.assertEqual([CK.no_filings(*x) for x in ((True, None, S), (True, 'HTTP 503', None), (True, 'HTTP 503', S), (True, None, None), (False, None, None))], [None, 'nosec', 'nosec', 'other', 'other'])
    def test_level(self):
        self.assertEqual([CK.risk_level(*x) for x in ((0, []), (0, ['earnings_soon']), (0, ['loss']), (10, ['debt']), (20, []), (35, []), (60, ['loss']))], [0, 0, 25, 25, 25, 35, 60])


class Weeks(unittest.TestCase):
    def s(self, weeks): return pd.Series(range(1, weeks + 1), index=pd.date_range('2015-01-02', periods=weeks, freq='7D'), dtype=float)

    def test_199_weeks_is_not_a_200_week_average(self): self.assertIsNone(CK.ma200w(self.s(199))); self.assertIsNone(CK.ma200w(self.s(100)))

    def test_200_and_more(self): self.assertEqual(CK.ma200w(self.s(200)), 100.5); self.assertEqual(CK.ma200w(self.s(250)), 150.5)


class PriceAge(unittest.TestCase):
    def test_stock(self):
        fri = dt.date(2026, 12, 18)
        self.assertEqual(CK.price_status(fri, dt.date(2026, 12, 22), False), (4, False)); self.assertEqual(CK.price_status(fri, dt.date(2026, 12, 23), False), (5, True))

    def test_coin(self): self.assertTrue(CK.price_status(dt.date(2026, 12, 18), dt.date(2026, 12, 21), True)[1])


class Simulation(unittest.TestCase):
    def test_enters_at_next_open_not_at_signal_close(self):
        b, s, o, p = sim([(100, 100, 100, 100), (102, 103, 101, 102), (102, 106, 102, 105)], [1, 0, 0])
        self.assertEqual((b[0]['d'], b[0]['p'], b[0]['sig']), ('d1', 102, 'd0')); self.assertAlmostEqual(s[0]['p'], 105.06); self.assertEqual(s[0]['why'], 'target')

    def test_gap_below_stop_fills_at_the_open(self):
        b, s, o, p = sim([(100,) * 4, (100, 101, 99, 100), (70, 75, 68, 72)], [1, 0, 0]); self.assertEqual((s[0]['p'], s[0]['why']), (70, 'stop-gap')); self.assertAlmostEqual(s[0]['r'], -30.2)

    def test_stop_inside_the_day_and_stop_first_when_both(self):
        self.assertEqual(sim([(100,) * 4, (100, 104, 89, 95)], [1, 0])[1][0]['p'], 90)

    def test_signal_on_last_day_is_pending_not_a_trade(self):
        b, s, o, p = sim([(100,) * 4, (100, 101, 99, 98)], [0, 1]); self.assertEqual((b, s, o), ([], [], None)); self.assertEqual(p, dict(d='d1', p=98.0))

    def test_time_exit_after_max_days(self):
        b, s, o, p = sim([(100, 101, 99, 100)] * 13, [1] + [0] * 12); self.assertEqual((s[0]['d'], s[0]['why']), ('d10', 'time'))

    def test_open_trade(self): self.assertEqual(sim([(100, 101, 99, 100)] * 5, [1, 0, 0, 0, 0])[2]['d'], 'd1')

    def test_no_stop_rule(self): self.assertEqual(sim([(100,) * 4, (100, 101, 50, 60), (60, 104, 60, 103)], [1, 0, 0], {**RULE, 'stop': None})[1][0]['why'], 'target')


class Periods(unittest.TestCase):
    def test_overlap(self): self.assertEqual((CK.separate_periods(2520, 252), CK.separate_periods(2520, 756), CK.separate_periods(40, 252)), (10, 3, 0))


class ProfitFits(unittest.TestCase):
    def test_same_company_same_size(self): self.assertTrue(CK.eps_fits(11.95, 12.64)); self.assertTrue(CK.eps_fits(10, 15)); self.assertTrue(CK.eps_fits(-1, -9))

    def test_more_than_one_and_a_half_times(self): self.assertFalse(CK.eps_fits(5.78, 0.56)); self.assertFalse(CK.eps_fits(4.6, 12.06)); self.assertFalse(CK.eps_fits(1.7, -3.43)); self.assertFalse(CK.eps_fits(-1, 2))

    def test_missing_is_not_a_yes(self): self.assertIsNone(CK.eps_fits(5, None)); self.assertIsNone(CK.eps_fits(None, 5)); self.assertIsNone(CK.eps_fits(5, float('nan')))


class Dividend(unittest.TestCase):
    D = dt.date

    def test_twelve_months_over_price(self):
        d = [(self.D(2025, 11, 10), .26), (self.D(2026, 2, 9), .26), (self.D(2026, 5, 11), .27), (self.D(2026, 8, 10), .27), (self.D(2026, 11, 9), .27)]
        self.assertEqual(CK.dividend_yield(d, self.D(2026, 12, 17), 320), round(100 * 1.07 / 320, 2))   # 0.33 %, never 33 %

    def test_a_payment_a_few_days_early_is_not_a_fifth_quarter(self):
        d = [(self.D(2025, 12, 19), 1), (self.D(2026, 3, 18), 1), (self.D(2026, 6, 18), 1), (self.D(2026, 9, 18), 1), (self.D(2026, 12, 16), 1)]
        self.assertEqual(CK.dividend_yield(d, self.D(2026, 12, 17), 100), 4)

    def test_monthly(self): self.assertEqual(CK.dividend_yield([(self.D(2026, m, 1), 1) for m in range(1, 13)], self.D(2026, 12, 17), 100), 12)

    def test_none_paid(self): self.assertIsNone(CK.dividend_yield([], self.D(2026, 12, 17), 100)); self.assertIsNone(CK.dividend_yield([(self.D(2024, 1, 1), 5)], self.D(2026, 12, 17), 100))


def filing(eps=None, ni=None, sh=None, front=None, cur='USD', first=2020):
    """A made-up set of yearly reports. A value may be a list [(filed year, value), ...] when later reports repeat the year in another way."""
    def rows(vals, dur=True):
        out = []
        for i, v in enumerate(vals or []):
            y = first + i
            for fy, x in (v if isinstance(v, list) else [(y + 1, v)]):
                if x is not None: out.append(dict(start=f'{y}-01-01', end=f'{y}-12-31', val=x, filed=f'{fy}-02-20', form='10-K'))
        return out
    g = {}
    if eps: g['EarningsPerShareDiluted'] = {'units': {cur + '/shares': rows(eps)}}
    if ni: g['NetIncomeLoss'] = {'units': {cur: rows(ni)}}
    if sh: g['WeightedAverageNumberOfDilutedSharesOutstanding'] = {'units': {'shares': rows(sh)}}
    d = {'us-gaap': g}
    if front: d['dei'] = {'EntityCommonStockSharesOutstanding': {'units': {'shares': [dict(end=f'{first + i + 1}-01-31', val=v, filed=f'{first + i + 1}-02-20', form='10-K') for i, v in enumerate(front)]}}}
    return {'facts': d}


def years(d, **k):
    with mock.patch.object(SEC, 'facts', lambda c: d), mock.patch.object(SEC, 'cik_of', lambda t: ('1', 'X')): return SEC.ten_years('X', **k)


class YearlyReports(unittest.TestCase):
    """Rows 76 and 77 of the judge's list: McDonald's 4.8 million a share, Booking before its 25:1 split."""
    def test_share_count_filed_in_millions_is_not_a_split(self):
        r = years(filing(eps=[6.31, 10.04, 8.33, 11.56], ni=[4730.5e6, 7545.2e6, 6177.4e6, 8468.8e6], sh=[750.1e6, [(2022, 751.8e6), (2024, 751.8)], 741.3, 732.3]))['years']
        self.assertEqual([y['eps'] for y in r], [6.31, 10.04, 8.33, 11.56]); self.assertEqual([y['shares'] for y in r], [750, 752, 741, 732]); self.assertEqual({y['split_factor'] for y in r}, {1.0})

    def test_share_count_filed_in_thousands(self):
        r = years(filing(eps=[None, -5.02], ni=[-872.9e6, -1035.6e6], sh=[None, 206475]))['years']; self.assertEqual((r[0]['eps'], r[1]['shares']), (-4.23, 206))

    def test_split_after_the_last_report(self):
        r = years(filing(eps=[172.69, 165.57], ni=[5882e6, 5404e6], sh=[34.06e6, 32.64e6]), splits=[('2022-04-06', 25.0)])['years']
        self.assertEqual([y['eps'] for y in r], [6.91, 6.62]); self.assertEqual([y['shares'] for y in r], [852, 816])

    def test_split_already_in_the_later_report(self):
        r = years(filing(eps=[[(2021, 10.0), (2023, 1.0)], 1.2], ni=[1e9, 1.2e9], sh=[[(2021, 1e8), (2023, 1e9)], [(2022, 1e8), (2023, 1e9)]]), splits=[('2022-06-01', 10.0)])['years']; self.assertEqual(r[0]['eps'], 1.0)

    def test_new_shares_and_spin_offs_are_not_splits(self):
        r = years(filing(eps=[2.56, 3.02], ni=[2000e6, 4000e6], sh=[781e6, 1325e6]), splits=[('2023-01-04', 1.281)])['years']; self.assertEqual([y['eps'] for y in r], [2.56, 3.02])
        self.assertTrue(all(SEC.real_split(x) for x in (25, 1.5, 0.1, 1 / 12, 1.05, 4 / 3, 0.2))); self.assertFalse(any(SEC.real_split(x) for x in (1.281, 1.253, 1.061, 0.9535, 1.589, 1, 0)))

    def test_smallest_share_class_alone_gives_no_profit_per_share(self):
        r = years(filing(ni=[86.7e6, 229e6], sh=[1.9e6, 1.66e6], front=[80e6, 88e6]))['years']; self.assertEqual([y['eps'] for y in r], [None, None])

    def test_missing_count_between_two_known_ones(self): self.assertEqual(SEC.shares_in(2022, {2020: 90, 2024: 100}), 95); self.assertIsNone(SEC.shares_in(2022, {2020: 10, 2024: 100})); self.assertEqual(SEC.shares_in(2021, {2020: 10}), 10)

    def test_another_currency_gives_no_dollar_profit_per_share(self):
        r = years(filing(eps=[6.7, 5.5], ni=[130e9, 103e9], sh=[19e9, 19e9], cur='CNY'), shares_now=2e9); self.assertEqual(r['currency'], 'CNY'); self.assertEqual([y['eps'] for y in r['years']], [None, None]); self.assertEqual(r['years'][0]['ni'], 130)

    def test_no_split_list_no_numbers(self):
        def boom(): raise KeyError('Stock Splits')
        self.assertNotIn('years', years(filing(eps=[1, 2], ni=[1e9, 2e9], sh=[1e9, 1e9]), splits=boom))


class TaxBooking(unittest.TestCase):
    def test_profit_made_by_a_tax_booking(self): self.assertTrue(CK.tax_profit(1.507, -1.18)); self.assertTrue(CK.tax_profit(1.0, -1.2))   # Nutanix 2026; a loss before tax
    def test_normal_years(self): self.assertFalse(CK.tax_profit(1.0, 0.25)); self.assertFalse(CK.tax_profit(1.0, -0.1)); self.assertFalse(CK.tax_profit(-1.0, -0.5)); self.assertFalse(CK.tax_profit(1.0, None)); self.assertFalse(CK.tax_profit(None, -1))
    def test_the_engine_asks_it_first(self):
        s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine', 'analyze.py'), encoding='utf-8').read()
        self.assertLess(s.index('CK.tax_profit('), s.index('CK.eps_fits('))


class EveryKindOfName(unittest.TestCase):
    def test_debt_without_a_ratio(self):
        self.assertEqual(CK.debt_ratio(None, 54.54, -0.34), (None, True))   # McDonald's: own capital below zero
        self.assertEqual(CK.debt_ratio(None, 0, 16), (0.0, False)); self.assertEqual(CK.debt_ratio(None, 5, 10), (50, False)); self.assertEqual(CK.debt_ratio(80, 5, -1), (80, False))
        self.assertEqual(CK.debt_ratio(None, None, -3), (None, False)); self.assertEqual(CK.debt_ratio(None, 5, None), (None, False))
    G = dict(fcf=1, dilution_pct=0, beta=1, n_years=10, profit_years=10)
    def test_negative_equity_is_heavy_debt_not_missing(self): self.assertEqual(CK.risk_checks(dict(self.G, de=None, no_equity=True), False), (['debt'], [])); self.assertEqual(CK.risk_checks(dict(self.G, de=None), False), ([], ['debt']))
    def test_bank_and_insurer(self):
        self.assertEqual(CK.risk_checks(dict(self.G, de=900, fcf=-20, lender='bank'), False), ([], ['bank'])); self.assertIsNone(CK.allocation(0, ['bank'])); self.assertEqual(CK.risk_checks(dict(self.G, de=200, fcf=-20, lender='insurer'), False), (['debt'], []))
        b = CK.business; F_ = 'Financial Services'; self.assertEqual([b(F_, 'Banks - Regional', None), b(F_, 'Credit Services', 'bank'), b(F_, 'Credit Services', None), b(F_, 'Insurance - Life', None), b(F_, 'Insurance Brokers', 'insurer'), b('Technology', 'Software', 'bank'), b(None, None, 'bank')], ['bank', 'bank', None, 'insurer', None, None, 'bank'])
    def test_fund(self): self.assertTrue(CK.is_fund('ETF', None, 11, 'SPDR Gold Shares')); self.assertTrue(CK.is_fund(None, None, 0, 'iShares Russell 2000 Index Fund')); self.assertFalse(CK.is_fund('EQUITY', None, 0, 'Fundrise')); self.assertFalse(CK.is_fund(None, 'Energy', 9, 'X Fund')); self.assertEqual(CK.risk_checks(dict(fund=True), False), ([], []))
    def test_newest_balance_sheet(self):
        import datetime as dt
        g = {'StockholdersEquity': {'units': {'USD': [dict(end='2025-12-31', val=-1.8e9, form='10-K', filed='2026-02-20'), dict(end='2026-09-30', val=-0.3e9, form='10-Q', filed='2026-11-01'), dict(end='2026-10-30', val=9e9, form='8-K', filed='2026-11-02')]}}}; T_ = dt.date(2026, 12, 30)
        self.assertEqual(SEC.newest(g, SEC.TAGS['eq'], today=T_), -0.3e9); self.assertIsNone(SEC.newest(g, SEC.TAGS['eq'], today=dt.date(2029, 1, 1))); self.assertIsNone(SEC.newest(g, SEC.TAGS['eq'], 'EUR', today=T_))
    def test_filings_not_reachable_is_not_another_value(self):
        s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine', 'analyze.py'), encoding='utf-8').read(); self.assertIn("SECALL.get('error')", s)
        import urllib.error; old, sl, SEC.time.sleep = SEC.urllib.request.urlopen, SEC.time.sleep, lambda x: None; n = []
        def busy(*a, **k): n.append(1); raise urllib.error.HTTPError('x', 503, 'busy', {}, None)
        def none(*a, **k): raise urllib.error.HTTPError('x', 404, 'no', {}, None)
        try:
            c, SEC.cik_of = SEC.cik_of, lambda t: ('0000000000', 'X'); SEC.urllib.request.urlopen = busy; self.assertEqual(SEC.ten_years('X'), {'error': 'HTTP 503'}); self.assertEqual(len(n), 3); SEC.urllib.request.urlopen = none; self.assertIsNone(SEC.ten_years('X'))
        finally: SEC.cik_of = c; SEC.urllib.request.urlopen = old; SEC.time.sleep = sl


class DailyCheck(unittest.TestCase):
    """check_all.py: a right report has no fault, and each planted fault is found."""
    N = dict(t='X', px=100, mode='investable', value=125, price_to_value=.8, steps=[95, 85, 75], sell=[187.5, 250], profile=dict(div_12m=1.5), risk_score=0, risk_codes=[], risk_missing=[], position_pct_of_capital=8, quality=70, fundamentals=dict(source='SEC 10-K (10 years)', de=40, debt=5, equity=12, n_years=10), future=dict(cone={'12m': dict(p10=80, p25=90, p50=110, p75=130, p90=150)}))
    def test_right_and_planted(self):
        import check_all as A, copy
        self.assertEqual(A.faults(self.N), []); F_ = self.N['fundamentals']
        for kind, ch in {'price / value': dict(value=200), 'value missing': dict(value=None), 'value where there can be none': dict(mode='fund', risk_score=None, quality=None), 'buy steps not falling': dict(steps=[80, 85, 75]), 'sell price under a buy step': dict(steps=[195, 85, 75]), 'dividend': dict(profile=dict(div_12m=57)),
                         'debt known but not judged': dict(risk_missing=['debt'], position_pct_of_capital=None), 'heavy debt and risk do not agree': dict(fundamentals=dict(F_, no_equity=True)), 'bank judged like a shop': dict(fundamentals=dict(F_, lender='bank')), 'fund judged as a company': dict(mode='fund', value=None),
                         'share of money at unknown risk': dict(risk_missing=['vol']), 'low risk beside a reason or a warning': dict(warnings=['loss']), 'share of money does not follow the risk': dict(risk_score=30, risk_why=['x']), 'risk without a reason': dict(risk_score=30, position_pct_of_capital=5),
                         'good verdict at unknown risk': dict(risk_missing=['vol'], position_pct_of_capital=None, verdict_code='under'), 'real value without yearly reports': dict(fundamentals=dict(F_, source=None)), 'quality without reports': dict(fundamentals=dict(F_, n_years=0)), 'range not in order': dict(future=dict(cone={'12m': dict(p10=80, p25=120, p50=110, p75=130, p90=150)})), 'no price': dict(px=None)}.items():
            self.assertEqual(A.faults(dict(copy.deepcopy(self.N), **ch)), [kind], kind)


if __name__ == '__main__': unittest.main()
