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
// English only (owner, 23 Dec 2026)
const X={title:'The weight of your word',back:'← Back to WOLF',h_new:'Before you buy',sym:'Symbol (NVDA, BTC …)',amt:'How much money? ($)',look:'Show me first',
 price:'Price now',fall:(y,p)=>`Since ${y}, in 1 of 10 two-week stretches it ended more than ${p}% lower`,share:'Share of the money in your open WOLF trades, after this buy',earn:'Next earnings report',unk:'not known',
 line:'At which price will you say “I was wrong”?',test0:'No price history for this symbol, so the line cannot be tested.',lt:(t,a,b,o,n,h)=>`${a} to ${b}, when ${t} itself went ${o}. Bought in each of ${n} weeks, this line was `+(h?`reached within 4 weeks <b>${h} times</b>.`:'never reached within 4 weeks.'),lt_s:'If you then stayed 4 more weeks instead of selling:',lt_w:k=>`Worse ${k} times, at worst`,lt_b:k=>`Better ${k} times, at best`,lt_n:'<b>Not a reason to skip your stop.</b> One big loss can undo many small wins, and nobody knows beforehand which fall it is. In our run of 313 stocks and coins (a line 8% lower, to 17 Dec 2026), selling was better 61 of 100 times where the symbol had lost over 30%. Neighbouring weeks share the same fall.',live:'▶ Live the fall first',livep:'A real past fall of this symbol, with your money in it.',nolive:'This line was not reached in the prices WOLF has, so there is no real fall to live through.',real:t=>`A real fall of ${t}. The date comes at the end.`,yours:'Your money',selln:'I sell',stayn:'I stay',then:'What really happened next',was:(a,b)=>`This was ${a} to ${b}.`,gap:'It opened below your line, so you got less than the line.',bought:'bought',r_s:(p)=>`You sold: ${p}.`,r_st:(p)=>`You stayed. Four weeks later: ${p}.`,r_other:p=>`Staying four more weeks: ${p}.`,r_other2:p=>`Selling when it reached your line: ${p}.`,one:'One fall proves nothing. Look at the worst and best cases under your line.',again:'Another real fall',back2:'Back to my line',words:'What will you tell yourself then?',wdef:'I sell. I will not sit and hope.',rec:'🎙 Record it in your voice',stop:'■ Stop recording',recd:'✓ Your voice is saved with this promise',nomic:'The microphone is not available. The written words will be used.',
 seal:'Keep my word',low:'Choose a price below the price now.',need:'Write a symbol and an amount.',nodata:'No price for this symbol right now.',full:'Could not save on this phone (storage full or blocked).',
 h_open:'Your promises',at:'Your line',now:'Now',away:p=>`${p}% above your line`,hit:'The price reached your line',hear:'🔊 Hear yourself',test:'Rehearse (nothing is saved)',del:'Remove',delq:'Remove this promise and its recording?',
 said:d=>`On ${d} you said:`,sold:'I sold',soldAt:'At what price did you sell? ($)',stay:'I am staying',why:'Why did you change your mind?',save:'Save',close:'Close',practice:'Rehearsal',
 h_led:'What your word has weighed',keptG:v=>`Keeping your word: ${v} better than staying.`,keptB:v=>`You kept your word. Staying: ${v} better.`,brokeG:v=>`Staying: ${v} better than selling at your line.`,brokeB:v=>`Staying: ${v} worse than selling at your line.`,sum:(k,n)=>`You kept your word ${k} of ${n} times.`,
 foot:'Facts about the past, not a forecast and not advice. WOLF sends no orders. Money figures leave out fees. Stored on this phone only.',asof:t=>`price from ${t}`,al_on:'🔔 Your phone will ring at this line. WOLF checks about every 5 minutes.',al_bell:'🔕 Turn on the bell in WOLF, then your phone rings at this line.',al_no:'🔕 No phone alert for this symbol. Open this page to check the line.',left:d=>`Not final yet: ${d} days left.`,final:'Final, 4 weeks after your decision.',kept:'kept',broke:'changed my mind'};
const T=()=>X;
let W=get('wt_word',[]);if(!Array.isArray(W))W=[];
const save=()=>{try{localStorage.setItem('wt_word',JSON.stringify(W));return true}catch(e){alert(T().full);return false}};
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
const day=s=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'long'});
/* sound */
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
/* before the buy */
let draft=null,rec=null;
function newForm(){
  const x=T();draft=null;
  $('new').innerHTML=`<h2>${x.h_new}</h2><div class="card"><label for="sym">${x.sym}</label><input id="sym" autocapitalize="characters" autocomplete="off" maxlength="12"><label for="amt">${x.amt}</label><input id="amt" type="number" inputmode="decimal" min="1"><button class="go wide" id="look">${x.look}</button><p class="mut" id="msg" role="status"></p></div><div id="facts"></div>`;
  const q=new URLSearchParams(location.search).get('t');if(q)$('sym').value=q.toUpperCase().slice(0,12);
  $('look').onclick=look}
async function look(){
  const x=T(),t=$('sym').value.trim().toUpperCase().replace(/-USD$/,''),amt=+$('amt').value;$('facts').innerHTML='';$('msg').textContent='';
  if(!/^[A-Z0-9.\-]{1,12}$/.test(t)||!(amt>0)){$('msg').textContent=x.need;return}
  $('look').disabled=true;const q=await quote(t),co=await once('data/company.json');$('look').disabled=false;
  if(!q){$('msg').textContent=x.nodata;return}
  draft={t,amt,px:q.px,voice:null};
  const b=q.past&&q.past.b,p10=b&&b[0]>=30&&b[3]<0?Math.abs(b[3])/10:null,yr=q.past&&String(q.past.from_||'').slice(0,4);draft.coin=!!(q.past&&q.past.k==='c');draft.c=await candles(t);
  const pos=Object.entries(get('wt_pos',{})).filter(([,v])=>v&&+v.amt>0),all=pos.reduce((s,[,v])=>s+ +v.amt,0),mine=pos.filter(([k])=>k.split('|')[0]===t).reduce((s,[,v])=>s+ +v.amt,0);
  const share=all>0?Math.round(100*(mine+amt)/(all+amt)):null;
  const next=co&&co.co&&co.co[t]&&co.co[t].next,today=new Date().toISOString().slice(0,10),days=next&&next>=today?Math.round((Date.parse(next)-Date.parse(today))/864e5):null;
  const def=+(q.px*.92).toPrecision(4);
  $('facts').innerHTML=`<div class="card"><h3><bdi>${E(t)}</bdi></h3><div class="row"><span>${x.price}<br><span class="mut">${x.asof(when(q.at))}</span></span><b><bdi>${price(q.px)}</bdi></b></div>
   <div class="row"><span>${p10==null?'Past falls':x.fall(yr,p10)}</span><b style="color:var(--dn)">${p10==null?x.unk:'<bdi>−'+money(amt*p10/100)+'</bdi>'}</b></div>
   <div class="row"><span>${x.share}</span><b>${share==null?x.unk:share+'%'}</b></div>
   <div class="row"><span>${x.earn}</span><b>${days==null?x.unk:'<bdi>'+E(next)+'</bdi> · '+days+'d'}</b></div></div>
   <div class="card gold"><label for="lvl">${x.line}</label><div class="lv"><input id="lvl" type="number" inputmode="decimal" step="any" value="${def}"><b id="pct"></b></div><input id="sl" type="range" min="2" max="40" step="0.5" value="8" aria-label="${x.line}"><p class="mut" id="lt" role="status"></p><label for="words">${x.words}</label><textarea id="words" rows="2" maxlength="240">${x.wdef}</textarea>
   <button class="wide" id="rec">${x.rec}</button><button class="wide live" id="live">${x.live}<br><span class="mut">${x.livep}</span></button><button class="go wide" id="seal">${x.seal}</button><p class="mut" id="msg2" role="status"></p></div>`;
  $('rec').onclick=record;$('seal').onclick=seal;$('live').onclick=()=>live(0);
  $('sl').oninput=()=>{$('lvl').value=+(q.px*(1-$('sl').value/100)).toPrecision(4);test()};$('lvl').oninput=()=>{$('sl').value=100*(1-$('lvl').value/q.px);test()};test()}
const frac=()=>1-+$('lvl').value/draft.px;
function test(){const x=T(),f=frac();$('msg2').textContent='';$('pct').textContent=f>0&&f<1?'−'+(100*f).toFixed(1)+'%':'';if(!(f>0&&f<1)){$('lt').textContent=x.low;return}
  const r=lineTest(draft.c,f);const pc=v=>(v<0?'−':'+')+Math.abs(100*v).toFixed(0)+'%';$('lt').innerHTML=!r.n?x.test0:x.lt(E(draft.t),MON(r.a),MON(r.z),pc(r.own),r.n,r.h)+(r.h?`<br>${x.lt_s}<span class="row"><span>${x.lt_w(r.b)}</span><b style="color:var(--dn)">−${money(r.worst*draft.amt)}</b></span><span class="row"><span>${x.lt_b(r.h-r.b)}</span><b style="color:var(--up)">+${money(r.best*draft.amt)}</b></span>${x.lt_n}`:'')}
/* live the fall first */
const MON=m=>new Date(m*6e4).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const DAY=m=>new Date(m*6e4).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
function chart(ep,upto,shares){const k=ep.k,a=Math.max(0,ep.i-(ep.win>4?12:6)),v=k.pc.slice(a,ep.end+1),lo=Math.min(...v,ep.fill,ep.line)*.985,hi=Math.max(...v)*1.015,X=i=>8+(i-a)*304/(ep.end-a),Y=p=>150-(p-lo)/(hi-lo)*140;
  const pt=[];for(let i=a;i<=Math.min(upto,ep.end);i++)pt.push([X(i),Y(i===ep.j&&upto===ep.j?ep.fill:k.pc[i])]);const z=pt[pt.length-1];
  return `<svg viewBox="0 0 320 160" role="img" aria-label="price"><line x1="8" x2="312" y1="${Y(ep.line)}" y2="${Y(ep.line)}" stroke="var(--acc)" stroke-width="2" stroke-dasharray="6 5"/><line x1="${X(ep.i)}" x2="${X(ep.i)}" y1="8" y2="152" stroke="var(--line)" stroke-width="2"/><text x="${X(ep.i)+5}" y="150" fill="var(--mut)" font-size="12">${T().bought}</text><polyline fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" points="${pt.map(p=>p.map(n=>n.toFixed(1)).join()).join(' ')}"/><circle cx="${z[0]}" cy="${z[1]}" r="6" fill="var(--acc)"/></svg>`}
let run=0;
async function live(no){
  const x=T(),d=draft,f=frac(),me=++run;if(rec){rec.stop();return}if(!(f>0&&f<1)){$('msg2').textContent=x.low;return}
  const eps=episodes(d.c,f,d.coin);if(!eps.length){$('msg2').textContent=x.nolive;return}
  const ep=eps[no%eps.length],sh=d.amt/ep.e,h=$('howl'),words=$('words').value.trim()||x.wdef,still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let url=d.voice?URL.createObjectURL(d.voice):null;const shut=()=>{run++;h.hidden=true;if(url)URL.revokeObjectURL(url);url=null};
  h.innerHTML=`<main><p class="mut">${x.real(E(d.t))}</p><div class="mut">${x.yours}</div><div class="big" id="val"></div><div id="ch"></div><div id="act" aria-live="polite"></div><button class="wide" id="shut">${x.close}</button></main>`;h.hidden=false;h.scrollTop=0;$('shut').onclick=shut;$('shut').focus();
  const at=i=>{$('ch').innerHTML=chart(ep,i,sh);$('val').textContent=money(sh*(i===ep.j?ep.fill:ep.k.pc[i]))},wait=ms=>new Promise(r=>setTimeout(r,still?0:ms));
  const go=async(a,b)=>{const step=Math.min(320,2600/Math.max(1,b-a));for(let i=a;i<=b;i++){if(me!==run)return false;at(i);await wait(step)}return me===run};
  if(!await go(ep.i,ep.j))return;
  howlSound();if(url){const u=url;setTimeout(()=>{if(me===run)new Audio(u).play().catch(()=>{})},2100)}
  $('act').innerHTML=`<img class="wolf" src="icon180.png" alt=""><p class="said">“${E(words)}”</p><button class="go wide" id="s1">${x.selln}</button><button class="wide" id="s2">${x.stayn}</button>`;
  const end=async sold=>{$('act').innerHTML=`<p class="mut">${x.then}</p>`;if(!await go(ep.j,ep.end))return;const s=sh*ep.fill,a=sh*ep.after;$('val').textContent=money(sold?s:a);
    $('act').innerHTML=`<h2>${x.was(DAY(ep.k.tm[ep.i]),DAY(ep.k.tm[ep.end]))}</h2><p>${sold?x.r_s(money(s)):x.r_st(money(a))}<br>${sold?x.r_other(money(a)):x.r_other2(money(s))}${ep.fill<ep.line?'<br><span class="mut">'+x.gap+'</span>':''}</p><p class="mut">${x.one}</p>${eps.length>1?`<button class="wide" id="more">${x.again}</button>`:''}<button class="go wide" id="bk">${x.back2}</button>`;
    $('shut').hidden=true;if($('more'))$('more').onclick=()=>{shut();live(no+1)};$('bk').onclick=()=>{shut();$('lvl').scrollIntoView({block:'center'})}};
  $('s1').onclick=()=>end(true);$('s2').onclick=()=>end(false)}
async function record(){
  const x=T(),d=draft;if(rec){rec.stop();return}
  try{const s=await navigator.mediaDevices.getUserMedia({audio:true}),parts=[];rec=new MediaRecorder(s);
    rec.ondataavailable=e=>parts.push(e.data);
    const limit=setTimeout(()=>rec&&rec.stop(),20000);
    rec.onstop=()=>{clearTimeout(limit);s.getTracks().forEach(k=>k.stop());d.voice=new Blob(parts,{type:rec.mimeType});rec=null;if($('rec')){$('rec').textContent=x.rec;$('msg2').textContent=x.recd}};
    rec.start();$('rec').textContent=x.stop}catch(e){rec=null;$('msg2').textContent=x.nomic}}
async function seal(){
  const x=T(),d=draft,line=+$('lvl').value,words=$('words').value.trim()||x.wdef;
  if(rec){rec.stop();return}
  if(!(line>0&&line<d.px)){$('msg2').textContent=x.low;return}
  const p={id:Date.now().toString(36),t:d.t,amt:d.amt,entry:d.px,line,words,made:new Date().toISOString(),voice:false,out:null};
  if(d.voice){try{await vx('readwrite',s=>s.put(d.voice,p.id));p.voice=true}catch(e){}}
  p.lid='L|'+p.t+'|'+Date.now().toString(36);W.push(p);if(!save()){W.pop();return}setLine(p,true);
  newForm();await draw()}
/* the app registers wt_lines with its alert service each time it opens (pushSync in index.html) */
function setLine(p,on){const l=get('wt_lines',[]),k=(Array.isArray(l)?l:[]).filter(q=>q&&q.id!==p.lid);if(on)k.push({id:p.lid,t:p.t,b:p.entry,lv:p.line});try{localStorage.setItem('wt_lines',JSON.stringify(k))}catch(e){}}
/* the moment the price reaches the line */
function howl(p,practice){
  const x=T(),h=$('howl');let url=null;
  h.innerHTML=`<main><img class="wolf" src="icon180.png" alt=""><p class="mut">${practice?x.practice:x.hit} · <bdi>${E(p.t)} ${price(p.line)}</bdi></p><p class="mut">${x.said(day(p.made))}</p><p class="big" style="font-size:26px">“${E(p.words)}”</p>
   <button class="wide" id="hear">${x.hear}</button>${practice?'':`<button class="go wide" id="sold">${x.sold}</button><button class="wide" id="stay">${x.stay}</button><div id="ask"></div>`}<button class="wide" id="shut">${x.close}</button></main>`;
  h.hidden=false;$('hear').focus();
  const voice=p.voice?vx('readonly',s=>s.get(p.id)).then(b=>b&&(url=URL.createObjectURL(b))).catch(()=>null):Promise.resolve();
  $('hear').onclick=()=>{howlSound();if(url){const a=new Audio(url);setTimeout(()=>a.play().catch(()=>{}),2100)}};
  const shut=()=>{h.hidden=true;if(url)URL.revokeObjectURL(url)};$('shut').onclick=shut;
  if(practice)return voice;
  const done=out=>{p.out={...out,at:new Date().toISOString()};if(save()){setLine(p,false);shut();draw()}else p.out=null};
  $('sold').onclick=()=>{$('ask').innerHTML=`<label for="sp">${x.soldAt}</label><input id="sp" type="number" inputmode="decimal" step="any" value="${p.line}"><button class="go wide" id="ok">${x.save}</button>`;$('ok').onclick=()=>{const v=+$('sp').value;if(v>0)done({kept:true,px:v})}};
  $('stay').onclick=()=>{$('ask').innerHTML=`<label for="why">${x.why}</label><textarea id="why" rows="2" maxlength="240"></textarea><button class="go wide" id="ok">${x.save}</button>`;
    $('ok').onclick=async()=>{const q=await quote(p.t);done({kept:false,px:q&&q.px<p.line?q.px:p.line,why:$('why').value.trim()})}};
  return voice}
/* list + ledger */
let drawing=0;
async function draw(){
  const x=T(),mine=++drawing,list=W.slice().reverse(),Q={};
  await Promise.all([...new Set(list.map(p=>p.t))].map(async t=>Q[t]=await quote(t)));
  if(mine!==drawing)return;
  let fixed=false;for(const p of list)if(p.out&&!p.out.end){const due=Date.parse(p.out.at)+28*864e5;if(Date.now()<due)continue;const k=((await candles(p.t))||{})['1d'];if(!k||!k.tm)continue;const i=k.tm.findIndex(m=>m*6e4>=due-864e5);if(i>=0&&k.tm[0]*6e4<=due&&k.pc[i]>0){p.out.end=k.pc[i];fixed=true}}
  if(fixed)save();if(mine!==drawing)return;
  const bell=(()=>{try{return localStorage.getItem('wt_push')==='1'}catch(e){return false}})(),open=list.filter(p=>!p.out),done=list.filter(p=>p.out);
  $('open').innerHTML=open.length?`<h2>${x.h_open}</h2>`+open.map(p=>{const q=Q[p.t],hit=q&&q.px<=p.line;
    return `<div class="card${hit?' gold':''}" data-id="${p.id}"><h3><bdi>${E(p.t)}</bdi> · <bdi>${money(p.amt)}</bdi></h3><div class="mut">“${E(p.words)}”</div>
    <div class="row"><span>${x.at}</span><b><bdi>${price(p.line)}</bdi></b></div><div class="row"><span>${x.now}${q?'<br><span class="mut">'+x.asof(when(q.at))+'</span>':''}</span><b>${q?'<bdi>'+price(q.px)+'</bdi>':x.unk}</b></div>
    ${hit?`<button class="go wide" data-a="hit">${x.hit}</button>`:q?`<p class="mut">${x.away(((q.px/p.line-1)*100).toFixed(1))}</p>`:''}
    <p class="mut">${!q||!q.alert?x.al_no:bell?x.al_on:x.al_bell}</p><button data-a="test">${x.test}</button> <button data-a="del">${x.del}</button></div>`}).join(''):'';
  const rows=done.map(p=>{const q=p.out.end?{px:p.out.end}:Q[p.t],left=Math.max(0,Math.ceil((Date.parse(p.out.at)+28*864e5-Date.now())/864e5));if(!q)return `<div class="row"><bdi>${E(p.t)}</bdi><span class="mut">${x.unk}</span></div>`;
    const shares=p.amt/p.entry,v=(p.out.kept?p.out.px-q.px:q.px-p.out.px)*shares,good=v>=0,say=(p.out.kept?(good?x.keptG:x.keptB):(good?x.brokeG:x.brokeB))('<bdi>'+money(v)+'</bdi>');
    return `<div class="row" data-id="${p.id}"><span><bdi>${E(p.t)}</bdi> · ${say}${p.out.why?'<br><span class="mut">“'+E(p.out.why)+'”</span>':''}<br><span class="mut">${p.out.end?x.final:x.left(left)}</span></span><b class="mut">${p.out.kept?'✓ '+x.kept:x.broke}</b></div>`}).join('');
  $('ledger').innerHTML=done.length?`<h2>${x.h_led}</h2><div class="card gold"><h3>${x.sum(done.filter(p=>p.out.kept).length,done.length)}</h3>${rows}</div>`:'';
  $('open').querySelectorAll('button[data-a]').forEach(b=>b.onclick=async()=>{const id=b.closest('[data-id]').dataset.id,p=W.find(y=>y.id===id);
    if(b.dataset.a==='del'){if(b.dataset.sure){W=W.filter(y=>y!==p);save();setLine(p,false);if(p.voice)vx('readwrite',s=>s.delete(id)).catch(()=>{});draw()}else{b.dataset.sure=1;b.textContent=x.delq}}else howl(p,b.dataset.a==='test')})}
function chrome(){const x=T();$('title').textContent=x.title;$('back').textContent=x.back;$('foot').textContent=x.foot}
chrome();newForm();draw();
setInterval(()=>{if(!document.hidden&&$('howl').hidden&&W.some(p=>!p.out)){for(const k in memo)delete memo[k];draw()}},60000);
})();
