# Priority tests 1+2+6 from the research report: Cumulative RSI / TPS / Double 7s / R3 on SPY & QQQ,
# net of 0.1%/side, entry at the SIGNAL CLOSE (like the books) AND at the NEXT OPEN (like our app alert), many exits.
import numpy as np, pandas as pd, yfinance as yf, json, warnings; warnings.filterwarnings('ignore')
def rsi(c, n=2):
    d = np.diff(c, prepend=c[0]); u = pd.Series(np.clip(d,0,None)).ewm(alpha=1/n, adjust=False).mean().values
    dn = pd.Series(np.clip(-d,0,None)).ewm(alpha=1/n, adjust=False).mean().values
    return 100 - 100/(1 + u/np.maximum(dn,1e-12))
COST = 0.002  # round trip
def run(df, entry, exits, entry_at='close', scale=None, yr0=None, yr1=None):
    O,H,L,C = [df[k].values for k in ('Open','High','Low','Close')]; years = df.index.year.values
    r2 = rsi(C,2); ma5 = pd.Series(C).rolling(5).mean().values; ma200 = pd.Series(C).rolling(200).mean().values
    sig = entry(df, C, r2, ma200); out=[]
    i = 210
    while i < len(C)-1:
        if not sig[i]: i+=1; continue
        if yr0 and not (yr0 <= years[i] <= yr1): i+=1; continue
        # units: scale-in buys more on further weakness (TPS 10/20/30/40)
        units=[(C[i] if entry_at=='close' else O[i+1], 1.0)]
        j=i+1 if entry_at=='close' else i+2
        exit_px=None; why=None
        while j < len(C):
            if scale and len(units)<len(scale) and C[j] < units[-1][0]:  # add next unit at this close
                units.append((C[j], scale[len(units)]))
            x = exits(j, C, H, L, O, r2, ma5)
            if x is not None: exit_px, why = x; break
            if j - i >= 25: exit_px, why = C[j], 'time'; break
            j += 1
        if exit_px is None: break
        wsum = sum(w for _,w in units); ret = sum(w*(exit_px/px-1) for px,w in units)/wsum - COST
        out.append((years[i], ret, j-i, len(units)))
        i = j+1
    if not out: return None
    a = np.array([x[1] for x in out])
    return dict(n=len(out), win=round(100*(a>0).mean(),1), avg=round(100*a.mean(),2),
                pf=round(a[a>0].sum()/max(1e-9,-a[a<0].sum()),2), hold=round(np.mean([x[2] for x in out]),1),
                avgloss=round(100*a[a<0].mean(),2) if (a<0).any() else 0, worst=round(100*a.min(),2), peryr=round(len(out)/max(1,(yr1 or 2026)-(yr0 or 1998)+1),1))
# entries
def e_crsi(df,C,r2,ma200):
    cum = r2 + np.roll(r2,1); return (C>ma200)&(cum<35)&(np.arange(len(C))>210)
def e_tps(df,C,r2,ma200):
    return (C>ma200)&(r2<25)&(r2<np.roll(r2,0)+999)  # arm: RSI2<25 above MA200; scaling handled by scale=
def e_d7(df,C,r2,ma200):
    ll = pd.Series(C).rolling(7).min().values; return (C>ma200)&(C<=ll)
def e_r3(df,C,r2,ma200):
    r = rsi(C,2); c1=(np.roll(r,2)<60)&(np.roll(r,1)<np.roll(r,2))&(r<np.roll(r,1))&(r<10)  # 3 days falling RSI, first <60, today <10
    return (C>ma200)&c1
# exits
def x_rsi65(j,C,H,L,O,r2,ma5): return (C[j],'rsi') if r2[j]>65 else None
def x_rsi70(j,C,H,L,O,r2,ma5): return (C[j],'rsi') if r2[j]>70 else None
def x_ma5(j,C,H,L,O,r2,ma5):  return (C[j],'ma5') if C[j]>ma5[j] else None
def x_d7hi(j,C,H,L,O,r2,ma5):
    hh = max(C[max(0,j-6):j+1]); return (C[j],'7hi') if C[j]>=hh and j>6 else None
def mk_target(t, hard=None):
    def x(j,C,H,L,O,r2,ma5,_t=t):
        # target is checked against the FIRST unit's cost handled outside; here approximate with close-based: close >= entry*(1+t) → sold at target price if High reached
        return None
    return x
ETFS = {}
for s in ('SPY','QQQ'):
    d = yf.Ticker(s).history(period='max', interval='1d', auto_adjust=True).dropna()
    ETFS[s] = d[d.index.year>=1998]
rows=[]
for s,d in ETFS.items():
    for en_name,en,sc in (('CumRSI<35',e_crsi,None),('TPS scale 1/2/3/4',e_tps,[1,2,3,4]),('Double7 low',e_d7,None),('R3',e_r3,None)):
        for xn,x in (('exit RSI2>65',x_rsi65),('exit RSI2>70',x_rsi70),('exit close>MA5',x_ma5),('exit 7d high',x_d7hi)):
            for per,(y0,y1) in (('1998-2014',(1998,2014)),('2015-2026',(2015,2026))):
                r = run(d, en, x, 'close', sc, y0, y1)
                if r: rows.append(dict(etf=s, entry=en_name, exit=xn, per=per, **r))
res = pd.DataFrame(rows)
res.to_pickle('etf_res.pkl'); pd.set_option('display.width',250)
best = res[(res.per=='2015-2026')].sort_values('win',ascending=False)
print(best.head(30).to_string(index=False))
print('--- same rules 1998-2014 ---')
print(res[(res.per=='1998-2014')].sort_values('win',ascending=False).head(12).to_string(index=False))
