// Home in Simple on a day without a Buy (owner, 29 Dec 2026: "every time I open it, it says do not buy, or wait"). Two things WOLF really knows:
// when it looks for a Buy next, and how the reader's own shares did. No Buy is decided or hinted here, and no time is shown at which nothing happens
(function(root){
const DAY=864e5,E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// the evening check of the signal job: 30 minutes before the US market closes (also on days with an early close), on every trading day. c = {nyDay,nyHol,nyMs,nyClose} of the app
const EARLY=30*6e4,isTd=(d,c)=>{const w=new Date(d+'T12:00:00Z').getUTCDay();return w>0&&w<6&&!c.nyHol(d)},nextD=d=>new Date(Date.parse(d+'T12:00:00Z')+DAY).toISOString().slice(0,10);
// -> {st:'before'|'now'|'done', at: next start (ms), end: close of the running one}. last = time of the last finished check
function look(now,last,c){let d=c.nyDay(now),st='before';if(isTd(d,c)){const end=c.nyMs(c.nyClose(d)),s=end-EARLY,did=last>0&&c.nyDay(last)===d&&last>=s;if(!did&&now<s)return {st,at:s};if(!did&&now<end)return {st:'now',at:s,end};st=did?'done':'before'}
  for(let i=0;i<10;i++){d=nextD(d);if(isTd(d,c))return {st,at:c.nyMs(c.nyClose(d))-EARLY}}return null}
const key=ms=>{const d=new Date(ms);return d.getFullYear()*400+d.getMonth()*32+d.getDate()},hm=ms=>new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),wd=ms=>new Date(ms).toLocaleDateString('en-GB',{weekday:'long'});
// the day in the reader's own time: tonight, tomorrow, on Monday
const when=(ms,now)=>key(ms)===key(now)?(new Date(ms).getHours()>=17?'tonight':'today'):key(ms)===key(now+DAY)?'tomorrow':'on '+wd(ms);
function say(now,last,c){const k=look(now,last,c);if(!k)return null;const w=when(k.at,now),t=hm(k.at);
  if(k.st==='now')return ['WOLF is looking for a Buy now','The answer comes before '+hm(k.end)+'.'];
  if(k.st==='done')return ['No Buy '+when(last,now).replace('on ',''),`WOLF looked at ${hm(last)}. It looks again ${w} at ${t}.`];
  return [`WOLF looks for a Buy ${w} at ${t}`,'Once every US trading day, shortly before the market closes.']}
// what one own trade did on the last day: ch = the change in % of that day, now = price. Bought during that day: since the buy
function dayMoney(o,ch,px,sameDay){if(!(o.amt>0)||!(o.px>0)||!(px>0))return null;const v=o.amt*px/o.px;return sameDay?v-o.amt:v-v/(1+ch/100)}
const api={look,say,when,dayMoney};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const X=root.WREMX;if(!X)return;const nyDay=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/New_York'}),C={nyDay,nyHol:X.nyHol,nyMs:X.nyMs,nyClose:X.nyClose};
const pc=v=>(v>=0?'+':'\u2212')+Math.abs(v).toFixed(1)+'%',sg=(v,c)=>(v>=0?'+':'')+X.money(v,c),cl=v=>v>=0?'up':'dn';
// one row per name; a trade without an amount shows only the percent, a name without a price for today says so and is never left out
function mine(now){const M=new Map();for(const k in X.POS){const o=X.POS[k];if(!o)continue;const t=o.t||k.split('|')[0],m=X.dayOf(t);if(!m){M.set(t,{t,ch:null,at:null,coin:!!X.CR[t],sum:0,raw:0,c:null,part:true});continue}const px=X.pxNow(t),coin=!!X.CR[t],same=o.ts>0&&(coin?now-o.ts<DAY:nyDay(o.ts)===nyDay(m.at)),d=dayMoney(o,m.ch,px,same),c=X.curOf(o),v=d===null?null:X.inCur(d,c),r=M.get(t)||{t,ch:same&&o.px>0?100*(px/o.px-1):m.ch,at:m.at,coin,sum:0,raw:0,c,part:false};
    if(v===null)r.part=true;else r.sum+=v;if(d!==null&&r.c===c)r.raw+=d;else r.c=null;M.set(t,r)}
  return [...M.values()].sort((a,b)=>(a.ch===null)-(b.ch===null)||Math.abs(b.sum)-Math.abs(a.sum)||Math.abs(b.ch)-Math.abs(a.ch))}
function html(now,pro,why){const J=root.WDIPS&&WDIPS.checked?WDIPS.checked():null;let H=null;if(J&&now-J<6*DAY)H=say(now,J,C);
  const L=mine(now);if(!H){const m=X.spy();H=['No new signal right now',m&&m.ch!=null&&m.st!=='old'?`The US market: ${pc(m.ch)} ${label([{at:m.at}],now)}.`:'']}
  // Pro (owner, 30 Dec 2026, picture of Home): the same calm page. A fact stands large, "no Buy" is the small line; Sell signals may stand under it, so it never says "no signal"
  const m0=pro&&/^No new/.test(H[0]);if(m0){const m=X.spy(),n=(document.querySelector('#mth .nxt')||{textContent:''}).textContent.trim();H=[m&&m.ch!=null&&m.st!=='old'?`US market ${pc(m.ch)} ${label([{at:m.at}],now)}`:'No new Buy right now',(m&&m.ch!=null&&m.st!=='old'?'No new Buy right now. ':'')+(n?n+'.':'')]}
  let own='';if(L.some(r=>r.ch!==null)){const all=L.every(r=>!r.part),lb=label(L.filter(r=>r.ch!==null),now),sum=L.reduce((a,r)=>a+r.sum,0),S=L.slice(0,3);
    if(all)H=[[lb==='today'?'Your day':lb.charAt(0).toUpperCase()+lb.slice(1),sg(sum),cl(sum)],/^(No Buy|WOLF is)/.test(H[0])?H[0]+'. '+H[1]:m0||/^No new/.test(H[0])?H[1]:H[0]+'.'];if(!pro){own=`<button type="button" class="qdT" data-qm="1"><span>What you own</span><i>${E(lb)}</i><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
    own=`<section class="qdO" aria-label="What you own, ${E(lb)}">${own}${S.map(r=>`<button type="button" data-qd="${E(r.t)}">${moon(r.t)}<span><b>${E(r.t)}</b><small>${E(X.nmOf(r.t)||'')}</small></span><span class="v">${r.c?`<b class="${cl(r.raw)}">${E(sg(r.raw,r.c))}</b>`:r.part?'':`<b class="${cl(r.sum)}">${E(sg(r.sum))}</b>`}<small>${r.ch===null?'no price today':pc(r.ch)}</small></span></button>`).join('')}${L.length>3?`<button type="button" class="qdM" data-qm="1">${L.length-3} more</button>`:''}</section>`}}
  return `<section class="qdH"><h2>${Array.isArray(H[0])?`${E(H[0][0])}: <b class="${H[0][2]}">${E(H[0][1])}</b>`:E(H[0])}</h2>${H[1]?`<p>${E(H[1])}</p>`:''}${why?`<p>${E(why)}</p>`:''}</section>${own}\u0001${near(now,J)}`}
// close to a Buy: only in the last two hours before the look, because only there it is measured how often such a name became a Buy
// (signal job, 29 Dec 2026, 713 days: 577 names at the price two hours before, the job bought 46%). No row says that a condition is met (judge, 29 Dec 2026)
function nearL(now,J){const k=J&&now-J<6*DAY?look(now,J,C):null;return !k||k.st!=='before'||k.at-now>2*36e5||!WDIPS.near?null:{at:k.at,L:WDIPS.near()}}
function near(now,J){const N=nearL(now,J);if(!N||!N.L.length)return '';
  return `<section class="qdO qdN" aria-label="Close to a Buy"><div class="qdT"><span>Close to a Buy</span><i>not a Buy yet</i></div>${N.L.map(n=>`<button type="button" data-qd="${E(n.sym)}">${moon(n.sym)}<span><b>${E(n.sym)}</b><small>${E(X.nmOf(n.sym)||'')}</small></span><span class="v"><b>$${n.px.toFixed(2)}</b></span></button>`).join('')}<p>WOLF decides at ${hm(N.at)}. In tests on past hourly prices, two hours before the answer, more than half of such names did not become a Buy.</p></section>`}
// the page of such a name gives the same reason under its Wait
function nearWhy(t){const now=Date.now(),J=root.WDIPS&&WDIPS.checked?WDIPS.checked():null,N=nearL(now,J);return N&&N.L.some(n=>n.sym===t)?`Not a Buy yet. WOLF decides at ${hm(N.at)}.`:''}
function label(L,now){if(L.every(r=>r.coin))return 'last 24 hours';const at=Math.max(...L.filter(r=>!r.coin).map(r=>r.at)),k=nyDay(at),t=nyDay(now);if(k===t)return 'today';const y=new Date(Date.parse(t+'T12:00:00Z')-DAY).toISOString().slice(0,10);return k===y?'yesterday':wd(Date.parse(k+'T12:00:00Z'))}
const moon=t=>{try{return root.moonOf(t,30,'4h')||'<i></i>'}catch(e){return '<i></i>'}};
// what holds a Buy back today, in Pro (gateWhy of the app). "Watching only" stands as the table under it, "no setup" is the line above
function whyPro(){let s='';try{s=root.gateWhy?gateWhy():''}catch(e){__quiet(e)}s=s.replace(/<span role[\s\S]*$/,'').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/\s+/g,' ').replace(/^[^A-Za-z]+/,'').trim();return /^(Watching only|No qualifying setup)/.test(s)?'':s}
// Pro: the headline box was also the way into the full list of the day, without saying so. With the box gone a named button opens it
function list(m,c,on){let b=c.querySelector(':scope>.qdL');const x=document.getElementById('mtb');if(!on||!x){if(b)b.remove();return}
  if(!b){b=document.createElement('button');b.type='button';b.className='qdL';b.setAttribute('data-nofold','');b.onclick=()=>{const y=root.scrollY;document.getElementById('mth').click();root.scrollTo(0,y)}}
  const o=m.getAttribute('aria-expanded')==='true',t=o?'Hide the full list':'The full list of today';if(b.textContent!==t)b.textContent=t;b.setAttribute('aria-expanded',o);if(x.previousElementSibling!==b)x.before(b)}
// on = the page of a day without a Buy: today's list is read, the table is fresh, and nothing to sell, buy or answer stands on Home
function home(){const m=document.getElementById('mth'),c=document.getElementById('mtc');if(!m||!c)return;let r=c.querySelector(':scope>.qdy'),r2=c.querySelector(':scope>.qdy2');const go=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.qd)location.hash=b.dataset.qd;else if(root.WREM)WREM.mine()},off=()=>{if(r)r.remove();if(r2)r2.remove()};
  const pro=document.body.dataset.lv!=='beg',why=pro?whyPro():'',on=!root.mlAll&&!/not arrived|Scan incomplete/.test(why)&&document.body.dataset.pg==='trade'&&m.dataset.sg==='wait'&&!m.hasAttribute('data-own')&&!c.querySelector(':scope>.mlHp')&&!m.querySelector('[data-tblold]')&&!(root.tdChk&&tdChk());
  m.toggleAttribute('data-q',on);list(m,c,on&&pro);if(!on){off();return}let h='';try{h=html(Date.now(),pro,why)}catch(e){__quiet(e);m.removeAttribute('data-q');list(m,c,false);off();return}
  if(!r){r=document.createElement('div');r.className='qdy';r.setAttribute('data-nofold','');m.after(r);r.addEventListener('click',go)}
  const [h1,h2]=h.split('\u0001'),put=(e,x)=>{if(e.dataset.h!==x){e.dataset.h=x;e.innerHTML=x}};if(m.nextElementSibling!==r)m.after(r);put(r,h1);
  // a Sell signal of a rule stands right under the headline, above every name WOLF only watches (judge, 30 Dec 2026)
  const sl=c.querySelector(':scope>.mlSl');if(sl&&r.nextElementSibling!==sl)r.after(sl);
  if(!h2){if(r2)r2.remove();return}if(!r2){r2=document.createElement('div');r2.className='qdy qdy2';r2.setAttribute('data-nofold','');r2.addEventListener('click',go)}const at=sl||r;if(at.nextElementSibling!==r2)at.after(r2);put(r2,h2)}
root.WQUIET=Object.assign(api,{home,nearWhy});setInterval(()=>{if(!document.hidden)home()},3e4);
})(typeof window!=='undefined'?window:globalThis);
