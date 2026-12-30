# -*- coding: utf-8 -*-
"""Data-QA review 1 / 19 + research-validity review: one registry of model claims (claims.json), four tags only, live counts with a
too-few flag, no check marks, never "verified"; the test list honours the stop (m4.restop); 'Check these first' says when it was built
and takes a day's move from the daily candle.   python3 test_data_claims.py [engine dir]"""
import sys, os, json, tempfile, subprocess, datetime as dt
ENG = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, ENG)
import pandas as pd
import claims as CL, m4
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
with tempfile.TemporaryDirectory() as t:
    D = os.path.join(t, 'data'); os.makedirs(D)
    W_ = lambda n, o: json.dump(o, open(os.path.join(D, n), 'w'))
    # models.json as the OLD private engine wrote it (check marks, old numbers): the registry must not pass them on
    W_('models.json', dict(at='2026-12-17T20:41:40Z', since='2026-12-15', models={'snap': dict(name='Index Snapback', tag='✅ strongest · rare', win=80, avg=1.1, worst=-8.2), 'flush': dict(name='Market Flush Rebound', tag='✅ tested', win=70, avg=0.39)},
                           trades=[dict(m='etfr', status='open'), dict(m='etfr', status='closed', r=0.67)], rec={'etfr': dict(n=1, w=1, sum=0.67, rule=1)}))
    W_('journal.json', dict(start='2026-12-04 12:06', open={'A|4hb|x': dict(t='A', tf='4hb', at='x')}, closed=[dict(t='S', tf='30mb', at='a', r=-1.0), dict(t='S', tf='30m', at='a', r=-1.0)] + [dict(t=f'T{i}', tf='30m', at='b', r=(1.0 if i % 3 == 0 else -1.5)) for i in range(40)]))
    W_('m4.json', dict(start='2026-12-08', open={'SO': dict(kind='stocks', entry=90.0), 'X': dict(kind='stocks')}, closed=[dict(t='QQQ', kind='intense', past=True, r=r) for r in (9.5, 12, 3, -2.25, 8, 20, 5, 7, 11, 9)] + [dict(t='A', kind='stocks', past=True, r=-38.28, why='time')]))
    CL.main(D, ENG); c = json.load(open(os.path.join(D, 'claims.json'))); M = c['models']; txt = json.dumps(c, ensure_ascii=False)
    ok(set(m['tag'] for m in M.values()) <= {'tested', 'too_few', 'shadow', 'paused'} and all(k in M for k in ('swing', 'tps', 'crypto', 'intense', '4h', '4hb', '30m', '30mb', '8h', 'plus', 'etfr', 'snap', 'dip', 'cbs', 'flush', 'wash', 'hermes')), 'every model in one file, tag is one of four words')
    ok('✅' not in txt and 'verified' not in txt.lower() and 'proven' not in txt.lower() and 'strongest' not in txt and 'elcaro' not in txt.lower(), 'no check marks, never "verified", no private names')
    for k, m in M.items():
        tt = m['test']; ok(all(a in tt for a in ('period', 'n', 'win', 'avg', 'worst', 'small', 'n_known', 'caveats')) and 'live' in m and all(a in m['live'] for a in ('n', 'n_open', 'enough', 'note')) and m['line'] and 'no_stop' in m, f'{k}: test period, sample size, win, average, worst, tag, live counts')
    # owner 23 Dec 2026: the bar for BUY NOW is written out in claims.py and decides every rule
    ok([k for k, m in M.items() if m.get('buy')] == ['tps'], 'only WOLF 90 passes the whole bar: ' + str([k for k, m in M.items() if m.get('buy')]))
    ok(M['swing']['why'] == 'It did not clearly beat buying on any day.' and M['crypto']['why'] == M['swing']['why'], 'Swing and Crypto: no clear edge over any-day buying')
    ok(M['4h']['why'] == 'It did not clearly beat buying on any day.' and M['4hb']['why'] == 'It is tested on 2.7 years only.', 'both 4h rules are held: three stars by the edge (+0.67% against +0.82% on any day), two stars by the years')
    ok(M['intense']['why'] == 'Its test has too few trades to judge.' and M['tps']['why'] is None, 'too few trades / passes')
    import claims as CL
    import re as _re; _h = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'index.html'), encoding='utf-8').read()
    ok('' < (_re.search(r"const CLM_REV='([^']+)'", _h) or [0, ''])[1] <= CL.REV and c.get('rev') == CL.REV, 'the table is at least as new as the copy inside the app (an older one is ignored there), and claims.json is stamped with it: ' + CL.REV)
    b = dict(tag='tested', test=dict(n=500, avg=1.0, base=dict(avg=0.2), years=10, episodes=200)); ok(CL.can_buy(b), 'a rule that meets every condition may buy')
    for k, v, w in (('avg', 0.4, 'beat'), ('years', 4, 'years only'), ('episodes', 90, 'separate periods'), ('n', 20, 'too few trades')):
        x = dict(tag='tested', test=dict(b['test'], **{k: v})); ok(not CL.can_buy(x) and w in CL.why_watch(x), 'fails on ' + k + ': ' + str(CL.why_watch(x)))
    ok(not CL.can_buy(dict(b, tag='too_few')) and not CL.can_buy(dict(tag='tested', test=dict(n=500, avg=1.0, years=10, episodes=200))), 'not tagged tested, or never compared with any-day buying: no buy')
    ok(M['snap']['test']['win'] == 70 and M['snap']['test']['avg'] == 0.57 and M['snap']['tag'] == 'too_few' and M['snap']['test']['n_days'] == 74, 'Snapback: re-test numbers (70%, +0.57%, 74 signal days), not the old 80% / +1.1%')
    ok(M['flush']['tag'] == 'shadow' and M['flush']['alerts'] is False and M['flush']['test']['avg'] == 0.06, 'Flush: shadow only, about zero')
    h = M['hermes']; ok(h['tag_text'] == '3-year test only' and h['test']['period'] == '2024–2026' and h['test']['n_indep'] == 23 and h['test']['n'] == 922 and h['test']['small'] is True and any('bankrupt or were delisted' in x for x in h['test']['caveats']) and any('20-year daily version' in x for x in h['test']['caveats']), 'Hermes: 3-year test only, 23 separate periods, survivorship and crash caveats')
    ok(M['tps']['no_stop'] is True and M['intense']['no_stop'] is True and M['swing']['no_stop'] is False and M['tps']['test']['win'] == 84 and M['tps']['test']['avg_reserved'] == 0.23, 'WOLF 90: no stop is a flag; 84% and +0.23% on the whole amount set aside')
    ok(M['30m']['tag'] == 'paused' and M['30m']['paused'] is True and M['30m']['alerts'] is False and M['30m']['paused_since'] == '2026-12-10', 'paused model marked')
    ok(M['etfr']['live']['n'] == 1 and M['etfr']['live']['enough'] is False and 'too few to judge' in M['etfr']['live']['note'] and M['etfr']['live']['vs_test'] is None and M['etfr']['live']['n_open'] == 1, 'a live record of 1 trade is counted, never compared with the test')
    l = M['30m']['live']; ok(l['n'] == 41 and M['30mb']['live']['n'] == 1 and l['enough'] is True and l['vs_test'] == 'lower' and 'lower than the test' in l['note'], 'a big live record that is worse than the test says so: ' + l['note'])
    ok(M['swing']['live']['n'] == 0 and M['swing']['live']['n_open'] == 1, 'test rows (past=true) are never counted as live trades; a signal not yet bought is not an open trade')
    ok(M['intense']['test']['n'] == 10 and M['intense']['test']['win'] == 90 and M['intense']['test']['worst'] == -2.25 and M['intense']['test']['small'] is True and M['intense']['tag'] == 'too_few', 'INTENSE BUY: counted from its 10 test rows, small sample')
    ok(M['30mb']['test']['n'] is None and M['30mb']['test']['n_known'] is False and 'sample size not recorded' in M['30mb']['line'] and M['4hb']['test']['n'] == 2805, 'unknown sample size is said, not hidden')
    # owner, 29 Dec 2026: a number whose trades were never stored may not stand as "tested". Every rule that can ring a phone has its trades or signal days counted, or belongs to the independent re-test of 19 Dec 2026
    bad = [k for k, m in M.items() if m['alerts'] and not (m['test'].get('n') or m['test'].get('n_days') or m['test'].get('retest'))]; ok(not bad, 'no phone rule with a number nobody can check: ' + str(bad))
    ok([(M[k]['test']['n'], M[k]['test']['win'], M[k]['test']['avg']) for k in ('cbs', 'wash', '8h')] == [(122, 48, 1.27), (423, 58, 0.68), (75, 56, 0.85)] and not any(M[k]['buy'] for k in ('cbs', 'wash', '8h', 'hermes')), 'BTC/ETH Snapback, Washout 4H and Crypto 8h: the separate count of 28 Dec 2026, and no BUY')
    # judge, 29 Dec 2026: one figure in every place. The phone texts carry the same average as claims.json
    src = {f: open(os.path.join(os.path.dirname(CL.__file__), f), encoding='utf-8').read() for f in ('m4.py', 'notify.py')}
    ok(f"{M['swing']['test']['avg']:+g}% on average after 0.2% costs" in src['m4.py'] and f"{M['crypto']['test']['avg']:+g}% on average after 0.2% costs" in src['m4.py'] and f"it lost {-M['crypto']['test']['at2']['avg']:g}% on average" in src['m4.py'] and all(f"'{k}': ({M[k]['test']['win']}, {M[k]['test']['avg']:g})" in src['notify.py'] for k in ('4h', '4hb', '8h')), 'the phone texts name the same averages as claims.json')
    ok(all('% costs' in m['line'] for m in M.values() if m['test'].get('avg') is not None and ' · average ' in m['line']) and all(m['test']['cost_pct'] >= 2 or (m['test'].get('at2') or {}).get('avg') is not None for m in M.values() if m['grp'] == 'CRYPTO'), 'every average names its cost; a coin rule also says what is left at 2%')
    ok(c['gap_radar']['n'] == 3024 and c['gap_radar']['ai']['n'] == 317 and c['min_live'] == 30, 'gap radar numbers with sample sizes')
    i = json.load(open(os.path.join(D, 'instruments.json')))['items']
    ok(i['TQQQ']['type'] == 'lev_etf' and i['SOXL']['lev'] == 3 and i['BTC']['type'] == 'crypto' and i['VIX']['tradable'] is False and i['SPY']['index'] == 'GSPC' and 'NVDA' not in i, 'instrument flags: leveraged funds, coins, index levels, index funds')
    # models.json from the NEW private engine: its own registry fields win
    W_('models.json', dict(models={'plus': dict(name='Bounce Plus', tag='x', status='paused', win=60, avg=0.1, worst=-25.0, period='2010–2026', n=1234, caveats=['c1'], risk=['r1'])}, rec={}, trades=[]))
    CL.main(D, ENG); p = json.load(open(os.path.join(D, 'claims.json')))['models']['plus']
    ok(p['tag'] == 'paused' and p['test']['n'] == 1234 and p['test']['win'] == 60 and p['test']['period'] == '2010–2026' and p['test']['caveats'] == ['c1'] and p['risk'] == ['r1'] and p['test']['n_known'], 'fields published by the private engine are used as they are')
    # ---- the test list honours the stop
    ix = pd.to_datetime(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-22', '2026-10-30', '2026-11-11'])
    X = {'INTC': pd.DataFrame(dict(Open=[102.52, 99.59, 99.54, 87.92, 68.36, 61.67], High=[103.2, 102.9, 101.3, 89.2, 68.8, 64.1], Low=[100.71, 98.23, 97.67, 84.65, 63.2, 60.95], Close=[101.35, 102.81, 98.12, 85.49, 65.76, 62.5]), index=ix),
         'GAPS': pd.DataFrame(dict(Open=[100, 100, 99, 70, 69, 68], High=[101, 101, 100, 71, 70, 69], Low=[99, 99, 98, 66, 67, 66], Close=[100, 100, 99, 68, 68, 67.0]), index=ix),
         'FINE': pd.DataFrame(dict(Open=[100, 100, 101, 102, 103, 104], High=[101, 102, 103, 104, 105, 106], Low=[99, 99, 100, 101, 102, 103], Close=[100, 101, 102, 103, 104, 105.0]), index=ix)}
    row = lambda t, e, x, r, why: dict(t=t, kind='stocks', sig_d='2026-10-12', entry_d='2026-10-13', entry=e, exit_d='2026-11-11', exit=x, r=r, why=why, past=True)
    S = dict(closed=[row('INTC', 99.589996, 61.669998, -38.28, 'time'), row('GAPS', 100.0, 68.0, -32.2, 'time'), row('FINE', 100.0, 104.0, 3.8, 'signal'), row('NODATA', 10.0, 9.0, -10.2, 'time'), dict(t='LIVE', kind='stocks', sig_d='2026-10-12', entry_d='2026-10-13', entry=1, exit_d='2026-11-11', exit=0.5, r=-50, why='time'),
                     dict(t='QQQ', kind='intense', sig_d='2008-01-22', entry_d='2008-01-23', entry=36.5, exit_d='2008-04-21', exit=40.0, r=9.48, why='signal', past=True)])
    n = m4.restop(S, X); C = {c['t']: c for c in S['closed']}
    a = C['INTC']; ok(a['why'] == 'stop' and a['how'] == 'stop' and a['exit_d'] == '2026-10-22' and a['r'] == -13.7 and a['stop'] == 86.1475 and a['gap'] is False and a['was']['r'] == -38.28, 'INTC -38.3% "time limit" -> stopped 22 Oct at the 15% stop, -13.7%: ' + str((a['exit_d'], a['r'], a['why'])))
    g = C['GAPS']; ok(g['why'] == 'stop' and g['gap'] is True and g['exit'] == 70.0 and g['r'] == -30.2, 'a gap under the stop is recorded at the open (-30.2%), not at the stop price: ' + str((g['exit'], g['r'])))
    ok(C['FINE']['why'] == 'signal' and C['FINE']['how'] == 'rule' and C['FINE']['r'] == 3.8 and 'was' not in C['FINE'], 'a trade that never touched its stop is untouched; exit marked "rule"')
    ok('rs' not in C['NODATA'] and C['NODATA']['how'] == 'time' and C['LIVE']['r'] == -50 and C['QQQ']['how'] == 'rule' and n == (3, 2, 1) and S['restop']['changed'] == 2, 'rows without candles are left and counted; live rows and no-stop rules are never rewritten: ' + str(n))
    ok(m4.restop(S, X)[:2] == (0, 0) and C['INTC']['r'] == -13.7, 'running it again changes nothing')
    Sx = dict(open={}, closed=[]); msgs = []; r = pd.Series(dict(O=80.0, H=81, L=79, C=80.0))
    m4._manage(Sx, dict(sig_d='2026-10-12', entry=100.0, entry_d='2026-10-13', days=2, stop=85.0), 'ZZ', r, '2026-10-16', 'stocks', msgs, False, 20, 'm4')
    ok(Sx['closed'][0]['how'] == 'stop' and Sx['closed'][0]['gap'] is True and Sx['closed'][0]['exit'] == 80.0, 'new live rows carry how / gap too')
    # ---- 'Check these first': build time, session, close-to-close move
    B = os.path.join(t, 'tr'); os.makedirs(os.path.join(B, 'data', 'c')); open(os.path.join(B, 'index.html'), 'w').write('const SEC={"MU":"ai"};')
    NYT = lambda d: int(pd.Timestamp(d, tz='America/New_York').timestamp())
    days = pd.bdate_range(end='2026-12-16', periods=59); cl = [100.0] * 58 + [107.87]
    def candles(days, cl): json.dump({'1d': {'ind': dict(t=[NYT(str(x.date())) for x in days], c=cl, h=[x * 1.01 for x in cl], l=[x * .99 for x in cl], e200=[110.0] * len(cl), rsi=[50] * len(cl), v=[1000] * len(cl))}}, open(os.path.join(B, 'data', 'c', 'MU.json'), 'w'))
    candles(days, cl)
    json.dump(dict(items=[dict(t='MU', g=9.0, rd='2026-12-15', ses='reg', at='2026-12-16T19:00:00Z')]), open(os.path.join(B, 'data', 'radar.json'), 'w'))
    json.dump(dict(at='2026-12-17T00:00:00Z', ev=[]), open(os.path.join(B, 'data', 'econ.json'), 'w'))
    def run(now):
        subprocess.run([sys.executable, os.path.join(ENG, 'focus.py'), B], check=True, capture_output=True, env=dict(os.environ, WOLF_NOW=now)); return json.load(open(os.path.join(B, 'data', 'focus.json')))
    f = run('2026-12-17T13:32:00Z'); r0 = f['items'][0]
    ok(f['when'] == 'pre' and f['ses'] == 'pre' and f['data_day'] == '2026-12-16' and f['for_day'] == '2026-12-17' and f['at'] == '2026-12-17T13:32:00Z' and f['title'] == 'Before the open' and "yesterday's close" in f['basis'], 'built before the open: says the numbers are yesterday close, not "today": ' + str({k: f[k] for k in ('when', 'ses', 'data_day', 'for_day')}))
    ok(r0['gap']['pct'] == 7.9 and r0['gap']['kind'] == 'close' and r0['gap']['alert'] == 9.0 and any('+7.9% on Wed 16 Dec, close to close' in x for x in [r0['why']] + r0['more']), 'the move of a finished day comes from the daily candle (+7.9%), not the alert (+9.0%): ' + str(r0['gap']))
    candles(pd.bdate_range(end='2026-12-17', periods=60), cl + [120.0])
    f = run('2026-12-17T15:00:00Z'); ok(f['when'] == 'live' and f['day_done'] is False and f['next_at'] == '2026-12-17T15:35:00Z' and 'not final' in f['basis'], 'built during the session: marked not final, next build time given')
    f = run('2026-12-17T21:10:00Z')
    ok(f['when'] == 'close' and f['ses'] == 'post' and f['day_done'] is True and f['data_day'] == '2026-12-17' and f['title'] == 'After the close' and 'official close' in f['basis'] and f['items'][0]['r5'] == 20.0, 'built after the close: says so, 5-day move includes the day: ' + str({k: f[k] for k in ('when', 'ses', 'data_day', 'day_done')}))
print(f'data claims: {P} passed, {F} failed'); sys.exit(1 if F else 0)
