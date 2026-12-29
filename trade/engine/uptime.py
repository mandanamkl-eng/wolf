"""Watches the WOLF server from outside (29 Dec 2026, scorecard row 37). Run by .github/workflows/uptime.yml every 10 minutes, so it also works when the server itself is down.

Checks: 1) the server answers /health; 2) in US market hours the price file is at most 20 minutes old and the signal file at most 45 minutes.
When something is wrong twice in a row it opens ONE GitHub issue (GitHub then mails the owner of the repository) and sends one line over ntfy when a topic is set.
When all is well again it closes the issue. Nothing about signals, names or phones is ever written: the repository is public.
"""
import datetime as dt, json, os, sys, time, urllib.request
from zoneinfo import ZoneInfo

NY = ZoneInfo('America/New_York')
SRV = os.environ.get('WOLF_SRV', 'https://vps-ac631ce1.vps.ovh.net')
CLOSED = {'2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'}
MAX = {'px.json': 20, 'elc.json': 45}
NAME = {'px.json': 'price file', 'elc.json': 'signal file'}
TITLE = 'WOLF server needs a look'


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
    for f, mx in MAX.items():
        a = ages.get(f)
        if a is None:
            out.append(f'The {NAME[f]} could not be read.')
        elif a > mx:
            out.append(f'The {NAME[f]} is {round(a)} minutes old (normal: under {mx}).')
    return out


def decide(bad, open_issue):
    """One message per outage: 'open', 'close' or None."""
    return 'open' if bad and not open_issue else 'close' if open_issue and not bad else None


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
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import vault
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
    t = os.environ.get('NTFY_TOPIC', '')
    if not t:
        return
    h = {'Title': 'WOLF', 'User-Agent': 'wolf-uptime'}
    if os.environ.get('NTFY_TOKEN'):
        h['Authorization'] = 'Bearer ' + os.environ['NTFY_TOKEN']
    try:
        urllib.request.urlopen(urllib.request.Request('https://ntfy.sh/' + t, data=text.encode(), headers=h), timeout=15)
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
    op = [i for i in gh('GET', '/issues?state=open&labels=uptime&per_page=5') if i['title'] == TITLE]
    d = decide(bad, bool(op))
    if d == 'open':
        gh('POST', '/issues', {'title': TITLE, 'labels': ['uptime'], 'body': '\n'.join(bad)})
        ntfy(bad[0])
    elif d == 'close':
        n = op[0]['number']
        gh('POST', f'/issues/{n}/comments', {'body': 'All well again.'})
        gh('PATCH', f'/issues/{n}', {'state': 'closed'})
        ntfy('The WOLF server works again.')


if __name__ == '__main__':
    main()
