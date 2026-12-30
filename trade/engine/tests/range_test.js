// range.js, the "3 in 4" range of Growth and decline (30 Dec 2026).   node range_test.js   (also run with -r ./_offline.js; needs no browser and no data)
// The test on real past prices is in the project files, wolf-direction/app-range/; here: the calculation itself, on invented candles.
const R=require('../../range.js');let P=0,F=0;const ok=(c,m)=>{c?P++:F++;console.log((c?'ok   ':'FAIL ')+m)};
let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,gs=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(2*Math.PI*rnd());
const DAY=864e5,T0=Date.parse('2026-03-02T00:00:00Z');
// a coin that moves as the clock says, `day` = size of a normal day; candles from 5 steps per quarter
function walk(day,days){const n=days*96,q=[];let x=Math.log(100);for(let i=0;i<n;i++){const a=T0+i*9e5,w=R.coinClock(a+9e5)-R.coinClock(a),o=x;let h=x,l=x;for(let k=0;k<20;k++){x+=gs()*day*Math.sqrt(w/20);h=Math.max(h,x);l=Math.min(l,x)}q.push([a/1e3,o,h,l,x])}return q}
const agg=(q,m)=>{const o=[];for(let i=0;i+m<=q.length;i+=m){const s=q.slice(i,i+m);o.push([s[0][0],s[0][1],Math.max(...s.map(v=>v[2])),Math.min(...s.map(v=>v[3])),s[m-1][4]])}return o},I=a=>({t:a.map(v=>v[0]),o:a.map(v=>Math.exp(v[1])),h:a.map(v=>Math.exp(v[2])),l:a.map(v=>Math.exp(v[3])),c:a.map(v=>Math.exp(v[4]))});
const S=q=>({q:I(q.slice(-120)),h:I(agg(q,4).slice(-200)),d:I(agg(q,96).slice(-200))}),cv=(q,k=q)=>R.curve(true,S(q),S(k),null,(q[q.length-1][0]+900)*1e3);
ok(Math.abs(R.coinClock(T0+7*DAY)-R.coinClock(T0)-7)<1e-9,'a week of a coin = 7 normal days');
ok(R.coinClock(Date.parse('2026-03-07T12:00Z'))-R.coinClock(Date.parse('2026-03-07T06:00Z'))<R.coinClock(Date.parse('2026-03-04T12:00Z'))-R.coinClock(Date.parse('2026-03-04T06:00Z')),'Saturday counts less than Wednesday');
const A=walk(.03,210),B=A.map(v=>[v[0],...v.slice(1).map(x=>2*x-Math.log(100))]),a=cv(A),b=cv(B);
ok(a&&a.w.every((v,i)=>!i||v>=a.w[i-1]),'a later date never has a narrower range');
{const r=[1/96,1/6,1,7].map(u=>b.half(u)/a.half(u));ok(r.every(v=>v>1.5&&v<2.3),'moves twice as large: a range about twice as wide '+r.map(v=>v.toFixed(2)))}
{const e=(A[A.length-1][0]+900)*1e3,x=a.at(100,e+DAY),y=a.at(200,e+DAY);ok(x.lo<100&&x.hi>100&&Math.abs(y.lo/x.lo-2)<1e-9,'the range stands round the start price and moves with it');ok(a.at(100,e)===null,'no range for now or the past')}
{const e=(A[A.length-1][0]+900)*1e3,s=S(A),z=S(A);for(const k of 'qhd'){const i=z[k];i.t=i.t.concat(e/1e3);for(const f of 'ohlc')i[f]=i[f].concat(f==='h'?500:f==='l'?20:100)}const p=R.curve(true,s,s,null,e),q=R.curve(true,z,z,null,e);ok(p.w.every((v,i)=>v===q.w[i]),'a candle that is not finished changes nothing')}
{let n=0,h=0;const m=[96,672],c=[0,0],N=[0,0];sd=11;for(let k=0;k<120;k++){const q=walk(.03,217),st=q.slice(0,210*96),g=cv(st),e=(st[st.length-1][0]+900)*1e3,p=st[st.length-1][4];m.forEach((w,j)=>{const x=q[210*96+w-1][4]-p;N[j]++;if(Math.abs(x)<=g.half(g.u(e+w*9e5)))c[j]++})}ok(c.every((v,j)=>v/N[j]>.65&&v/N[j]<.95),'invented steady walks: '+c.map((v,j)=>v+' of '+N[j]).join(' and ')+' ended inside after a day and a week')}
ok(R.curve(true,{q:I(A.slice(-120)),h:I(agg(A,4).slice(-200)),d:I(agg(A,96).slice(-30))},S(A),null,1e15)===null,'a symbol with 30 days of history has no range');
// stocks: the clock knows nights, weekends and short days
const day=ms=>new Date(ms).toISOString().slice(0,10),cal={dm:ms=>[day(ms),(ms%DAY)/6e4],close:d=>[0,6].includes(new Date(d).getUTCDay())?0:d==='2026-11-27'?780:960,n:d=>{let k=0;for(let x=T0;x<Date.parse(d);x+=DAY)if(cal.close(day(x)))k++;return k}},u=(x,y)=>R.stockClock(Date.parse(y),cal)-R.stockClock(Date.parse(x),cal);
ok(Math.abs(u('2026-03-04T16:00Z','2026-03-05T16:00Z')-1)<1e-9&&Math.abs(u('2026-03-06T16:00Z','2026-03-09T16:00Z')-1)<1e-9,'close to close is one day, also over a weekend');
ok(Math.abs(u('2026-03-04T16:00Z','2026-03-05T09:30Z')-.463)<1e-6,'the night is 46% of a day');ok(u('2026-03-04T09:30Z','2026-03-04T10:30Z')>2*u('2026-03-04T12:00Z','2026-03-04T13:00Z'),'the first hour moves more than lunch');
ok(Math.abs(u('2026-11-27T13:00Z','2026-11-30T16:00Z')-1)<1e-9&&Math.abs(u('2026-11-26T16:00Z','2026-11-27T13:00Z')-1)<1e-9,'a short day ends at 13:00 and is a whole day');
{let o=0,p=-1;for(let x=T0;x<T0+14*DAY;x+=6e5){const v=R.stockClock(x,cal);if(v<p-1e-9)o++;p=v}ok(!o,'the clock never runs back')}
// a stock's own last year counts: one of the two jumped 5% every third day, more than its range held
{const TD=[];for(let x=Date.parse('2025-12-01T00:00Z');TD.length<215;x+=DAY)if(cal.close(day(x)))TD.push(x);const ncal={...cal,n:d=>{const i=TD.findIndex(x=>day(x)>=d);return i<0?TD.length:i}};
 const mk=jump=>{sd=23;const d={t:[],o:[],h:[],l:[],c:[]},h={t:[],o:[],h:[],l:[],c:[]},q={t:[],o:[],h:[],l:[],c:[]};let x=Math.log(100);const put=(o,t,a)=>{o.t.push(t/1e3);o.o.push(Math.exp(a[0]));o.h.push(Math.exp(Math.max(...a)));o.l.push(Math.exp(Math.min(...a)));o.c.push(Math.exp(a[a.length-1]))};
  TD.slice(0,200).forEach((T,i)=>{const r=gs();x+=gs()*.007+(jump&&i<184&&i%3===0?(r>0?.05:-.05):0);const all=[x];for(let b=0;b<26;b++){const s=[x];for(let k=0;k<6;k++){x+=gs()*.01/Math.sqrt(156);s.push(x)}all.push(...s);if(i>=170)put(q,T+(570+b*15)*6e4,s)}put(d,T+570*6e4,all);if(i>=165)for(let b=0;b<7;b++)put(h,T+(570+b*60)*6e4,all.slice(1+b*28,1+Math.min(b*28+28,182)))});
  const cut=(o,n)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v.slice(-n)]));return {q:cut(q,120),h:cut(h,200),d:cut(d,200)}};
 const now=TD[199]+960*6e4,mkt=mk(false),f=s=>R.curve(false,s,mkt,18,now,ncal),c=f(mk(false)),j=f(mk(true));
 ok(c&&j&&j.own[0]>c.own[0]+.1,'a stock that jumped out of its range more often has a larger own factor '+(c&&j?c.own[0].toFixed(2)+' and '+j.own[0].toFixed(2):'none'));
 ok(j&&j.w.every((v,i)=>!i||v>=j.w[i-1]),'and its range still never gets narrower with time');
 const y=mk(false);y.d=Object.fromEntries(Object.entries(y.d).map(([k,v])=>[k,v.slice(-90)]));ok(f(y)===null,'a stock with 90 days of history has no range yet');}
console.log(`range: ${P} passed, ${F} failed`);process.exit(F?1:0);
