from pk import *
def play(f,c,tgt,mfirst,n,lag=1):
    # f,c full series; mfirst: index of first day of each month in window; returns end, months won, longest wait (months), worst
    cash=1.;i=0;k=0;won=0;wait=0;low=1.;M=len(mfirst);u=0;log=[]
    while k<M:
        a=mfirst[k]; b0=n
        net=cash*(1-COST)*(1-COST)*f[a:b0+1]/f[a]; h=np.where(net>=cash*(1+tgt))[0]; h=h[h>0]
        if len(h) and a+h[0]+lag<=n:
            j=a+h[0]+lag; low=min(low,net[:h[0]+lag+1].min()); new=net[h[0]+lag]; k2=np.searchsorted(mfirst,j,side='right')
            won+=1; wait=max(wait,(j-a)/21); log.append(((j-a),new/cash-1)); 
            nx=mfirst[k2] if k2<M else n; cash=new*c[nx]/c[j]; k=k2
        else: low=min(low,net.min()); log.append((n-a,net[-1]/cash-1)); return net[-1],won,(n-a)/21,low,log
    return cash,won,wait,low,log
for n in S:
    s=S[n].values;c=CA[n];m=S[n].index.to_period('M');mf=np.where(np.r_[True,m[1:]!=m[:-1]])[0]
    for tgt in(.01,.02,.03,.05):
        e,won,wait,low,log=play(s,c,tgt,mf,len(s)-1); y=(S[n].index[-1]-S[n].index[0]).days/365.25
        print(f"{n:7s} {int(tgt*100)}% whole period: {100*(e**(1/y)-1):.1f}%/yr vs hold {100*((s[-1]/s[0])**(1/y)-1):.1f} savings {100*(c[-1]**(1/y)-1):.1f}; tries {len(log)} won {100*np.mean([x[1]>0 for x in log]):.0f}% median days {np.median([x[0] for x in log]):.0f} longest {wait/12:.1f}y",end=' | ')
        Y=[(play(s[a:b+1],c[a:b+1],tgt,[q-a for q in mf if a<=q<b],b-a)[0],s[b]/s[a]) for a,b in starts(S[n],1)]; Y=np.array(Y); print(f"1y: mean {Y[:,0].mean()-1:+.1%} (hold {Y[:,1].mean()-1:+.1%}) worst {Y[:,0].min()-1:+.0%} up {100*(Y[:,0]>1).mean():.0f}% months12won")
R=json.load(open('grid1.json'))
print('ONE time +1/+5/+10/+20: goal% WORLD (choice/judge) | R1 all-in vs R4 by loss | worst')
for T in(1,2,3,5,10):
    for G in(.01,.05,.1,.2,.5,1.):
        print(T,f'+{int(G*100)}%','bank',*[round(R[f'{n}|{T}|BANK|{G}|0.5']['hit']) for n in('CHOICE','JUDGE')],end=' ')
        for r,L in(('R1',.5),('R4',.1),('R4',.2),('R4',.5)): print('|',r,L,*[round(R[f'{n}|{T}|{r}|{G}|{L}']['hit']) for n in('WORLD','CHOICE','JUDGE','US','JAPAN')],'w',round(min(R[f'{n}|{T}|{r}|{G}|{L}']['worst'] for n in S),2),end=' ')
        print()
for r in('R1','R4','HOLD'):
    d=[R[f'JUDGE|{T}|{r}|{G}|{L}']['hit']-R[f'CHOICE|{T}|{r}|{G}|{L}']['hit'] for T in TS for G in GS for L in LS]; print(r,'judge-choice',np.mean(d),'abs',np.mean(np.abs(d)),'min',min(d))
