# -*- coding: utf-8 -*-
"""Acceptance 03: replaying the same engine output three times must not add rows (journal.py is keyed by symbol|rule|bar).
Runs on a disposable copy of the repo snapshot; never touches trade/data.   python3 journal_replay_test.py"""
import json, os, subprocess, sys, tempfile, shutil
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(os.environ['WOLF_TEST_DATA'], 'trade', 'data') if os.environ.get('WOLF_TEST_DATA') else os.path.join(H, '..', '..', 'data'); J = os.path.join(H, '..', 'journal.py')
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
with tempfile.TemporaryDirectory() as t:
    e = os.path.join(t, 'elc.json'); j = os.path.join(t, 'journal.json'); shutil.copy(os.path.join(D, 'elc.json'), e); shutil.copy(os.path.join(D, 'journal.json'), j)
    runs = []
    for _ in range(3):
        subprocess.run([sys.executable, J, e, j], check=True, capture_output=True); x = json.load(open(j)); runs.append((len(x['open']), len(x['closed']), sorted(c['k'] for c in x['closed'])))
    ok(runs[0][:2] == runs[1][:2] == runs[2][:2], f'three replays -> same counts {[r[:2] for r in runs]}')
    ok(len(runs[2][2]) == len(set(runs[2][2])), 'no duplicate closed keys')
    x = json.load(open(j)); econ = {(c['t'], c['at']) for c in x['closed']}
    print(f'  journal: {len(x["closed"])} closed rows = {len(econ)} distinct symbol+entry-bar trades (the rest are the same trade under a second rule variant)')
print(f'journal replay: {P} passed, {F} failed'); sys.exit(1 if F else 0)
