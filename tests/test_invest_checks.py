# -*- coding: utf-8 -*-
"""Rules of the Invest engine (engine/checks.py): python3 tests/test_invest_checks.py   (needs pandas + numpy)"""
import datetime as dt, os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine'))
import pandas as pd, checks as CK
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

    def test_steps(self): self.assertEqual([CK.allocation(r, []) for r in (29, 30, 54, 55)], [8, 5, 5, 2.5])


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


if __name__ == '__main__': unittest.main()
