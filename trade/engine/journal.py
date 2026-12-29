# -*- coding: utf-8 -*-
"""Live results journal: every model signal from the start date is logged with its outcome.  python journal.py elc.json journal.json

Data-QA review (19 Dec 2026), fixed here at the source:
  * ONE row per trade. The 4h model with the market filter ('4h') and without it ('4hb') often give the same buy at the same candle
    (same for '30m' / '30mb'). That is one trade: it is stored once under the stronger model, with also=['4hb'].
  * Every row carries its model: m (key), name ('Trend 4h', 'Scalp 30m', 'Crypto 8h', 'WOLF 90'), stars, paused.
  * Index levels and rates (VIX, DXY, US10Y ...) cannot be bought: they never enter the journal; old rows are removed.
  * Every time is also written as ISO 8601 with its zone (ts, ts_out). The old wall-clock fields (at, out) stay for old app versions.
  * A closed row says how it ended: exit = 'rule' (the model's own sell) | 'stop' | 'time', and gap=true when a stop was passed in a gap.
  * rec = the live record per model, counted on the de-duplicated rows."""
import json, sys, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as W

TFS = ('4h', '30m', '4hb', '8h', '30mb')
TWIN = {'4hb': '4h', '30mb': '30m'}                 # weaker model -> the stronger model that makes the same trade
# one label per model, the same everywhere (the app showed one model under four names)
MODEL = {'4h': dict(name='Trend 4h', stars=3, tz=W.NY), '4hb': dict(name='Trend 4h', stars=2, tz=W.NY),
         '30m': dict(name='Scalp 30m', stars=3, tz=W.NY, paused=True, paused_since='2026-12-10', no_new_from='2026-12-26'), '30mb': dict(name='Scalp 30m', stars=1, tz=W.NY, paused=True, paused_since='2026-12-10', no_new_from='2026-12-26'),
         '8h': dict(name='Crypto 8h', stars=2, tz='UTC', experimental=True), 'tps': dict(name='WOLF 90', stars=3, tz=W.NY, no_stop=True)}
COST = 0.2   # % round trip, already taken off every r

def shut(tf, at):
    """readers, 25 Dec 2026: Scalp was paused on 10 Dec, yet the journal went on logging its trades (167 of 481 finished rows).
    A paused rule takes no trade bought on or after its no_new_from day. Rows already in the journal stay as they are, and a trade
    that was open before that day is still closed by the rule's own sell."""
    d = MODEL.get(tf, {}).get('no_new_from')
    return bool(d and at and str(at)[:10] >= d)
EXIT = {'sell': 'rule', 'stop': 'stop', 'time': 'time'}   # the same four words in every WOLF file: stop | target | time | rule (the model's own exit)

def tradable(t, it):
    return W.instrument(t, (it or {}).get('sym')).get('tradable', True)

def label(r, tf=None):
    """Model label + ISO times on one row (new or old)."""
    tf = tf or r.get('tf'); M = MODEL.get(tf, {}); r['m'] = tf; r['name'] = M.get('name', tf); r['stars'] = M.get('stars')
    r['paused'] = bool(M.get('paused'))
    tz = M.get('tz', W.NY)
    r['ts'] = W.iso_wall(r.get('at'), tz, '16:00' if tf == 'tps' else None)
    if r.get('out'): r['ts_out'] = W.iso_wall(r['out'], tz, '16:00' if tf == 'tps' else None)
    if 'why' in r or 'out' in r:
        r['exit'] = EXIT.get(r.get('why'), 'rule')
        if r['exit'] == 'stop' and r.get('px') and r.get('opx') and tf in ('4h', '4hb', '30m', '30mb', '8h'):
            st = r['px'] * (1 - {'4h': .20, '4hb': .20, '30m': .10, '30mb': .10, '8h': .25}[tf]); r['stop'] = round(st, 6); r['gap'] = bool(r['opx'] < st * 0.9995)
    return r

def merge(rows, keyf):
    """Collapse twin rows (same symbol, same buy time, 4h+4hb or 30m+30mb) into one, under the stronger model."""
    best = {}; order = []
    for r in rows:
        fam = TWIN.get(r['tf'], r['tf']); g = (r['t'], fam, r['at'])
        if g not in best: best[g] = r; order.append(g); continue
        a = best[g]; keep, drop = (r, a) if (r['tf'] == fam and a['tf'] != fam) else (a, r)
        keep['also'] = sorted((set(keep.get('also', [])) | {drop['tf']} | set(drop.get('also', []))) - {keep['tf']}); best[g] = keep
    return [best[g] for g in order]

def record(closed):
    """Live record per model + 'all'. A trade that two twin models both made is ONE row, so it counts once in 'all',
    and once in the record of each of the two models (each model really made it)."""
    out = {}
    def add(k, c):
        o = out.setdefault(k, dict(n=0, w=0, sum=0.0, by=dict(rule=0, stop=0, time=0), gaps=0))
        o['n'] += 1; o['w'] += c['r'] > 0; o['sum'] = round(o['sum'] + c['r'], 2); o['by'][c.get('exit', 'rule')] = o['by'].get(c.get('exit', 'rule'), 0) + 1; o['gaps'] += bool(c.get('gap'))
    for c in closed:
        if c.get('r') is None: continue
        add('all', c)
        for k in [c['tf']] + list(c.get('also', [])): add(k, c)
    for o in out.values():
        o['win'] = round(100 * o['w'] / o['n']); o['avg'] = round(o['sum'] / o['n'], 2); o['enough'] = o['n'] >= 30
    return out

def run(d, J):
    items = d.get('items', {})
    # ---- clean what older versions wrote: index levels out, twins merged, labels on every row
    bad = lambda t: t in items and not tradable(t, items[t]) or (t not in items and not W.instrument(t).get('tradable', True))
    rm = [k for k, v in J['open'].items() if bad(v['t'])] + [c['k'] for c in J['closed'] if bad(c['t'])]
    if rm:
        J['removed'] = dict(n=(J.get('removed') or {}).get('n', 0) + len(rm), why='index level or rate: cannot be traded', last=rm[-20:])
        J['open'] = {k: v for k, v in J['open'].items() if not bad(v['t'])}; J['closed'] = [c for c in J['closed'] if not bad(c['t'])]
    op = merge([dict(v, k=k) for k, v in J['open'].items()], None)
    J['open'] = {}
    for r in op:
        k = f"{r['t']}|{r['tf']}|{r['at']}"; r.pop('k', None); J['open'][k] = r
    J['closed'] = merge(J['closed'], None)
    for c in J['closed']: c['k'] = f"{c['t']}|{c['tf']}|{c['at']}"
    done = set()
    for c in J['closed']:
        done.add(c['k'])
        for a in c.get('also', []): done.add(f"{c['t']}|{a}|{c['at']}")
    byk = {c['k']: c for c in J['closed']}
    alias = lambda t, tf, at: [f'{t}|{x}|{at}' for x in ({tf, TWIN.get(tf, tf)} | {a for a, b in TWIN.items() if b == tf or a == tf})]
    for t, it in items.items():
        if not tradable(t, it): continue
        cr = str(it.get('sym', '')).endswith('-USD'); sg = it.get('sig') or {}
        for tf in ('4h', '30m', '8h', '4hb', '30mb', 'tps'):   # the stronger model of each pair first
            s = sg.get(tf)
            if not s: continue
            if tf == 'tps':   # WOLF 90 ladder: log every finished ladder (wins and losses) with its average cost
                l = s.get('last') or {}
                if l.get('ev') == 'sell' and l.get('at', '') >= J['start'][:10]:
                    k = f"{t}|tps|{l['at']}"
                    if k not in done: J['closed'].append(dict(k=k, t=t, tf='tps', at=l['at'], px=l.get('entry'), out=l['at'], opx=l.get('px'), r=l.get('r'), why='sell', units=l.get('units'))); done.add(k)
                continue
            if s.get('state') in ('buy', 'hold'):
                at = s.get('since') or (s.get('last') or {}).get('at'); ks = alias(t, tf, at)
                k = next((x for x in ks if x in J['open']), None)
                if at and at >= J['start'] and k is None and not any(x in done for x in ks) and not shut(tf, at):
                    k = f'{t}|{tf}|{at}'; J['open'][k] = dict(t=t, tf=tf, at=at, px=s.get('entry') or s.get('px'), stop=s.get('stop'))
                if k:
                    r = J['open'][k]
                    if r['tf'] != tf: r['also'] = sorted(set(r.get('also', [])) | {tf})
                    else: r['pnl'] = s.get('pnl', 0); r['last'] = s.get('px'); r['last_bar'] = W.iso_wall(s.get('bar'), 'UTC' if cr else W.NY)   # last = close of the model's last finished candle (the price pnl stands on); last_bar = start of that candle
            l = s.get('last') or {}
            if l.get('ev') == 'sell' and l.get('buy_at'):
                ks = alias(t, tf, l['buy_at']); ko = next((x for x in ks if x in J['open']), None)
                if ko and J['open'][ko]['tf'] != tf and (sg.get(J['open'][ko]['tf']) or {}).get('state') in ('buy', 'hold'): continue   # the stronger twin still holds: its own exit closes the row
                if any(x in done for x in ks) or l['buy_at'] < J['start']:
                    if ko: J['open'].pop(ko, None)
                    c0 = next((byk[x] for x in ks if x in byk), None)
                    if c0 and c0['tf'] != tf: c0['also'] = sorted(set(c0.get('also', [])) | {tf})   # the twin sold the same trade: noted on the one row
                    continue
                o = J['open'].pop(ko, None) if ko else None
                if o is None and shut(tf, l['buy_at']): continue   # never opened here: a paused rule's trade
                c = dict(k=f"{t}|{tf}|{l['buy_at']}", t=t, tf=tf, at=l['buy_at'], px=l.get('entry'), out=l.get('at'), opx=l.get('px'), r=l.get('r'), why=l.get('why'))
                if o and o['tf'] != tf: c['tf'] = o['tf']; c['k'] = f"{t}|{o['tf']}|{l['buy_at']}"
                al = sorted((set((o or {}).get('also', [])) | ({tf} if c['tf'] != tf else set())) - {c['tf']})
                if al: c['also'] = al
                J['closed'].append(c); byk[c['k']] = c; done.update(ks)
    for r in J['open'].values(): label(r)
    for c in J['closed']: label(c)
    J['closed'] = J['closed'][-1500:]
    J['v'] = 2; J['at'] = W.iso_utc(); J['start_ts'] = W.iso_wall(J['start'], 'UTC')
    J['cost_pct'] = COST; J['kind'] = 'model signals at the candle close (not real orders)'
    J['models'] = {k: dict(name=v['name'], stars=v['stars'], paused=bool(v.get('paused')), paused_since=v.get('paused_since'), no_new_from=v.get('no_new_from'), tz=v['tz'], twin=TWIN.get(k)) for k, v in MODEL.items()}
    J['rec'] = record(J['closed'])
    J['counts'] = dict(open=len(J['open']), closed=len(J['closed']))
    return J

if __name__ == '__main__':
    d = json.load(open(sys.argv[1])); jp = sys.argv[2]
    try: J = json.load(open(jp))
    except Exception: J = dict(start=time.strftime('%Y-%m-%d %H:%M', time.gmtime()), open={}, closed=[])
    J = run(d, J)
    tmp = jp + '.tmp'; json.dump(J, open(tmp, 'w'), separators=(',', ':')); os.replace(tmp, jp)
    print('journal open', len(J['open']), 'closed', len(J['closed']), 'removed', (J.get('removed') or {}).get('n', 0))
