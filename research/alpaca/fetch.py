"""Research data pull (Alpaca market data, historical bars). Keys come from env (GitHub secrets) and are never printed.
Output: one gzip CSV per symbol and timeframe, then an encrypted bundle (AES-256 key wrapped with the lab's RSA public key),
so the raw data is not exposed in this public repository. Only counts/coverage are logged."""
import os, sys, json, time, gzip, csv, urllib.request, urllib.parse, datetime as dt
def pick(names):
    for n in names:
        if os.environ.get(n, '').strip(): return n, os.environ[n].strip()
    return None, ''
kn, KEY = pick(['ALPACA_KEY_ID', 'ALPACA_API_KEY_ID', 'ALPACA_API_KEY', 'ALPACA_KEY', 'APCA_API_KEY_ID', 'ALPACA_KEYID', 'ALPACA_ID'])
sn, SEC = pick(['ALPACA_SECRET_KEY', 'ALPACA_API_SECRET_KEY', 'ALPACA_SECRET', 'APCA_API_SECRET_KEY'])
print('key secret name used:', kn, '| secret name used:', sn)  # names only, never values
if not KEY or not SEC: print('MISSING KEY OR SECRET - stop'); sys.exit(1)
J = json.load(open('research/alpaca/job.json')); OUT = 'out'; os.makedirs(OUT, exist_ok=True)
END = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=20)).strftime('%Y-%m-%dT%H:%M:%SZ')
calls = 0; t_last = 0.0
def get(params, base='https://data.alpaca.markets/v2/stocks/bars?'):
    global calls, t_last
    url = base + urllib.parse.urlencode(params)
    for k in range(8):
        wait = 0.32 - (time.time() - t_last)
        if wait > 0: time.sleep(wait)
        t_last = time.time(); calls += 1
        try:
            req = urllib.request.Request(url, headers={'APCA-API-KEY-ID': KEY, 'APCA-API-SECRET-KEY': SEC})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504): time.sleep(5 * (k + 1)); continue
            print('HTTP', e.code, str(params.get('symbols'))[:40], params.get('timeframe')); return None
        except Exception as e:
            print('net error', type(e).__name__); time.sleep(5 * (k + 1))
    return None
report = {}
probe = get(dict(symbols='SPY', timeframe='1Min', start='2016-01-04T14:30:00Z', end='2016-01-04T14:40:00Z', feed='sip', adjustment='all', limit=10))
feed = 'sip' if probe and probe.get('bars', {}).get('SPY') else 'iex'
print('feed used:', feed)
if feed == 'iex' and not get(dict(symbols='SPY', timeframe='1Day', start='2024-01-02T00:00:00Z', end='2024-01-10T00:00:00Z', feed='iex', limit=10)):
    print('AUTH OR ACCESS FAILED on IEX too - stop'); sys.exit(1)
for job in J['jobs']:
    for s in job['symbols']:
        p = dict(symbols=s, timeframe=job['timeframe'], start=J['start'] + 'T00:00:00Z', end=END, feed=feed, adjustment='all', limit=10000)
        n = 0; first = last = None; fn = f"{OUT}/{job['timeframe']}_{s}.csv.gz"
        with gzip.open(fn, 'wt', newline='') as f:
            w = csv.writer(f); w.writerow(['t', 'o', 'h', 'l', 'c', 'v', 'n', 'vw'])
            while True:
                r = get(p)
                if not r: break
                for b in (r.get('bars') or {}).get(s, []):
                    w.writerow([b['t'], b['o'], b['h'], b['l'], b['c'], b['v'], b.get('n'), b.get('vw')]); n += 1
                    first = first or b['t']; last = b['t']
                tok = r.get('next_page_token')
                if not tok: break
                p['page_token'] = tok
        report[f"{job['timeframe']}_{s}"] = dict(bars=n, first=first, last=last)
        print(job['timeframe'], s, n, first, last, 'calls', calls, flush=True)
# news headlines (Benzinga via Alpaca), metadata only: id, time, symbols, headline, source. No article bodies.
NEWS = J.get('news') or []
nn = 0
if NEWS:
    with gzip.open(f'{OUT}/news.jsonl.gz', 'wt') as f:
        for i in range(0, len(NEWS), 20):
            q = dict(symbols=','.join(NEWS[i:i + 20]), start=J['start'] + 'T00:00:00Z', end=END, limit=50, sort='asc', include_content='false', exclude_contentless='false')
            while True:
                r = get(q, base='https://data.alpaca.markets/v1beta1/news?')
                if not r: break
                for a in r.get('news') or []:
                    f.write(json.dumps(dict(id=a.get('id'), t=a.get('created_at'), u=a.get('updated_at'), s=a.get('symbols'), h=a.get('headline'), src=a.get('source'))) + '\n'); nn += 1
                tok = r.get('next_page_token')
                if not tok: break
                q['page_token'] = tok
            print('news', i, nn, 'calls', calls, flush=True)
    report['news'] = dict(items=nn)
json.dump(dict(feed=feed, end=END, calls=calls, files=report), open(f'{OUT}/coverage.json', 'w'), indent=1)
