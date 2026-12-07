import yfinance as yf, json, pandas as pd, time, os, warnings; warnings.filterwarnings('ignore')
U=[x[0] for x in json.load(open('universe.json'))]+['SPY','QQQ','^VIX']
os.makedirs('d',exist_ok=True)
for i in range(0,len(U),100):
    b=U[i:i+100]; fn=f'd/b{i:04d}.pkl'
    if os.path.exists(fn): continue
    for k in range(4):
        try:
            d=yf.download(b,start='2004-01-01',interval='1d',auto_adjust=True,group_by='ticker',threads=True,progress=False)
            if d is not None and len(d)>1000: d.to_pickle(fn); print(i,d.shape,flush=True); break
        except Exception as e: print('err',i,e,flush=True)
        time.sleep(10*(k+1))
    time.sleep(2)
print('DONE',flush=True)
