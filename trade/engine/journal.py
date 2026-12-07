# -*- coding: utf-8 -*-
"""Live results journal: every signal from the start date is logged with its real outcome.  python journal.py elc.json journal.json"""
import json, sys, time
d = json.load(open(sys.argv[1])); jp = sys.argv[2]
try: J = json.load(open(jp))
except Exception: J = dict(start=time.strftime('%Y-%m-%d %H:%M', time.gmtime()), open={}, closed=[])
TFS = ('4h', '30m', '4hb', '8h', '30mb'); done = {c['k'] for c in J['closed']}
for t, it in d.get('items', {}).items():
    for tf, s in (it.get('sig') or {}).items():
        if tf == 'tps':   # WOLF 90 ladder: log every finished ladder (wins and losses) with its average cost
            l = s.get('last') or {}
            if l.get('ev') == 'sell' and l.get('at', '') >= J['start'][:10]:
                k = f"{t}|tps|{l['at']}"
                if k not in done: J['closed'].append(dict(k=k, t=t, tf='tps', at=l['at'], px=l.get('entry'), out=l['at'], opx=l.get('px'), r=l.get('r'), why='sell')); done.add(k)
            continue
        if tf not in TFS: continue
        if s.get('state') in ('buy', 'hold'):
            at = s.get('since') or (s.get('last') or {}).get('at'); k = f'{t}|{tf}|{at}'
            if at and at >= J['start'] and k not in J['open'] and k not in done:
                J['open'][k] = dict(t=t, tf=tf, at=at, px=s.get('entry') or s.get('px'), stop=s.get('stop'))
            if k in J['open']: J['open'][k]['pnl'] = s.get('pnl', 0)
        l = s.get('last') or {}
        if l.get('ev') == 'sell' and l.get('buy_at'):
            k = f"{t}|{tf}|{l['buy_at']}"
            if k in done or l['buy_at'] < J['start']: continue
            J['open'].pop(k, None)
            J['closed'].append(dict(k=k, t=t, tf=tf, at=l['buy_at'], px=l.get('entry'), out=l.get('at'), opx=l.get('px'), r=l.get('r'), why=l.get('why'))); done.add(k)
J['closed'] = J['closed'][-1500:]; J['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
json.dump(J, open(jp, 'w'), separators=(',', ':'))
print('journal open', len(J['open']), 'closed', len(J['closed']))
