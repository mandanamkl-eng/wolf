"""Tickers that stopped or belong to another company now (retired.py): no new signal and no message for SATS, past counts untouched, the reason in the record, and the daily look for the next one."""
import json, os, re, subprocess, sys, tempfile
H = os.path.dirname(os.path.abspath(__file__)); ENG = os.path.join(H, '..'); sys.path.insert(0, ENG)
import retired as R
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
# the app's list and the engine's list are one list
app = open(os.path.join(ENG, '..', 'index.html'), encoding='utf-8').read(); g = re.search(r'const GONE=(\{.*?\}\});', app).group(1)
G = json.loads(re.sub(r"([{,])(\w+):", r'\1"\2":', g).replace("'", '"'))
ok({t: {k: v for k, v in x.items() if k != 'block'} for t, x in R.LIST.items()} == G, 'app and engine hold the same list')
L = {f: [x.strip() for x in open(os.path.join(ENG, f)) if x.strip()] for f in ('symbols.txt', 'm4_symbols.txt')}
ok(all(t in L['symbols.txt'] + L['m4_symbols.txt'] for t in R.LIST), 'the names stay in the symbol lists')
ok([t for t in R.LIST if R.blocked(t)] == ['SATS'] and not R.blocked('NVDA') and not R.blocked('EA'), 'only SATS is blocked')
# signals: no call any more, history stays
s = {'4h': dict(state='buy', near=True, last={'ev': 'buy', 'at': 'x'}, n=12, win=50, tl=[1]), 'tps': dict(state='sell', near=False, last={'ev': 'sell'})}; q = json.loads(json.dumps(s))
R.hush('SATS', s); ok(s['4h']['state'] == s['tps']['state'] == 'wait' and not s['4h']['near'] and (s['4h']['n'], s['4h']['win'], s['4h']['tl'], s['4h']['last']) == (12, 50, [1], q['4h']['last']), 'SATS waits, its past stays')
ok(R.hush('NVDA', json.loads(json.dumps(q))) == q and R.hush('SATS', None) is None, 'other names untouched')
# the real notify.py: the same fresh buy on SATS and on KO
D = tempfile.mkdtemp(); b = lambda: {'sig': {'4h': dict(state='buy', px=10, stop=8, last=dict(ev='buy', at='2026-12-30 09:30', px=10))}}
json.dump({'items': {'SATS': b(), 'KO': b()}}, open(f'{D}/i.json', 'w')); env = {k: v for k, v in os.environ.items() if not k.startswith(('PUSH', 'NTFY', 'VAPID', 'WOLF'))}
DD = os.path.join(ENG, '..', 'data'); had = os.path.exists(os.path.join(DD, 'alerts.json')); keep = open(os.path.join(DD, 'alerts.json')).read() if had else None
r = subprocess.run([sys.executable, os.path.join(ENG, 'notify.py'), f'{D}/i.json', f'{D}/s.json'], capture_output=True, text=True, env=env)
try: seen = json.load(open(f'{D}/s.json'))
except Exception: seen = []
if had: open(os.path.join(DD, 'alerts.json'), 'w').write(keep)
elif os.path.exists(os.path.join(DD, 'alerts.json')): os.remove(os.path.join(DD, 'alerts.json'))
ok(any(str(k).startswith('KO|') for k in seen) and not any('SATS' in str(k) for k in seen) and 'SATS' not in r.stdout, 'KO is sent, SATS is not: ' + (r.stderr or str(seen))[-200:])
# where signals and jump messages are made
for f, x in (('live.py', 'retired.blocked(s)'), ('live.py', 'retired.hush(k, out[k])'), ('elcaro.py', 'retired.hush(sym, SG)'), ('gapradar.py', 'not retired.blocked(s)'), ('dip.py', 'not retired.blocked(s)')): ok(x in open(os.path.join(ENG, f), encoding='utf-8').read(), f + ' asks the list')
# the record: one note, items untouched, nothing twice
S = {'items': [{'id': 'a', 'sym': 'SATS'}]}; ok(R.note(S, 'T1') == 1 and R.note(S, 'T2') == 0 and len(S['notes']) == 1, 'one note'); n = S['notes'][0]
ok(n['sym'] == 'SATS' and n['at'] == 'T1' and 'Strive' in n['why'] and 'ECHO' in n['why'] and S['items'] == [{'id': 'a', 'sym': 'SATS'}], 'date and reason, messages kept')
import msglog as M
class Src:   # no prices: the note must still be saved
    def __getattr__(s, k): raise RuntimeError('no prices')
json.dump({'v': 1, 'items': []}, open(f'{D}/sent-alerts.json', 'w')); json.dump({'items': []}, open(f'{D}/alerts.json', 'w'))
import contextlib, io
with contextlib.redirect_stdout(io.StringIO()) as o: M.main(D, Src()); M.main(D, Src())
N = json.load(open(f'{D}/sent-alerts.json')).get('notes', []); ok(len(N) == 1 and N[0]['at'][:2] == '20', 'saved in the record once'); ok('SATS' not in o.getvalue(), 'the public log has no name')
# the daily look
days = [f'2026-12-{d:02d}' for d in (21, 22, 23, 24, 28, 29)]; NM = R.names(); live = dict(last='2026-12-29')
ok(len(NM) > 290 and NM['SATS'].startswith('EchoStar'), 'names of the list')
sv = R.LIST; R.LIST = {}   # as on the day before the list was made
W = {'SPY': dict(live, days=days, name='SPDR S&P 500 ETF Trust'), 'SATS': dict(live, name='Strive, Inc.'), 'EA': dict(last='2026-08-04', name='Electronic Arts Inc'), 'KO': dict(live, name='The Coca-Cola Company'), 'GE': dict(live, name='GE Aerospace'),
     'NVDA': dict(last='2026-12-28', name='NVIDIA Corporation'), 'T': dict(live, name='AT&T Inc.', forms=['25-NSE']), 'IRDM': dict(last='2026-12-28', name='Iridium Communications Inc.', forms=['25-NSE', '15-12G']), 'AAPL': None}
o = R.check(NM, W); ok(o['SATS'].startswith('another company') and o['EA'].startswith('no price') and o['IRDM'].startswith('leaves'), 'finds the three kinds ' + str(o))
ok(set(o) == {'SATS', 'EA', 'IRDM'}, 'no false alarm for a bond form, one missing day or an unread name ' + str(o))
W['EA']['last'] = '2026-12-23'; ok('EA' not in R.check(NM, W), 'three days are not yet four'); W['EA']['last'] = '2026-12-22'; ok('EA' in R.check(NM, W), 'four days are')
ok(R.check(NM, {'EA': W['EA']}) is None, 'without the market nothing is said')
R.LIST = sv; ok(not set(R.check(NM, W)) & {'SATS', 'EA', 'IRDM'}, 'known names are not reported again')
ok(not re.search('SATS|EA', R.say({'SATS': 'x'}, 1, 300)) and '1 to look at, 1 could not be read' in R.say({'SATS': 'x'}, 1, 300), 'public log: numbers only')
i = open(os.path.join(ENG, 'info.py'), encoding='utf-8').read(); ok('retired.look(syms, FORMS)' in i and i.index('retired.look') > i.index("'company.json'), 'w')"), 'the company job runs it last')
print(f'{P} passed, {F} failed'); sys.exit(F > 0)
