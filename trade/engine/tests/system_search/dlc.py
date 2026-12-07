import sys, json, urllib.request, pandas as pd, os, time
sys.path.insert(0,'/home/claude/wt'); import elcaro
info=json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/exchangeInfo',timeout=60))
syms=[s['baseAsset'] for s in info['symbols'] if s['quoteAsset']=='USDT' and s['status']=='TRADING']
bad=('USDC','FDUSD','TUSD','USDP','DAI','EUR','EURI','BUSD','AEUR','USD1','XUSD','BFUSD','PAXG','WBTC','WBETH','BNSOL')
syms=[s for s in syms if s not in bad and not s.endswith(('UP','DOWN','BULL','BEAR'))]
print(len(syms),flush=True); os.makedirs('c',exist_ok=True)
def kl(sym,iv,n):
    rows=[];end=None
    while len(rows)<n:
        u=f'https://data-api.binance.vision/api/v3/klines?symbol={sym}USDT&interval={iv}&limit=1000'+(f'&endTime={end}' if end else '')
        a=None
        for k in range(3):
            try: a=json.load(urllib.request.urlopen(u,timeout=25));break
            except Exception: time.sleep(2)
        if not a: break
        rows=a+rows; end=a[0][0]-1
        if len(a)<1000: break
    if not rows: return None
    df=pd.DataFrame([[float(r[1]),float(r[2]),float(r[3]),float(r[4]),float(r[7])] for r in rows],columns=['Open','High','Low','Close','QV']); df.index=pd.to_datetime([r[0] for r in rows],unit='ms'); return df[~df.index.duplicated()]
for i,s in enumerate(syms):
    for iv,n in (('1d',4000),('4h',20000)):
        fn=f'c/{s}_{iv}.pkl'
        if os.path.exists(fn): continue
        d=kl(s,iv,n)
        if d is not None and len(d)>300: d.to_pickle(fn)
    if i%25==0: print(i,s,flush=True)
print('DONE',flush=True)
