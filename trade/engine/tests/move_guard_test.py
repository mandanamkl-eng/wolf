"""move_to_main.sh refuses a commit whose server/ is not what the live server runs (30 Dec 2026: a join had an older server/, without the fault reports and the sealed backup). Invented repositories, no network."""
import os, subprocess, sys, tempfile
sh = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools/move_to_main.sh'); P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
with tempfile.TemporaryDirectory() as d:
    env = dict(os.environ, GIT_CONFIG_GLOBAL='/dev/null', GIT_CONFIG_NOSYSTEM='1', GIT_AUTHOR_NAME='t', GIT_AUTHOR_EMAIL='t@example.invalid', GIT_COMMITTER_NAME='t', GIT_COMMITTER_EMAIL='t@example.invalid')
    b, w, bin_ = d + '/o.git', d + '/w', d + '/bin'; os.mkdir(bin_); open(bin_ + '/gh', 'w').write('#!/bin/sh\nexit 1\n'); os.chmod(bin_ + '/gh', 0o755); env['PATH'] = bin_ + ':' + env['PATH']   # GitHub never answers here: a move that passes the server check stops at the next one
    g = lambda *a: subprocess.run(['git', *a], cwd=w, env=env, check=True, capture_output=True, text=True).stdout.strip()
    subprocess.run(['git', 'init', '-q', '--bare', b], check=True, env=env); subprocess.run(['git', 'init', '-q', '-b', 'main', w], check=True, env=env); g('remote', 'add', 'origin', b)
    def put(msg, **f):
        for k, v in f.items():
            p = w + '/' + k.replace('__', '/'); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w').write(v)
        g('add', '-A'); g('commit', '-qm', msg); return g('rev-parse', 'HEAD')
    put('main', server__vault='old', trade__app='1', **{'.github__workflows__a.yml': 'x: 1\n'}); g('push', '-q', 'origin', 'main')
    g('checkout', '-qb', 'live'); put('live server', server__vault='new', server__care='care'); g('push', '-q', 'origin', 'live'); g('checkout', '-q', 'main')
    run = lambda c, v='live': subprocess.run(['sh', sh, c], cwd=w, env=dict(env, LIVE_SERVER=v), capture_output=True, text=True).stdout
    a = run(put('app only', trade__app='2')); ok('server/' not in a and 'GitHub did not answer' in a, 'a move that leaves server/ alone passes this check: ' + a)
    a = run(put('half', server__vault='new')); ok('STOPPED: server/ differs from the files the live server runs' in a and 'server/care' in a, 'a file of the live server is missing: ' + a)
    c = put('level', server__care='care'); a = run(c); ok('server/ is the same as on the live server' in a and 'GitHub did not answer' in a, 'level with the live server: ' + a)
    a = run(c, 'gone'); ok('STOPPED: the branch of the live server (gone) could not be read' in a, 'nothing known about the live server is a stop: ' + a)
    a = run(put('older', server__vault='old2')); ok('STOPPED: server/ differs' in a and 'server/vault' in a, 'an older file: ' + a)
print(f'move guard: {P} passed, {F} failed'); sys.exit(1 if F else 0)
