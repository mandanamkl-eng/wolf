"""Watches the WOLF server from outside (29 Dec 2026, scorecard row 37). Run by .github/workflows/uptime.yml, so it also works when the server itself is down.
GitHub's own timetable started it 0 times in the first 84 minutes (29 Dec 2026) and other jobs only every 4 to 8 hours, so one run now looks every 10 minutes for
about five hours (--watch 300) and then starts the next one; the timetable only restarts a chain that stopped.

Checks: 1) the server answers /health; 2) in US market hours the price file is at most 20 minutes old and the signal file at most 65 minutes (from 10:45 New York).
When something is wrong twice in a row it speaks ONCE per outage: this run ends red (GitHub then mails) and one line goes over ntfy when a safe topic is set.
The later runs of the same outage stay quiet. When all is well again it says so once. What it said last is kept as a commit status on one fixed old commit
(issues are switched off in this repository, and a commit status needs no right to change code). Nothing about signals, names or phones is ever written: the repository is public.
"""
import datetime as dt, json, os, sys, time, urllib.request
from zoneinfo import ZoneInfo

NY = ZoneInfo('America/New_York')
SRV = os.environ.get('WOLF_SRV', 'https://vps-ac631ce1.vps.ovh.net')
CLOSED = {'2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'}
# Measured in the job's own log of 28 Dec 2026: prices at most 8 minutes apart; the signal table is new every 30 minutes, ready 7 to 8 minutes after the
# candle, so its normal age goes up to 31. One missed round makes 61. From the open until the first table of the day (10:08 New York) the old one is up to 54.
MAX = {'px.json': 20, 'elc.json': 65}   # so: two missed rounds, never one
FROM = {'px.json': 600, 'elc.json': 645}   # New York minute of the day from which each file is looked at (10:00 and 10:45)
NAME = {'px.json': 'price file', 'elc.json': 'signal file'}
CTX, MARK = 'wolf-uptime', '3925d93ef'   # name of the status, and the fixed commit that carries it


def market_open(now):
    """True from 30 minutes after the open (the first files of the day need time) until the early close on a half day."""
    n = now.astimezone(NY)
    if n.weekday() > 4 or n.date().isoformat() in CLOSED:
        return False
    m = n.hour * 60 + n.minute
    return 600 <= m < (780 if n.date().isoformat() in ('2026-12-24', '2027-11-26') else 960)


def faults(health, ages, now):
    """health: True/False; ages: {file: minutes, or None when it could not be read}. Returns plain lines, [] = all well."""
    if not health:
        return ['The WOLF server does not answer. Prices, signals and phone access stand still.']
    if not market_open(now):
        return []
    out = []
    n = now.astimezone(NY)
    for f, mx in MAX.items():
        if n.hour * 60 + n.minute < FROM[f]:
            continue
        a = ages.get(f)
        if a is None:
            out.append(f'The {NAME[f]} could not be read.')
        elif a > mx:
            out.append(f'The {NAME[f]} is {round(a)} minutes old (normal: under {mx}).')
    return out


def decide(bad, was_bad):
    """One message per outage: 'open', 'close' or None."""
    return 'open' if bad and not was_bad else 'close' if was_bad and not bad else None


def get(url, tries=1):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'wolf-uptime'}), timeout=15) as r:
                return r.status, r.read(4000).decode('utf8', 'replace')
        except Exception:
            if i + 1 < tries:
                time.sleep(20)
    return 0, ''


def look():
    code, body = get(SRV + '/health', 3)
    ages, now = {}, dt.datetime.now(dt.timezone.utc)
    ok = code == 200 and '"ok":true' in body.replace(' ', '')
    if ok and market_open(now):
        try:
            import vault
            for f in MAX:   # one run looks many times: a file of the last look must never count for this one
                if os.path.exists('/tmp/up/' + f):
                    os.remove('/tmp/up/' + f)
            vault.fetch('trade', '/tmp/up', only=list(MAX))
        except Exception as e:
            print('files not read:', type(e).__name__)
        for f in MAX:
            try:
                at = dt.datetime.fromisoformat(json.load(open('/tmp/up/' + f))['at'].replace('Z', '+00:00'))
                ages[f] = (now - at).total_seconds() / 60
            except Exception:
                ages[f] = None
    return faults(ok, ages, now)


def gh(method, path, data=None):
    r = urllib.request.Request('https://api.github.com/repos/' + os.environ['GITHUB_REPOSITORY'] + path, method=method, data=json.dumps(data).encode() if data else None,
                               headers={'Authorization': 'Bearer ' + os.environ['GITHUB_TOKEN'], 'Accept': 'application/vnd.github+json', 'User-Agent': 'wolf-uptime'})
    with urllib.request.urlopen(r, timeout=20) as x:
        return json.loads(x.read() or b'null')


def ntfy(text):
    t = os.environ.get('NTFY_TOPIC', '').strip()
    from pushlib import ntfy_strong   # the same rule as for the alerts: never to a short or guessable name
    if not t or not (os.environ.get('NTFY_TOKEN', '').strip() or ntfy_strong(t)):
        return print('ntfy: no safe topic, nothing sent')
    h = {'Title': 'WOLF', 'User-Agent': 'wolf-uptime'}
    if os.environ.get('NTFY_TOKEN'):
        h['Authorization'] = 'Bearer ' + os.environ['NTFY_TOKEN']
    try:
        urllib.request.urlopen(urllib.request.Request('https://ntfy.sh/' + t, data=text.encode(), headers=h), timeout=15)
        return True
    except Exception as e:
        print('ntfy:', type(e).__name__)


def main():
    bad = look()
    if bad:
        time.sleep(60)
        bad = look()
    print('\n'.join(bad) or 'all well')
    if '--dry' in sys.argv:
        return
    sha = gh('GET', '/commits/' + MARK)['sha']
    was = next((x['state'] for x in gh('GET', f'/commits/{sha}/statuses?per_page=100') if x['context'] == CTX), 'success') == 'failure'   # newest first
    d = decide(bad, was)
    if not d:
        return
    gh('POST', '/statuses/' + sha, {'state': 'failure' if d == 'open' else 'success', 'context': CTX, 'description': (bad[0] if bad else 'All well again.')[:130]})
    ntfy(bad[0] if bad else 'The WOLF server works again.')
    if bad:
        sys.exit(1)


def watch(minutes, step=600, clock=time.monotonic, sleep=time.sleep, one=main):
    """Look every `step` seconds until the time is up. A look that breaks (GitHub silent for a moment) is no fault of WOLF: it is named and the next look goes on.
    A new outage ends the run at once (red); the workflow then starts the next run, which knows that this outage was told."""
    t0, n = clock(), 0
    while True:
        try:
            one()
        except Exception as e:
            print('this look did not finish:', type(e).__name__)
        n += 1
        nxt = t0 + n * step
        if nxt > t0 + minutes * 60:
            return n
        sleep(max(5, nxt - clock()))


if __name__ == '__main__':
    if '--test' in sys.argv:
        sys.exit(0 if ntfy('Test of the outage alarm. Nothing is wrong.') else 1)
    if '--watch' in sys.argv:
        sys.stdout.reconfigure(line_buffering=True)
        watch(int(sys.argv[sys.argv.index('--watch') + 1]))
    else:
        main()
