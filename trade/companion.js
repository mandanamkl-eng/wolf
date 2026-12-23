/* "Quiet" (Mandana, 23 Dec 2026: one idea for the whole app that makes life easy). Began as "The weight of your word".
   For each thing the owner has, two prices are chosen once, calmly. Between them WOLF says nothing: "All quiet". Outside them WOLF calls,
   and at the lower one the owner's own words come back, words that were first tried on a real past fall. Then one decision, and quiet again.
   Nothing here places an order. Stored on this device only: wt_word (localStorage), voice notes (IndexedDB "wolf-word"). The two prices go to
   wt_lines, the app's own price lines, so the phone alert is the one the app already has (owncheck.py).
   Judge's round, 23 Dec 2026: the promise dies if the phone stays silent once. So the page says only what it has seen: the watcher's own yes
   to the two prices (sync), a real test call with its arrival time (ringTest), and the owner's words inside the call itself (sw.js, 'quiet' note). */
(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const WIDE='https://raw.githubusercontent.com/mandanamkl-eng/wolf/wide/';
let W=get('wt_word',[]);if(!Array.isArray(W))W=[];
/* notes shared with the service worker (sw.js): 'quiet' = the words that belong to each of the two prices, 'ring' = when the last test call arrived.
   They stay on this phone. */
const noteGet=async k=>{try{const r=await (await caches.open('wt-pend')).match(k);return r?await r.json():null}catch(e){return null}};
const notePut=async(k,v)=>{try{await (await caches.open('wt-pend')).put(k,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}}))}catch(e){}};
const mirror=()=>{const m={};for(const p of W)if(!p.out&&p.lid){m[p.lid]={id:p.id,w:p.words};if(p.uid)m[p.uid]={id:p.id}}return notePut('quiet',m)};
const save=()=>{try{localStorage.setItem('wt_word',JSON.stringify(W));mirror();return true}catch(e){return false}};
/* voice notes */
const db=()=>new Promise((ok,no)=>{const q=indexedDB.open('wolf-word',1);q.onupgradeneeded=()=>q.result.createObjectStore('v');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const vx=async(mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('v',mode),r=f(t.objectStore('v'));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error)})};
/* data: the same files the app reads */
const J=async(u)=>{try{const r=await fetch(u,{cache:'no-store'});return r.ok?await r.json():null}catch(e){return null}};
const memo={};const once=(u)=>memo[u]||(memo[u]=J(u));
let LV=null,LT=0;const livePx=()=>LV&&Date.now()-LT<20000?LV:(LT=Date.now(),LV=J('data/px.json?x='+LT)); // one read serves every name on the screen
async function quote(t){
  const past=await once('past/'+encodeURIComponent(t)+'.json');
  if(past&&past.k==='c'){const j=await J('https://data-api.binance.vision/api/v3/ticker/price?symbol='+encodeURIComponent(t)+'USDT');if(j&&+j.price>0)return {px:+j.price,at:new Date().toISOString(),past,alert:true}}
  const main=await once('data/elc.json');let it=main&&main.items&&main.items[t],at=main&&main.at;
  if(!it){const w=await once(WIDE+'elc.json');it=w&&w.items&&w.items[t];at=w&&w.at}
  const live=await livePx();let px=it&&+it.px;
  if(live&&live.px&&live.px[t]>0&&(!at||live.at>at)){px=+live.px[t];at=live.at}
  return px>0?{px,at,past,alert:!!(live&&live.px&&live.px[t]>0)}:null}
const candles=async t=>(await once('data/c/'+encodeURIComponent(t)+'.json'))||(await once(WIDE+'c/'+encodeURIComponent(t)+'.json'));
const money=v=>'$'+Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:Math.abs(v)<100?2:0});
const price=v=>'$'+(+v).toLocaleString('en-US',{maximumFractionDigits:v<10?4:2});
const when=s=>{const d=new Date(String(s).replace(' ','T')+(/Z|\+/.test(s)?'':'Z'));return isNaN(d)?'':d.toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};
let ac;
function howlSound(){try{ac=ac||new AudioContext();ac.resume();const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type='triangle';o.frequency.setValueAtTime(240,t);o.frequency.exponentialRampToValueAtTime(500,t+.6);o.frequency.setValueAtTime(500,t+1.2);o.frequency.exponentialRampToValueAtTime(280,t+2);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.18,t+.4);g.gain.exponentialRampToValueAtTime(.001,t+2.1);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+2.2)}catch(e){}}
/* real past falls: bought at a close, the low reaches the line within 4 weeks, then 4 more weeks. A gap under the line sells at the open, not at the line. */
function falls(k,frac,win){
  const out=[];if(!k||!k.pc||!k.pl||!k.po||!k.tm)return {n:0,out};let n=0;
  for(let i=0;i+2*win<k.pc.length;i++){const e=k.pc[i];if(!(e>0))continue;n++;const line=e*(1-frac);
    for(let j=i+1;j<=i+win;j++)if(k.pl[j]!=null&&k.pl[j]<=line){out.push({i,j,end:j+win,e,line,fill:Math.min(line,k.po[j]??line),after:k.pc[j+win]});break}}
  return {n,out}}
const lineTest=(c,frac)=>{const k=c&&c['1w'],w=falls(k,frac,4),d=w.out.map(x=>(x.after-x.fill)/x.e);return {n:w.n,h:d.length,avg:d.length?d.reduce((a,b)=>a+b,0)/d.length:0,b:d.filter(v=>v<0).length,worst:Math.min(0,...d),best:Math.max(0,...d),a:k&&k.tm&&k.tm[0],z:k&&k.tm&&k.tm[k.tm.length-1],own:w.n?k.pc[k.pc.length-1]/k.pc[0]-1:0}};
function episodes(c,frac,coin){ // newest first, one per fall, days first and weeks for the time before; never picked for a nice ending
  const pick=(k,win)=>{const r=[];let last=1e9;for(const x of falls(k,frac,win).out.sort((a,b)=>b.j-a.j||b.i-a.i))if(x.j<last-win){r.push({...x,k,win});last=x.j}return r};
  const d=c&&c['1d'],a=pick(d,coin?28:20),first=d&&d.tm?d.tm[0]:Infinity,w=pick(c&&c['1w'],4).filter(x=>x.k.tm[x.end]<first);return a.concat(w)}
/* the app registers wt_lines with its alert service each time it opens (pushSync in index.html) */
function setLine(p,on){const l=get('wt_lines',[]),k=(Array.isArray(l)?l:[]).filter(q=>q&&q.id!==p.lid&&q.id!==p.uid);if(on){k.push({id:p.lid,t:p.t,b:p.entry,lv:p.line});if(p.goal)k.push({id:p.uid,t:p.t,b:p.entry,lv:p.goal})}try{localStorage.setItem('wt_lines',JSON.stringify(k));localStorage.setItem('wt_quiet','new')}catch(e){}}
const lines=()=>{const l=get('wt_lines',[]);return Array.isArray(l)?l:[]};
/* The app itself hands wt_lines to WOLF's watcher (pushSync in index.html). Inside the app that function is called directly. While this page
   stands beside the app, the app is opened in a hidden frame instead. Either way the answer is the watcher's own: 'ok' only when its server said yes. */
const nap=ms=>new Promise(r=>setTimeout(r,ms));let syncing=null;
const told=()=>{try{return localStorage.getItem('wt_quiet')||'new'}catch(e){return 'new'}};
function sync(){
  if(!bell())return Promise.resolve('bell');
  if(syncing)return syncing.then(sync);   // the prices may have changed after that question was sent: ask again when it is answered
  const ask=async w=>{let ok=false;const F=w.fetch;w.fetch=async function(u,o){const r=await F.call(w,u,o);if(/\/sub$/.test(String(u&&u.url||u).split('?')[0]))ok=r.ok;return r};try{await w.pushSync()}finally{w.fetch=F}return ok?'ok':'no'};
  const keep=r=>{try{localStorage.setItem('wt_quiet',r)}catch(e){}syncing=null;return r};
  if(typeof window.pushSync==='function')return syncing=ask(window).catch(()=>'no').then(keep);
  return syncing=new Promise(done=>{const f=document.createElement('iframe');f.hidden=true;f.setAttribute('aria-hidden','true');f.tabIndex=-1;
    const end=r=>{clearTimeout(tm);f.remove();done(r)},tm=setTimeout(()=>end('no'),30000);
    f.onload=async()=>{try{const w=f.contentWindow;for(let i=0;i<60&&typeof w.pushSync!=='function';i++)await nap(250);end(typeof w.pushSync==='function'?await ask(w):'no')}catch(e){end('no')}};
    f.src='./';document.body.append(f)}).then(keep)}
/* how often a zone this wide stayed quiet: bought at each weekly close, neither price touched in the next 4 weeks */
function quietTest(c,dn,up){const k=c&&c['1w'];let n=0,q=0;if(k&&k.pl&&k.ph)for(let i=0;i+8<k.pc.length;i++){const e=k.pc[i];if(!(e>0))continue;n++;let ok=true;for(let j=i+1;j<=i+4;j++)if(k.pl[j]<=e*(1-dn)||k.ph[j]>=e*(1+up))ok=false;if(ok)q++}return {n,q}}
function startZone(c){for(let f=3;f<15;f+=.5){const r=quietTest(c,f/100,f/100);if(!r.n)return 8;if(r.q/r.n>=2/3)return f}return 15} // quiet in about 2 of 3 months, but never starts wider than 15%
const out=(p,q)=>!q?0:q.px<=p.line?-1:p.goal&&q.px>=p.goal?1:0;

const DAY=m=>new Date(m*6e4).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}),MON=m=>new Date(m*6e4).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const bell=()=>{try{return localStorage.getItem('wt_push')==='1'}catch(e){return false}};
/* one thought per screen */
let d=null,rec=null,run=0,url=null,at='home';
function show(name,html,back){run++;if(rec)rec.stop();at=name;const v=$('view');v.innerHTML=html;v.style.animation='none';void v.offsetWidth;v.style.animation='';scrollTo(0,0);
  $('back').onclick=back||(()=>{location.href='./'});const h=v.querySelector('h1');if(h&&!v.querySelector('[autofocus]')){h.tabIndex=-1;h.focus({preventScroll:true})}}
const err=t=>{const e=$('err');if(e)e.textContent=t};
const voiceUrl=b=>{if(url)URL.revokeObjectURL(url);url=b?URL.createObjectURL(b):null};
function speak(me){howlSound();if(url){const a=new Audio(url);setTimeout(()=>{if(me===run)a.play().catch(()=>{})},2100)}}

/* home: one answer */
const bar=(p,px)=>{const g=p.goal||p.entry*2-p.line,x=Math.max(0,Math.min(100,100*(px-p.line)/(g-p.line)));return `<i class="zb"><i style="left:${x.toFixed(1)}%"></i></i>`};
// days since the owner last had to decide anything
const calm=()=>{const t=Math.max(...W.flatMap(p=>[Date.parse(p.made),p.out?Date.parse(p.out.at):0])),n=Math.floor((Date.now()-t)/864e5);return n>1?`Nothing to decide for ${n} days.`:'Nothing to decide today.'};
const T0=q=>new Date(String(q.at).replace(' ','T')+(/Z|\+/.test(q.at)?'':'Z')).getTime();
async function home(){
  const open=W.filter(p=>!p.out).reverse(),done=W.filter(p=>p.out&&!p.out.up);
  if(!open.length){show('home',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>Stop watching prices.</h1><p class="mut">WOLF watches. It calls you only when it matters.</p></div><button class="go" id="new">Start</button>${done.length?'<button class="q" id="led">My record</button>':''}<p class="mut s c">Past facts, not advice. WOLF sends no orders.</p>`)}
  else show('home',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1 id="ans" aria-live="polite">…</h1><p class="mut" id="sub"></p><div class="list" id="list"></div><p class="mut s" id="seen"></p></div><button class="go" id="new">Add another</button>${done.length?'<button class="q" id="led">My record</button>':''}`);
  $('new').onclick=()=>{d=null;symbol()};if($('led'))$('led').onclick=ledger;if(open.length)await fillHome(open)}
/* one calm answer however many names there are: a name gets its own line here only when it needs the owner; up to three quiet ones are shown too */
const old=q=>!q||Date.now()-T0(q)>4*864e5;
const rowHtml=(p,q,c)=>`<button class="row" data-id="${E(p.id)}" aria-label="${E(p.t)}${c?' is calling you':old(q)?', no fresh price':', quiet'}"><span>${E(p.t)}</span><b>${c?`<span style="color:var(--gold)">${c<0?'↓':'↑'} calling you</span>`:old(q)?`<span class="mut">${q?'old price':'no price'}</span>`:bar(p,q.px)}</b></button>`;
function rows(el,open,Q,call,idx,back){el.innerHTML=idx.map(i=>rowHtml(open[i],Q[i],call[i])).join('');[...el.children].forEach((b,k)=>{const i=idx[k];b.onclick=()=>call[i]?moment(open[i],Q[i]):stock(open[i],back)})}
async function fillHome(open){
  const me=run,Q=await Promise.all(open.map(p=>quote(p.t)));if(me!==run)return;
  const call=open.map((p,i)=>out(p,Q[i])),n=call.filter(Boolean).length,bad=Q.filter(old).length,first=call.findIndex(Boolean),all=open.map((p,i)=>i),need=all.filter(i=>call[i]||old(Q[i]));
  rows($('list'),open,Q,call,open.length>3?need.slice(0,3):all);
  $('ans').textContent=n?(n===1?open[first].t+' is calling you.':n+' are calling you.'):bad?'WOLF cannot see all prices.':'All quiet.';
  $('sub').textContent=n?'One decision, then quiet again.':bad?'The last price is missing or old. Check your broker.':calm();
  const t=Math.min(...Q.filter(q=>q&&!old(q)).map(T0)),more=open.length>3;
  $('seen').innerHTML=(more?`<button id="all" style="color:var(--gold)">All ${open.length} names</button>`:'')+(isFinite(t)&&!n?`${more?'<br>':''}Prices from ${E(when(new Date(t).toISOString()))}.`:'')
    +(n?'':!bell()?'<br><span style="color:var(--ink)">The bell is off, so this phone will not ring.</span>':told()==='no'?'<br><span style="color:var(--ink)">WOLF’s watcher has not confirmed your prices yet.</span>':'');
  if($('all'))$('all').onclick=()=>{show('all',`<div class="mid" style="justify-content:flex-start"><h1>${n?n+' of '+open.length+(n===1?' is':' are')+' calling.':bad?'Some prices are old.':'All '+open.length+' are quiet.'}</h1><div class="list" id="list"></div></div><button class="go" id="ok">Done</button>`,home);$('ok').onclick=home;rows($('list'),open,Q,call,all.sort((a,b)=>!!call[b]-!!call[a]||old(Q[b])-old(Q[a])),()=>home())};
  const g=$('new');if(n){g.textContent='Open '+open[first].t;g.onclick=()=>moment(open[first],Q[first])}else{g.textContent='Add another';g.onclick=()=>{d=null;symbol()}}
  if(told()==='new'&&bell())sync()}   // the two prices changed and the watcher has not answered yet: ask it, quietly

/* 1 what: type a symbol or a name, or tap one from the owner's own WOLF list */
function symbol(){
  const fav=get('wt_fav',[]),mine=(Array.isArray(fav)?fav:[]).filter(t=>/^[A-Z0-9.\-]{1,12}$/.test(t)&&!W.some(p=>!p.out&&p.t===t)).slice(0,8);
  show('symbol',`<div class="mid"><h1>What do you own, or want to buy?</h1><input class="in" id="sym" aria-label="Symbol or name" placeholder="NVDA" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" autofocus><div id="sg" class="chips"></div><p class="err s" id="err" role="status"></p></div><button class="go" id="ok">Continue</button>`,home);
  const q=new URLSearchParams(location.search).get('t');$('sym').value=d?d.t:q?q.toUpperCase().slice(0,12):'';$('sym').focus();let N=null;once('data/names.json').then(n=>{N=n||{}});
  const chips=l=>{$('sg').innerHTML=l.map(([t,n])=>`<button data-t="${E(t)}">${E(t)}${n?` <span class="mut">${E(n)}</span>`:''}</button>`).join('');[...$('sg').children].forEach(b=>b.onclick=()=>{$('sym').value=b.dataset.t;go()})};
  const hint=()=>{err('');const u=$('sym').value.trim().toUpperCase();if(!u)return chips(mine.map(t=>[t]));if(!N)return chips([]);
    const k=Object.keys(N),a=k.filter(t=>t.startsWith(u)).sort((x,y)=>x.length-y.length||x.localeCompare(y)),b=u.length>1?k.filter(t=>!t.startsWith(u)&&String(N[t]).toUpperCase().split(/[\s,.]+/).some(w=>w.startsWith(u))):[];
    chips(a.concat(b).slice(0,4).map(t=>[t,String(N[t]).slice(0,22)]))};
  $('sym').oninput=hint;hint();
  const go=async()=>{const me=run,b=$('ok'),raw=$('sym').value.trim();if(!raw){err('Write a symbol or a name.');return}b.disabled=true;err('');
    let t=raw.toUpperCase().replace(/^\$/,'').replace(/-USD$/,''),x=/^[A-Z0-9.\-]{1,12}$/.test(t)?await quote(t):null;const n=await once('data/names.json')||{};
    if(!x&&raw.length>2){const u=raw.toUpperCase(),f=Object.keys(n).filter(k=>String(n[k]).toUpperCase().startsWith(u)).sort((a,b)=>a.length-b.length)[0];if(f){t=f;x=await quote(f)}}
    if(me!==run)return;b.disabled=false;
    if(!x){const c=Object.keys(n).length;err(n[t]?`No price for ${t} right now. Try again later.`:`WOLF does not follow “${raw.slice(0,20)}”.${c?` It follows ${c.toLocaleString('en-US')} stocks and coins.`:''}`);return}
    const [c,co]=await Promise.all([candles(t),once('data/company.json')]);if(me!==run)return;
    d={t,px:x.px,qat:x.at,alert:x.alert,past:x.past,c,co:co&&co.co&&co.co[t],amt:d&&d.amt||0,drop:startZone(c),up:startZone(c),words:d&&d.words||'',voice:d&&d.voice||null,coin:!!(x.past&&x.past.k==='c')};amount()};
  $('ok').onclick=go;$('sym').onkeydown=e=>{if(e.key==='Enter')go()}}

/* 2 how much */
function amount(){
  show('amount',`<div class="mid"><h1>How much money is in it?</h1><input class="in" id="amt" type="text" inputmode="decimal" aria-label="Amount in dollars" placeholder="$2,000" autocomplete="off" autofocus><p class="mut s">${E(d.t)} ${price(d.px)} · ${E(when(d.qat))}</p><p class="err s" id="err" role="status"></p></div><button class="go" id="ok">Continue</button>`,symbol);
  $('amt').value=d.amt?money(d.amt):'';$('amt').focus();$('amt').oninput=()=>err('');
  const go=()=>{const v=+$('amt').value.replace(/[^\d.]/g,'');if(!(v>0)){err('Write an amount.');return}d.amt=v;theLine()};
  $('ok').onclick=go;$('amt').onkeydown=e=>{if(e.key==='Enter')go()}}

/* 3 where I was wrong */
function facts(){ // the rest, one tap away
  const b=d.past&&d.past.b,p10=b&&b[0]>=30&&b[3]<0?Math.abs(b[3])/10:null,pos=Object.entries(get('wt_pos',{})).filter(([,v])=>v&&+v.amt>0),all=pos.reduce((s,[,v])=>s+ +v.amt,0),mine=pos.filter(([k])=>k.split('|')[0]===d.t).reduce((s,[,v])=>s+ +v.amt,0);
  return {p10,yr:String(d.past&&d.past.from_||'').slice(0,4),share:all>0?Math.round(100*(mine+d.amt)/(all+d.amt)):null}}
function earnIn(){const n=d.co&&d.co.next;if(!n)return null;const t=new Date(),k=Math.round((Date.parse(n)-Date.UTC(t.getFullYear(),t.getMonth(),t.getDate()))/864e5);return k>=0?k:null}
function theLine(){
  const e=earnIn();
  show('zone',`<div class="mid"><h1>When should WOLF call you?</h1><div id="zc"></div><div class="z"><label for="up"><span class="mut">If it rises to</span> <b id="upp"></b><em id="upm" style="color:var(--up)"></em></label><input id="up" type="range" min="2" max="60" step="0.5"><label for="sl"><span class="mut">If it falls to</span> <b id="lp"></b><em id="pct" style="color:var(--dn)"></em></label><input id="sl" type="range" min="2" max="40" step="0.5"></div><p id="lt" role="status"></p>${e!=null&&e<=14?`<p>Earnings report ${e===0?'today':'in '+e+(e===1?' day':' days')}.</p>`:''}<details><summary>See the numbers</summary><div id="ev" class="s"></div></details></div><button class="go" id="ok">Continue</button>`,d.again?home:amount);
  $('sl').value=d.drop;$('up').value=d.up;const f=facts();
  const up=()=>{d.drop=+$('sl').value;d.up=+$('up').value;d.line=+(d.px*(1-d.drop/100)).toPrecision(4);d.goal=+(d.px*(1+d.up/100)).toPrecision(4);const r=lineTest(d.c,d.drop/100),w=r.worst*d.amt,z=quietTest(d.c,d.drop/100,d.up/100);
    $('lp').textContent=price(d.line);$('pct').textContent='−'+money(d.amt*d.drop/100);$('upp').textContent=price(d.goal);$('upm').textContent='+'+money(d.amt*d.up/100);$('sl').setAttribute('aria-valuetext',price(d.line)+', '+d.drop+'% below');$('up').setAttribute('aria-valuetext',price(d.goal)+', '+d.up+'% above');
    $('zc').innerHTML=zoneChart(d.c,d.px,d.line,d.goal);
    $('lt').innerHTML=!z.n?'<span class="mut">No price history to check this.</span>':`Quiet for a whole month <b>${z.q} times of ${z.n}</b> <span class="mut">in the past.</span>`;
    const own=(r.own<0?'−':'+')+Math.abs(100*r.own).toFixed(0)+'%';
    $('ev').innerHTML=(z.n?`<p class="mut">Counted from ${z.n} past weeks, ${MON(r.a)} to ${MON(r.z)}. ${E(d.t)} itself went ${own}. Neighbouring weeks overlap.</p>`:'')+(r.h?`<p class="mut">It reached the lower price ${r.h} times. Waiting 4 more weeks instead of selling was then:</p><div class="row"><span>Worse ${r.b} times, at worst</span><b style="color:var(--dn)">−${money(w)}</b></div><div class="row"><span>Better ${r.h-r.b} times, at best</span><b style="color:var(--up)">+${money(r.best*d.amt)}</b></div><p class="mut" style="margin-bottom:14px">Not a reason to skip your stop: nobody knows beforehand which fall it is. In 313 stocks and coins (8% limit, to 17 Dec 2026), selling was better 61 of 100 times where the symbol had lost over 30%. Fees left out.</p>`:'')+limits(d.c)
     +`<div class="row"><span>1 in 10 two-week stretches${f.yr?' since '+E(f.yr):''}</span><b>${f.p10==null?'not known':'over −'+f.p10+'%'}</b></div><div class="row"><span>Next earnings report</span><b>${e==null?'not known':e+' days'}</b></div><div class="row"><span>Share of your open WOLF trades</span><b>${f.share==null?'not known':f.share+'%'}</b></div>`};
  $('sl').oninput=$('up').oninput=up;up();$('ok').onclick=words}
/* for the experienced: how other exits behaved on this very symbol */
function limits(c){const R=[3,5,8,10,15,20].map(v=>[v,lineTest(c,v/100)]);if(!R[0][1].n)return '';const pc=v=>(v<0?'−':'+')+Math.abs(100*v).toFixed(1)+'%';
  return `<table><caption>Other exits on ${E(d.t)}: 4 more weeks of waiting</caption><tr><th>Exit</th><th>Reached</th><th>Average</th><th>Worst</th></tr>${R.map(([v,r])=>`<tr><td>−${v}%</td><td>${r.h} of ${r.n}</td><td>${r.h?pc(r.avg):'–'}</td><td>${r.h?pc(r.worst):'–'}</td></tr>`).join('')}</table>`}
/* the last days as a line, the quiet zone as a calm band around it */
function zoneChart(c,px,lo,hi){const k=c&&c['1d'],v=(k&&k.pc||[]).slice(-60).filter(x=>x>0);v.push(px);const a=Math.min(lo,...v),b=Math.max(hi,...v),Y=p=>10+(b-p)/(b-a||1)*150,X=i=>i*300/Math.max(1,v.length-1),l=v.map((p,i)=>X(i).toFixed(1)+','+Y(p).toFixed(1)).join(' L');
  return `<svg viewBox="0 0 400 170" role="img" aria-label="The last days and your quiet zone"><rect x="0" y="${Y(hi)}" width="400" height="${Y(lo)-Y(hi)}" fill="#E3BE73" fill-opacity=".09"/><path d="M0 ${Y(hi)}H400M0 ${Y(lo)}H400" stroke="var(--gold)" stroke-opacity=".7"/>${v.length>1?`<path d="M${l}" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round"/>`:''}<circle cx="300" cy="${Y(px)}" r="12" fill="#E3BE73" opacity=".25"/><circle cx="300" cy="${Y(px)}" r="5" fill="#E3BE73"/><text x="374" y="${(Y(hi)+Y(lo))/2+4}" fill="var(--gold)" font-size="13" text-anchor="end">quiet</text></svg>`}

/* 4 my own words */
function words(){
  const eps=episodes(d.c,d.drop/100,d.coin);
  show('words',`<div class="mid"><h1>It falls to ${price(d.line)}. What will you tell yourself?</h1><textarea id="w" rows="3" maxlength="140" aria-label="Your words" placeholder="I sell. I will not sit and hope."></textarea><button id="rec" style="align-self:flex-start;padding:0;color:var(--gold);margin-top:10px"></button><p class="err s" id="err" role="status"></p></div>${eps.length?'<button class="go" id="ok">Try it on a real fall</button><button class="q" id="sk">Skip</button>':`<p class="mut s c" style="margin-bottom:14px">${E(d.t)} has no such fall in WOLF’s prices to show.</p><button class="go" id="sk">Start watching</button>`}`,theLine);
  $('w').value=d.words=d.words||'I sell. I will not sit and hope.';$('w').oninput=()=>d.words=$('w').value;const lab=()=>{if($('rec'))$('rec').textContent=rec?'Stop recording':d.voice?'Voice saved. Record again':'Say it in your own voice'};lab();
  $('rec').onclick=async()=>{if(rec){rec.stop();return}const me=run,k=d;
    try{const s=await navigator.mediaDevices.getUserMedia({audio:true});if(me!==run){s.getTracks().forEach(t=>t.stop());return}const parts=[];rec=new MediaRecorder(s);const r=rec,lim=setTimeout(()=>r.state!=='inactive'&&r.stop(),20000);
      r.ondataavailable=e=>parts.push(e.data);r.onstop=()=>{clearTimeout(lim);s.getTracks().forEach(t=>t.stop());k.voice=new Blob(parts,{type:r.mimeType});rec=null;lab()};r.start();lab()}
    catch(e){rec=null;err('No microphone here. Your written words will be used.')}};
  const next=f=>async()=>{if(rec){const r=rec;await new Promise(k=>{r.addEventListener('stop',()=>setTimeout(k));r.stop()})}d.words=$('w').value.trim()||'I sell. I will not sit and hope.';f()};
  if($('ok'))$('ok').onclick=next(()=>live(eps,0));$('sk').onclick=next(seal)}

/* 5 live a real past fall */
function chart(ep,upto){const k=ep.k,a=Math.max(0,ep.i-(ep.win>4?10:5)),v=k.pc.slice(a,ep.end+1),lo=Math.min(...v,ep.fill,ep.line),hi=Math.max(...v),X=i=>(i-a)*390/(ep.end-a),Y=p=>14+(hi-p)/(hi-lo||1)*170,pt=[];
  for(let i=a;i<=upto;i++)pt.push([X(i),Y(i===ep.j&&upto===ep.j?ep.fill:k.pc[i])]);const z=pt[pt.length-1],l=pt.map(p=>p.map(n=>n.toFixed(1)).join()).join(' L'),y=Y(ep.line);
  return `<svg viewBox="0 0 400 215" role="img" aria-label="Price and your limit"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#E3BE73" stop-opacity=".22"/><stop offset="1" stop-color="#E3BE73" stop-opacity="0"/></linearGradient></defs><path d="M${l} L${z[0].toFixed(1)},215 L0,215Z" fill="url(#g)"/><line x1="0" x2="400" y1="${y}" y2="${y}" stroke="var(--gold)" stroke-opacity=".6"/><text x="26" y="${y+18}" fill="var(--gold)" font-size="13">your limit</text><path d="M${l}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${Math.min(394,z[0])}" cy="${z[1]}" r="12" fill="#E3BE73" opacity=".25"/><circle cx="${Math.min(394,z[0])}" cy="${z[1]}" r="5" fill="#E3BE73"/></svg>`}
async function live(eps,no){
  const ep=eps[no%eps.length],sh=d.amt/ep.e,still=matchMedia('(prefers-reduced-motion: reduce)').matches;voiceUrl(d.voice);
  show('live',`<div class="mid"><h1 class="mut" id="cap" style="font-size:24px">You bought ${E(d.t)}.</h1><div class="num" id="val" style="margin-top:10px"></div><div id="ch"></div></div><div id="act" style="min-height:150px" aria-live="polite"></div>`,words);
  const me=run,go=async(a,b)=>{const ms=Math.max(60,Math.min(300,2800/Math.max(1,b-a)));for(let i=a;i<=b;i++){if(me!==run)return false;$('ch').innerHTML=chart(ep,i);$('val').textContent=money(sh*(i===ep.j&&b===ep.j?ep.fill:ep.k.pc[i]));await new Promise(r=>setTimeout(r,still?0:ms))}return me===run};
  if(!await go(ep.i,ep.j))return;speak(me);
  $('cap').className='';$('cap').textContent='“'+d.words+'”';$('act').innerHTML='<button class="go" id="s1">Sell</button><button class="q ink" id="s2">Wait</button>';
  const end=async()=>{$('cap').className='mut';$('cap').textContent='What really happened next';$('act').innerHTML='';if(!await go(ep.j,ep.end))return;await new Promise(r=>setTimeout(r,still?0:700));if(me===run)ending(eps,no,ep,sh)};
  $('s1').onclick=$('s2').onclick=end}

/* 6 the real ending */
function ending(eps,no,ep,sh){
  const s=sh*ep.fill,a=sh*ep.after,v=s-a;
  show('end',`<div class="mid"><h1>${v>=0?'Selling':'Waiting'} was ${money(v)} better.</h1><div class="list"><div class="row"><span>If you sold</span><b>${money(s)}</b></div><div class="row"><span>If you waited 4 weeks</span><b>${money(a)}</b></div></div><p class="mut s">${E(d.t)}, ${DAY(ep.k.tm[ep.i])} to ${DAY(ep.k.tm[ep.end])}.${ep.fill<ep.line?' It opened below your limit, so you got less.':''} One fall proves nothing.</p></div><button class="go" id="ok">Start watching</button>${eps.length>1?'<button class="q" id="more">Show me another</button>':''}`,theLine);
  $('ok').onclick=seal;if($('more'))$('more').onclick=()=>live(eps,no+1)}

/* 7 kept: the watcher is told at once, and the screen says what the watcher answered */
async function seal(){
  const k=d,ms=Date.now(),p={id:ms.toString(36),t:k.t,amt:k.amt,entry:k.px,line:k.line,words:k.words,goal:k.goal,made:new Date().toISOString(),voice:false,out:null};
  if(lines().length>28){show('kept',`<div class="mid c"><h1>This phone already has 30 price alerts.</h1><p class="mut">Remove one in WOLF, then come back.</p></div><button class="go" id="ok">Done</button>`,home);$('ok').onclick=home;return}
  if(k.voice){try{await vx('readwrite',s=>s.put(k.voice,p.id));p.voice=true}catch(e){}}
  p.lid='L|'+p.t+'|'+p.id;p.uid='L|'+p.t+'|'+(ms+1).toString(36);W.push(p);const ok=save();if(ok){setLine(p,true);d=null}else W.pop();
  show('kept',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>${ok?'WOLF is watching.':'This phone could not save it.'}</h1><p class="mut" id="ring" role="status">${ok?(k.alert&&bell()?'Telling WOLF’s watcher…':alertText(p,k.alert)):'Its storage is full or blocked.'}</p></div><button class="go" id="ok">Done</button><span id="rg"></span>`,home);$('ok').onclick=home;
  if(ok&&k.alert&&bell()){const me=run,r=await sync();if(me!==run)return;$('ring').innerHTML=alertText(p,true);if(r==='ok'){$('rg').innerHTML='<button class="q" id="rt">Ring me once to check</button>';$('rt').onclick=()=>ringTest(home)}}}
const alertText=(p,al)=>!al?`No phone alert for ${E(p.t)}. Open this page to check.`:!bell()?`Turn on the bell in WOLF so your phone can ring.`:told()==='ok'?`Below ${price(p.line)} or above ${price(p.goal||p.line)}, your phone rings within about 5 minutes.<br>Until then you can stop looking.`:`WOLF’s watcher has not confirmed your prices yet. Open WOLF once.`;

/* A real test call: one push through the same path as a price call (owncheck.py sends it at its next look, sw.js notes when it arrived). */
const span=ms=>ms<90000?Math.max(1,Math.round(ms/1000))+' seconds':Math.round(ms/60000)+' min';
async function ringState(){ // what is known about the last test call: {asked, got} or {asked, lost:true} or {asked} while waiting
  const r=get('wt_ring',null);if(!r||!r.id)return null;
  if(!r.got&&!r.lost){const n=await noteGet('ring');if(n&&n.id===r.id&&n.got)r.got=n.got;else if(Date.now()-r.asked>6e5)r.lost=true;
    if(r.got||r.lost){try{localStorage.setItem('wt_ring',JSON.stringify(r));localStorage.setItem('wt_lines',JSON.stringify(lines().filter(l=>l.id!==r.id)))}catch(e){}}}
  return r}
async function ringTest(back){
  const ms=Date.now(),r={id:'R|RING|'+ms.toString(36),asked:ms};
  show('ring',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1 id="rh" aria-live="polite">Asking WOLF to call…</h1><p class="mut" id="rp"></p></div><button class="go" id="ok">Done</button>`,back);$('ok').onclick=back;const me=run;
  try{localStorage.setItem('wt_lines',JSON.stringify(lines().filter(l=>!String(l.id).startsWith('R|')).concat({id:r.id,t:'RING',b:1,lv:1})));localStorage.setItem('wt_ring',JSON.stringify(r))}catch(e){}
  const s=await sync();if(me!==run)return;
  if(s!=='ok'){r.lost=true;try{localStorage.setItem('wt_ring',JSON.stringify(r));localStorage.setItem('wt_lines',JSON.stringify(lines().filter(l=>l.id!==r.id)))}catch(e){}
    $('rh').textContent='WOLF could not be asked.';$('rp').textContent=s==='bell'?'Turn on the bell in WOLF first.':'Its watcher did not answer. Open WOLF once, then try again.';return}
  $('rh').textContent='WOLF is calling this phone.';$('rp').textContent='The test call comes within about 5 minutes. You can lock the phone.';
  const look=async()=>{if(me!==run)return;const x=await ringState();if(me!==run)return;
    if(x&&x.id===r.id&&x.got){$('rh').textContent=`It reached this phone in ${span(x.got-x.asked)}.`;$('rp').textContent='A real call comes the same way.';return}
    if(x&&x.id===r.id&&x.lost){$('rh').textContent='No call arrived.';$('rp').textContent='Check that notifications are allowed for WOLF on this phone, then try again.';return}
    setTimeout(look,3000)};look()}

/* one stock */
async function stock(p,back,touched){
  back=back||home;
  show('stock',`<div class="mid"><p class="mut" style="margin:0">${E(p.t)}</p><div class="num" id="now" style="margin-top:4px">…</div><h1 id="say" style="font-size:28px;margin-top:14px"></h1><div id="zc"></div><p class="mut s" id="ring"></p><details><summary>My plan</summary><div class="row"><span>Rises to</span><b>${p.goal?price(p.goal):'not set'}</b></div><div class="row"><span>Falls to</span><b>${price(p.line)}</b></div><div class="row"><span>“${E(p.words)}”</span>${p.voice?'<button id="hear" style="color:var(--gold);white-space:nowrap">Hear</button>':''}</div><div class="row"><span>Last test call</span><b id="lr">…</b></div><p class="mut s" style="margin:0 0 6px">If the phone is off, a call waits for it up to a day. This page shows it too.</p><button class="q" id="rt">Ring me once</button><button class="q" id="del">Stop watching</button></details></div><button class="go" id="ok">Done</button>`,back);
  $('ok').onclick=back;const me=run;$('rt').onclick=()=>ringTest(()=>stock(p,back));
  $('del').onclick=()=>{const b=$('del');if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to remove it and its recording';return}drop(p);home()};
  ringState().then(r=>{if(me===run)$('lr').textContent=!r?'never':r.got?`${when(new Date(r.got).toISOString())} · ${span(r.got-r.asked)}`:r.lost?'did not arrive':'on its way'});
  if($('hear')){voiceUrl(await vx('readonly',s=>s.get(p.id)).catch(()=>null));if(me!==run)return;$('hear').onclick=()=>speak(me)}
  const [q,c]=await Promise.all([quote(p.t),candles(p.t)]);if(me!==run)return;$('now').textContent=q?price(q.px):'no price';if(!q)return;$('say').textContent=out(p,q)?'It is calling you.':touched?'It reached your price, then came back.':'Quiet. Nothing to do.';$('zc').innerHTML=zoneChart(c,q.px,p.line,p.goal||p.entry*2-p.line);$('ring').innerHTML=alertText(p,q.alert)+'<br>Price from '+E(when(q.at))+'.'}
function drop(p){W=W.filter(y=>y!==p);save();setLine(p,false);if(p.voice)vx('readwrite',s=>s.delete(p.id)).catch(()=>{})}

/* outside the zone: one decision, then quiet again */
async function moment(p,q){
  const up=out(p,q)>0,val=p.amt*q.px/p.entry,g=val-p.amt;
  show('moment',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>${up?`${E(p.t)} rose to ${price(q.px)}.`:`“${E(p.words)}”`}</h1><p class="mut">${up?`Your ${money(p.amt)} is now ${money(val)}.`:`${E(p.t)} fell to ${price(q.px)}. Your ${money(p.amt)} is now ${money(val)}.`}</p>${up?'':'<button id="hear" style="color:var(--gold)">Hear yourself</button>'}</div><div id="act"><button class="go" id="sold">I sold</button><button class="q ink" id="stay">${up?'I keep it':'I wait'}</button></div>`,home);
  const me=run;if($('hear'))$('hear').onclick=()=>speak(me);
  const done=(o,next)=>{p.out={...o,up,at:new Date().toISOString()};if(save()){setLine(p,false);sync();next()}else{p.out=null;err('This phone could not save it.')}};
  const after=()=>{show('after',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>${up?`Sold at ${price(p.out.px)}.`:'You kept your word.'}</h1><p class="mut">${up?`WOLF has stopped watching ${E(p.t)}.`:`${E(p.t)} sold at ${price(p.out.px)}. In 4 weeks WOLF shows what that was worth.`}</p></div><button class="go" id="ok">Done</button>${up?'':'<button class="q" id="led">My record</button>'}`,home);$('ok').onclick=home;if($('led'))$('led').onclick=ledger};
  const again=async()=>{const [c,co]=await Promise.all([candles(p.t),once('data/company.json')]);d={t:p.t,px:q.px,qat:q.at,alert:q.alert,past:q.past,c,co:co&&co.co&&co.co[p.t],amt:val,drop:startZone(c),up:startZone(c),words:p.words,voice:null,coin:!!(q.past&&q.past.k==='c'),again:true};theLine()};
  const ask=(h,b,f)=>{$('act').innerHTML=h+`<p class="err s" id="err" role="status"></p><button class="go" id="ok">${b}</button>`;$('act').querySelector('input').focus();$('ok').onclick=f};
  $('sold').onclick=()=>ask(`<label class="mut" for="sp">At what price?</label><input id="sp" inputmode="decimal" value="${+q.px.toFixed(2)}">`,'Save',()=>{const v=+$('sp').value.replace(/[^\d.]/g,'');if(v>0)done({kept:true,px:v},after);else err('Write the price.')});
  $('stay').onclick=()=>up?done({kept:false,px:q.px},again):ask('<label class="mut" for="why">What changed?</label><input id="why" maxlength="140">','Set a new zone',()=>done({kept:false,px:q.px,why:$('why').value.trim()},again));
  if(!up)voiceUrl(p.voice?await vx('readonly',s=>s.get(p.id)).catch(()=>null):null)}

/* my record: the result is fixed on the close 4 weeks after the decision */
async function ledger(){
  const done=W.filter(p=>p.out&&!p.out.up).reverse(),k=done.filter(p=>p.out.kept).length;
  show('record',`<div class="mid"><h1>You kept ${k} of ${done.length} ${done.length===1?'promise':'promises'}.</h1><p class="mut" id="sum"></p><div class="list" id="rows">${done.map(()=>'<div class="row"><span>…</span></div>').join('')}</div></div><button class="go" id="ok">Done</button>`,home);$('ok').onclick=home;
  for(const k in memo)delete memo[k];   // this page can stay open for weeks on a phone: the result is read from today's prices, not from the ones it opened with
  const me=run;let fixed=false,sum=[0,0];
  for(const [i,p] of done.entries()){
    const due=Date.parse(p.out.at)+28*864e5;
    if(!p.out.end&&Date.now()>=due){const c=((await candles(p.t))||{})['1d'],n=c&&c.tm?c.tm.findIndex(m=>m*6e4>=due-864e5):-1;if(n>=0&&c.tm[0]*6e4<=due&&c.pc[n]>0){p.out.end=c.pc[n];fixed=true}}
    const q=p.out.end?{px:p.out.end}:await quote(p.t);if(me!==run)break;
    const v=q&&(p.out.px-q.px)*p.amt/p.entry,left=Math.max(0,Math.ceil((due-Date.now())/864e5));
    if(q)sum[p.out.kept?0:1]+=p.out.kept?v:-v;
    $('rows').children[i].innerHTML=`<span>${E(p.t)}<br><span class="mut s">${p.out.kept?'Sold':'Waited'}${p.out.why?' · “'+E(p.out.why)+'”':''} · ${p.out.end?'final':left+' days left'}</span></span><b>${!q?'no price':Math.abs(v)<1?'No difference yet':(v>=0?'Selling':'Waiting')+' '+money(v)+' better'}</b>`}
  if(me===run){const say=(n,v)=>`${n}: ${v<0?'−':'+'}${money(v)}`;$('sum').textContent=[Math.abs(sum[0])>=1&&say('Selling at your limit',sum[0]),Math.abs(sum[1])>=1&&say('Waiting past it',sum[1])].filter(Boolean).join(' · ')}
  if(fixed)save()}

const fresh=()=>{if(document.hidden||at!=='home'||!W.some(p=>!p.out))return;for(const k in memo)delete memo[k];LV=null;fillHome(W.filter(p=>!p.out).reverse())};
/* a call tapped on the phone (sw.js opens companion.html#call=<id>) goes straight to its one decision */
async function start(){
  const m=location.hash.match(/^#call=([a-z0-9]+)/),p=m&&W.find(x=>x.id===m[1]&&!x.out);if(m)history.replaceState(null,'',location.pathname+location.search);
  if(!p)return home();
  show('home','<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>…</h1></div>');const me=run;LV=null;const q=await quote(p.t);if(me!==run)return;
  if(q&&out(p,q))moment(p,q);else stock(p,home,true)}
start();setInterval(fresh,60000);document.addEventListener('visibilitychange',fresh);addEventListener('hashchange',()=>{if(/^#call=/.test(location.hash))start()});
try{navigator.serviceWorker.addEventListener('message',e=>{const u=e.data&&e.data.wolfOpen;if(u&&/#call=/.test(u)){location.hash=u.split('#')[1]}})}catch(e){}
ringState();
})();
