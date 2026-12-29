// Which forecast of the momentum line is right more often: the old one (typical turn gaps) or the name's own momentum cycle? Walk-forward, no look-ahead.
// node wave_forecast_backtest.js <folder with SYMBOL_1d.json / SYMBOL_1h.json, each a plain list of closes>   (public price history; never committed)
// 25 Dec 2026, 15 stocks + 3 coins, 10 years daily / 2 years hourly, 5,298 points: first turn within 2 candles old 65-67%, own cycle 22-24%;
// later turns within 2 candles old 45-50%, own cycle 45-49%, random date 44-52%. So no later turn date is better than chance, in either version.
const fs=require('fs');const H=fs.readFileSync(require('path').join(__dirname,'../../index.html'),'utf8').split('\n');
const L=s=>H.find(l=>l.startsWith(s));const cut=(a,b)=>{const T=H.join('\n');return T.slice(T.indexOf(a),T.indexOf(b))};
const src=[L('const KER='),L('const TURNS='),L('function zlmaJ'),cut('function goertzelJ','function gTurnJ'),cut('function gTurnJ','const sdJ'),cut('function gMomJ','async function kl('),cut('function gdSeq','function gdTime'),cut('function fseq','function bigChart')].join('\n');
const M=new Function('cur0','kind',src.replace(/cur\|\|''/g,'cur0.v')+';return {KER,gMomJ,gdSeq,fseq}');const C={v:''};const {KER,gMomJ,gdSeq,fseq}=M(C,t=>/-USD/.test(t)?'crypto':'s');
const r={};for(const fn of fs.readdirSync(process.argv[2]).filter(f=>/_1[dh]\.json$/.test(f))){const [s,ff]=fn.replace('.json','').split('_'),f=ff;C.v=s;const c=JSON.parse(fs.readFileSync(process.argv[2]+'/'+fn));if(c.length<1400)continue;
 const v=c.map((_,t)=>{if(t<49)return NaN;let a=0;for(let i=0;i<49;i++)a+=KER[i]*(c[t-i]-c[t-i-1]);return a});
 const step=f==='1d'?17:29;for(let e=1100;e<c.length-45;e+=step){const cc=c.slice(0,e+1),m=gMomJ(cc);if(!m)continue;let w=v.slice(Math.max(50,e-299),e+1),sd=Math.sqrt(w.reduce((a,b)=>a+b*b,0)/w.length);const up=v[e]>v[e-1];let bars=1;while((v[e-bars]>v[e-bars-1])===up&&bars<60)bars++;
  const x={z:v[e]/sd,up,bars},q=fseq(x,f),z0=v[e]/sd;
  // path A: old
  const A=[z0];let p0=0,v0=z0;for(const t of q){const g=t.down?Math.max(v0+.3,1.3):Math.min(v0-.3,-1.3);for(let b=p0+1;b<=t.b;b++)A[b]=v0+(g-v0)*(1-Math.cos(Math.PI*(b-p0)/(t.b-p0)))/2;p0=t.b;v0=g}
  // path B: own cycle, first leg joined to today's value
  const W=[m.w0,...m.f].map(a=>2*a),g=gdSeq(m),B=W.slice();if(g.length){const k=g[0][1];let tgt=W[k];tgt=g[0][0]==='D'?Math.max(tgt,z0+.3):Math.min(tgt,z0-.3);const d=(W[k]-W[0])||1;for(let b=0;b<=k;b++)B[b]=z0+(tgt-z0)*(W[b]-W[0])/d;const k2=g[1]?g[1][1]:B.length-1;for(let b=k;b<=k2;b++)B[b]=tgt+(W[k2]-tgt)*(W[b]-W[k])/((W[k2]-W[k])||1)}
  const o=r[f]=r[f]||{n:0,A:{},B:{},base:{},tA:0,tB:0,tn:0,lA:[0,0,0],lB:[0,0,0]};o.n++;
  for(const h of [3,5,10,20]){const real=v[e+h]>v[e];for(const [k,P] of [['A',A],['B',B]])if(P[h]!=null){const y=o[k][h]=o[k][h]||[0,0];y[1]++;y[0]+=(P[h]>P[0])===real}const y=o.base[h]=o.base[h]||[0,0];y[1]++;y[0]+=(z0<0)===real}
  // sign agreement of level (above/below 0) and first, and later turn hits
  const T=[];for(let b=1;b<44;b++){const a1=v[e+b]>v[e+b-1],a2=v[e+b+1]>v[e+b];if(a1!==a2)T.push([b,a1?'D':'G'])}
  const hit=(b,k)=>T.some(t=>t[1]===k&&Math.abs(t[0]-b)<=2);
  if(T.length){(o.first=o.first||[]).push([e/c.length,T[0][0],q[0].b,g.length?g[0][1]:99,x.up?1:0,Math.max(-3,Math.min(2,Math.floor(x.z)))])}
  if(T.length){o.tn++;o.tA+=Math.abs(q[0].b-T[0][0])<=2;if(g.length)o.tB+=Math.abs(g[0][1]-T[0][0])<=2}
  (o.hA=o.hA||[0,0]);(o.hB=o.hB||[0,0]);(o.rn=o.rn||[0,0]);q.slice(1).filter(t=>t.b<42).forEach(t=>{o.hA[1]++;o.hA[0]+=hit(t.b,t.down?'D':'G')});g.filter(t=>t[1]<42&&t[1]>2).forEach(t=>{o.hB[1]++;o.hB[0]+=hit(t[1],t[0])});const rb=3+(e*7919%38);o.rn[1]++;o.rn[0]+=hit(rb,e%2?'D':'G');
 }}
const p=a=>a?Math.round(100*a[0]/a[1]):null;for(const f in r){const o=r[f];console.log(f,'n',o.n,'dir right old',JSON.stringify(Object.fromEntries(Object.entries(o.A).map(([k,a])=>[k,p(a)]))),'own cycle',JSON.stringify(Object.fromEntries(Object.entries(o.B).map(([k,a])=>[k,p(a)]))),'back-to-zero',JSON.stringify(Object.fromEntries(Object.entries(o.base).map(([k,a])=>[k,p(a)]))),'| first turn ±2 old',p([o.tA,o.tn]),'own',p([o.tB,o.tn]),'| later turns ±2 old',p(o.hA),'own',p(o.hB),'random',p(o.rn))}

// Is the old first turn better than a plain guess? Baselines: "the turn comes in k candles", the same k for every chart; k by direction and height of the line only. Chosen on the first 60% of each history, scored on the rest.
for(const f in r){const A=r[f].first,tr=A.filter(a=>a[0]<.6),te=A.filter(a=>a[0]>=.6),hit=(S,g,w)=>S.filter(a=>Math.abs(g(a)-a[1])<=w).length/S.length,K=[...Array(20).keys()].map(i=>i+1),best=(S,w)=>K.reduce((b,k)=>hit(S,()=>k,w)>hit(S,()=>b,w)?k:b,1);
 const pc=v=>Math.round(1000*v)/10,med=[...A].map(a=>a[1]).sort((a,b)=>a-b);console.log(f,'test points',te.length,'real first turn after (10/25/50/75/90%)',[.1,.25,.5,.75,.9].map(q=>med[Math.floor(q*med.length)]).join('/'));
 for(const w of [2,1]){const k=best(tr,w),G={};for(const a of tr)(G[a[4]+'|'+a[5]]=G[a[4]+'|'+a[5]]||[]).push(a);const kk=Object.fromEntries(Object.entries(G).map(([z,S])=>[z,best(S,w)]));
  const n=te.length,X=hit(te,a=>a[2],w),B=hit(te,()=>k,w),d=te.map(a=>(Math.abs(a[2]-a[1])<=w)-(Math.abs(k-a[1])<=w)),m=X-B,se=Math.sqrt(d.reduce((s,v)=>s+(v-m)**2,0)/n/n);
  console.log('  within',w,': old table',pc(X),'| always',k,'candles',pc(B),'| by direction and height',pc(hit(te,a=>kk[a[4]+'|'+a[5]]||k,w)),'| random 1-10',pc(te.reduce((s,a)=>s+K.slice(0,10).filter(j=>Math.abs(j-a[1])<=w).length/10,0)/n),'| own cycle',pc(hit(te,a=>a[3],w)),'| table minus always',pc(m),'+-',pc(2*se))}
 const mae=g=>(te.reduce((s,a)=>s+Math.abs(g(a)-a[1]),0)/te.length).toFixed(2),mk=[...tr].map(a=>a[1]).sort((a,b)=>a-b)[tr.length>>1];console.log('  mean error in candles: old table',mae(a=>a[2]),'| always',mk,mae(()=>mk),'| own cycle',mae(a=>Math.min(a[3],44)))}
