// Own price alerts (29 Dec 2026): "tell me when NVDA is above 190 or below 170", from the page of every stock and coin.
// The engine half has existed since 15 Dec 2026 (price lines of the WOLF chart, engine/owncheck.py): the list lives on this phone (wt_lines) and on the push server under this phone only.
// This file is only the way in: one button on the page, one short sheet, one list. It never enters the record of WOLF's own alerts.
(function(){'use strict';
const W=window.WTL;if(!W)return;
const E=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>v>=1000?v.toLocaleString('en-US',{maximumFractionDigits:v>=10000?0:2}):v>=1?v.toFixed(2):String(+v.toPrecision(4));
const num=s=>{s=String(s||'').replace(/[\s\u00a0$]/g,'');if(/,\d{1,2}$/.test(s)&&!/\./.test(s))s=s.replace(',','.');return parseFloat(s.replace(/,/g,''))};
const on=()=>{try{return localStorage.getItem('wt_push')==='1'&&'Notification' in window&&Notification.permission==='granted'}catch(e){return false}};
const sym=()=>{try{return decodeURIComponent(location.hash.slice(1)).toUpperCase()}catch(e){return ''}};
const D$=(v,t)=>/^(\^?VIX|DXY|DX-Y\.NYB|US10Y|\^?TNX)$/.test(t||sym())?N(v):'$'+N(v);
const open=t=>W.all().filter(l=>(!t||l.t===t)&&!l.hit),far=l=>{const p=W.px(l.t);return p>0?Math.abs((l.lv/p-1)*100).toFixed(1)+'% away':''};
const row=(l,all)=>`<div class="alR"><span><b>${all?E(l.t)+' ':''}${l.lv>=l.b?'above':'below'} ${D$(l.lv,l.t)}</b><i>${l.hit?'reached '+new Date(l.hit).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})+' Oslo':far(l)}</i></span><button type="button" data-ald="${E(l.id)}" aria-label="Remove the alert for ${E(l.t)} ${l.lv>=l.b?'above':'below'} ${N(l.lv)}">Remove</button></div>`;
const list=(t,all)=>{const L=W.all().filter(l=>!t||l.t===t).sort((a,b)=>(a.hit?1:0)-(b.hit?1:0)||a.t.localeCompare(b.t)||a.lv-b.lv);return L.length?`<div class="alL">${L.map(l=>row(l,all)).join('')}</div>`:''};
const bell=()=>on()?'':`<button type="button" class="rmN alB" data-albell>Phone alerts are off. <u>Switch on</u></button>`;
function ask(t){const p=W.px(t);
  const m=sheet(`<div class="bgB alS" data-nofold><b class="bgH">Price alert for ${E(t)}</b>${p>0?`<p>Price now ${D$(p,t)}</p>`:'<p>No price for this name right now.</p>'}
   <label>Tell me when the price reaches<input id="alI" type="text" inputmode="decimal" autocomplete="off" placeholder="${p>0?N(p):''}"></label>
   <div class="alQ" role="group" aria-label="Quick choice">${[-10,-5,5,10].map(x=>`<button type="button" data-alq="${x}">${x>0?'+':'−'}${Math.abs(x)}%</button>`).join('')}</div>
   <p id="alT" role="status"></p><button type="button" class="mlDo" id="alY">Save alert</button><div id="alM">${list(t)}</div>${bell()}<button type="button" class="rmN" id="alX">Close</button></div>`);
  const q=i=>m.querySelector(i),I=q('#alI'),T=q('#alT'),px=()=>W.px(t);
  let asked=null;   // a price far from today's is asked about once (N19: 1,000,000 for NVDA was taken without a word)
  const tell=()=>{asked=null;const v=num(I.value),n=px();T.textContent=v>0&&n>0&&Math.abs(v/n-1)>=.0005?`${on()?'You get a message':'With phone alerts on, you get a message'} when ${t} ${v>n?'rises':'falls'} to ${D$(v,t)}, ${Math.abs((v/n-1)*100).toFixed(1)}% ${v>n?'above':'below'} now.`:''};
  I.oninput=tell;m.querySelectorAll('[data-alq]').forEach(b=>b.onclick=()=>{const n=px();if(n>0){I.value=+(n*(1+b.dataset.alq/100)).toPrecision(n>=1000?6:n>=1?5:4);tell()}});
  const save=()=>{const v=num(I.value),n0=px();if(v>0&&n0>0&&(v>n0*2||v<n0/2)&&asked!==v){T.textContent=`${D$(v,t)} is far from today\u2019s price of ${D$(n0,t)}. Is that right? Press Save alert once more to keep it.`;asked=v;return}const er=W.add(t,v);asked=null;if(er){T.textContent=v>0?er:'Type a price first.';return}I.value='';T.textContent=on()?'Saved. WOLF looks about every 5 minutes, also when the app is closed.':'Saved, but your phone cannot tell you yet.';q('#alM').innerHTML=list(t);if(!on()&&!q('#alS')){const y=q('#alY'),b=q('.alB'),s=document.createElement('button');y.className='rmN';y.textContent='Save another alert';if(b)b.hidden=true;s.type='button';s.id='alS';s.className='mlDo';s.dataset.albell='';s.textContent='Switch on phone alerts';T.after(s)}mark()};
  q('#alY').onclick=save;I.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save()}};q('#alX').onclick=()=>m.remove()}
// every alert of every name, from the bell
function all(){const L=W.all();sheet(`<div class="bgB alS" data-nofold><b class="bgH">My price alerts</b><p>${L.length?on()?'WOLF looks about every 5 minutes, also when the app is closed.':'Your phone cannot tell you yet. You see them only while WOLF is open.':'You have none yet. Open a stock or a coin and press Price alert.'}</p><div id="alM" data-all="1">${list('',true)}</div>${on()||!L.length?bell():'<button type="button" class="mlDo" data-albell>Switch on phone alerts</button>'}<button type="button" class="rmN" data-alx>Close</button></div>`)}
document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('[data-al],[data-ald],[data-alall],[data-alx],[data-albell]');if(!c)return;const d=c.dataset;
  if('al' in d){e.preventDefault();ask(d.al)}else if('alall' in d)all();else if('alx' in d)document.getElementById('sheet').remove();
  else if('albell' in d){const s=document.getElementById('sheet');if(s)s.remove();const b=document.getElementById('bell');if(window.WREM&&WREM.turnOn)WREM.turnOn();else if(b)b.click()}
  else{W.del(d.ald);const M=document.getElementById('alM');if(M)M.innerHTML=M.dataset.all?list('',true):list(sym());mark()}});
// the button stands beside the star on the page of a name; it says how many alerts wait there
function mark(){const s=document.querySelector('#view>.det>.symbar'),fv=document.getElementById('fv');if(!s||!fv||s.parentNode.classList.contains('gone'))return;const t=sym();if(!t)return;let b=document.getElementById('alB');if(!b){b=document.createElement('button');b.type='button';b.id='alB';b.className='chip';fv.before(b)}
  const n=open(t).length,x=n?`Price alert (${n})`:'Price alert';b.dataset.al=t;if(b.textContent!==x)b.textContent=x}
new MutationObserver(mark).observe(document.getElementById('view'),{childList:true});mark();
// the app is open and the price gets there: say it here too, once, and keep it in the list as reached
setInterval(()=>{if(document.hidden)return;for(const l of W.all()){if(l.hit)continue;const p=W.px(l.t),T=(window.PXT||{})[l.t];if(!(p>0)||!T||!(T.ts>l.at))continue;if(l.lv>=l.b?p>=l.lv:p<=l.lv){W.hit(l.id);if(window.wtToast)wtToast(`${l.t} reached ${N(l.lv)}. Price now ${N(p)}.`);mark()}}},3000);
window.WAL={ask,all,count:()=>open().length,row:()=>`<button type="button" class="alG" data-alall><span><b>My price alerts</b><i>${open().length||'none yet'}</i></span></button>`};
const st=document.createElement('style');st.textContent=`.symbar #alB{margin-inline-start:auto;margin-inline-end:8px}html.ml:not(#x):not(#y) .symbar #alB{border:1px solid color-mix(in srgb,var(--ink) 34%,transparent)!important;background:none!important;color:var(--ink)!important;border-radius:999px!important;padding:0 14px!important;min-height:44px;font-size:14px}
.alQ{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.alQ button,.alR button{min-height:44px;border:1px solid var(--line);border-radius:12px;background:var(--card2);color:var(--ink);font:600 15px/1 var(--ui);cursor:pointer}.alR button{padding:0 12px;font-size:14px}
.alR{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.alR span{flex:1;min-width:0}.alR b{display:block;font-size:16px;font-variant-numeric:tabular-nums}.alR i,.alG i{display:block;font-style:normal;font-size:14px;color:var(--mut)}#alT:empty,#alM:empty{display:none}
.alG{width:100%;min-height:52px;margin-top:12px;padding:8px 14px;text-align:start;border:1px solid var(--line);border-radius:14px;background:var(--card2);color:var(--ink);font:inherit;cursor:pointer}.alG b{font-size:16px}.alB{font-size:15px!important}`;document.head.appendChild(st);
})();
