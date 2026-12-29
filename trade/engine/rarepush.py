# -*- coding: utf-8 -*-
"""Rare rules on the phone (owner, 28 Dec 2026: every kind of signal the app shows also comes as information). The app's Home card "Rare rules"
reads these two from the daily file data/index.json (pn, sw; same tests as rareNow() in index.html); the other rules of that card
already send their own alert. One message a day at most, only when a rule is met. Information: the re-tests give no reason for a buy call."""
import datetime as _dt
NAMES = (('pn', 'Panic Buy', lambda x: bool(x.get('pn'))), ('sw', 'Fear Swing', lambda x: bool(x.get('sw'))))
# Step Ladder and Quick +2% are left out: the app itself lists them as "not rare" (on 17 Dec 2026 they fitted 502 and 51 of 992 stocks), so they would ring every day.

def message(idx, now=None, base='https://mandanamkl-eng.github.io/wolf/trade/'):
    """The message for one daily file, or None (nothing met, or the file is older than a day)."""
    now = now or _dt.datetime.now(_dt.timezone.utc)
    try: at = _dt.datetime.fromisoformat(str(idx.get('at')).replace('Z', '+00:00')); at = at if at.tzinfo else at.replace(tzinfo=_dt.timezone.utc)
    except Exception: return None
    if not 0 <= (now - at).total_seconds() <= 86400: return None
    v = [x for x in (idx.get('items') or {}).values() if not x.get('old') and not x.get('crypto')]; L = []; ev = []
    for _, n, f in NAMES:
        s = [str(x.get('t')) for x in v if f(x)]
        if s: L.append((n, s)); ev += [[t, 1, n] for t in s[:30]]
    if not L: return None
    return dict(kind='info', info=1, sym=None, ev=ev, url=base, title=f"🌑 Rare fear signal: {', '.join(n for n, _ in L[:2])}{f' +{len(L) - 2} more' if len(L) > 2 else ''}",
                body=' · '.join(f"{n}: {len(s)} stock{'s' if len(s) > 1 else ''} ({', '.join(s[:2])}{'…' if len(s) > 2 else ''})" for n, s in L)
                + '\nRead from daily closes. These names fit a rare WOLF rule. That is not a buy call. Open Rare rules on Home for the tested results. You decide.')
