# Priority 3: stock closes at a 10-day low above its 200MA -> limit order L% below that close, valid the NEXT day only.
# Exit: first close > MA5 (or RSI2>70), max 10 days. Costs 0.2% round trip. 1,880 stocks (today's >$2B: survivorship-optimistic, compare profiles not absolutes).
import glob, numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
def rsi2(c):
    d=np.diff(c,prepend=c[0]); u=pd.Series(np.clip(d,0,None)).ewm(alpha=0.5,adjust=False).mean().values
    dn=pd.Series(np.clip(-d,0,None)).ewm(alpha=0.5,adjust=False).mean().values; return 100-100/(1+u/np.maximum(dn,1e-12))
rows=[]
for f in sorted(glob.glob('d/b*.pkl')):
    D=pd.read_pickle(f)
    for s in D.columns.get_level_values(0).unique():
        if s.startswith('^') or s in ('SPY','QQQ'): continue
        df=D[s].dropna(subset=['Close'])
        if len(df)<400: continue
        O,H,L,C,V=[df[k].values for k in ('Open','High','Low','Close','Volume')]
        if np.nanmedian(C*V)<5e6: continue
        yrs=df.index.year.values; ma200=pd.Series(C).rolling(200).mean().values; ma5=pd.Series(C).rolling(5).mean().values
        r2=rsi2(C); ll10=pd.Series(C).rolling(10).min().values
        sig=(C>ma200)&(C<=ll10)&(C>3)
        for lv in (0.05,0.07,0.10):
            i=220
            while i<len(C)-12:
                if not sig[i]: i+=1; continue
                lim=C[i]*(1-lv)
                if L[i+1]<=lim:   # filled next day
                    e=min(lim,O[i+1]); j=i+2; x=None
                    while j<len(C):
                        if C[j]>ma5[j] or r2[j]>70 or j-i>=11: x=C[j]; break
                        j+=1
                    if x is None: break
                    rows.append((lv,yrs[i],x/e-1-0.002,j-i-1))
                    i=j+1
                else: i+=1
df=pd.DataFrame(rows,columns=['lv','yr','ret','hold'])
for per,m in (('2004-2016',(df.yr<=2016)),('2017-2026',(df.yr>=2017))):
    for lv,g in df[m].groupby('lv'):
        a=g.ret.values
        print(per,f'limit -{lv:.0%}','n',len(a),'win',round(100*(a>0).mean(),1),'avg',round(100*a.mean(),2),'pf',round(a[a>0].sum()/max(1e-9,-a[a<0].sum()),2),'hold',round(g.hold.mean(),1),'avgloss',round(100*a[a<0].mean(),2))
df.to_pickle('deep_res.pkl')
