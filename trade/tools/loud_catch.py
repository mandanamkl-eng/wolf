"""Empty catches become counted ones: `catch(e){}` -> `catch(e){__quiet(e)}` (scorecard row 14: 324 places where a fault was swallowed without a trace).
__quiet (care.js, with a small waiting list in the page head) keeps only programming faults, never a lost line or a full storage, and the app goes on as before.
Safe to run again: a second run changes nothing. Run it AFTER joining branches, so that it never causes a conflict:  python3 trade/tools/loud_catch.py [--check]"""
import os, re, sys
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FILES = ['index.html', 'moon.js', 'alerts.js', 'holdings.js', 'remind.js', 'results.js', 'beginner.js', 'lens.js', 'rooms.js', 'tvlink.js', 'account.js', 'invest-plan.js']
PAT = re.compile(r'\bcatch\s*(?:\(\s*([A-Za-z_$][\w$]*)\s*\))?\s*\{\s*\}')
def fix(s): return PAT.subn(lambda m: 'catch(%s){__quiet(%s)}' % ((m.group(1) or 'e_',) * 2), s)
if __name__ == '__main__':
    tot = 0
    for f in FILES:
        p = os.path.join(D, f)
        if not os.path.exists(p): continue
        s = open(p, encoding='utf8').read(); i = s.find('<script src="gate.js">') if f == 'index.html' else 0   # the head script itself stays
        t, n = fix(s[i:]); tot += n
        if n and '--check' not in sys.argv: open(p, 'w', encoding='utf8').write(s[:i] + t)
        print(f, n)
    print('empty catches', 'left:' if '--check' in sys.argv else 'changed:', tot)
    if '--check' in sys.argv and tot: sys.exit(1)
