// WOLF Simple, the quiet days (owner, 28 Dec 2026): a falling day explained with facts, and the week in the reader's own money. Says only what the data shows; never that a fall will end.
(function(root){
// how often the S&P 500 closed that much lower in one day: 9,067 trading days, 1990 to 2025 (36 years), [fall in %, days]
const FALLS=[[2,324],[3,107],[4,45],[5,22],[7,7]],YEARS=36;
function fall(ch){if(!(ch<=-2))return null;const [x,n]=FALLS.filter(f=>-ch>=f[0]).pop(),y=n/YEARS;return {x,n,say:y>=1.5?`about ${Math.round(y)} times a year`:y>=.95?'about once a year':`${n} times in ${YEARS} years`}}
// fee may also be a function: buy and sale of one trade at the reader's broker (fees.js), null = not known
// the week in money. done = finished trades {ts, pnl, r}, fee = the broker's fee for one buy or sale (null = not known). A trade without an amount is counted, never guessed
function week(done,from,to,fee){const L=done.filter(d=>d.ts>=from&&d.ts<to),M=L.filter(d=>d.pnl!=null&&isFinite(d.pnl)),gross=M.reduce((a,d)=>a+d.pnl,0),one=typeof fee==='function'?M.map(fee):null,fees=one?(one.some(x=>x===null)?null:one.reduce((a,x)=>a+x,0)):fee>=0&&fee!==null?2*fee*M.length:null;return {n:L.length,won:L.filter(d=>d.r>0).length,lost:L.filter(d=>d.r<=0).length,noAmt:L.length-M.length,money:M.length,gross,fees,net:fees===null?null:gross-fees}}
// Monday 00:00 of the week to show; until Monday 09:00 that is still the week before. ready = the week is over (from Friday 22:00)
function span(now){const d=new Date(now),wd=(d.getDay()+6)%7,s=new Date(d.getFullYear(),d.getMonth(),d.getDate()-wd),early=wd===0&&d.getHours()<9;if(early)s.setDate(s.getDate()-7);const e=new Date(s);e.setDate(e.getDate()+7);return {from:+s,to:+e,ready:early||wd>4||wd===4&&d.getHours()>=22}}
const api={fall,week,span,FALLS,YEARS};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const X=root.WREMX;if(!X)return;let R=null;   // remind.js may load after this file: looked up when Home is drawn
const E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),sg=v=>(v>0?'+':'')+X.money(v),pc=v=>Math.abs(v).toFixed(1)+'%',own=()=>Object.values(X.POS).some(o=>o&&!o.own);
const fee=()=>X.fee(),tripFee=d=>{const W=root.WFEES,c=W&&d.amt>0&&d.t?W.calc(W.kindOf(d.t),d.amt):null;return c?c.both:null},feeFor=()=>root.WFEES&&(root.WFEES.me()||localStorage.getItem('wt_feecoin'))?tripFee:fee();
function fallText(){const m=X.spy();if(!m||!m.ok)return null;const f=fall(m.ch);if(!f)return null;const L=R.list(),S=L.filter(x=>R.WHY[x.k]||x.k==='later'),U=L.filter(x=>x.k==='unknown');
  return {h:`The US market is down ${pc(m.ch)}`,p:`A day with a fall of ${f.x}% or more came ${f.say} since 1990. Nobody knows what comes next.`,me:!own()?'':S.length?`Sell only what WOLF names: ${S.map(x=>x.t).join(', ')}.`:U.length?`WOLF could not check ${U.map(x=>x.t).join(', ')}.`:'None of your trades reached its stop. Nothing to do now.'}}
function weekSheet(){const w=span(Date.now()),day=ms=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short'}),K=R.list();
  const m=X.sheet(`<div class="bgB" data-nofold><b class="bgH">Your week</b><p>${day(w.from)} to ${day(w.to-1)}</p><div id="cwB"></div><label>Fee your broker takes for one buy (${E(X.CUR)})<input id="cwF" type="number" inputmode="decimal" min="0" value="${fee()===null?'':fee()}" placeholder="See your broker"></label><p>Only trades you told WOLF about. Exchange rates and tax are not counted.</p><button type="button" class="mlDo" id="bgX">Close</button></div>`),q=i=>m.querySelector('#'+i);
  const paint=()=>{const r=week(X.DONE,w.from,w.to,feeFor()),row=(l,v,s)=>`<div class="w"><dt>${l}</dt><dd>${E(v)}${s?`<small>${E(s)}</small>`:''}</dd></div>`,c=n=>n===1?'1 trade':n+' trades';
    q('cwB').innerHTML=`<dl class="mlPl">${row('Sold',r.n?c(r.n):'Nothing',r.n?`${r.won} won, ${r.lost} lost`:'')}${r.money?row('Result',sg(r.gross),'Before fees')+row('Fees',r.fees===null?'Not known':X.money(-r.fees),r.fees===null?'Write it below':'Buy and sale')+(r.net===null?'':row('Left',sg(r.net),'After fees')):''}${r.noAmt?row('Not in it',c(r.noAmt),'No amount was written'):''}${K.length?row('You own',K.map(x=>x.t).join(', '),K.some(x=>R.WHY[x.k]||x.k==='later')?'WOLF says sell: see Home':K.some(x=>x.k==='unknown')?'Not all could be checked':'Nothing to do now'):''}</dl>`};
  paint();q('cwF').oninput=e=>{X.setFee(e.target.value);paint()};q('bgX').onclick=()=>m.remove()}
// Home, Simple: at most one quiet card more, and only on such a day
function home(){R=root.WREM;if(!R)return;const c=document.getElementById('mtc'),b=document.body;if(!c)return;let r=c.querySelector(':scope>.cwC');const on=!window.mlAll&&b.dataset.lv==='beg'&&b.dataset.pg==='trade';let h='';
  if(on){const f=fallText();if(f)h+=`<div class="cwF"><b>${E(f.h)}</b><p>${E(f.p)}</p>${f.me?`<p><strong>${E(f.me)}</strong></p>`:''}</div>`;const w=span(Date.now()),n=X.DONE.filter(d=>d.ts>=w.from&&d.ts<w.to).length;if(w.ready&&(n||own()))h+='<button type="button" class="rmL" data-cw="1">Your week <u>See it</u></button>'}
  if(!h){if(r)r.remove();return}if(!r){r=document.createElement('div');r.className='cwC';r.setAttribute('data-nofold','');r.addEventListener('click',e=>{if(e.target.closest('[data-cw]'))weekSheet()})}
  const a=[...c.querySelectorAll(':scope>.mlHp,:scope>#mth')].pop();if(a?a.nextElementSibling!==r:r.parentNode!==c)a?a.after(r):c.prepend(r);if(r.dataset.h!==h){r.dataset.h=h;r.innerHTML=h}}
root.WCALM=Object.assign(api,{home,weekSheet});
})(typeof self!=='undefined'?self:this);
