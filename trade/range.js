// WOLF, 30 Dec 2026: how far a price usually gets until a date. The width aims at 8 of 10 past prices; the page says 3 in 4 (see index.html, rangeOf). It says how far, never which way. No direction in it.
// Port of path_model.py (project files, wolf-direction/price-path), whose numbers were chosen on old years only and then tried ONCE on years it had never seen (coins 2024 to 2026, stocks 2023 to 2026: 79 to 80 of 100 held).
// This port reads only what the app has: 120 15-minute, 200 hourly and 200 daily candles of the symbol, the same of SPY (stocks) or BTC (coins), and the last closes of VIX. Its own test: engine/tests/range_test.js; on real past prices: project files, wolf-direction/app-range
// One clock (1 = a normal day), one curve per symbol: the width depends only on the moment, never on the timeframe that asks. Finished candles only, so every phone gets the same numbers.
(function(root){
const P={
 coin:{day:[1.0451,1.0777,1.1147,1.0924,1.0304,.7936,.8462],   // Monday to Sunday (UTC)
  sh:[206,142,126,108,123,102,95,89,104,90,88,82,94,84,82,76,102,82,79,75,86,78,79,77,91,78,80,78,92,82,82,83,120,97,96,92,106,97,97,95,119,105,97,89,111,102,104,99,145,119,116,109,124,117,122,118,145,133,131,127,150,125,122,117,233,156,138,122,129,105,101,91,108,87,89,86,95,85,88,86,117,98,100,94,98,85,86,90,106,92,91,91,106,93,94,98],   // each quarter of an hour
  un:[1/96,1/24,1/6,1,7,30],drift:0,base:-6,
  b:[[-.0286,.8526,0,0,.1188,0,.0963,0,.0239],[-.1095,.7528,0,.0237,.1728,0,.0862,0,.0047],[-.2094,.5611,0,.1918,.1443,.023,.0804,0,0],[-.4083,.3882,0,.2258,.2006,.0311,.1018,0,0],[-.7674,.1766,0,.2405,.1566,.0883,.2115,0,0],[-1.3964,.1095,0,.0675,.2539,0,.3157,0,0]],
  q:[[.3623,-.0012,-.0116],[.2414,.002,.008],[.1529,-.0352,.0167],[.1111,-.087,-.0056],[.0656,-.0984,-.0948],[.1539,-.0984,-.0948]]},
 stock:{night:.463,   // share of a day's movement between two sessions; s = the 26 quarters of an hour from 9:30 to 16:00 New York
  s:[515,467,353,234,338,284,241,200,181,159,170,146,140,152,144,120,137,123,148,121,115,118,136,141,151,336],
  un:[1/26,1/7,4/7,1,5,21],d1:[.1752,.3803,.0439,.3188,.1092,0,.1879],q1:[.3231,.0148,.0167],
  // how strongly the name's own last year counts (see own below): level, day factor, week factor, for each knot. Fitted for a day, a week and a month on 302 stocks of 2007 to 2015, for 1h and 4h on 244 stocks of June 2025 to May 2026; 15m takes the slope of 1h
  o:[[0,.452,0],[.044,.452,.002],[.039,.26,.154],[.076,.559,.111],[.019,.339,.168],[.029,.31,.013]],drift:.00051,base:-9,
  b:[[.4203,.5769,0,0,0,.3243,0,0,.1629],[-1.0236,.384,0,.128,.1736,0,.1183,.0881,0],[-.75,.2667,0,.1991,.1338,0,.2297,.091,0],[-.6383,.272,0,.1463,.1266,0,.2942,.0956,0],[-.0323,.2712,.0617,.3805,.1337,0,.1497],[-.7507,.204,0,.4614,.1799,.0573,0]],
  q:[[.3534,-.0269,-.048],[.3212,-.0042,-.0047],[.2865,.0078,-.0032],[.2588,.0111,-.003],[.2213,-.0195,-.0062],[.1624,-.0195,-.0062]]}};
const cum=a=>{const o=[0];let z=0;for(const v of a)o.push(z+=v);return o.map(v=>v/z)},CS=cum(P.coin.sh),SS=cum(P.stock.s),at=(c,x)=>{const i=Math.min(c.length-2,Math.max(0,Math.floor(x)));return c[i]+(c[i+1]-c[i])*(x-i)},DAY=864e5;
const WK=cum(P.coin.day).map(v=>v*7);   // the week of a coin, Monday 00:00 first
// the clock: normal days since a fixed moment
function coinClock(ms){const d=Math.floor(ms/DAY),w=Math.floor((d+3)/7),k=(d+3)-7*w;return 7*w+WK[k]+(WK[k+1]-WK[k])*at(CS,(ms-d*DAY)/9e5)}
// cal.dm(ms) = [New York date, minute]; cal.n(date) = trading days before it; cal.close(date) = 960, 780 on a short day, 0 when closed. The night is spread as in the app's own day curve (VCL): .32 before midnight, .23 after it
function stockClock(ms,cal){const [d,m]=cal.dm(ms),c=cal.close(d),n=cal.n(d),N=P.stock.night,a=N*.23/.55;if(!c)return n;if(m<=570)return n+a*m/570;const s=a+(1-N)*at(SS,(Math.min(m,c)-570)/(c-570)*26);/* a short day is a whole day in less time */return m<=c?s+n:n+s+(1-s)*(m-c)/(1440-c)}
// movement of each finished candle: the jump from the close before, and the way between high and low
function moves(I,end,U,now,keep){const o=[];if(!I||!I.c||!I.t||!I.o||!I.h||!I.l)return o;let pc=null,pu=null;for(let i=0;i<I.c.length;i++){const s=I.t[i]*1e3,e=end(s);if(!(e<=now))break;if(keep&&!keep(s))continue;const q=[I.o[i],I.h[i],I.l[i],I.c[i]];if(!q.every(v=>v>0))continue;
    const [lo,h,l,c]=q.map(Math.log),u=U(e);if(pc!=null&&u>pu){const r=h-l;let v=(lo-pc)**2+Math.max(.5*r*r-.386*(c-lo)**2,.1*r*r);if(v<9)o.push([v,u-pu,c,e])}pc=c;pu=u}return o}
// movement per normal day with a memory of `com` days, as a logarithm
function mem(M,com){let a=0,b=0;for(const [v,w] of M){const d=Math.exp(-w/com);a=a*d+v;b=b*d+w}return Math.log(Math.max(1e-9,a/b))}
// How well did this range hold for this name itself? Every finished day of its last 200 candles is worked out again with what was known that day, and compared with what came after (one day and one week later).
// Result: two logarithms, one = the factor that would have kept 8 of 10 of the name's own past inside. null with fewer than 80 finished cases. VIX of a past day: what SPY's own movement says (its place in the model when VIX is missing)
function own(M,K){const n=M.length,C=[1,5,25,125],a=C.map(()=>[0,0]),k=[0,0,0].map(()=>[0,0]),z=[[],[]],H=[P.stock.d1,P.stock.b[4]],G=[P.stock.q1,P.stock.q[4]],ln=x=>Math.log(Math.max(1e-9,x[0]/x[1])),st=(s,com,v,w)=>{const d=Math.exp(-w/com);s[0]=s[0]*d+v;s[1]=s[1]*d+w};let j=0;
  for(let i=0;i<n;i++){C.forEach((c,q)=>st(a[q],c,M[i][0],M[i][1]));while(j<K.length&&K[j][3]<=M[i][3]){[1,5,25].forEach((c,q)=>st(k[q],c,K[j][0],K[j][1]));j++}if(i<40||j<40)continue;
    const f=a.map(ln),s=k.map(ln),y=[1,...f,s[1],-1.6323+.1798*s[0]+.079*s[1]+.5193*s[2]],s1=Math.min(2,Math.max(-2,f[1]-f[3])),s2=Math.min(3,Math.max(-3,s[1]+9));
    [1,5].forEach((d,q)=>{if(i+d>=n)return;const h=.5*(H[q].reduce((t,b,x)=>t+b*y[x],0)+Math.log(d))+G[q][0]+G[q][1]*s1+G[q][2]*s2;z[q].push(Math.log(Math.max(1e-6,Math.abs(M[i+d][2]-M[i][2]-P.stock.drift*d)))-h)})}
  return z.map(x=>{if(x.length<80)return null;x.sort((p,q)=>p-q);const i=(x.length-1)*.8,l=Math.floor(i);return x[l]+(x[Math.min(l+1,x.length-1)]-x[l])*(i-l)})}
// S = {q,h,d}: the 15-minute, hourly and daily candles {t,o,h,l,c} (t = start, seconds); K = the same of BTC or SPY; vix = its last finished daily close
function curve(coin,S,K,vix,now,cal){const p=P[coin?'coin':'stock'],U=coin?coinClock:ms=>stockClock(ms,cal);
  const end=m=>coin?s=>s+m*6e4:s=>{const [d,a]=cal.dm(s);return s+Math.min(m,cal.close(d)-a)*6e4},ses=coin?null:s=>{const [d,a]=cal.dm(s),c=cal.close(d);return c&&a>=570&&a<c},eod=coin?s=>s+DAY:s=>{const [d,a]=cal.dm(s);return cal.close(d)?s+(cal.close(d)-a)*6e4:s};
  const get=X=>X&&{q:moves(X.q,end(15),U,now,ses),h:moves(X.h,end(60),U,now,ses),d:moves(X.d,eod,U,now,coin?null:s=>cal.close(cal.dm(s)[0])>0)},A=get(S),B=get(K);if(!A||!B||A.q.length<40||A.h.length<60||A.d.length<api.MIN||B.h.length<60||B.d.length<api.MIN||!coin&&!(vix>0))return null;
  const d1=mem(A.d,1),d5=mem(A.d,5),d25=mem(A.d,25),d125=mem(A.d,125),h1=mem(A.h,1),h5=mem(A.h,5),k1=mem(B.h,1),k5=mem(B.h,5),m=mem(coin?A.q:A.h,.6),v=coin?0:Math.log((vix/100)**2/252),
    X=[1,mem(coin?A.q:A.h,.15),m,h1,h5,d25,d125,k1,k5],Q=[1,mem(A.q,.15),m,h1,h5,d25,k1,k5,v],Y=[1,d1,d5,d25,d125,mem(B.d,5),v],c=(x,a)=>Math.min(a,Math.max(-a,x)),s1=c(m-d125,2),s1d=c(d5-d125,2),s2=c(k5-p.base,3),s2d=c((coin?k5:mem(B.d,5))-p.base,3);
  // ln of the half width at each knot; a later date never has a narrower range than an earlier one
  let last=-Infinity;const w=p.un.map((u,i)=>{const x=coin?X:i===0?Q:i<4?X:Y,far=!coin&&i>3,q=p.q[i];return last=Math.max(last,.5*(p.b[i].reduce((z,b,j)=>z+b*x[j],0)+Math.log(u))+q[0]+q[1]*(far?s1d:s1)+q[2]*(far?s2d:s2))}),n=p.un.map(Math.log);
  if(!w.every(Number.isFinite))return null;const u0=U(now),own1=coin?null:own(A.d,B.d);if(!coin){if(!own1.every(v=>v!=null))return null;let l=-Infinity;p.o.forEach((o,i)=>{w[i]=l=Math.max(l,w[i]+o[0]+o[1]*c(own1[0],.8)+o[2]*c(own1[1],.8))})}
  return {f:{X,Q,Y},own:own1,w,u:ms=>U(ms)-u0,half(u){const x=Math.log(u);let i=0;if(x<=n[0])return Math.exp(w[0]+.5*(x-n[0]));const e=n.length-1;if(x>=n[e])return Math.exp(w[e]+.5*(x-n[e]));while(x>n[i+1])i++;return Math.exp(w[i]+(w[i+1]-w[i])*(x-n[i])/(n[i+1]-n[i]))},
    // the range at one moment, from the price px at the start moment
    at(px,ms){const u=U(ms)-u0;if(!(u>0))return null;const h=this.half(u),m=p.drift*Math.min(u,63);return {u,lo:px*Math.exp(m-h),hi:px*Math.exp(m+h)}}}}
const api={MIN:60,curve,coinClock,stockClock,P};if(typeof module!=='undefined'&&module.exports)module.exports=api;else{root.WRANGE=api;try{root.dispatchEvent(new Event('wtrange'))}catch(e){}}})(typeof window!=='undefined'?window:globalThis);
