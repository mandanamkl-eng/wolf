"""Full notify.py run: the BUY alert and the later SELL alert of the same trade must carry the same trade id (pid), for normal signals and WOLF 90."""
import types, sys, json, io, os, tempfile, urllib.request
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import pushlib; pushlib.gate_ids = lambda: {'da', 'db'}   # both phones have access; the phone-lock rule has its own test (push_gate_test.py)
NB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'notify.py')
def run(items, sentf, subs):
    sent = []
    m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append((k['subscription_info']['endpoint'], json.loads(k['data']))); m.WebPushException = Exception; sys.modules['pywebpush'] = m
    urllib.request.urlopen = lambda *a, **k: io.BytesIO(json.dumps({'subs': subs}).encode())
    d = tempfile.mkdtemp(); ef = os.path.join(d, 'e.json'); json.dump({'items': items}, open(ef, 'w')); json.dump({'models': {'4h': {'buy': True}, 'tps': {'buy': True}}}, open(os.path.join(d, 'claims.json'), 'w'))   # this test is about routing; the claims file of the run lets its example rule send a BUY
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', NTFY_TFS='4h,tps', NTFY_TOPIC='')
    sys.argv = ['notify.py', ef, sentf]; exec(open(NB).read(), {'__name__': '__main__', '__file__': NB})
    return sent
sf = os.path.join(tempfile.mkdtemp(), 'sent.json')
for i, t in enumerate(['NVDA', 'KO', 'PDD', 'SONY', 'BTC', 'DXCM', 'AAPL', 'TSLA', 'MU', 'AMD']):
    tf = '4h'; at = f'2026-12-0{i % 8 + 1} 09:30'   # 23 Dec 2026: only rules whose test passed send a BUY (4hb and 8h are watching only)
    buy = {t: {'sig': {tf: {'state': 'buy', 'px': 100, 'stop': 80, 'last': {'ev': 'buy', 'at': at, 'px': 100, 'z': -2.5}}}}}
    subs = [{'id': 's:a', 'dev': 'da', 'sub': {'endpoint': 'holder'}, 'pos': []}, {'id': 's:b', 'dev': 'db', 'sub': {'endpoint': 'other'}, 'pos': []}]
    s1 = run(buy, sf, subs)
    b = [d for e, d in s1 if d['sym'] == t]
    ok(len(b) == 2 and all(d['kind'] == 'buy' for d in b), f'{t} buy to both')
    pid = b[0]['pid']; ok(pid == f'{t}|{tf}|{at}', f'pid {pid}'); ok('?buy=' in b[0]['url'], 'buy url opens the question')
    subs[0]['pos'] = [pid]   # the holder tapped "I bought"
    sell = {t: {'sig': {tf: {'state': 'sell', 'px': 110, 'last': {'ev': 'sell', 'why': 'sell', 'buy_at': at, 'entry': 100, 'at': '2026-12-09 13:30', 'px': 110, 'r': 10}}}}}
    s2 = run(sell, sf, subs)
    ok([e for e, d in s2 if d['sym'] == t] == ['holder'], f'{t} sell only to holder: {[e for e, d in s2]}')
    ok(all(d['pid'] == pid for e, d in s2), 'same pid on sell')
    s3 = run(sell, sf, subs); ok(not [1 for e, d in s3 if d['sym'] == t], f'{t} sell not repeated')
# WOLF 90 ladder
subs = [{'id': 's:a', 'dev': 'da', 'sub': {'endpoint': 'holder'}, 'pos': []}, {'id': 's:b', 'dev': 'db', 'sub': {'endpoint': 'other'}, 'pos': []}]
for u in (1, 2):
    s = run({'QQQ': {'sig': {'tps': {'state': 'buy', 'last': {'ev': 'buy', 'at': f'2026-12-1{u}', 'px': 600 - u, 'unit': u}}}}}, sf, subs)
    ok(sorted(e for e, d in s) == ['holder', 'other'] and s[0][1]['pid'] == 'QQQ|tps', f'tps step {u} to all')
    ok('BUY' not in s[0][1]['title'] and 'Take a look' in s[0][1]['title'] and not s[0][1].get('body', '').startswith('Buy '), f"tps step {u}: the phone says take a look, as the app does | {s[0][1]['title']} | {s[0][1].get('body', '')[:90]}")
subs[0]['pos'] = ['QQQ|tps']
s = run({'QQQ': {'sig': {'tps': {'state': 'sell', 'last': {'ev': 'sell', 'at': '2026-12-15', 'px': 620, 'entry': 598, 'r': 3.6}}}}}, sf, subs)
ok([e for e, d in s] == ['holder'] and 'SELL your' in s[0][1]['title'], f'tps sell only holder {[e for e, d in s]}')
print(f'notify pid: {P} passed, {F} failed'); sys.exit(1 if F else 0)
