"""WOLF data vault client for the GitHub jobs (owner, 17 Dec 2026: "close the data: only from my own server, only for
the phones I allowed"). The jobs no longer commit app data to the public repo: they pull the current files from the
WOLF server, run, and push back only the files they changed. Proof of identity = GitHub Actions OIDC token
(workflow needs `permissions: id-token: write`); no secret to copy.

  python vault.py ready                               exit 0 if the server has the vault (else the job uses git as before)
  python vault.py pull  <folder> <dir> [--skip c/] [--only a.json,b.json]
  python vault.py push  <folder> <dir> [message]      vault, or (old server only) the old git commit + push
folder = trade | root | wide. Stdlib only.
"""
import hashlib, io, json, os, subprocess, sys, tarfile, time, urllib.error, urllib.parse, urllib.request

SRV = os.environ.get('WOLF_VAULT_URL', 'https://vps-ac631ce1.vps.ovh.net').rstrip('/')
UA = {'User-Agent': 'wolf-vault/1'}


def token():
    u, t = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL'), os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
    if not (u and t): return None
    r = urllib.request.Request(u + '&audience=wolf-vault', headers={'Authorization': 'bearer ' + t, **UA})
    return json.load(urllib.request.urlopen(r, timeout=20))['value']


def call(path, data=None, tries=3):
    last = None
    for i in range(tries):
        try:
            h = {'Authorization': 'Bearer ' + (token() or ''), **UA}
            if data is not None: h['Content-Type'] = 'application/gzip'
            return urllib.request.urlopen(urllib.request.Request(SRV + path, data=data, headers=h, method='POST' if data is not None else 'GET'), timeout=300).read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404): raise
            last = e
        except Exception as e: last = e
        time.sleep(3 * (i + 1))
    raise last


def ready():
    if not os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL'): return False
    try: call('/vault/manifest', tries=2); return True
    except urllib.error.HTTPError as e:
        if e.code == 404: return False      # old server: no vault yet
        raise                               # 401 etc.: something is wrong, do NOT fall back to the public repo
    except Exception: raise


def hashes(d):
    out = {}
    for root, dirs, files in os.walk(d):
        dirs[:] = [x for x in dirs if not x.startswith('.')]
        for f in files:
            if f.startswith('.') or f.endswith('.tmp'): continue
            p = os.path.join(root, f)
            out[os.path.relpath(p, d).replace(os.sep, '/')] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    return out


def state_file(folder): return f'/tmp/.vault-{folder}.json'
def load_state(folder):
    try: return json.load(open(state_file(folder)))
    except Exception: return {}


def save_state(folder, d): json.dump(hashes(d), open(state_file(folder), 'w'))


def manifest(folder):
    m = json.loads(call('/vault/manifest'))
    return {k[len(folder) + 1:]: v for k, v in m.items() if k.startswith(folder + '/')}


def fetch(folder, d, skip=(), only=()):
    q = {'p': folder}
    if skip: q['skip'] = ','.join(skip)
    if only: q['only'] = ','.join(only)
    b = call('/vault/pull?' + urllib.parse.urlencode(q))
    os.makedirs(d, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(b), mode='r:gz') as t:
        for m in t.getmembers():
            if not m.isfile() or m.name.startswith('/') or '..' in m.name.split('/'): continue
            p = os.path.join(d, m.name); os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p + '.tmp', 'wb') as f: f.write(t.extractfile(m).read())
            os.replace(p + '.tmp', p)


def pull(folder, d, skip=(), only=()):
    fetch(folder, d, skip, only)
    if not only: save_state(folder, d)
    else:
        st = load_state(folder); h = hashes(d)
        for f in only:
            if f in h: st[f] = h[f]
        json.dump(st, open(state_file(folder), 'w'))


def merge_alerts(mine, theirs):
    """alerts.json is written by several jobs: keep everyone's alerts (newest first, last 300)."""
    try: a = json.load(open(mine)).get('items', [])
    except Exception: a = []
    try: b = json.loads(theirs).get('items', [])
    except Exception: b = []
    seen, out = set(), []
    for x in sorted(a + b, key=lambda x: x.get('at', ''), reverse=True):
        k = (x.get('at'), x.get('title'), x.get('sym'), x.get('body'))
        if k in seen: continue
        seen.add(k); out.append(x)
    with open(mine + '.tmp', 'w') as f: json.dump(dict(at=out[0]['at'] if out else '', items=out[:300]), f, ensure_ascii=False, separators=(',', ':'))
    os.replace(mine + '.tmp', mine)


def push(folder, d):
    st, srv = load_state(folder), manifest(folder)
    if not st: st = dict(srv)        # nothing pulled in this job (e.g. wide): only send what differs from the server
    loc = hashes(d)
    changed = [f for f, h in loc.items() if h != st.get(f) or f not in srv]
    # someone else changed alerts.json since we pulled it: merge both
    if 'alerts.json' in changed and 'alerts.json' in srv and srv['alerts.json'] != st.get('alerts.json') and srv['alerts.json'] != loc.get('alerts.json'):
        tmp = '/tmp/.vault-alerts'
        fetch(folder, tmp, only=['alerts.json'])
        merge_alerts(os.path.join(d, 'alerts.json'), open(os.path.join(tmp, 'alerts.json')).read())
    if changed:
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode='w:gz') as t:
            for f in changed: t.add(os.path.join(d, f), arcname=f)
        r = json.loads(call('/vault/push?p=' + folder, data=buf.getvalue()))
        print(f'vault: pushed {r.get("files")} file(s) to {folder}/', flush=True)
    # like "git pull": take files other jobs changed meanwhile (not the big chart folder)
    newer = [f for f, h in srv.items() if f not in changed and h != st.get(f) and h != loc.get(f) and not f.startswith('c/')]
    if newer: fetch(folder, d, only=newer)
    save_state(folder, d)


def git_push(paths, msg):
    """Old way, only while the server has no vault yet."""
    subprocess.run(['git', 'add'] + paths)
    if subprocess.run(['git', 'commit', '-qm', msg]).returncode: return
    for _ in range(5):
        if subprocess.run('git pull --rebase --autostash -q origin main && git push -q', shell=True).returncode == 0: return
        subprocess.run('git rebase --abort', shell=True); time.sleep(5)


_ready = None
def save(folder, d, msg):
    """push to the vault; while the server is old (no vault), commit to git like before."""
    global _ready
    if _ready is None or not _ready:
        try: _ready = ready()
        except Exception as e: print('vault check failed:', e, flush=True); return False
    if _ready:
        try: push(folder, d); return True
        except Exception as e: print('vault push failed:', e, flush=True); return False
    git_push([d], msg); return True


if __name__ == '__main__':
    a = sys.argv[1:]
    opt = lambda k: (a[a.index(k) + 1].split(',') if k in a else [])
    if not a: print(__doc__); sys.exit(2)
    if a[0] == 'ready':
        try: sys.exit(0 if ready() else 1)
        except Exception as e: print('vault check failed:', e); sys.exit(3)
    if a[0] == 'pull':
        try:
            if not ready(): print('vault: old server, using the repo copy'); sys.exit(0)
            pull(a[1], a[2], skip=opt('--skip'), only=opt('--only')); print(f'vault: pulled {a[1]}/ into {a[2]}')
        except Exception as e: print('vault pull failed:', e); sys.exit(1)
    if a[0] == 'push':
        sys.exit(0 if save(a[1], a[2], a[3] if len(a) > 3 and not a[3].startswith('--') else f'{a[1]} update {time.strftime("%H:%M")}') else 1)
