/* WOLF "Moonlight" layout (23 Dec 2026): groups what the app already draws into sections, one section at a time.
   Nothing is removed or rewritten; every card is one tap away. See moon.css for the system and how to undo. */
(function(){'use strict';
const L=document.createElement('link');L.rel='stylesheet';L.href='moon.css?v='+BUILD;document.head.appendChild(L);document.documentElement.classList.add('ml');
const HOME=[['today','Today'],['market','Market'],['rules','Rules'],['record','My record']];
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
// The turns of the list as one line: left = bottom of the cycle, right = top. Green while it grows, coral while it declines (the words say it too).
function wave(card){if(!card)return;card.classList.add('mlGd');for(const r of card.querySelectorAll('.phR')){if(r.querySelector('.mlW'))continue;const up=/--up/.test(r.getAttribute('style')||''),x=up?24:76,C=['var(--dn)','var(--up)'],w=document.createElement('span');w.className='mlW';w.setAttribute('aria-hidden','true');
  w.innerHTML=`<svg class="w" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 0 C${x} 14 ${x} 34 ${x} 50" style="stroke:${C[up?0:1]}"/><path d="M${x} 50 C${x} 66 ${x} 86 50 100" style="stroke:${C[up?1:0]}"/></svg>${moon(up?0:.5,44)}`;
  const m=w.querySelector('.moon');m.style.left=x+'%';m.removeAttribute('aria-label');surface(m);r.appendChild(w)}}
// search: one icon in the header, on every page where the app has a search field. Keyboard users reach the field with Tab, which opens it too.
const showF=on=>{const f=document.getElementById('f'),b=document.getElementById('mlFind');f.classList.toggle('mlOn',on);if(b)b.setAttribute('aria-expanded',on)};
function find(){const f=document.getElementById('f'),h=document.querySelector('.hdr'),bell=document.getElementById('bell');if(!f||!h||!bell)return;let b=document.getElementById('mlFind');
  if(!b){b=document.createElement('button');b.type='button';b.id='mlFind';b.setAttribute('aria-label','Search a stock or a coin');b.setAttribute('aria-expanded','false');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';bell.before(b);
    b.onclick=()=>{const on=!f.classList.contains('mlOn');showF(on);if(on)document.getElementById('q').focus()};f.addEventListener('focusin',()=>showF(true));f.addEventListener('submit',()=>setTimeout(()=>{document.getElementById('q').blur();showF(false)},0))}
  b.style.display=getComputedStyle(f).display==='none'?'none':''}
function run(){busy=false;const v=document.getElementById('view'),w=document.querySelector('.wrap');if(!v||!w)return;
  const det=v.querySelector(':scope>.det'),home=!det&&!!v.querySelector(':scope>#mnStrip:not([hidden])');
  const list=det?[...det.children]:home?[...w.children,...v.children].filter(e=>e!==v):[];
  let bar=document.getElementById('mlTabs');
  find();
  if(!list.length){if(bar)bar.remove();document.querySelectorAll('[data-mz-off]').forEach(e=>{e.removeAttribute('data-mz-off');e.inert=false});return}
  if(det){det.classList.add('mlDet');surface(det.querySelector(':scope>h2 .symmn svg'));const p=det.querySelector(':scope>h2 [data-lp]');if(p){const n=p.textContent.length;p.style.setProperty('--px',(n>9?34:n>7?42:54)+'px')}
    const ph=det.querySelector('[data-ph]');wave(ph&&ph.closest('.sum'));const pw=ph&&ph.closest('.det>*');if(pw)pw.classList.add('mlGdW');det.querySelectorAll('.moonc .mnc svg').forEach(surface)}
  else{document.querySelectorAll('#mnStrip .mmI svg:not([aria-hidden])').forEach(surface);const h=document.querySelector('#mth .hmoon svg');if(h){h.closest('#mth').classList.add('mlHero');surface(h);const m=h.closest('.hmoon'),c=m.title+' · '+(h.getAttribute('aria-label')||'');if(m.dataset.cap!==c)m.dataset.cap=c}}
  const kind=det?'sym':'home',tabs=det?SYM:HOME,cur=tabs.some(t=>t[0]===pick[kind])?pick[kind]:tabs[0][0];
  if(bar&&bar.dataset.k!==kind){bar.remove();bar=null}
  if(!bar){bar=document.createElement('div');bar.id='mlTabs';bar.className='mlTabs';bar.dataset.k=kind;bar.setAttribute('role','group');bar.setAttribute('aria-label','Sections');
    bar.innerHTML=tabs.map(t=>`<button type="button" data-mt="${t[0]}">${t[1].replace('&','&amp;')}</button>`).join('')}
  if(det){const at=det.querySelector(':scope>h2');if(at&&at.nextSibling!==bar)at.after(bar)}else if(bar.parentNode!==v)v.appendChild(bar);
  for(const b of bar.children)b.setAttribute('aria-pressed',b.dataset.mt===cur);
  for(const e of list){if(e===bar)continue;const g=det?symGroup(e):homeGroup(e),off=!!g&&g!==cur;e.dataset.mg=g;e.toggleAttribute('data-mz-off',off);e.inert=off;
    if(det&&has(e,'ppass')&&!e.dataset.mlF){e.dataset.mlF=1;e.open=passOpen;e.addEventListener('toggle',()=>{passOpen=e.open})}
    if(!det){const o=e.id in ORD?ORD[e.id]:has(e,'hdr')?-41:has(e,'lvlrow')?-39:null;if(o!==null)e.style.order=o}}
  if(!det)bar.style.order=ORD.mlTabs}
const soon=()=>{if(!busy){busy=true;requestAnimationFrame(run)}};
function go(kind,g){pick[kind]=g;try{sessionStorage.setItem('wt_ml',JSON.stringify(pick))}catch(e){}run();try{tidyAll(document.getElementById('view'))}catch(e){}window.dispatchEvent(new Event('resize'))}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#mlTabs [data-mt]');if(!b)return;const bar=b.parentNode,h=bar.previousElementSibling,stuck=bar.dataset.k==='sym'&&h?h.getBoundingClientRect().bottom<60:scrollY>150;
  go(bar.dataset.k,b.dataset.mt);if(stuck){const t=bar.dataset.k==='sym'?h.getBoundingClientRect().bottom+scrollY-58:150;window.scrollTo(0,t)}});
// a button elsewhere in the app that jumps to a card opens its section first
const siv=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...a){const h=this.closest&&this.closest('[data-mz-off]'),bar=document.getElementById('mlTabs');if(h&&bar&&h.dataset.mg)go(bar.dataset.k,h.dataset.mg);return siv.apply(this,a)};
new MutationObserver(soon).observe(document.querySelector('.wrap')||document.body,{childList:true,subtree:true});soon();
})();
