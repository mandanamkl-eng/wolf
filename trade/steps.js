// The next step on Home (way 1, chosen by the owner on 30 Dec 2026: "now you are here to tell me what to do, but what does somebody do who does not know?").
// One question at a time, in plain words: which broker, what you own, alerts on the phone. It is answered right there, can be skipped, and is gone when it is done.
// It takes the place of the add button and the line about alerts, so Home does not get fuller. A skipped step is not asked again on this phone; the button and the line then stand there as before.
(function(root){
const DONE='wt_steps',ALL=['broker','own','alerts'];
// what is still open, in order. s = {broker,own,alerts: already done, skip: [...], trade: a WOLF trade is open}. With an open WOLF trade the reminder to sell comes first
function open(s){const L=ALL.filter(k=>!s[k]&&!s.skip.includes(k));return s.trade&&L.includes('alerts')?['alerts',...L.filter(k=>k!=='alerts')]:L}
const api={open};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const X=root.WREMX;if(!X)return;const E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},skips=()=>(get(DONE)||'').split(',').filter(Boolean);
const skip=k=>{const L=skips();if(!L.includes(k))try{localStorage.setItem(DONE,L.concat(k).join(','))}catch(e){__quiet(e)}},alertsOn=()=>get('wt_push')==='1'&&'Notification' in root&&Notification.permission==='granted';
const state=()=>{const P=Object.values(X.POS).filter(Boolean);return {broker:!root.WFEES||!!WFEES.me()||get('wt_broker_none')==='1',own:P.length>0,alerts:alertsOn(),skip:skips(),trade:P.some(o=>!o.own)}};
let said='';   // the broker that was chosen a moment ago, with the way to its fees
const card={
  broker:()=>['Which broker do you use?','The place where you buy shares or coins. WOLF then counts its fees for you.',`<div class="bgK" role="group" aria-label="Your broker">${Object.keys(WFEES.BR).map(b=>`<button type="button" data-sb="${b}">${E(WFEES.BR[b].n)}</button>`).join('')}<button type="button" data-sb="">Another</button></div>`,'I have none yet'],
  own:()=>['Do you own a stock or a coin?','Adding it buys nothing. WOLF only watches it for you.','<button type="button" class="mlDo" data-tok="add" data-sg="own">Yes, add it</button>','No, nothing yet'],
  alerts:()=>[state().trade?'Do you want your phone to remind you to sell?':'Do you want alerts on your phone?','You get a message when there is something to look at, also when WOLF is closed.','<button type="button" class="mlDo" data-sg="alerts">Yes, switch them on</button>','Not now']};
function home(){const c=document.getElementById('mtc'),m=document.getElementById('mth');if(!c||!m)return;let r=c.querySelector(':scope>.stp');
  // never beside a Buy, a Sell or a trade to look after: that is then the next step
  const on=!root.mlAll&&document.body.dataset.pg==='trade'&&m.dataset.sg==='wait'&&!c.querySelector(':scope>.mlHp')&&!m.querySelector('.wtR'),L=on?open(state()):[];
  c.toggleAttribute('data-stp',!!L.length);if(!L.length){if(r)r.remove();return}
  const k=L[0],[h,p,b,no]=card[k](),n=ALL.length-L.length+1,t=`${said&&k!=='broker'?`<p class="stpS" role="status">Saved: ${E(said)}. <button type="button" data-wfee="stock">See its fees</button></p>`:''}<small>Step ${n} of ${ALL.length}</small><h2>${h}</h2><p>${p}</p>${b}<button type="button" class="rmN" data-sno="${k}">${no}</button>`;
  if(!r){r=document.createElement('section');r.className='stp';r.setAttribute('data-nofold','');r.setAttribute('aria-label','Your next step');r.addEventListener('click',tap)}
  const at=c.querySelector(':scope>.mlSl')||c.querySelector(':scope>.qdy')||m;if(r.previousElementSibling!==at)at.after(r);if(r.dataset.h!==t){r.dataset.h=t;r.innerHTML=t}}
function tap(e){const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('sb' in d){WFEES.pick(d.sb);said=d.sb?WFEES.BR[d.sb].n:'';const y=root.scrollY;X.render();root.scrollTo(0,y)}
  else if('sno' in d){skip(d.sno);said=''}else if(d.sg==='own'){if(root.WREM)WREM.add()}else if(d.sg==='alerts'){if(root.WREM)WREM.turnOn()}else return;
  home();const f=document.querySelector('.stp h2');if(f&&!document.getElementById('sheet')){f.tabIndex=-1;f.focus({preventScroll:true})}}
root.WSTEP=Object.assign(api,{home,skip});home();setInterval(()=>{if(!document.hidden)home()},3e4);
})(typeof window!=='undefined'?window:globalThis);
