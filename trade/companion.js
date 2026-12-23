/* "The weight of your word" (owner picked the Decision companion, 23 Dec 2026).
   1 Facts before a buy. 2 A line and the owner's own words. 3 LIVE IT FIRST: a real past fall of the same symbol, sized to the owner's money,
   stops at that line, the words come back, the owner decides, then what really happened is shown. 4 The promise is kept and watched.
   5 Four weeks after the real decision the result is fixed, both ways. Nothing here places an order.
   Stored on this device only: wt_word (localStorage), voice notes (IndexedDB "wolf-word"). The line itself goes to wt_lines, the app's own
   price-line list, so the phone alert is the one the app already has (owncheck.py). */
(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const WIDE='https://raw.githubusercontent.com/mandanamkl-eng/wolf/wide/';
let W=get('wt_word',[]);if(!Array.isArray(W))W=[];
const save=()=>{try{localStorage.setItem('wt_word',JSON.stringify(W));return true}catch(e){return false}};
/* voice notes */
const db=()=>new Promise((ok,no)=>{const q=indexedDB.open('wolf-word',1);q.onupgradeneeded=()=>q.result.createObjectStore('v');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const vx=async(mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('v',mode),r=f(t.objectStore('v'));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error)})};
/* data: the same files the app reads */
const J=async(u)=>{try{const r=await fetch(u,{cache:'no-store'});return r.ok?await r.json():null}catch(e){return null}};
const memo={};const once=(u)=>memo[u]||(memo[u]=J(u));
async function quote(t){
  const past=await once('past/'+encodeURIComponent(t)+'.json');
  if(past&&past.k==='c'){const j=await J('https://data-api.binance.vision/api/v3/ticker/price?symbol='+encodeURIComponent(t)+'USDT');if(j&&+j.price>0)return {px:+j.price,at:new Date().toISOString(),past,alert:true}}
  const main=await once('data/elc.json');let it=main&&main.items&&main.items[t],at=main&&main.at;
  if(!it){const w=await once(WIDE+'elc.json');it=w&&w.items&&w.items[t];at=w&&w.at}
  const live=await J('data/px.json?x='+Date.now());let px=it&&+it.px;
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
const lineTest=(c,frac)=>{const k=c&&c['1w'],w=falls(k,frac,4),d=w.out.map(x=>(x.after-x.fill)/x.e);return {n:w.n,h:d.length,b:d.filter(v=>v<0).length,worst:Math.min(0,...d),best:Math.max(0,...d),a:k&&k.tm&&k.tm[0],z:k&&k.tm&&k.tm[k.tm.length-1],own:w.n?k.pc[k.pc.length-1]/k.pc[0]-1:0}};
function episodes(c,frac,coin){ // newest first, one per fall, days first and weeks for the time before; never picked for a nice ending
  const pick=(k,win)=>{const r=[];let last=1e9;for(const x of falls(k,frac,win).out.sort((a,b)=>b.j-a.j||b.i-a.i))if(x.j<last-win){r.push({...x,k,win});last=x.j}return r};
  const d=c&&c['1d'],a=pick(d,coin?28:20),first=d&&d.tm?d.tm[0]:Infinity,w=pick(c&&c['1w'],4).filter(x=>x.k.tm[x.end]<first);return a.concat(w)}
/* the app registers wt_lines with its alert service each time it opens (pushSync in index.html) */
function setLine(p,on){const l=get('wt_lines',[]),k=(Array.isArray(l)?l:[]).filter(q=>q&&q.id!==p.lid);if(on)k.push({id:p.lid,t:p.t,b:p.entry,lv:p.line});try{localStorage.setItem('wt_lines',JSON.stringify(k))}catch(e){}}

const DAY=m=>new Date(m*6e4).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}),MON=m=>new Date(m*6e4).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const bell=()=>{try{return localStorage.getItem('wt_push')==='1'}catch(e){return false}};
/* one thought per screen */
let d=null,rec=null,run=0,url=null,at='home';
function show(name,html,back){run++;if(rec)rec.stop();at=name;const v=$('view');v.innerHTML=html;v.style.animation='none';void v.offsetWidth;v.style.animation='';scrollTo(0,0);
  $('back').onclick=back||(()=>{location.href='./'});const h=v.querySelector('h1');if(h&&!v.querySelector('[autofocus]')){h.tabIndex=-1;h.focus({preventScroll:true})}}
const err=t=>{const e=$('err');if(e)e.textContent=t};
const voiceUrl=b=>{if(url)URL.revokeObjectURL(url);url=b?URL.createObjectURL(b):null};
function speak(me){howlSound();if(url){const a=new Audio(url);setTimeout(()=>{if(me===run)a.play().catch(()=>{})},2100)}}

/* home */
async function home(){
  const open=W.filter(p=>!p.out).reverse(),done=W.filter(p=>p.out);
  show('home',`<div class="mid c"><img class="wolf${open.length?' sm':''}" src="icon180.png" alt=""><h1>${open.length?'Your promises':'Try a bad day before you buy.'}</h1>${open.length?'':'<p class="mut">A real past fall, with your money.<br>Nothing is bought.</p>'}<div class="list" id="list">${open.map(p=>`<button class="row" data-id="${E(p.id)}"><span>${E(p.t)}</span><b class="mut">…</b></button>`).join('')}</div></div>
   <button class="go" id="new">${open.length?'Try another':'Try it'}</button>${done.length?'<button class="q" id="led">My record</button>':''}<p class="mut s c">Past facts, not advice. WOLF sends no orders.</p>`);
  $('new').onclick=symbol;if($('led'))$('led').onclick=ledger;
  await fillHome(open)}
async function fillHome(open){const me=run;for(const b of document.querySelectorAll('#list .row')){const p=open.find(x=>x.id===b.dataset.id);b.onclick=()=>promise(p);
    quote(p.t).then(q=>{if(me!==run)return;const hit=q&&q.px<=p.line,l=b.lastElementChild;l.textContent=!q?'no price':hit?'at your limit':((q.px/p.line-1)*100).toFixed(1)+'% above your limit';l.style.color=hit?'var(--gold)':'';if(hit)b.onclick=()=>moment(p,q)})}}

/* 1 what */
function symbol(){
  show('symbol',`<div class="mid"><h1>What do you want to buy?</h1><input class="in" id="sym" aria-label="Symbol or name" placeholder="NVDA" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" autofocus><p class="err s" id="err" role="status"></p></div><button class="go" id="ok">Continue</button>`,home);
  const q=new URLSearchParams(location.search).get('t');$('sym').value=d?d.t:q?q.toUpperCase().slice(0,12):'';$('sym').focus();$('sym').oninput=()=>err('');
  const go=async()=>{const me=run,b=$('ok'),raw=$('sym').value.trim();if(!raw){err('Write a symbol.');return}b.disabled=true;err('');
    let t=raw.toUpperCase().replace(/^\$/,'').replace(/-USD$/,''),x=/^[A-Z0-9.\-]{1,12}$/.test(t)?await quote(t):null;
    if(!x&&raw.length>2){const n=await once('data/names.json')||{},u=raw.toUpperCase(),f=Object.keys(n).filter(k=>String(n[k]).toUpperCase().startsWith(u)).sort((a,b)=>a.length-b.length)[0];if(f){t=f;x=await quote(f)}}
    if(me!==run)return;b.disabled=false;if(!x){err('No price for this right now.');return}
    const [c,co]=await Promise.all([candles(t),once('data/company.json')]);if(me!==run)return;
    d={t,px:x.px,qat:x.at,alert:x.alert,past:x.past,c,co:co&&co.co&&co.co[t],amt:d&&d.amt||0,drop:8,words:d&&d.words||'',voice:d&&d.voice||null,coin:!!(x.past&&x.past.k==='c')};amount()};
  $('ok').onclick=go;$('sym').onkeydown=e=>{if(e.key==='Enter')go()}}

/* 2 how much */
function amount(){
  show('amount',`<div class="mid"><h1>How much money?</h1><input class="in" id="amt" type="text" inputmode="decimal" aria-label="Amount in dollars" placeholder="$2,000" autocomplete="off" autofocus><p class="mut s">${E(d.t)} ${price(d.px)} · ${E(when(d.qat))}</p><p class="err s" id="err" role="status"></p></div><button class="go" id="ok">Continue</button>`,symbol);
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
  show('line',`<div class="mid"><h1>How much could you lose before you stop?</h1><div class="num" id="pct"></div><p id="lp" class="mut"></p><input id="sl" type="range" min="2" max="40" step="0.5" aria-label="How far below the price now"><p id="lt" role="status"></p>${e!=null&&e<=14?`<p>Earnings report ${e===0?'today':'in '+e+(e===1?' day':' days')}.</p>`:''}<details><summary>See the numbers</summary><div id="ev" class="s"></div></details></div><button class="go" id="ok">Continue</button>`,amount);
  $('sl').value=d.drop;const f=facts();
  const up=()=>{d.drop=+$('sl').value;d.line=+(d.px*(1-d.drop/100)).toPrecision(4);const r=lineTest(d.c,d.drop/100),w=r.worst*d.amt;
    $('pct').textContent=money(d.amt*d.drop/100);$('lp').textContent=`You stop at ${price(d.line)}, ${d.drop}% below now`;$('sl').setAttribute('aria-valuetext',d.drop+'% below, '+price(d.line));
    $('lt').textContent=!r.n?'No price history to check this.':!r.h?`Bought in ${r.n} past weeks, it never fell this far within a month.`:`Bought in ${r.n} past weeks, it fell this far ${r.h} times within a month.`+(w<0?` Waiting then cost up to ${money(w)} more.`:'');
    const own=(r.own<0?'−':'+')+Math.abs(100*r.own).toFixed(0)+'%';
    $('ev').innerHTML=(r.h?`<p class="mut">Bought in each of ${r.n} weeks, ${MON(r.a)} to ${MON(r.z)}, limit reached within 4 weeks. ${E(d.t)} itself went ${own}.</p><p class="mut">Then waiting 4 more weeks instead of selling:</p><div class="row"><span>Worse ${r.b} times, at worst</span><b style="color:var(--dn)">−${money(w)}</b></div><div class="row"><span>Better ${r.h-r.b} times, at best</span><b style="color:var(--up)">+${money(r.best*d.amt)}</b></div><p class="mut" style="margin-bottom:14px">Not a reason to skip your stop: nobody knows beforehand which fall it is. In 313 stocks and coins (8% limit, to 17 Dec 2026), selling was better 61 of 100 times where the symbol had lost over 30%. Neighbouring weeks share the same fall. Fees left out.</p>`:'')
     +`<div class="row"><span>1 in 10 two-week stretches${f.yr?' since '+E(f.yr):''}</span><b>${f.p10==null?'not known':'over −'+f.p10+'%'}</b></div><div class="row"><span>Next earnings report</span><b>${e==null?'not known':e+' days'}</b></div><div class="row"><span>Share of your open WOLF trades</span><b>${f.share==null?'not known':f.share+'%'}</b></div>`};
  $('sl').oninput=up;up();$('ok').onclick=words}

/* 4 my own words */
function words(){
  const eps=episodes(d.c,d.drop/100,d.coin);
  show('words',`<div class="mid"><h1>What will you tell yourself then?</h1><textarea id="w" rows="3" maxlength="140" aria-label="Your words" placeholder="I sell. I will not sit and hope."></textarea><button id="rec" style="align-self:flex-start;padding:0;color:var(--gold);margin-top:10px"></button><p class="err s" id="err" role="status"></p></div>${eps.length?'<button class="go" id="ok">Show me a real fall</button><button class="q" id="sk">Save without trying</button>':`<p class="mut s c" style="margin-bottom:14px">${E(d.t)} has no such fall in WOLF’s prices to show.</p><button class="go" id="sk">Save my promise</button>`}`,theLine);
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
  show('end',`<div class="mid"><h1>${v>=0?'Selling':'Waiting'} was ${money(v)} better.</h1><div class="list"><div class="row"><span>If you sold</span><b>${money(s)}</b></div><div class="row"><span>If you waited 4 weeks</span><b>${money(a)}</b></div></div><p class="mut s">${E(d.t)}, ${DAY(ep.k.tm[ep.i])} to ${DAY(ep.k.tm[ep.end])}.${ep.fill<ep.line?' It opened below your limit, so you got less.':''} One fall proves nothing.</p></div><button class="go" id="ok">Save my promise</button>${eps.length>1?'<button class="q" id="more">Show me another</button>':''}`,theLine);
  $('ok').onclick=seal;if($('more'))$('more').onclick=()=>live(eps,no+1)}

/* 7 kept */
async function seal(){
  const k=d,p={id:Date.now().toString(36),t:k.t,amt:k.amt,entry:k.px,line:k.line,words:k.words,made:new Date().toISOString(),voice:false,out:null};
  if(k.voice){try{await vx('readwrite',s=>s.put(k.voice,p.id));p.voice=true}catch(e){}}
  p.lid='L|'+p.t+'|'+p.id;W.push(p);const ok=save();if(ok){setLine(p,true);d=null}else W.pop();
  show('kept',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>${ok?'Promise saved.':'This phone could not save it.'}</h1><p class="mut">${ok?ring(p,k.alert):'Its storage is full or blocked.'}</p></div><button class="go" id="ok">Done</button>`,home);$('ok').onclick=home}
const ring=(p,al)=>!al?`No phone alert for ${E(p.t)}. Open this page to check ${price(p.line)}.`:bell()?`Your phone rings when ${E(p.t)} reaches ${price(p.line)}.`:`Turn on the bell in WOLF, and your phone rings at ${price(p.line)}.`;

/* one promise */
async function promise(p){
  show('promise',`<div class="mid"><h1>“${E(p.words)}”</h1><div class="list"><div class="row"><span>${E(p.t)} now</span><b id="now">…</b></div><div class="row"><span>Your limit</span><b>${price(p.line)}</b></div><div class="row"><span>Your money</span><b>${money(p.amt)}</b></div></div><p class="mut s" id="ring"></p></div>${p.voice?'<button class="q ink" id="hear">Hear yourself</button>':''}<button class="q" id="del">Remove</button>`,home);
  const me=run;voiceUrl(p.voice?await vx('readonly',s=>s.get(p.id)).catch(()=>null):null);if(me!==run)return;
  if($('hear'))$('hear').onclick=()=>speak(me);
  $('del').onclick=()=>{const b=$('del');if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to remove it and its recording';return}W=W.filter(y=>y!==p);save();setLine(p,false);if(p.voice)vx('readwrite',s=>s.delete(p.id)).catch(()=>{});home()};
  const q=await quote(p.t);if(me!==run)return;$('now').textContent=q?price(q.px):'no price';$('ring').textContent='';$('ring').innerHTML=ring(p,q&&q.alert)+(q?' Price from '+E(when(q.at))+'.':'')}

/* the price reached the line */
async function moment(p,q){
  show('moment',`<div class="mid c"><img class="wolf" src="icon180.png" alt=""><h1>“${E(p.words)}”</h1><p class="mut">${E(p.t)} is at ${price(q.px)}. You said this on ${new Date(p.made).toLocaleDateString('en-GB',{day:'numeric',month:'long'})}.</p><button id="hear" style="color:var(--gold)">Hear yourself</button></div><div id="act"><button class="go" id="sold">I sold</button><button class="q ink" id="stay">I wait</button></div>`,home);
  const me=run;$('hear').onclick=()=>speak(me);
  const done=o=>{p.out={...o,at:new Date().toISOString()};if(save()){setLine(p,false);ledger()}else{p.out=null;err('This phone could not save it.')}};
  const ask=(h,f)=>{$('act').innerHTML=h+'<p class="err s" id="err" role="status"></p><button class="go" id="ok">Save</button>';$('act').querySelector('input').focus();$('ok').onclick=f};
  $('sold').onclick=()=>ask(`<label class="mut" for="sp">At what price?</label><input id="sp" inputmode="decimal" value="${p.line}">`,()=>{const v=+$('sp').value.replace(/[^\d.]/g,'');if(v>0)done({kept:true,px:v});else err('Write the price.')});
  $('stay').onclick=()=>ask('<label class="mut" for="why">What changed?</label><input id="why" maxlength="140">',()=>done({kept:false,px:Math.min(q.px,p.line),why:$('why').value.trim()}));
  voiceUrl(p.voice?await vx('readonly',s=>s.get(p.id)).catch(()=>null):null)}

/* my record: the result is fixed on the close 4 weeks after the decision */
async function ledger(){
  const done=W.filter(p=>p.out).reverse(),k=done.filter(p=>p.out.kept).length;
  show('record',`<div class="mid"><h1>You kept ${k} of ${done.length} ${done.length===1?'promise':'promises'}.</h1><div class="list" id="rows">${done.map(()=>'<div class="row"><span>…</span></div>').join('')}</div></div><button class="go" id="ok">Done</button>`,home);$('ok').onclick=home;
  const me=run;let fixed=false;
  for(const [i,p] of done.entries()){
    const due=Date.parse(p.out.at)+28*864e5;
    if(!p.out.end&&Date.now()>=due){const c=((await candles(p.t))||{})['1d'],n=c&&c.tm?c.tm.findIndex(m=>m*6e4>=due-864e5):-1;if(n>=0&&c.tm[0]*6e4<=due&&c.pc[n]>0){p.out.end=c.pc[n];fixed=true}}
    const q=p.out.end?{px:p.out.end}:await quote(p.t);if(me!==run)break;
    const v=q&&(p.out.px-q.px)*p.amt/p.entry,left=Math.max(0,Math.ceil((due-Date.now())/864e5));
    $('rows').children[i].innerHTML=`<span>${E(p.t)}<br><span class="mut s">${p.out.kept?'Sold':'Waited'}${p.out.why?' · “'+E(p.out.why)+'”':''} · ${p.out.end?'final':left+' days left'}</span></span><b>${q?(v>=0?'Selling':'Waiting')+' '+money(v)+' better':'no price'}</b>`}
  if(fixed)save()}

home();
setInterval(()=>{if(!document.hidden&&at==='home'&&W.some(p=>!p.out)){for(const k in memo)delete memo[k];fillHome(W.filter(p=>!p.out))}},60000);
})();
