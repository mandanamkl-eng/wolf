import sys; sys.path.insert(0,'/home/claude/wt')
import numpy as np, fm, elcaro, yfinance as yf, pandas as pd, warnings; warnings.filterwarnings('ignore')
def wf(c, step=5, hs=(3,5,10)):
    v=fm.hvv(c); res={h:[] for h in hs}; base={h:[] for h in hs}; nt=[]
    for end in range(1300, len(c)-max(hs)-30, step):
        M=fm.momentum(c[:end],1.0)
        if not M: continue
        for h in hs:
            res[h].append(np.sign(M['f'][h-1]-M['p'][-1])==np.sign(v[end-1+h]-v[end-1])); base[h].append(v[end-1+h]>v[end-1])
        # next turn of the real VOL vs predicted
        d=np.sign(np.diff(v[end-1:end+40])); up=d[0]; k=next((i for i in range(len(d)) if d[i]!=up),None)
        if M['nt'] and k: nt.append(abs(M['nt']-k))
    return {h:round(100*np.mean(res[h]),1) for h in hs}, 'base', {h:round(100*np.mean(base[h]),1) for h in hs}, 'turn±2', round(100*np.mean(np.array(nt)<=2),1), len(nt)
for s in ['BTC-USD','ETH-USD']:
    c=elcaro.bnk(s,'4h',3000)['Close'].values; print(s,'4h',wf(c),flush=True)
for s in ['AMD','NVDA','SPY']:
    c=yf.Ticker(s).history(period='max',interval='1d',auto_adjust=True)['Close'].values[-2800:]; print(s,'1d',wf(c),flush=True)
