# Regression (16 Dec 2026): the daily base was a day old, so a new jump was measured against the close two days back.
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import pandas as pd, gapradar as G
ET = 'America/New_York'
now = pd.Timestamp('2026-12-16 08:30', tz=ET)
prev = pd.date_range('2026-12-15 09:30', '2026-12-15 15:55', freq='5min', tz=ET)
pre = pd.date_range('2026-12-16 07:00', '2026-12-16 08:25', freq='5min', tz=ET)
ix = prev.append(pre)
c = pd.Series([109.0] * len(prev) + [127.6] * len(pre), index=ix.tz_convert('UTC'))
bars = {'CBRS': pd.DataFrame({'Close': c, 'Volume': 1000.0})}
base = {'CBRS': dict(c=102.03, d='2026-12-14', up=False, dv=1.2e9)}
J = G.scan(bars, base, now, 'pre')
ok = len(J) == 1 and J[0]['rd'] == '2026-12-15' and abs(J[0]['ref'] - 109.0) < 1e-9 and abs(J[0]['g'] - 17.1) < 0.1
# a fresh base must stay as it was
base2 = {'CBRS': dict(c=109.0, d='2026-12-15', up=False, dv=1.2e9)}
J2 = G.scan(bars, base2, now, 'pre')
ok2 = len(J2) == 1 and J2[0]['rd'] == '2026-12-15'
print('stale base:', 'passed' if ok else f'FAILED {J}', '| fresh base:', 'passed' if ok2 else f'FAILED {J2}')
sys.exit(0 if ok and ok2 else 1)
