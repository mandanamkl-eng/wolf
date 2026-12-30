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
def quick(d):
    t = d.get('trade') or {}; q = t.get('quick')
    if d.get('price_old'): return False
    if q is not None: return bool(q.get('ok'))
    try:   # older reports: same rule from stored fields (20-day high incl. today ~ prior high)
        return bool((not (d.get('sym') or '').endswith('-USD')) and t.get('ma200') and d['px'] > t['ma200'] and d['px'] <= 0.92 * t['hi20'] and t['rsi2'] < 10)
    except Exception: return False
try: POPULAR = set(json.load(open(os.path.join(H, 'popular.json'))))
except Exception: POPULAR = set()
def quickpop(d):
    t = d.get('trade') or {}
    if d.get('price_old'): return False
    try: return bool(d['t'] in POPULAR and t.get('ma200') and d['px'] > t['ma200'] and t['from_hi20'] <= -10 and t['rsi2'] < 10)
    except Exception: return False
items = {}; shard = {}; ts = sorted(reps); N = 14
for i in range(0, len(ts), N):
    name = 's%02d.json' % (i // N); chunk = {t: reps[t] for t in ts[i:i + N]}
    json.dump(chunk, open(os.path.join(SITE, name), 'w'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    for t in chunk: shard[t] = name
for t, d in reps.items():
    items[t] = dict(t=t, name=d.get('name'), px=d.get('px'), chg=(d.get('trade') or {}).get('ret1'), step1=(d.get('steps') or [None])[0], sell=(d.get('sell') or [None])[0],
                    verdict=d.get('verdict'), vc=d.get('verdict_code'), mode=d.get('mode'), risk=d.get('risk_score'), rmis=len(d.get('risk_missing') or []), pd=d.get('price_date'), old=bool(d.get('price_old')), q=d.get('quality_grade'), hit=any(d.get('steps_hit') or []),
                    crypto=d.get('crypto'), date=(d.get('at') or '')[:10], at=d.get('at'),
                    qt=quick(d), qp=quickpop(d), pop=d['t'] in POPULAR, rsi2=(d.get('trade') or {}).get('rsi2'), q100=d.get('quality'), pv=d.get('price_to_value'), cok=bool((d.get('crypto') or {}).get('ok')), sw=bool(((d.get('trade') or {}).get('swing') or {}).get('ok')), pn=bool(((d.get('trade') or {}).get('panic') or {}).get('ok')), fh20=(d.get('trade') or {}).get('from_hi20'), ma200=(d.get('trade') or {}).get('ma200'), fh1y=(d.get('trade') or {}).get('from_hi1y'), r1=(d.get('trade') or {}).get('ret1'))
mk = {}
try: mk = json.load(open(os.path.join(OUT, '_market.json')))
except Exception: pass
at = max((d.get('at') or '' for d in reps.values()), default='')
json.dump(dict(at=at, n=len(items), market=mk, items=items, shard=shard), open(os.path.join(SITE, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
shutil.copy(os.path.join(H, 'cik.json'), os.path.join(SITE, 'cik.json'))
print(len(items), 'reports,', len(set(shard.values())), 'shards')
