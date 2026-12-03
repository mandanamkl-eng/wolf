# -*- coding: utf-8 -*-
"""out/*.json -> site/data/index.json + site/data/sNN.json shards (+ cik.json)."""
import json, os, glob, shutil, sys
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out'); SITE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'site', 'data')
os.makedirs(SITE, exist_ok=True)
for f in glob.glob(os.path.join(SITE, 's*.json')): os.remove(f)
reps = {}
for f in sorted(glob.glob(os.path.join(OUT, '*.json'))):
    if os.path.basename(f).startswith('_'): continue
    try: d = json.load(open(f, encoding='utf-8'))
    except Exception: continue
    if d.get('px'): reps[d['t']] = d
items = {}; shard = {}; ts = sorted(reps); N = 14
for i in range(0, len(ts), N):
    name = 's%02d.json' % (i // N); chunk = {t: reps[t] for t in ts[i:i + N]}
    json.dump(chunk, open(os.path.join(SITE, name), 'w'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    for t in chunk: shard[t] = name
for t, d in reps.items():
    items[t] = dict(t=t, name=d.get('name'), px=d.get('px'), chg=(d.get('trade') or {}).get('ret1'), step1=(d.get('steps') or [None])[0], sell=(d.get('sell') or [None])[0],
                    verdict=d.get('verdict'), vc=d.get('verdict_code'), mode=d.get('mode'), risk=d.get('risk_score'), q=d.get('quality_grade'), hit=any(d.get('steps_hit') or []),
                    crypto=d.get('crypto'), date=(d.get('at') or '')[:10], at=d.get('at'))
mk = {}
try: mk = json.load(open(os.path.join(OUT, '_market.json')))
except Exception: pass
at = max((d.get('at') or '' for d in reps.values()), default='')
json.dump(dict(at=at, n=len(items), market=mk, items=items, shard=shard), open(os.path.join(SITE, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
shutil.copy(os.path.join(H, 'cik.json'), os.path.join(SITE, 'cik.json'))
print(len(items), 'reports,', len(set(shard.values())), 'shards')
