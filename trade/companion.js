/* "The weight of your word" (owner picked the Decision companion, 23 Dec 2026).
   Before a buy: facts. Then the owner's own words for one price. When the price gets there, the words come back.
   Afterwards: what keeping or breaking that word changed, in money, both ways. Nothing here places an order.
   Everything is stored on this device only: wt_word (localStorage) and the voice notes (IndexedDB "wolf-word"). */
(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const WIDE='https://raw.githubusercontent.com/mandanamkl-eng/wolf/wide/';
let L='en';try{L=localStorage.getItem('wt_lang')==='fa'?'fa':'en'}catch(e){}
const TX={
en:{title:'The weight of your word',back:'← Back to WOLF',h_new:'Before you buy',sym:'Symbol (NVDA, BTC …)',amt:'How much money? ($)',look:'Show me first',
 price:'Price now',fall:(n,p)=>`Since 2005, in 1 of 10 stretches of ${n} days it fell more than ${p}%`,share:'Share of the money in your open WOLF trades, after this buy',earn:'Next earnings report',unk:'not known',
 line:'At which price will you say “I was wrong”?',words:'What will you tell yourself then?',wdef:'I sell. I will not sit and hope.',rec:'🎙 Record it in your voice',stop:'■ Stop recording',recd:'✓ Your voice is saved with this promise',nomic:'The microphone is not available. The written words will be used.',
 seal:'Keep my word',low:'Choose a price below the price now.',need:'Write a symbol and an amount.',nodata:'No price for this symbol right now.',full:'Could not save on this phone (storage full or blocked).',
 h_open:'Your promises',at:'Your line',now:'Now',away:p=>`${p}% above your line`,hit:'The price reached your line',hear:'🔊 Hear yourself',test:'Rehearse (nothing is saved)',del:'Remove',delq:'Remove this promise and its recording?',
 said:d=>`On ${d} you said:`,sold:'I sold',soldAt:'At what price did you sell? ($)',stay:'I am staying',why:'Why did you change your mind?',save:'Save',close:'Close',practice:'Rehearsal',
 h_led:'What your word has weighed',keptG:v=>`Keeping your word left you ${v} better off than holding.`,keptB:v=>`You kept your word. Holding would have been ${v} better, so far.`,brokeG:v=>`Staying has left you ${v} better off than selling at your line.`,brokeB:v=>`Breaking your word has cost ${v} so far.`,sum:(k,n)=>`You kept your word ${k} of ${n} times.`,
 foot:'Facts about the past, not a forecast and not advice. WOLF sends no orders. The line is checked while this page is open; a phone alert for it is not built yet. Money figures leave out fees. Stored on this phone only.',asof:t=>`price from ${t}`},
fa:{title:'وزنِ قول تو',back:'→ برگشت به WOLF',h_new:'قبل از خرید',sym:'نماد (NVDA، BTC …)',amt:'چقدر پول؟ ($)',look:'اول نشانم بده',
 price:'قیمت الان',fall:(n,p)=>`از ۲۰۰۵، در ۱ از هر ۱۰ دورهٔ ${n} روزه بیشتر از ${p}٪ افتاده`,share:'سهم این از پول معامله‌های بازت در WOLF، بعد از این خرید',earn:'گزارش درآمد بعدی',unk:'معلوم نیست',
 line:'در چه قیمتی می‌گویی «اشتباه کردم»؟',words:'آن موقع به خودت چه می‌گویی؟',wdef:'می‌فروشم. نمی‌نشینم امیدوار باشم.',rec:'🎙 با صدای خودت ضبط کن',stop:'■ پایان ضبط',recd:'✓ صدایت با این قول ذخیره می‌شود',nomic:'میکروفن در دسترس نیست. همان نوشته استفاده می‌شود.',
 seal:'قولم را نگه دار',low:'قیمتی پایین‌تر از قیمت الان بگذار.',need:'نماد و مبلغ را بنویس.',nodata:'الان قیمتی برای این نماد نیست.',full:'روی این گوشی ذخیره نشد (حافظه پر یا بسته است).',
 h_open:'قول‌های تو',at:'خط تو',now:'الان',away:p=>`${p}٪ بالاتر از خط تو`,hit:'قیمت به خط تو رسید',hear:'🔊 صدای خودت را بشنو',test:'تمرین (چیزی ثبت نمی‌شود)',del:'حذف',delq:'این قول و صدایش حذف شود؟',
 said:d=>`${d} خودت گفتی:`,sold:'فروختم',soldAt:'به چه قیمتی فروختی؟ ($)',stay:'نگه می‌دارم',why:'چرا نظرت عوض شد؟',save:'ثبت',close:'بستن',practice:'تمرین',
 h_led:'قولت چقدر وزن داشته',keptG:v=>`ماندن سر قولت ${v} بهتر از نگه‌داشتن بوده.`,keptB:v=>`سر قولت ماندی. تا حالا نگه‌داشتن ${v} بهتر می‌بود.`,brokeG:v=>`نگه‌داشتن ${v} بهتر از فروش روی خط بوده.`,brokeB:v=>`شکستن قولت تا حالا ${v} خرج داشته.`,sum:(k,n)=>`از ${n} بار، ${k} بار سر قولت ماندی.`,
 foot:'این‌ها واقعیتِ گذشته است، نه پیش‌بینی و نه توصیه. WOLF سفارشی نمی‌فرستد. خط تا وقتی این صفحه باز است چک می‌شود؛ هشدار روی گوشی هنوز ساخته نشده. کارمزد حساب نشده. فقط روی همین گوشی ذخیره می‌شود.',asof:t=>`قیمت مال ${t}`}};
const T=()=>TX[L];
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
  if(past&&past.k==='c'){const j=await J('https://data-api.binance.vision/api/v3/ticker/price?symbol='+encodeURIComponent(t)+'USDT');if(j&&+j.price>0)return {px:+j.price,at:new Date().toISOString(),past}}
  const main=await once('data/elc.json');let it=main&&main.items&&main.items[t],at=main&&main.at;
  if(!it){const w=await once(WIDE+'elc.json');it=w&&w.items&&w.items[t];at=w&&w.at}
  const live=await J('data/px.json?x='+Date.now());let px=it&&+it.px;
  if(live&&live.px&&live.px[t]>0&&(!at||live.at>at)){px=+live.px[t];at=live.at}
  return px>0?{px,at,past}:null}
const money=v=>'$'+Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:Math.abs(v)<100?2:0});
const price=v=>'$'+(+v).toLocaleString('en-US',{maximumFractionDigits:v<10?4:2});
const when=s=>{const d=new Date(String(s).replace(' ','T')+(/Z|\+/.test(s)?'':'Z'));return isNaN(d)?'':d.toLocaleString(L==='fa'?'fa-IR':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};
const day=s=>new Date(s).toLocaleDateString(L==='fa'?'fa-IR':'en-GB',{day:'numeric',month:'long'});
/* sound */
let ac;
function howlSound(){try{ac=ac||new AudioContext();ac.resume();const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type='triangle';o.frequency.setValueAtTime(240,t);o.frequency.exponentialRampToValueAtTime(500,t+.6);o.frequency.setValueAtTime(500,t+1.2);o.frequency.exponentialRampToValueAtTime(280,t+2);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.18,t+.4);g.gain.exponentialRampToValueAtTime(.001,t+2.1);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+2.2)}catch(e){}}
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
  const b=q.past&&q.past.b,p10=b&&b[0]>=30&&b[3]<0?Math.abs(b[3])/10:null,n=q.past&&q.past.k==='c'?14:10;
  const pos=Object.entries(get('wt_pos',{})).filter(([,v])=>v&&+v.amt>0),all=pos.reduce((s,[,v])=>s+ +v.amt,0),mine=pos.filter(([k])=>k.split('|')[0]===t).reduce((s,[,v])=>s+ +v.amt,0);
  const share=all>0?Math.round(100*(mine+amt)/(all+amt)):null;
  const next=co&&co.co&&co.co[t]&&co.co[t].next,today=new Date().toISOString().slice(0,10),days=next&&next>=today?Math.round((Date.parse(next)-Date.parse(today))/864e5):null;
  const def=+(q.px*.92).toPrecision(4);
  $('facts').innerHTML=`<div class="card"><h3><bdi>${E(t)}</bdi></h3><div class="row"><span>${x.price}<br><span class="mut">${x.asof(when(q.at))}</span></span><b><bdi>${price(q.px)}</bdi></b></div>
   <div class="row"><span>${p10==null?(L==='fa'?'افت‌های گذشته':'Past falls'):x.fall(n,p10)}</span><b style="color:var(--dn)">${p10==null?x.unk:'<bdi>−'+money(amt*p10/100)+'</bdi>'}</b></div>
   <div class="row"><span>${x.share}</span><b>${share==null?x.unk:share+'%'}</b></div>
   <div class="row"><span>${x.earn}</span><b>${days==null?x.unk:'<bdi>'+E(next)+'</bdi> · '+days+'d'}</b></div></div>
   <div class="card gold"><label for="lvl">${x.line}</label><input id="lvl" type="number" inputmode="decimal" step="any" value="${def}"><label for="words">${x.words}</label><textarea id="words" rows="2" maxlength="240">${x.wdef}</textarea>
   <button class="wide" id="rec">${x.rec}</button><button class="go wide" id="seal">${x.seal}</button><p class="mut" id="msg2" role="status"></p></div>`;
  $('rec').onclick=record;$('seal').onclick=seal}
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
  W.push(p);if(!save()){W.pop();return}
  newForm();await draw()}
/* the moment the price reaches the line */
function howl(p,practice){
  const x=T(),h=$('howl');let url=null;
  h.innerHTML=`<main><div class="moon"></div><p class="mut">${practice?x.practice:x.hit} · <bdi>${E(p.t)} ${price(p.line)}</bdi></p><p class="mut">${x.said(day(p.made))}</p><p class="big" style="font-size:26px">“${E(p.words)}”</p>
   <button class="wide" id="hear">${x.hear}</button>${practice?'':`<button class="go wide" id="sold">${x.sold}</button><button class="wide" id="stay">${x.stay}</button><div id="ask"></div>`}<button class="wide" id="shut">${x.close}</button></main>`;
  h.hidden=false;$('hear').focus();
  const voice=p.voice?vx('readonly',s=>s.get(p.id)).then(b=>b&&(url=URL.createObjectURL(b))).catch(()=>null):Promise.resolve();
  $('hear').onclick=()=>{howlSound();if(url){const a=new Audio(url);setTimeout(()=>a.play().catch(()=>{}),2100)}};
  const shut=()=>{h.hidden=true;if(url)URL.revokeObjectURL(url)};$('shut').onclick=shut;
  if(practice)return voice;
  const done=out=>{p.out={...out,at:new Date().toISOString()};if(save()){shut();draw()}else p.out=null};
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
  const open=list.filter(p=>!p.out),done=list.filter(p=>p.out);
  $('open').innerHTML=open.length?`<h2>${x.h_open}</h2>`+open.map(p=>{const q=Q[p.t],hit=q&&q.px<=p.line;
    return `<div class="card${hit?' gold':''}" data-id="${p.id}"><h3><bdi>${E(p.t)}</bdi> · <bdi>${money(p.amt)}</bdi></h3><div class="mut">“${E(p.words)}”</div>
    <div class="row"><span>${x.at}</span><b><bdi>${price(p.line)}</bdi></b></div><div class="row"><span>${x.now}${q?'<br><span class="mut">'+x.asof(when(q.at))+'</span>':''}</span><b>${q?'<bdi>'+price(q.px)+'</bdi>':x.unk}</b></div>
    ${hit?`<button class="go wide" data-a="hit">${x.hit}</button>`:q?`<p class="mut">${x.away(((q.px/p.line-1)*100).toFixed(1))}</p>`:''}
    <button data-a="test">${x.test}</button> <button data-a="del">${x.del}</button></div>`}).join(''):'';
  const rows=done.map(p=>{const q=Q[p.t];if(!q)return `<div class="row"><bdi>${E(p.t)}</bdi><span class="mut">${x.unk}</span></div>`;
    const shares=p.amt/p.entry,v=(p.out.kept?p.out.px-q.px:q.px-p.out.px)*shares,good=v>=0,say=(p.out.kept?(good?x.keptG:x.keptB):(good?x.brokeG:x.brokeB))('<bdi>'+money(v)+'</bdi>');
    return `<div class="row" data-id="${p.id}"><span><bdi>${E(p.t)}</bdi> · ${say}${p.out.why?'<br><span class="mut">“'+E(p.out.why)+'”</span>':''}</span><b style="color:var(--${good?'up':'dn'})">${good?'▲':'▼'}</b></div>`}).join('');
  $('ledger').innerHTML=done.length?`<h2>${x.h_led}</h2><div class="card gold"><h3>${x.sum(done.filter(p=>p.out.kept).length,done.length)}</h3>${rows}</div>`:'';
  $('open').querySelectorAll('button[data-a]').forEach(b=>b.onclick=async()=>{const id=b.closest('[data-id]').dataset.id,p=W.find(y=>y.id===id);
    if(b.dataset.a==='del'){if(confirm(x.delq)){W=W.filter(y=>y!==p);save();if(p.voice)vx('readwrite',s=>s.delete(id)).catch(()=>{});draw()}}else howl(p,b.dataset.a==='test')})}
function chrome(){const x=T();document.documentElement.lang=L;document.documentElement.dir=L==='fa'?'rtl':'ltr';$('title').textContent=x.title;$('back').textContent=x.back;$('foot').textContent=x.foot;$('lang').textContent=L==='fa'?'EN':'فا'}
$('lang').onclick=()=>{L=L==='fa'?'en':'fa';try{localStorage.setItem('wt_lang',L)}catch(e){}chrome();newForm();draw()};
chrome();newForm();draw();
setInterval(()=>{if(!document.hidden&&$('howl').hidden&&W.some(p=>!p.out)){for(const k in memo)delete memo[k];draw()}},60000);
})();
