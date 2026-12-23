/* WOLF "Moonlight" layout (23 Dec 2026): groups what the app already draws into sections, one section at a time.
   Nothing is removed or rewritten; every card is one tap away. See moon.css for the system and how to undo. */
(function(){'use strict';
const L=document.createElement('link');L.rel='stylesheet';L.href='moon.css?v='+BUILD;document.head.appendChild(L);document.documentElement.classList.add('ml');
// window.mlAll is set only by the browser tests that read whole pages: every section open on one long page
const ALL=!!window.mlAll;if(ALL)document.documentElement.classList.add('mlAll');
const HOME4=[['today','Today'],['market','Market'],['rules','Rules'],['record','My record']],HOME2=[['today','Today'],['more','More']];
const simple=()=>document.body.dataset.lv==='beg';
const SYM=[['answer','Answer'],['turns','Growth & Decline'],['chart','Chart'],['news','News']];
const ORD={lvb:-40,f:-38,mlTabs:-37,mtc:-36,mnStrip:-35,foot:41};
const pick={};try{Object.assign(pick,JSON.parse(sessionStorage.getItem('wt_ml')||'{}'))}catch(e){}
const has=(e,c)=>e.classList.contains(c),txt=e=>(e.textContent||'').trim().slice(0,60);
function homeGroup(e){const i=e.id;
  if(/^(mnStrip|mtc|dayHub|dfHome)$/.test(i)||/^Signals now/.test(txt(e)))return 'today';
  if(/^(mk|pack|homeMore|tape)$/.test(i)||/Watchlist · Crypto/.test(txt(e)))return 'market';
  if(/^(mdl|rare|tvw)$/.test(i))return 'rules';
  if(/^(pmem|rjrn|prac|den)$/.test(i))return 'record';
  return ''}
function symGroup(e){
  if(e.matches('.symbar,h2'))return '';
  if(/^(symNews|snews)$/.test(e.id)||/^\W*Company News/.test(txt(e)))return 'news';
  if(has(e,'mlbar'))return 'chart';
  if(has(e,'moonc')||e.id==='symImp')return 'answer';
  if(e.querySelector('[data-ph]')||/Signal history|Cycle research|^PRIME/.test(txt(e))||e.id==='past')return 'turns';
  if(e.id==='wcBox'||has(e,'tfg')||e.matches('a.chip')||e.querySelector('[data-c]')||/Levels around/.test(txt(e)))return 'chart';
  return 'answer'}
let busy=false,passOpen=false,nid=0;
const NS='http://www.w3.org/2000/svg';
// Paint only: a lunar surface on the lit part. The lit shape (the reading) stays exactly as the app drew it.
function surface(svg){if(!svg||has(svg,'mlMoon'))return;const lit=svg.querySelector('path');if(!lit)return;svg.classList.add('mlMoon');const s=svg.viewBox.baseVal.width||32,c=s/2,id='mlc'+(++nid),g=document.createElementNS(NS,'g');
  g.innerHTML=`<defs><clipPath id="${id}"><path d="${lit.getAttribute('d')}"/></clipPath><radialGradient id="${id}g" cx="58%" cy="36%" r="72%"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#2a1500" stop-opacity=".5"/></radialGradient><filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${s*.014}"/></filter></defs><g clip-path="url(#${id})"><g filter="url(#${id}b)" fill="#4a2f08" opacity=".26">`
   +[[.34,.33,.13,.1],[.47,.25,.1,.07],[.61,.42,.12,.1],[.7,.58,.09,.11],[.3,.55,.08,.11],[.42,.66,.06,.05],[.56,.78,.035,.03],[.73,.3,.05,.06],[.52,.55,.04,.035]].map(q=>`<ellipse cx="${q[0]*s}" cy="${q[1]*s}" rx="${q[2]*s}" ry="${q[3]*s}"/>`).join('')
   +`</g><circle cx="${c}" cy="${c}" r="${c-1}" fill="url(#${id}g)"/></g>`;svg.appendChild(g)}
// The turns of the list as one line. The moon is this timeframe's cycle (left, dark = its bottom; right, full = its top).
// The line has the colour of the row it comes from, so it always says the same as the words: green up, coral down, grey flat.
function wave(card){if(!card)return;card.classList.add('mlGd');let before='';for(const r of card.querySelectorAll('.phR')){const up=r.dataset.g==='1',c=(/--(up|dn|mut)/.exec(r.getAttribute('style')||'')||[])[1]||'mut',x=up?24:76;
  if(!r.querySelector('.mlW')){const w=document.createElement('span');w.className='mlW';w.setAttribute('aria-hidden','true');
   w.innerHTML=`<svg class="w" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 0 C${x} 14 ${x} 34 ${x} 50" style="stroke:var(--${before||(up?'dn':'up')})"/><path d="M${x} 50 C${x} 66 ${x} 86 50 100" style="stroke:var(--${c})"/></svg>${moon(up?0:.5,44)}`;
   const m=w.querySelector('.moon');m.style.left=x+'%';m.removeAttribute('aria-label');surface(m);r.appendChild(w)}before=c}}
// search: one icon in the header, on every page where the app has a search field. Keyboard users reach the field with Tab, which opens it too.
const showF=on=>{const f=document.getElementById('f'),b=document.getElementById('mlFind');f.classList.toggle('mlOn',on);if(b)b.setAttribute('aria-expanded',on)};
function find(){const f=document.getElementById('f'),h=document.querySelector('.hdr'),bell=document.getElementById('bell');if(!f||!h||!bell)return;let b=document.getElementById('mlFind');
  if(!b){b=document.createElement('button');b.type='button';b.id='mlFind';b.setAttribute('aria-label','Search a stock or a coin');b.setAttribute('aria-expanded','false');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';bell.before(b);
    b.onclick=()=>{const on=!f.classList.contains('mlOn');showF(on);if(on)document.getElementById('q').focus()};f.addEventListener('focusin',()=>showF(true));f.addEventListener('submit',()=>setTimeout(()=>{document.getElementById('q').blur();showF(false)},0))}
  b.style.display=getComputedStyle(f).display==='none'?'none':''}
// side notes on a stock page start closed: the title stays, one tap opens the rest (remembered while the app is open)
let OPEN=new Set();try{OPEN=new Set(JSON.parse(sessionStorage.getItem('wt_mlopen')||'[]'))}catch(e){}
function shut(e){if(ALL)return;const c=e.matches('.sum')?e:e.querySelector(':scope>.sum');if(!c||c.tagName==='DETAILS'||c.querySelector(':scope>.mlOpen'))return;const h=c.firstElementChild;if(!h)return;const k=e.id||txt(h).replace(/\W+/g,' ').trim().slice(0,14),b=document.createElement('button');
  b.type='button';b.className='mlOpen';b.setAttribute('aria-label',(txt(h)||'Section')+': show or hide');const set=()=>{const on=OPEN.has(k);c.classList.toggle('mlShut',!on);b.setAttribute('aria-expanded',on)};
  b.onclick=()=>{OPEN.has(k)?OPEN.delete(k):OPEN.add(k);try{sessionStorage.setItem('wt_mlopen',JSON.stringify([...OPEN]))}catch(x){}set();window.dispatchEvent(new Event('resize'))};c.classList.add('mlFold');c.prepend(b);set()}
// ideas under the answer. One you can act on now (.limL.ok) is clear and leads with the way to buy; one that waits is quiet.
// Both stay short: name, state, price, stop and the money at risk. The rest opens with one tap.
function ideas(){if(ALL)return;for(const c of document.querySelectorAll('#mtb .bc[data-card]')){const n=c.querySelector(':scope>[data-nums]'),lim=c.querySelector('.limL'),rdy=lim?has(lim,'ok'):!!c.querySelector('.pill.buy'),wait=!rdy&&!!lim;
  c.classList.toggle('mlWait',wait);c.classList.toggle('mlRdy',rdy);
  const br=c.querySelector(':scope>a[data-out],:scope>[data-brkpick]'),at=c.querySelector(':scope>[data-lim]')||c.firstElementChild;
  if(br){br.classList.toggle('mlCta',rdy);if(rdy&&at&&at.nextElementSibling!==br)at.after(br)}
  let b=c.querySelector(':scope>.mlDt');if(!n){if(b)b.remove();c.classList.remove('mlSh');continue}if(b)continue;const k='bc-'+c.dataset.card;b=document.createElement('button');b.type='button';b.className='mlDt';
  const set=()=>{const on=OPEN.has(k);c.classList.toggle('mlSh',!on);b.setAttribute('aria-expanded',on);b.textContent=on?'Less':'Why, size and details'};b.onclick=()=>{OPEN.has(k)?OPEN.delete(k):OPEN.add(k);set()};n.after(b);set()}}
// the moment there is something to do keeps the same calm face: the moon, one sentence, one gold button
const names=q=>[...new Set([...document.querySelectorAll(q)].map(c=>c.dataset.card.split('|')[0]))];
function hero(){const m=document.getElementById('mth');if(!m||!has(m,'mlAct'))return;const b=m.querySelector('b'),se=names('#mtb .sc[data-card]'),by=names('#mtb .bc.mlRdy'),l=se.length?se:by,v=se.length?'Sell':'Buy';
  const t=!l.length?'':l.length===1?`${v} ${l[0]}?`:l.length===2?`${v} ${l[0]} or ${l[1]}?`:`${l.length} to ${v.toLowerCase()} now`;m.dataset.go=!l.length?'':se.length?(l.length===1?`See the ${l[0]} sale`:'See what to sell'):l.length===1?`See the ${l[0]} plan`:`See the ${l.length} plans`;
  if(b&&t&&b.textContent!==t)b.textContent=t}
// Simple speaks plain English: the same facts and numbers, without the trader's shorthand. Advanced and Pro keep every term.
const PLAIN=[[/\s*\(≤\s*[−-]\d+(?:\.\d+)?σ\)/g,''],[/Crossed (above|below) σ2/g,(m,a)=>'Very strong move '+(a==='above'?'up':'down')],[/Crossed (above|below) σ1/g,(m,a)=>'Strong move '+(a==='above'?'up':'down')],
 [/The line moved beyond σ1\.?/g,'The line moved further than usual.'],[/Moon and σ/g,'Moon'],[/σ zone/g,'stretch'],[/,?\s*\(?[+−-]?\d+(?:\.\d+)?σ\)?/g,''],
 [/Regular bullish divergence/g,'Sign of a turn up'],[/Regular bearish divergence/g,'Sign of a turn down'],[/Hidden bullish divergence/g,'Sign the rise may go on'],[/Hidden bearish divergence/g,'Sign the fall may go on'],[/divergences/g,'turn signs'],[/divergence/g,'turn sign'],
 [/EMA 200/g,'200-day average'],[/EMA (\d+)/g,'$1-candle average'],[/\bEMA\b/g,'Averages'],
 [/RSI\(2\)/g,'2-day momentum score'],[/RSI \(daily\)/g,'Momentum score (daily)'],[/\bRSI\b/g,'momentum score'],[/\bMACD\b/g,'momentum trend']];
const JARGON=/σ|RSI|EMA|MACD|ivergence/;
function plain(root){if(ALL||!simple()||!root)return;if(root.nodeType===3){say(root);return}if(root.nodeType!==1||/^(SCRIPT|STYLE|INPUT|TEXTAREA)$/.test(root.tagName))return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())say(n)}
function say(n){const d=n.data;if(!JARGON.test(d))return;if(n.parentNode&&n.parentNode.closest&&n.parentNode.closest('svg[data-cx]'))return;   // owner, 23 Dec 2026: her Cycle and Momentum charts stay as they were, scale and labels included
 let t=d;for(const [r,f] of PLAIN)t=t.replace(r,f);
  t=t.replace(/(^|[.:·]\s+|^\s*\d+[hmDWM]\s+)(momentum (?:score|trend))/g,(m,a,b)=>a+b[0].toUpperCase()+b.slice(1));if(t!==d)n.data=t;const e=n.parentNode;if(e&&e.tagName==='text'&&d==='MACD'){const x=e.nextElementSibling;if(x&&x.textContent==='signal')x.setAttribute('x',104)}}
// the money question never sits in the middle of Home: one quiet line there, the question itself on a full screen
let askOpen=false;
function ask(v){const a=document.getElementById('asst'),on=!ALL&&a&&has(a,'ask');let r=document.getElementById('mlAsk');
  if(!on){if(r)r.remove();askOpen=false;if(a)a.classList.remove('mlFull');document.documentElement.classList.remove('mlLock');return}
  if(!r){r=document.createElement('button');r.type='button';r.id='mlAsk';r.className='mlLine';r.innerHTML='<span>Set my money<small>WOLF then sizes every idea for you</small></span>';r.onclick=()=>{askOpen=true;ask();const i=document.getElementById('asA');if(i)i.focus()}}
  if(a.previousElementSibling!==r)a.before(r);r.dataset.mg=a.dataset.mg||'';r.toggleAttribute('data-mz-off',a.hasAttribute('data-mz-off'));
  a.classList.toggle('mlFull',askOpen);a.classList.toggle('mlHide',!askOpen);document.documentElement.classList.toggle('mlLock',askOpen);
  if(askOpen&&!a.querySelector('.mlX')){const x=document.createElement('button');x.type='button';x.className='mlX';x.setAttribute('aria-label','Close');x.textContent='Close';x.onclick=()=>{askOpen=false;ask()};a.prepend(x)}}
// a closed line answers before it is opened: its few words (a date, a count, a direction) stand under the title. Read from the card itself, nothing is calculated here.
const one=(c,q)=>{const e=c.querySelector(q);return e?e.textContent.replace(/\s+/g,' ').trim():''};
function answer(c,t){
  if(has(c,'moonc'))return one(c,'.mns');
  if(c.id==='past')return one(c,'.ptS').replace(/\.$/,'');
  if(c.id==='symWhere')return one(c,'.whS').replace(/^[^A-Za-z]+/,'').replace(/\.$/,'');
  if(/^Chance:/.test(t)){const u=[...c.querySelectorAll('div')].map(e=>e.textContent.trim()).filter(x=>/^[▲▼] ?\d+%$/.test(x));return u.length===2?u.join(' · ')+' · '+one(c,'.mut.fdH'):''}
  if(/^Earnings/.test(t))return one(c,'.fdH').replace(/\s*:\s*/,' ').replace(/(\d{4})-(\d\d)-(\d\d)/,(m,y,mo,d)=>new Date(Date.UTC(+y,mo-1,+d)).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).replace(',',''));
  if(/^Insiders/.test(t)){const g=[...c.querySelectorAll('.ogrid>div')].map(e=>one(e,'.mut')+' '+one(e,'b'));return g.slice(0,2).join(' · ')}
  if(/^Ownership/.test(t)){const g=[...c.querySelectorAll('.ogrid>div')].map(e=>[one(e,'.mut'),one(e,'b')]),f=k=>(g.find(x=>x[0]===k)||[])[1];return [f('Analysts')&&'Analysts: '+f('Analysts'),f('Avg price target')&&'target '+f('Avg price target')].filter(Boolean).join(' · ')}
  if(/^News/.test(t)){const n=c.querySelectorAll('a.nrow').length,m=one(c,'a.nrow .mut').split('·').pop().trim();return n?`${n} headline${n>1?'s':''} · newest ${m} ago`:''}
  return ''}
function hints(v){if(ALL)return;for(const c of v.querySelectorAll('.sum')){if(c.closest('[data-mz-off]')||c.parentNode.closest('.sum'))continue;const h=c.querySelector(':scope>b[data-fd],:scope>.mnh,:scope>.ptH,:scope>b:first-of-type');if(!h)continue;const t=txt(h).replace(/^[^A-Za-z]+/,''),a=answer(c,t);let e=c.querySelector(':scope>.mlH');
  if(!a){if(e)e.remove();continue}if(!e){e=document.createElement('div');e.className='mlH';h.after(e)}if(e.textContent!==a)e.textContent=a}}
// the watchlist: the row that needs you comes first; today's move stands under the price (same source as the market moons on Home)
// One way to write a day on the Company page: "Wed 24 Feb 2027" in the closed line and in the opened tables alike (display only; the app's own text is 2027-02-24)
const DAY=/(\d{4})-(\d\d)-(\d\d)/g,dayS=(m,y,mo,d)=>new Date(Date.UTC(+y,mo-1,+d)).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).replace(',','');
function days(v){if(ALL||document.body.dataset.pg!=='company')return;const w=document.createTreeWalker(v,4);let n;while(n=w.nextNode()){if(n.nodeValue.length>9&&DAY.test(n.nodeValue)){DAY.lastIndex=0;n.nodeValue=n.nodeValue.replace(DAY,dayS)}DAY.lastIndex=0}}
// The timeframe editor is one choice for the whole app, but the Cycle and Momentum charts have no data for some timeframes (10m, 2h, 3h on stocks): say so where they are picked, so a tap never looks like it did nothing
function tfNote(v){if(ALL)return;for(const e of v.querySelectorAll('.tfE')){if(e.closest('#wcBox')||e.querySelector('.mlTfN'))continue;let tf=null;try{const t=decodeURIComponent(location.hash.slice(1)).split('/').pop();tf=((window.__wt.D.items||{})[t]||{}).tf}catch(x){}if(!tf)continue;
  const no=[...e.querySelectorAll('[data-tfsel]')].map(b=>b.dataset.tfsel).filter(f=>f!=='*'&&!tf[f]);if(!no.length)continue;const d=document.createElement('div');d.className='mlTfN';d.textContent=no.join(', ')+': on the candle chart (WOLF chart) only. The Cycle and Momentum charts have no data for '+(no.length>1?'them':'it')+'.';e.appendChild(d)}}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-tfed],[data-tfsel]'))setTimeout(()=>{const v=document.getElementById('view');if(v)tfNote(v)},0)});
function watch(v){if(ALL||document.body.dataset.pg!=='watch')return;let c=null;try{c=mmCtx()}catch(e){}
  for(const r of v.querySelectorAll('.row.srow[data-t]')){const px=r.querySelector('.px');if(!px||!c)continue;const k=r.dataset.t,coin=!!(window.CR&&window.CR[k]);let m=null;try{m=coin?(k==='BTC'?mmCard({k},c):window.coin24?window.coin24(k):null):mmStock(k,c)}catch(e){}let e=r.querySelector('.mlMv');
    const okm=m&&m.ch!=null&&isFinite(m.ch)&&m.st!=='old',up=okm&&m.ch>=0,t=okm?(up?'\u2191 +':'\u2193 \u2212')+Math.abs(m.ch).toFixed(2)+'%'+(coin?' in 24 h':m.st==='pre'?' before the open':m.st==='close'?' at the close':' today'):coin?'no 24 h move yet':'no close to compare yet';
    if(!e){e=document.createElement('span');e.className='mlMv';px.after(e)}e.style.color=okm?(up?'var(--up)':'var(--dn)'):'var(--mut)';if(e.textContent!==t)e.textContent=t}}
// one obvious thing to tap under the answer
function cta(){const m=document.getElementById('mth');
  if(m&&has(m,'mlHero')){const on=has(m,'open');m.classList.toggle('mlOpn',on);const n=(window.WOLFST||{}).wait||0,t=on?'Close':m.dataset.go?m.dataset.go:n?`See the ${n===1?'one':n} WOLF is watching`:'See my list';let s=m.querySelector('.mlCta');if(!s){s=document.createElement('span');s.className='mlCta';m.appendChild(s)}if(s.textContent!==t)s.textContent=t}
  const a=document.querySelector('.mlDet>.actcard');
  if(a&&!a.querySelector('.mlCta,button.go,.pri')&&document.querySelector('[data-ph]')){const b=document.createElement('button');b.type='button';b.className='mlCta';b.textContent='When could it turn?';b.onclick=()=>go('sym','turns');a.appendChild(b)}}
const TITLES={sig:'Signals'};
function pages(v){const t=TITLES[document.body.dataset.pg];if(t&&v.firstElementChild&&!v.querySelector(':scope>.mlTitle')){const h=document.createElement('h2');h.className='mlTitle';h.textContent=t;v.prepend(h)}
  if(document.body.dataset.pg==='sig'&&!ALL)sigTop(v);
  v.querySelectorAll('.row svg.moon,h2 .symmn svg').forEach(surface);calm(v);hints(v);watch(v);days(v);tfNote(v)}
// Signals answers first, from the same list as Home: what there is to do now. Then the running signals, open.
function sigTop(v){const f=v.querySelector(':scope>details[data-fold=open]'),h=v.querySelector(':scope>.mlTitle');if(!f||!h)return;let S=window.WOLFST;try{if(S&&typeof todayBuys==='function')S=Object.assign({},S,{ready:todayBuys().length})}catch(e){}
  if(!f.dataset.mlD){f.dataset.mlD=1;let k=null;try{k=localStorage.getItem('wt_f_open')}catch(e){}if(k==null)f.open=true}
  let a=v.querySelector(':scope>.mlAns');if(!S){if(a)a.remove();return}const n=S.ready||0,t=S.sell?`${S.sell} to sell now`:n?`${n} to buy now`:'Nothing to buy now',u=S.sell||n?'The plan with price, stop and risk is on Home.':S.wait?`${S.wait===1?'One idea waits':S.wait+' ideas wait'} for the right price or the market open.`:'WOLF waits for a set-up that passed its tests.';
  const k=t+u;if(a&&a.dataset.k===k)return;if(!a){a=document.createElement('div');a.className='mlAns';h.after(a)}a.dataset.k=k;a.innerHTML=`<b></b><span></span>`;a.firstChild.textContent=t;a.lastChild.textContent=u;
  if(S.sell||n){const b=document.createElement('button');b.type='button';b.className='mlCta';b.textContent=S.sell?'See what to sell':n===1?'See the plan':`See the ${n} plans`;b.onclick=()=>{try{window.TDOU=1}catch(e){}window.go&&window.go('trade')};a.appendChild(b)}}
// headings are words: the small picture in front of them goes, the words stay
function calm(v){for(const h of v.querySelectorAll('.sum>b[data-fd],.sum>b:first-child,details>summary')){if(h.dataset.mlC)continue;let n=h.firstChild;while(n&&n.nodeType===1&&n.classList.contains('emw'))n=n.firstChild;if(!n)continue;h.dataset.mlC=1;
  if(n.nodeType===1&&n.tagName==='svg'&&!has(n,'moon'))n.classList.add('mlI');else if(n.nodeType===3){const t=n.data.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u,'');if(t!==n.data&&(t||n.nextSibling))n.data=t;const s=n.nextSibling;if(!t&&s&&s.tagName==='svg')s.classList.add('mlI')}}}
function run(){busy=false;const v=document.getElementById('view'),w=document.querySelector('.wrap');if(!v||!w)return;plain(w);
  const det=v.querySelector(':scope>.det'),home=!det&&!!v.querySelector(':scope>#mnStrip:not([hidden])');
  const list=det?[...det.children]:home?[...w.children,...v.children].filter(e=>e!==v):[];
  let bar=document.getElementById('mlTabs');
  find();
  if(!list.length){pages(v);if(bar)bar.remove();document.querySelectorAll('[data-mz-off]').forEach(e=>{e.removeAttribute('data-mz-off');e.inert=false});return}
  if(det){det.classList.add('mlDet');surface(det.querySelector(':scope>h2 .symmn svg'));const p=det.querySelector(':scope>h2 [data-lp]');if(p){const n=p.textContent.length;p.style.setProperty('--px',(n>9?34:n>7?42:54)+'px')}
    const ph=det.querySelector('[data-ph]');wave(ph&&ph.closest('.sum'));const pw=ph&&ph.closest('.det>*');if(pw)pw.classList.add('mlGdW');det.querySelectorAll('.moonc svg.moon,.ppass>summary svg').forEach(surface)}
  else{document.querySelectorAll('#mnStrip .mmI svg:not([aria-hidden])').forEach(surface);const mg=document.querySelector('#mnStrip .mmG');if(mg&&!ALL&&!(mg.nextElementSibling&&has(mg.nextElementSibling,'mlKey'))){const k=document.createElement('p');k.className='mlKey';k.textContent='The moon shows where each cycle stands, not today\u2019s move: dark = at its bottom, full = at its top.';mg.after(k)}const mt=document.getElementById('mth'),bw=mt&&mt.querySelector('.bellw');
    if(bw&&!ALL&&!mt.querySelector('.hmoon')&&typeof moonOf==='function'){const sv=moonOf('SPY',44,'1d');if(sv){const sp=document.createElement('span');sp.className='hmoon';sp.title='Market cycle: S&P 500, daily';sp.innerHTML=sv;bw.before(sp);mt.classList.add('mlAct')}}
    const h=document.querySelector('#mth .hmoon svg');if(h){h.closest('#mth').classList.add('mlHero');surface(h);const m=h.closest('.hmoon'),c=m.title+' · '+(h.getAttribute('aria-label')||'');if(m.dataset.cap!==c)m.dataset.cap=c}}
  const kind=det?'sym':'home',tabs=det?SYM:simple()?HOME2:HOME4,cur=tabs.some(t=>t[0]===pick[kind])?pick[kind]:tabs[0][0];
  const wide=matchMedia('(min-width:1100px)').matches;v.dataset.mlCur=cur;
  if(bar&&(bar.dataset.k!==kind||bar.children.length!==tabs.length)){bar.remove();bar=null}
  if(!bar){bar=document.createElement('div');bar.id='mlTabs';bar.className='mlTabs';bar.dataset.k=kind;bar.setAttribute('role','group');bar.setAttribute('aria-label','Sections');
    bar.innerHTML=tabs.map(t=>`<button type="button" data-mt="${t[0]}">${t[1].replace('&','&amp;')}</button>`).join('')}
  if(det){const at=det.querySelector(':scope>h2');if(at&&at.nextSibling!==bar)at.after(bar)}else if(bar.parentNode!==v)v.appendChild(bar);
  for(const b of bar.children)b.setAttribute('aria-pressed',b.dataset.mt===cur);
  for(const e of list){if(e===bar)continue;let g=det?symGroup(e):homeGroup(e);if(det&&wide&&e.id==='wcBox')g='';if(!det&&simple()&&g&&g!=='today')g='more';const off=!ALL&&!!g&&g!==cur;e.dataset.mg=g;if(det?e.id==='past'||e.id==='dfile'||has(e,'moonc')||/Signal history|Cycle research|Chance:/.test(txt(e)):simple()&&/^(pack|rare|pmem|rjrn|mdl)$/.test(e.id))shut(e);e.toggleAttribute('data-mz-off',off);e.inert=off;
    if(det&&has(e,'ppass')&&!e.dataset.mlF){e.dataset.mlF=1;e.open=ALL||passOpen;e.addEventListener('toggle',()=>{passOpen=e.open})}
    if(!det){const o=e.id in ORD?ORD[e.id]:has(e,'hdr')?-41:has(e,'lvlrow')?-39:null;if(o!==null)e.style.order=o}}
  if(!det){bar.style.order=ORD.mlTabs;ask();const d=document.getElementById('dayHub');if(d&&!ALL&&!d.dataset.mlD){d.dataset.mlD=1;let k=null;try{k=localStorage.getItem('wt_day_'+(document.body.dataset.lv||'beg'))}catch(e){}if(k==null)d.open=false}}ideas();hero();cta();calm(v);hints(v)}
const soon=()=>{if(!busy){busy=true;requestAnimationFrame(run)}};
function go(kind,g){pick[kind]=g;try{sessionStorage.setItem('wt_ml',JSON.stringify(pick))}catch(e){}run();try{tidyAll(document.getElementById('view'))}catch(e){}window.dispatchEvent(new Event('resize'))}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#mlTabs [data-mt]');if(!b)return;const bar=b.parentNode,h=bar.previousElementSibling,stuck=bar.dataset.k==='sym'&&h?h.getBoundingClientRect().bottom<60:scrollY>150;
  go(bar.dataset.k,b.dataset.mt);if(stuck){const t=bar.dataset.k==='sym'?h.getBoundingClientRect().bottom+scrollY-58:150;window.scrollTo(0,t)}});
// a button elsewhere in the app that jumps to a card opens its section first
const siv=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...a){const h=this.closest&&this.closest('[data-mz-off]'),bar=document.getElementById('mlTabs');if(h&&bar&&h.dataset.mg)go(bar.dataset.k,h.dataset.mg);return siv.apply(this,a)};
// a redrawn page is laid out before it is painted (no flash, no jump); small live updates wait for the next frame
const mo=new MutationObserver(l=>{const v=document.getElementById('view');if(l.some(m=>m.target===v||m.target===v.parentNode||has(m.target,'det')||m.target.id==='past')){run();mo.takeRecords()}else soon()});   // #past fills itself after its file arrives: laid out at once, so its closed line has its sentence without waiting for a frame
mo.observe(document.querySelector('.wrap')||document.body,{childList:true,subtree:true});soon();
new MutationObserver(l=>{if(ALL)return;const v=document.getElementById('view');if(v&&v.querySelector('.tfE:not(:has(.mlTfN))'))tfNote(v);if(!simple())return;for(const m of l)for(const n of m.addedNodes)plain(n)}).observe(document.body,{childList:true,subtree:true});
})();
