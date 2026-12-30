# -*- coding: utf-8 -*-
"""Every report of the daily Invest job, checked before it goes to the server: python3 check_all.py [out]
Prints only counts (the log is public, the reports are not) and writes the names to out/_check.json. The texts of the page are checked by
tests/invest_all_test.js with every change of the code; here the numbers of today's real reports. Never stops the job."""
import glob, json, os, sys
num = lambda x: isinstance(x, (int, float)) and x == x


def faults(n):
    """The kinds of fault in one report."""
    f, p, s, px = n.get('fundamentals') or {}, n.get('profile') or {}, n.get('steps') or [], n.get('px'); m, miss, codes = n.get('mode'), n.get('risk_missing') or [], n.get('risk_codes') or []; out = []
    coin = str(n.get('sym') or n.get('t')).endswith('-USD') or m == 'crypto'; lend = f.get('lender'); heavy = lend != 'bank' and ((f.get('de') or 0) > 150 or bool(f.get('no_equity')))
    if not num(px) or px <= 0: return ['no price']
    if n.get('value') and abs((n.get('price_to_value') or 0) - px / n['value']) > 0.011 * max(1, px / n['value']): out.append('price / value')
    if m in ('investable', 'turnaround') and not (n.get('value') or 0) > 0: out.append('value missing')
    if (coin or m in ('fund', 'unclear', 'speculative')) and n.get('value'): out.append('value where there can be none')
    if len(s) != 3 or not s[0] > s[1] > s[2] > 0: out.append('buy steps not falling')
    sell = [x for x in n.get('sell') or [] if x > px]
    if sell and s and sell[0] <= s[0]: out.append('sell price under a buy step')
    d = p.get('div_12m')
    if d is not None and not 0 < d <= 25: out.append('dividend')
    if not coin and f.get('debt') is not None and f.get('equity') is not None and 'debt' in miss: out.append('debt known but not judged')
    if not coin and heavy != ('debt' in codes): out.append('heavy debt and risk do not agree')
    if lend and 'fcf' in codes or lend == 'bank' and ('debt' in codes or 'bank' not in miss): out.append('bank judged like a shop')
    if m == 'fund' and (n.get('risk_score') is not None or n.get('quality') is not None): out.append('fund judged as a company')
    s, w = n.get('risk_score'), [x for x in n.get('warnings') or [] if x != 'earnings_soon']
    if s and not n.get('risk_why'): out.append('risk without a reason')
    if s is not None and s < 25 and (codes or w): out.append('low risk beside a reason or a warning')
    if s is not None and not miss and n.get('position_pct_of_capital') != (8 if s < 25 else 5 if s < 50 else 2.5): out.append('share of money does not follow the risk')
    if miss and n.get('verdict_code') in ('bargain', 'under'): out.append('good verdict at unknown risk')
    if n.get('value') is not None and not str(f.get('source') or '').startswith('SEC'): out.append('real value without yearly reports')
    if miss and n.get('position_pct_of_capital') is not None: out.append('share of money at unknown risk')
    if not coin and m != 'fund' and not f.get('n_years') and n.get('quality') is not None: out.append('quality without reports')
    for c in ((n.get('future') or {}).get('cone') or {}).values():
        if not 0 <= c['p10'] <= c['p25'] <= c['p50'] <= c['p75'] <= c['p90']: out.append('range not in order'); break
    return out


if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); K = {}; n = 0
    for p in sorted(glob.glob(os.path.join(d, '*.json'))):
        if os.path.basename(p).startswith('_'): continue
        try: r = json.load(open(p, encoding='utf-8'))
        except Exception: K.setdefault('not readable', []).append(os.path.basename(p)); continue
        if r.get('calc', 0) < 3: K.setdefault('older report, not made again today', []).append(r.get('t')); continue
        n += 1
        try: x = faults(r)
        except Exception as e: x = ['the check itself failed: ' + e.__class__.__name__]
        for k in x: K.setdefault(k, []).append(r.get('t'))
    json.dump(K, open(os.path.join(d, '_check.json'), 'w')); print('invest check:', n, 'reports,', sum(len(v) for k, v in K.items() if not k.startswith('older')), 'faults'); [print('%5d  %s' % (len(v), k)) for k, v in sorted(K.items(), key=lambda z: -len(z[1]))]
