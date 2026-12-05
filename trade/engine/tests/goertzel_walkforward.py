import sys; sys.path.insert(0,'/home/claude/wt')
import numpy as np, fm, elcaro, yfinance as yf, warnings; warnings.filterwarnings('ignore')
def wf(c, step=7, hs=(5,10,20)):
    res={h:[] for h in hs}; mo={h:[] for h in (3,5,10)}; v=fm.hvv(c)
    for end in range(1100, len(c)-25, step):
        P=fm.gprice(c[:end]); M=fm.gmomentum(c[:end])
        for h in hs: res[h].append(np.sign(P['f'][h]-P['w0'])==np.sign(c[end-1+h]-c[end-1]))
        for h in mo: mo[h].append(np.sign(M['f'][h]-M['w0'])==np.sign(v[end-1+h]-v[end-1]))
    return 'price',{h:round(100*np.mean(res[h]),1) for h in hs},'mom',{h:round(100*np.mean(mo[h]),1) for h in mo},len(res[5])
if sys.argv[1]=='cr':
    for s in ['BTC-USD','ETH-USD','SOL-USD']: print(s,'4h',wf(elcaro.bnk(s,'4h',4500)['Close'].values),flush=True)
else:
    for s in ['AMD','NVDA','MU','SPY','TSLA','AAPL']: print(s,'1d',wf(yf.Ticker(s).history(period='max',interval='1d',auto_adjust=True)['Close'].values[-3500:]),flush=True)
