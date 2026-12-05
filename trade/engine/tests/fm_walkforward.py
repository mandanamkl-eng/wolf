import sys; sys.path.insert(0,'/home/claude/wt')
import numpy as np, fm, elcaro, yfinance as yf, warnings; warnings.filterwarnings('ignore')
def wf(c, tf, cr, step=7, hs=(5,10,20)):
    res={h:[] for h in hs}; base={h:[] for h in hs}
    for end in range(1500, len(c)-max(hs), step):
        P=fm.price(c[:end], tf, cr)
        if not P: continue
        for h in hs:
            pr=np.sign(P['f'][h-1]-P['p'][-1]); ac=np.sign(c[end-1+h]-c[end-1]); res[h].append(pr==ac); base[h].append(ac>0)
    return {h:(round(100*np.mean(res[h]),1),round(100*np.mean(base[h]),1),len(res[h])) for h in hs}
which=sys.argv[1]
if which=='st':
    for s in ['AMD','NVDA','MU','SPY','TSLA','AAPL']:
        c=yf.Ticker(s).history(period='max',interval='1d',auto_adjust=True)['Close'].values[-3500:]; print(s,'1d',wf(c,'1d',False),flush=True)
else:
    for s in ['BTC-USD','ETH-USD','SOL-USD']:
        c=elcaro.bnk(s,'4h',4500)['Close'].values; print(s,'4h',wf(c,'4h',True),flush=True)
