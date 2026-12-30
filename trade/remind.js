// WOLF reminds a beginner to sell (owner, 28 Dec 2026: "if you bought this, sell it", so that a busy person does not forget). Simple level only.
//   Home      one thing on top: Sell, then "Did you buy it?", then Buy (moon.js), then Keep
//   phone     entries() goes to the push server in the list of own trades (index.html ownList); engine/owncheck.py sends the messages while the app is closed
//             S|SYM|end  a trade to sell (tp and sl in % of the price paid, end = last selling time, ms, base 36, 0 = none).   Q|SYM|end  a Buy that was shown and never answered
// No rule is decided here: price, stop and last day come from tradeNums() and sellEnd(), "sell" of the rule from posState()
(function(root){
const DAY=864e5,b36=n=>Math.max(0,Math.round(n||0)).toString(36);
// what is due for one trade. p {st,tg,end}, x {rule: true = the rule itself sells, px, now, no: {reason: 1} answered "Not now", hit: 'stop'|'price' = already reached before}
function due(p,x){const q=x.px>0?x.px:null,L=[];if(x.rule||x.hit==='rule')L.push('rule');if(p.st>0&&(x.hit==='stop'||q&&q<=p.st))L.push('stop');if(x.hit==='time'||p.end>0&&x.now>=p.end)L.push('time');if(p.tg>0&&(x.hit==='price'||q&&q>=p.tg))L.push('price');
  if(p.end>0&&x.now<p.end&&x.now>=p.end-14*36e5)L.push('day');const k=L.find(r=>!(x.no||{})[r]);return k?{k}:L.length?{k:'later',of:L[0]}:null}
// n = 0, 1, 2 for trades with the same name and the same end (one ms apart, so that each has its own id). After "Not now" on the time nothing is left to say: null
function entry(sym,p,o,no,n){no=no||{};if(no.time)return null;const c=o.px,r=v=>+v.toFixed(4);return {id:`S|${sym}|${p.end>0?b36(p.end+(n||0)):'0'}`,t:sym,px:c,tp:p.tg>c&&!no.price?r(100*(p.tg/c-1)):null,sl:p.st>0&&p.st<c&&!no.stop?r(100*(1-p.st/c)):null,wx:!no.rule}}
const ask=(sym,s)=>({id:`Q|${sym}|${b36(s.end)}`,t:sym,px:s.px,tp:null,sl:null,wx:false});
// is the question open? once the buy time is over, for three days, and never again after an answer
const open=(s,now)=>!!s&&!s.done&&now>=s.end&&now<s.end+3*DAY;
const api={due,entry,ask,open};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const X=root.WREMX;if(!X)return;const {posState,pxNow,pxStale,posSave,tradeNums,sellEnd,decide,plainOf,askBought,askSold,skipBuy,sugAmt,sheet,render,go,ETK,isDip}=X;
const E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),sym=pid=>pid.split('|')[0],beg=()=>document.body.dataset.lv==='beg',simple=()=>beg()&&!window.mlAll;
let R={seen:{},no:{},hit:{}};try{const j=JSON.parse(localStorage.getItem('wt_rem')||'null');if(j)R={seen:j.seen||{},no:j.no||{},hit:j.hit||{}}}catch(e){__quiet(e)}
function save(sync){const now=Date.now();for(const k in R.seen)if(now>R.seen[k].end+14*DAY)delete R.seen[k];for(const m of [R.no,R.hit])for(const k in m)if(!X.POS[k])delete m[k];
  try{localStorage.setItem('wt_rem',JSON.stringify(R))}catch(e){__quiet(e)}if(sync)try{window.pushSync&&window.pushSync()}catch(e){__quiet(e)}}
// the plan of a trade: the rule's numbers today; when WOLF no longer holds them, the ones that stood there on the day of the buy
function plan(pid){const n=tradeNums(pid),w=(X.POS[pid]||{}).w||{},s=R.seen[pid]||{},pick=(a,b,c)=>a>0?a:b>0?b:c>0?c:null;return {st:pick(n.stop,w.st,s.st),tg:pick(n.tg,w.tg,s.tg),end:sellEnd(pid)||0}}
// a US price after the close is the last price of the day: it counts, unless the whole table is old. null = no price to judge by
function price(t){const p=pxNow(t);if(!(p>0))return null;try{if(!pxStale(t))return p;if(!X.CR[t]&&mktState().st!=='open'&&!tblOld(t))return p}catch(e){__quiet(e)}return null}
function check(pid){const o=X.POS[pid];if(!o||o.own)return null;const q=posState(pid),t=sym(pid);const px=price(t),p=plan(pid);if(p.tg<=o.px)p.tg=null;   // paid above the goal: the goal says nothing for this trade, here and on the phone
  if(q&&!q.unknown&&!o.w){const n=tradeNums(pid);if(n.stop||n.tg){o.w={st:n.stop||null,tg:n.tg||null};try{localStorage.setItem('wt_pos',JSON.stringify(X.POS))}catch(e){__quiet(e)}}}   // a trade from before 28 Dec 2026 gets its plan written down too
  const d=due(p,{rule:!!(q&&!q.hold&&!q.why),px,now:Date.now(),no:R.no[pid],hit:q&&!q.hold&&q.why||R.hit[pid]});
  if(d&&(d.k==='stop'||d.k==='price')&&R.hit[pid]!==d.k){R.hit[pid]=d.k;save()}return d?{...d,plan:p}:{k:q&&!q.unknown&&(px>0||!(p.st>0))?'keep':'unknown',plan:p}}
const WHY={rule:'WOLF\u2019s rule now says sell.',stop:'It fell to the stop price. Sell to limit the loss.',time:'The time is up: sell whatever the price is.',price:'It reached your sell price.',day:'Today is the last day to sell.'};
// row 63, 29 Dec 2026: "It reached your sell price" stood beside a lower price. When the price has moved back, both are said: what was reached, when (if the job wrote the day), and the price now
function whyOf(pid,k){const w=WHY[k];if(k!=='price'&&k!=='stop')return w;const p=plan(pid),L=k==='price'?p.tg:p.st,n=price(sym(pid));if(!(L>0)||!(n>0)||(k==='price'?n>=L:n<=L))return w;
  const j=isDip(pid)&&DP()&&DP().get(pid)||{},d=/^\d{4}-\d\d-\d\d$/.test(j.exit_day||'')?' on '+new Date(j.exit_day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'}):' earlier';
  return `It ${k==='price'?'reached your sell price of':'fell to the stop price of'} $${pxFmt(L)}${d}. The price is now $${pxFmt(n)}.`}
// ---- "Did you buy it?"
function shown(pid,P){if(!simple()||document.hidden||X.POS[pid]||R.seen[pid])return;const d=decide(pid);if(d.k!=='READY')return;const n=tradeNums(pid),now=Date.now();R.seen[pid]={px:d.px,st:n.stop||null,tg:n.tg||null,at:now,end:d.until>now?d.until:now+DAY};save(true)}
const asks=()=>Object.keys(R.seen).filter(k=>!X.POS[k]&&!X.SKIP[k]&&open(R.seen[k],Date.now()));
function ids(){const M={},n={};for(const k of Object.keys(X.POS).sort()){const o=X.POS[k];if(!o||o.own||!(o.px>0))continue;const p=plan(k),b=sym(k)+'|'+(p.end||0);n[b]=n[b]===undefined?0:n[b]+1;const e=entry(sym(k),p,o,R.no[k],n[b]);if(e)M[k]=e}return M}
// (a dip trade: its own job sends the sale; the reminder is the second line and stays quiet once that message has gone to the phone: engine/remind.py finds the id in the list "pos")
// the push server gets the list only when prices and trades are loaded (or, when a file stays away, once every trade has its plan written down)
const t0=Date.now(),ready=()=>!!(X.D.at&&window.__wt.M4&&(!am()||DP()&&DP().none()!==null))||Date.now()-t0>6e4&&Object.values(X.POS).every(o=>!o||o.own||o.w);let last='';const sig=()=>JSON.stringify([entries(),Object.keys(X.POS)]),sent=s=>{last=s};
setInterval(()=>{try{if(!document.hidden&&isOn()&&ready()&&sig()!==last&&window.pushSync)window.pushSync()}catch(e){__quiet(e)}},60e3);   // a changed goal, a sale made offline: sent as soon as it can be
const am=()=>{try{return !!(JSON.parse(localStorage.getItem('wt_np')||'{}')||{}).am}catch(e){return false}},DP=()=>window.WDIPS;
// the morning message says what the signal job found: offered only with a fresh, good file of that job, and never asked for while there is no such file at all
const amOk=()=>!!DP()&&DP().status()==='ok';
function entries(){const now=Date.now(),L=am()&&DP()&&DP().none()!==true?[{id:'M|DAILY|0',t:'SPY',px:1,tp:null,sl:null,wx:false}]:[];   // the morning message, only when the reader switched it on
  for(const k in X.POS){const o=X.POS[k];if(!o||o.own||!(o.px>0))continue;const e=ids()[k];if(e)L.push(e)}
  for(const k in R.seen){const s=R.seen[k];if(!s.done&&!X.POS[k]&&!X.SKIP[k]&&now<s.end+3*DAY)L.push(ask(sym(k),s))}return L}
const dayN=ms=>new Date(ms).toLocaleDateString('en-GB',{weekday:'long',timeZone:'Europe/Oslo'});
function done(pid){if(R.seen[pid]){R.seen[pid].done=1;save(true)}}
// ---- reminders on this phone
const isOn=()=>{try{return localStorage.getItem('wt_push')==='1'&&'Notification' in window&&Notification.permission==='granted'}catch(e){return false}},ios=()=>/iPhone|iPad|iPod/.test(navigator.userAgent),app=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const say=(h,p,b)=>{const m=sheet(`<div class="bgB" data-nofold><b class="bgH">${h}</b>${p?`<p>${p}</p>`:''}<button type="button" class="mlDo" id="rmX">${b||'OK'}</button></div>`);m.querySelector('#rmX').onclick=()=>m.remove()};
const OWN='Until then, open WOLF every day until you sell.';
const needApp=()=>window.WHOME?WHOME.need():ios()&&!app();
const STEPS=()=>window.WHOME?WHOME.steps():'<p>Tap Share, then \u201cAdd to Home Screen\u201d.</p>';
async function turnOn(){if(needApp()){const m=sheet(`<div class="bgB" data-nofold><b class="bgH">First, put WOLF on your Home Screen</b><p>Alerts reach your phone only from there.</p>${STEPS()}<p>There, switch the alerts on. ${owns()?OWN:''}</p><button type="button" class="mlDo" id="rmX">OK</button></div>`);m.querySelector('#rmX').onclick=()=>m.remove();return}
  const own=owns()?' '+OWN:'';if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)||!window.pushReg)return say('This phone cannot get alerts','Open WOLF once a day to see what to do.');
  let p='';try{p=await Notification.requestPermission()}catch(e){__quiet(e)}if(p!=='granted')return say('Your phone blocks WOLF',`Switch it on in your phone: Settings, Notifications, WOLF.${own}`);
  let np0=null;try{np0=localStorage.getItem('wt_np');if(!beg()){const n=JSON.parse(np0||'{}')||{};n.turn=true;localStorage.setItem('wt_np',JSON.stringify(n))}}catch(e){__quiet(e)}   // Pro: the turn alarm goes on with it
  try{await Promise.race([window.pushReg(false),new Promise((r,j)=>setTimeout(()=>j(new Error('time')),15e3))]);say('This phone is connected','WOLF can now send you messages. The first one shows now. If you do not see it, open your phone\u2019s Settings, Notifications, WOLF.');morning()}   // pushReg resolves only when the server answered ok
  catch(e){try{np0==null?localStorage.removeItem('wt_np'):localStorage.setItem('wt_np',np0)}catch(x){__quiet(x)}say('Not connected yet',`WOLF could not reach its message server. Try again later.${own}`)}home()}
// offered once, on the sheet that says the phone is connected
function morning(){const x=document.querySelector('#sheet #rmX');if(!x||am()||!beg()||!amOk())return;const b=document.createElement('button');b.type='button';b.className='rmN rmBig';b.id='rmA';b.textContent='Also one short message every morning';x.before(b);
  b.onclick=()=>{try{const n=JSON.parse(localStorage.getItem('wt_np')||'{}')||{};n.am=true;localStorage.setItem('wt_np',JSON.stringify(n))}catch(e){return}b.outerHTML='<p role="status">Yes: one message every morning. You can stop it with the bell.</p>';try{window.pushSync()}catch(e){__quiet(e)}}}
const owns=()=>Object.values(X.POS).some(o=>o&&!o.own);
// the one step of a first visit, both levels (owner, 28 Dec 2026: every new user is told to switch the alarm on)
// ex = the example message of the third welcome card; with it the card also shows when the alerts are on already
function alarm(ex,all){ex=ex||'';if(isOn()){if(!all)return;const d=sheet(`<div class="bgB" data-nofold>${ex}<b class="bgH">Your alerts are on</b><p>This is how a message looks on your phone.</p><button type="button" class="mlDo" id="rmX">Done</button></div>`);d.querySelector('#rmX').onclick=()=>d.remove();return}const S=beg(),n=needApp();const m=sheet(`<div class="bgB" data-nofold>${ex}<b class="bgH">${S?'Tell me when to buy and sell':'Turn on your alerts'}</b><p>${S?'WOLF watches the market. Your phone tells you when there is something to do. Most days there is nothing.':'Buy, sell, stop and info alerts come to this phone, also when WOLF is closed.'}</p>${n?'<p>Your iPhone needs one step first. WOLF then asks again.</p>'+STEPS()+'<button type="button" class="mlDo" id="rmX">I will do that</button>':`<button type="button" class="mlDo" id="rmY">${S?'Yes, tell me':'Turn on alerts'}</button><button type="button" class="rmN" id="rmX">Not now</button>`}${!ex&&window.WAL&&WAL.count()?WAL.row():''}</div>`);
  m.querySelector('#rmX').onclick=()=>m.remove();const y=m.querySelector('#rmY');if(y)y.onclick=()=>{m.remove();turnOn()}}
// the quiet line that stays on Home until this phone is connected
function strip(){const c=document.getElementById('mtc');if(!c)return;let r=c.querySelector(':scope>.rmOff');if(window.mlAll||document.body.dataset.pg!=='trade'||isOn()){if(r)r.remove();return}
  const h=`<span>${owns()?'Reminders to sell are off':'Phone alerts are off'}. ${needApp()?'Put WOLF on your Home Screen to get them. <u>Show me how</u>':'<u>Switch on</u>'}</span>`;if(!r){r=document.createElement('button');r.type='button';r.className='rmL rmOff';r.dataset.ron='1';r.dataset.nofold=''}const b=c.querySelector(":scope>.bgR"),a=c.querySelector(":scope>.mlTok");if(b&&a?a.nextElementSibling!==r:c.lastElementChild!==r)b&&a?a.after(r):c.append(r);if(r.dataset.h!==h){r.dataset.h=h;r.innerHTML=h}}
// after "I bought it": one sentence about what WOLF does and does not do, and one button
function saved(pid){const o=X.POS[pid];if(!o)return;try{if(!JSON.parse(localStorage.getItem('wt_pos')||'{}')[pid])return}catch(e){return}   // not stored (posSave has said so): never "Saved"
  const s=R.seen[pid]||{},n=tradeNums(pid),t=sym(pid);o.w={st:n.stop||s.st||null,tg:n.tg||s.tg||null,...(isDip(pid)?{last:(WDIPS.get(pid)||{}).last_day||null}:{})};done(pid);posSave();if(!simple())return;const c=check(pid),h=c&&WHY[c.k]?`Saved. Now sell ${E(t)}`:`Saved. Keep ${E(t)}`,sp=plan(pid).st,x=`WOLF cannot sell for you.${sp>0&&h.startsWith('Saved. Keep')?` Set the stop in your bank or broker now, so that it can sell for you: <b>$${pxFmt(sp)}</b>. In a fast fall you can get less.`:' You sell in your bank or broker.'}`;
  if(isOn())return say(h,`${x} Your phone will tell you when.`);
  const m=sheet(`<div class="bgB" data-nofold><b class="bgH">${h}</b><p>${x}</p><button type="button" class="mlDo" id="rmY">Remind me to sell</button><button type="button" class="rmN" id="rmX">Not now</button></div>`);m.querySelector('#rmX').onclick=()=>m.remove();m.querySelector('#rmY').onclick=()=>{m.remove();turnOn()}}
// the short forms of Simple: the app's own form (same checks, same saving) with one field; everything else in it stays in Pro
function form(m,pid,sell,past){if(!simple()||ETK())return;const t=sym(pid),d=m.firstElementChild,q=i=>m.querySelector('#'+i),f=q(sell?'mtP':'mtPx'),s=R.seen[pid];if(!f)return;d.classList.add('rmF');d.dataset.nofold='';
  const h=d.querySelector('b'),cr=!!X.CR[t],box=document.createElement('div');box.className='bgB';h.className='bgH';h.removeAttribute('style');h.textContent=`You ${sell?'sold':'bought'} ${t}`;
  const lab=(i,x)=>{const l=document.createElement('label');l.textContent=x;l.append(i);i.removeAttribute('style');return l},y=q(sell?'mtS':'mtY'),n=q('mtN'),er=q('mtEr'),dl=q('mtD'),dt=q('mtDt');
  box.append(h);if(dt){if(s)dt.value=new Date(s.at).toLocaleDateString('en-CA');box.append(lab(dt,'The day you bought it'))}
  box.append(lab(f,sell?`Price for one ${cr?'coin':'share'}, in dollars`:`Price you paid for one ${cr?'coin':'share'}, in dollars`));if(!f.value)f.placeholder='See your bank or broker';if(f.value){const p=document.createElement('p');p.textContent=`This is ${pxStale(t)?'the last price WOLF has':'the price now'}. Change it if yours was different.`;box.append(p)}
  const a=q('mtA');if(a){const M=X.tradeMoney(pid);a.value=M.src==='example'?'':M.amt;box.append(lab(a,`Money you put in, in ${X.CUR==='kr'?'kr':X.CUR==='€'?'euro':'dollars'} (you can skip this)`))}if(er)box.append(er);
  y.className='mlDo';y.removeAttribute('style');y.textContent='Save';n.className='rmN';n.removeAttribute('style');n.textContent='Cancel';n.onclick=()=>m.remove();box.append(y,n);if(dl){dl.className='rmN';dl.removeAttribute('style');dl.textContent=`I never bought ${t}. Remove it`;box.append(dl)}d.replaceChildren(box)}
// "+ Add what you own" in Simple (judge, 28 Dec 2026: it unfolded the whole form of Pro): name and price paid, nothing else. Saved like the form of Pro with its own
// starting values (up 5%, and the turn down after a high), and the sheet after it says in plain words what WOLF will tell
// row 89, 30 Dec 2026: Save said nothing while the name was looked up, and closing in that moment dropped the entry without a word
function lost(t,px,n=0){if(document.getElementById('sheet')){if(n<240)setTimeout(()=>lost(t,px,n+1),500);return}const s=sheet(`<div class="bgB" data-nofold><b class="bgH">${E(t)} was not saved</b><p>The page was closed while WOLF was still looking up the name.</p><button type="button" class="mlDo" id="rmA">Open it again</button><button type="button" class="rmN" id="rmX">Leave it</button></div>`);s.querySelector('#rmX').onclick=()=>s.remove();s.querySelector('#rmA').onclick=()=>{s.remove();add({t,px})}}
function add(was){const m=sheet(`<form class="bgB" data-nofold><b class="bgH">What do you own?</b><p>This buys nothing. You only tell the app what to watch.</p><label>Name, for example Apple or Bitcoin<input id="roT" autocomplete="off" spellcheck="false"></label><div id="roL" class="roL" role="group" aria-label="Matches"></div><label>Price you paid for one share or coin, in dollars. Not the total money.<input id="roP" type="number" inputmode="decimal" step="any" min="0" placeholder="See your bank or broker"></label><div id="roE" role="alert"></div><button type="submit" class="mlDo">Save</button><button type="button" class="rmN" id="rmX">Cancel</button>${window.WHOLD?'<button type="button" class="rmN" id="roF">Read a file from my bank</button>':''}</form>`),q=i=>m.querySelector('#'+i),bad=(i,x)=>{q('roE').textContent=x+' Nothing was saved.';if(i)q(i).focus()};
  if(q('roF'))q('roF').onclick=()=>WHOLD.open();let busy=false,okT='';q('rmX').onclick=()=>m.remove();if(was&&typeof was.t==='string'){okT=q('roT').value=was.t;q('roP').value=was.px}
  const wait=(on,t)=>{const b=m.querySelector('.mlDo');busy=on;b.textContent=on?'Looking it up…':'Save';b.setAttribute('aria-busy',String(on));q('roT').readOnly=q('roP').readOnly=on;q('roE').textContent=on?`Looking up ${t}. Not saved yet.`:''};
  // N12: the same finder as the search on top: "Apple", "coca cola" and "bitcoin" are found, and the reader picks the right company
  const known=v=>{const u=v.trim().toUpperCase().replace(/-USD$/,'');return X.CR[u]||(window.NAMES||{})[u]||(X.D.items||{})[u]?u:''},find=()=>{const v=q('roT').value.trim(),L=v.length>1||known(v)?X.qFind(v).slice(0,4):[];okT='';q('roL').innerHTML=L.map(x=>`<button type="button" data-rot="${E(x)}"><b>${E(x)}</b><span>${E(X.nmOf(x)||(X.CR[x]?'Coin':''))}</span></button>`).join('');return L};
  q('roT').oninput=find;q('roL').onclick=e=>{const b=e.target.closest('[data-rot]');if(!b)return;okT=b.dataset.rot;q('roT').value=okT;q('roE').textContent='';q('roL').innerHTML=`<p>${E(X.nmOf(okT)||okT)}</p>`;q('roP').focus()};
  m.querySelector('form').onsubmit=async e=>{e.preventDefault();if(busy)return;let t=q('roT').value.trim().toUpperCase().replace(/-USD$/,'');const ex=okT||known(t);if(ex)t=ex;else if(t){const L=find();if(L.length===1)t=L[0];else if(L.length)return bad('roT','Choose the right name in the list.')}const px=+q('roP').value;q('roE').textContent='';
    if(!t)return bad('roT','Write the name.');if(!(px>0&&isFinite(px)))return bad('roP','Write the price you paid.');wait(true,t);let ok=!!X.CR[t];try{ok=ok||await X.ensureItem(t)}catch(x){__quiet(x)}wait(false);if(!m.isConnected)return lost(t,px);
    if(!ok)return bad('roT',X.lookErr()?'WOLF could not look it up now. Try again later.':`WOLF does not know ${t}. It follows US shares and coins.`);
    const pid='own|'+t+'|'+Date.now();X.POS[pid]={own:1,t,px,amt:null,cur:X.CUR||'$',tp:5,sl:null,wx:true,ts:Date.now()};posSave();let kept=false;try{kept=!!JSON.parse(localStorage.getItem('wt_pos')||'{}')[pid]}catch(x){__quiet(x)}
    if(!kept){delete X.POS[pid];return bad('','This phone could not store it.')}m.remove();again();
    const s=sheet(`<div class="bgB" data-nofold><b class="bgH">Saved: you own ${E(t)}</b><p>You chose ${E(t)} yourself, so WOLF has no plan for it. ${tells(X.POS[pid],X.pxNow(t))} You decide when to sell.</p>${isOn()?'':'<button type="button" class="mlDo" id="rmY">Switch on alerts</button>'}<button type="button" class="${isOn()?'mlDo':'rmN'}" id="rmX">OK</button></div>`);
    s.querySelector('#rmX').onclick=()=>s.remove();const y=s.querySelector('#rmY');if(y)y.onclick=()=>{s.remove();turnOn()}};setTimeout(()=>{try{q('roT').focus()}catch(x){__quiet(x)}},60)}
// when the phone speaks about a trade the reader typed in, in plain words. A price that is already behind us is said as such, not as something to come
const usd=v=>'$'+X.N(v,Math.abs(v)<1?undefined:2);
function tells(o,now){const up=o.tp?o.px*(1+o.tp/100):0,dn=o.sl?o.px*(1-o.sl/100):0,past=[up&&now>=up?`It has already passed ${usd(up)}.`:'',dn&&now&&now<=dn?`It is already under ${usd(dn)}.`:''].filter(Boolean),w=[up&&!(now>=up)?'it reaches '+usd(up):'',dn&&!(now&&now<=dn)?'it falls to '+usd(dn):'',o.wx?'it turns down after a high':''].filter(Boolean);
  return past.concat(w.length?`${isOn()?'Your phone tells you':'With alerts on, your phone tells you'} when ${w.join(', or when ')}.`:[]).join(' ')}
// the trades the reader typed in, one short row each
function mine(){const up=pid=>{const o=X.POS[pid],now=X.pxNow(o.t),d=now&&o.px?(now/o.px-1)*100:null,f=usd,say=tells(o,now);
    return `<div class="rmO"><b>${E(o.t)}</b><p>You paid ${f(o.px)}. ${now?`Now ${f(now)}, ${Math.abs(d)<0.05?'the same':(d>0?'up ':'down ')+X.N(Math.abs(d),1)+'%'}.`:'No price now.'}${say?' '+say:''}</p><button type="button" class="rmN rmBig" data-rsold="${E(pid)}">I sold ${E(o.t)}</button><div class="rmEd"><button type="button" class="rmN rmBig" data-oed="${E(pid)}" aria-label="Edit ${E(o.t)}">Edit</button><button type="button" class="rmN rmBig" data-orm="${E(pid)}" aria-label="Remove ${E(o.t)}">Remove</button></div></div>`};
  const L=Object.keys(X.POS).filter(k=>X.POS[k]&&X.POS[k].own&&X.POS[k].t).sort((a,b)=>(X.POS[b].ts||0)-(X.POS[a].ts||0));if(!L.length)return;
  const m=sheet(`<div class="bgB" data-nofold><b class="bgH">What you own</b><p>You chose ${L.length>1?'these':'this'} yourself, so WOLF has no plan for ${L.length>1?'them':'it'}. You decide when to sell.</p>${L.map(up).join('')}<button type="button" class="mlDo" id="rmX">Close</button></div>`);
  m.querySelector('#rmX').onclick=()=>m.remove();m.querySelectorAll('[data-rsold]').forEach(b=>b.onclick=()=>{m.remove();X.askSold(b.dataset.rsold)})}
// ---- Home
const rowsOf=P=>`<dl class="mlPl">${P.rows.map(([l,v,s])=>`<div${/^(Sell|Stop)$/.test(l)?' class="w"':''}><dt>${E(l)}</dt><dd>${E(v)}${s?`<small>${E(s)}</small>`:''}</dd></div>`).join('')}</dl>`;
const co=t=>{const n=X.nmOf(t);return n?`<small class="mlCo">${E(n)}</small>`:''};   // N4: the company under its letters
const later=(pid,c)=>`<p class="rmP">WOLF said sell. ${E(WHY[c.of])} You chose \u201cNot now\u201d.</p>`,sellBtns=(pid,k)=>`<button type="button" class="mlDo" data-sold="${E(pid)}">I sold it</button>${k==='later'?'':`<button type="button" class="rmN" data-rno="${E(pid)}" data-w="${k}">Not now</button>`}`;
function list(){const L=[];for(const k in X.POS){const c=check(k);if(c)L.push({pid:k,t:sym(k),...c})}const o={stop:0,rule:1,time:2,price:3,day:4,later:5,unknown:6,keep:7};return L.sort((a,b)=>o[a.k]-o[b.k])}
// what stands on top of Home when it is not a new Buy. buys = names WOLF says Buy for now. null = moon.js draws its own Home
function top(buys){const L=list(),S=L.filter(x=>WHY[x.k]);buys=buys.filter(t=>!L.some(x=>x.t===t));const A=asks().filter(k=>!buys.includes(sym(k))),K=L.filter(x=>!WHY[x.k]),ln=(x,w)=>`<button type="button" class="rmL" data-nm="${E(x.t)}">${w} ${E(x.t)}</button>`,rest=a=>a.map(x=>ln(x,x.k==='later'?'You own':'Keep')).join('');
  if(S.length){const x=S[0],P=(plainOf(x.t)||{}).plan;return {own:true,html:`<section data-k="sell" aria-label="Sell ${E(x.t)}"><h2 class="rmH" data-k="sell">Sell ${E(x.t)}${co(x.t)}</h2><p class="rmP">${E(whyOf(x.pid,x.k))}</p>${P&&P.k==='sell'?rowsOf(P):''}${sellBtns(x.pid,x.k)}</section>`,more:S.slice(1).map(y=>ln(y,'Also sell')).join('')+(buys.length?`<button type="button" class="rmL" data-nm="${E(buys[0])}">${buys.length} to buy</button>`:'')+rest(K)}}
  if(A.length){const k=A[0],s=R.seen[k],t=sym(k);return {own:true,html:`<section data-k="ask" aria-label="Did you buy ${E(t)}"><h2 class="rmH">Did you buy ${E(t)}?${co(t)}</h2><p class="rmP">WOLF showed it on ${dayN(s.at)}. If you bought it, WOLF tells you when to sell.</p><button type="button" class="mlDo" data-ryes="${E(k)}">Yes, I bought it</button><button type="button" class="rmN rmBig" data-rask="${E(k)}">No</button></section>`,more:(buys.length?`<button type="button" class="rmL" data-nm="${E(buys[0])}">${buys.length} to buy</button>`:'')+rest(K)}}
  if(!K.length)return null;if(buys.length)return {own:false,html:'',more:rest(K)};
  const x=K[0],P=(plainOf(x.t)||{}).plan,one=x.k==='keep'&&P&&P.k==='keep'?`<h2 class="rmH">Keep ${E(x.t)}${co(x.t)}</h2><p class="rmP">Nothing to do now.</p>${rowsOf(P)}`:x.k==='later'?`<h2 class="rmH">You own ${E(x.t)}${co(x.t)}</h2>${later(x.pid,x)}${sellBtns(x.pid,'later')}`:`<h2 class="rmH">You own ${E(x.t)}${co(x.t)}</h2><p class="rmP">WOLF could not check it now. Look again later.</p>${P?rowsOf(P):''}`;
  return {own:true,html:`<section data-k="keep" aria-label="Your ${E(x.t)}">${one}</section>`,more:rest(K.slice(1))}}
document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('[data-rno],[data-ryes],[data-rask],[data-ron]');if(!c)return;e.preventDefault();e.stopPropagation();const d=c.dataset;
  if(d.rno){R.no[d.rno]={...(R.no[d.rno]||{}),[d.w]:1};save(true);again()}
  else if(d.ryes)askBought(d.ryes,'past');
  else if(d.rask){done(d.rask);skipBuy(d.rask);again()}else turnOn()},true);
function again(){const y=window.scrollY;render();window.scrollTo(0,y)}
function home(){try{again()}catch(e){__quiet(e)}}
// a tapped phone message: ?rem=<id>[&w=stop|price]. The question or the sale stands on top of Home
function tapped(id,w){const [k,t]=String(id).split('|'),I=ids(),p=k==='S'?Object.keys(I).find(x=>I[x].id===id):null,h={stop:'stop',price:'price',wolf:'rule'}[w];if(p&&h){R.hit[p]=h;save()}go('trade');if(simple())return;const q=k==='Q'&&asks().find(x=>ask(t,R.seen[x]).id===id);if(p)askSold(p);else if(q)askBought(q,'past')}
root.WREM=Object.assign(api,{list,top,shown,amOk,entries,ready,sig,sent,saved,form,add,mine,alarm,strip,tapped,turnOn,check,WHY,whyOf,later,sellBtns,get R(){return R}});
try{const u=new URLSearchParams(location.search),i=u.get('rem');if(i)tapped(i,u.get('w'))}catch(e){__quiet(e)}
})(typeof self!=='undefined'?self:this);
