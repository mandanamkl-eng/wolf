# owner 18 Dec 2026: phone pushes only for BUY and SELL; everything else stays in the inbox.
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import pushlib
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
M = [dict(kind=k, title=k) for k in ('buy', 'sell', 'info', 'news', None)]
os.environ.pop('PUSH_ALL_KINDS', None)
ok([m['kind'] for m in pushlib.phone_only(M)] == ['buy', 'sell'], 'only buy + sell reach the phone')
os.environ['PUSH_ALL_KINDS'] = '1'; ok(len(pushlib.phone_only(M)) == 5, 'PUSH_ALL_KINDS=1 restores all'); os.environ.pop('PUSH_ALL_KINDS')
sent = []
pushlib.ntfy_all = lambda m: sent.append([x['kind'] for x in m])
pushlib.webpush_all([dict(kind='info', title='☀️ game plan'), dict(kind='buy', title='BUY X')])
ok(sent == [['buy']], 'webpush_all passes only the BUY to the phone channels: %s' % sent)
print(f'phone kinds: {P} passed, {F} failed'); sys.exit(1 if F else 0)
