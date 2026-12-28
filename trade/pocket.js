// WOLF Pocket: "What can my money do?" Money + goal + what the person can live without -> three ways side by side, in kroner. Tests and limits: research/pocket/README.md
//   Bank         no risk to the money; when does it reach the goal alone?
//   Goal pot     one buy, one sale: a part in a world index fund, the rest stays in the bank. Sell all when the pot shows the goal, else on the date.
//                The part is loss limit / 60%, so that from 1972 to 2026 the pot never stood further down than the limit, on any day. No sale because of a fall: that rule failed.
//                The sale line has a margin of 2% of the fund part: without it one sale in five gave less than the goal, because a fund is sold at the next price.
//   Leave it     the same part, no goal sale
// Nothing has to be chosen: unknown amount, goal or loss gives a marked example. It compares; it never says which one is right for the person.
(function(root){
const DATA=typeof module!=='undefined'&&module.exports?require('./pocket-data.js'):root.PocketData;
const RULE={fall:.6,margin:.02,years:[1,2,3,5,10],rates:[0,2,3,4],goals:[.01,.02,.03,.05,.1,.15,.2,.3,.5,.75,1],losses:[.05,.1,.2,.3,.5],cost:.001,guarantee:2e6};
const EX={amount:10000,gain:.1,years:3,loss:.1,rate:3,fee:10};   // the example when something is unknown
// fee check only, for the two tested share rules: 5 equal parts, about 113 trades a year (wolf-rules/simple-preview). A past profit is not shown here on purpose
const TRADE={parts:5,perYear:113,cost:.002,maxCost:.0035};
const pos=x=>typeof x==='number'&&isFinite(x)&&x>0,below=(a,x)=>a.filter(v=>v<=x+1e-9).pop(),above=(a,x)=>a.find(v=>v>=x-1e-9);
const addYears=(day,y)=>{const d=new Date(day+'T12:00:00Z'),m=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()+Math.floor(y),m+Math.round(y%1*12));return d.toISOString().slice(0,10)};
// months until the bank alone has made the gain, before tax. null = never
const bankMonths=(gain,rate)=>gain<=0?0:rate>0?Math.ceil(12*Math.log(1+gain)/Math.log(1+rate/100)-1e-9):null;

// fixed: kroner for each buy and each sale. pct: other cost for a buy and a sale together
function trades(amount,fixed,pct){pct=pct==null?TRADE.cost:pct;const part=amount/TRADE.parts,share=pct+2*fixed/part,room=TRADE.maxCost-pct;
  return {part,share,ok:share<=TRADE.maxCost+1e-9,min:fixed?(room>0?Math.ceil(2*fixed/room*TRADE.parts/100-1e-9)*100:null):0,fees:TRADE.perYear*part*share}}   // fees: a year, all costs

// o: amount kr, goal 'profit' | 'sum' | 'grow' | null, gain (share of the money) or sum (kr wanted in the end), years, loss (share; 0 = nothing), rate % a year, fee kr, day 'YYYY-MM-DD'
function answer(o){o=o||{};
  for(const k of ['amount','gain','sum','years'])if(o[k]!=null&&!pos(o[k]))return {error:k};
  for(const k of ['loss','rate','fee'])if(o[k]!=null&&!(o[k]===0||pos(o[k])))return {error:k};
  if(o.loss>1)return {error:'loss'};
  const ex={amount:o.amount==null,goal:o.goal==null||o.goal==='sum'&&o.sum==null,loss:o.loss==null},A=ex.amount?EX.amount:o.amount,rate=o.rate==null?EX.rate:o.rate,loss=ex.loss?EX.loss:o.loss,day=o.day||new Date().toISOString().slice(0,10);
  const years=o.years==null?(o.goal==='profit'?1:o.goal==='grow'?10:EX.years):o.years,grow=o.goal==='grow';
  let gain=o.goal==='sum'&&o.sum!=null?o.sum/A-1:o.gain==null?(o.goal==='profit'?.01:EX.gain):o.gain;
  const date=addYears(day,years),r={amount:A,years,date,gain:grow?null:gain,example:ex,rate,bank:{end:A*(1+rate/100)**years,months:grow?null:bankMonths(gain,rate),cover:A<=RULE.guarantee}};
  r.bank.reaches=!grow&&r.bank.months!=null&&r.bank.months<=years*12+1e-9;
  r.trade={...trades(A,o.fee==null?EX.fee:o.fee),fee:o.fee==null?EX.fee:o.fee,exFee:o.fee==null};
  if(!grow&&gain<=0){r.note='have';return r}
  if(loss===0){r.note='noloss';return r}
  if(years<1){r.note='short';return r}
  const T=below(RULE.years,years),R=below(RULE.rates,rate),L=below(RULE.losses,loss);
  if(L==null){r.note='noloss';return r}
  const share=Math.min(1,L/RULE.fall),key=t=>`${t}|${Math.round(L*100)}|${R}`,step=A>=1e5?100:A>=1e4?10:1,fund=Math.min(A,Math.max(step,Math.floor(A*share/step)*step));
  const h=DATA.hold[key(T)];r.leave={fund,bank:A-fund,middle:A*h[0],worst:A*h[1],below:h[2],low:A*h[3],hard:A*h[4],tested:T};
  if(grow)return r;
  const G=above(RULE.goals,gain);if(G==null){r.note='toobig';return r}
  const g=DATA.goal[key(T)+'|'+G];
  r.pot={fund,bank:A-fund,sellAt:Math.ceil(A*(1+gain)+fund*(RULE.cost+RULE.margin)),win:A*gain,of100:g[0],months:g[1]||null,worst:A*g[2],low:A*g[3],hard:A*g[4],below:g[5],tested:T};
  r.pot.more=g[0]>=70?null:RULE.years.find(t=>t>T&&DATA.goal[key(t)+'|'+G][0]>=70)||null;   // shortest time that got there at least 70 of 100 times with the same loss
  return r}

// what to do now with a running goal pot. fund, bank: value now
function now(p){if(!p||!(p.fund>=0)||!(p.bank>=0)||p.fund==null||p.bank==null||!pos(p.sellAt)||!/^\d{4}-\d\d-\d\d$/.test(p.date||'')||!/^\d{4}-\d\d-\d\d$/.test(p.day||''))return {act:'unknown'};   // a missing price is never "keep"
  const pot=p.fund+p.bank;if(pot>=p.sellAt)return {act:'sell',why:'goal',pot};if(p.day>=p.date)return {act:'sell',why:'date',pot};return {act:'keep',pot,left:p.sellAt-pot}}

const api={RULE,EX,TRADE,answer,now,trades,bankMonths};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),n=v=>Math.round(v).toLocaleString('en-US'),kr=v=>n(v)+'\u00a0kr',r2=v=>{const s=v>=1e5?1000:v>=1e4?100:10;return Math.round(v/s)*s},about=v=>kr(r2(v));
const day=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}),span=m=>m<1.5?'a few weeks':m<23?`about ${Math.round(m)} months`:`about ${+(m/12).toFixed(1)} years`,yr=y=>y===1?'1 year':y+' years';
const CSS=`.pk{display:grid;gap:18px}.pk h2{font-size:24px;margin:0}.pk fieldset{border:0;padding:0;margin:0}.pk legend{font-weight:600;padding:0;margin-bottom:8px}.pk .c{display:flex;flex-wrap:wrap;gap:8px}
.pk .c button{font:inherit;font-size:15px;min-height:44px;padding:8px 14px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}.pk .c button[aria-pressed=true]{border-color:var(--gold,var(--acc));box-shadow:inset 0 0 0 1px var(--gold,var(--acc));font-weight:600}
.pk input{font:inherit;font-size:16px;min-height:44px;width:100%;max-width:220px;margin-top:8px;padding:8px 14px;border-radius:14px;border:1px solid var(--mut);background:var(--card);color:var(--ink)}
.pk .w{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}.pk section{border:1px solid var(--line);border-radius:18px;padding:16px;background:var(--card)}.pk section h3{margin:0 0 4px;font-size:18px}.pk .b{font-size:22px;font-weight:700;margin:0 0 10px;overflow-wrap:anywhere}
.pk dl{margin:0;display:grid;gap:8px}.pk dl div{display:flex;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding-top:8px}.pk dt{color:var(--mut)}.pk dd{margin:0;text-align:right;font-weight:600}.pk p{margin:0}.pk .m fieldset{margin-top:14px}.pk summary{min-height:44px;display:flex;align-items:center;gap:6px;cursor:pointer;flex-wrap:wrap}.pk u{color:var(--gold,var(--acc))}.pk .s{color:var(--mut);font-size:14px}`;
// general (the version for sale, owner 28 Dec 2026: "the same for everybody"): one fixed example, no questions, no split or sale point of the reader's own money; saved answers are not used
const generalHtml=(a,rows,card)=>{const P=a.pot,L=a.leave,B=a.bank;return `<div class="pk"><h2>What can money do?</h2><p>One example, the same for everybody: ${kr(a.amount)} for ${yr(a.years)}. In the two fund ways, half is in a world fund and half in the bank.</p><div class="w">${
  card('Keep it in the bank',about(B.end),[['Can fall','No'],['Interest',`${a.rate}% a year`]])}${
  card(`Stop at +${kr(a.amount*a.gain)}`,`In the past: ${P.of100} of 100 got there`,[['Ended with a loss',`${P.below} of 100`],['Worst past end',about(P.worst)],['Worst on the way',about(P.low)]])}${
  card('Leave it to grow',`Middle past result: ${about(L.middle)}`,[['Ended with a loss',`${L.below} of 100`],['Worst past end',about(L.worst)],['Worst on the way',about(L.low)]])}</div>
  <p>Only the bank cannot fall.</p><p class="s">This is what happened from 1972 to 2026, not a promise. Few separate periods stand behind it: about 18 of 3 years. In harder times (USA from 1927, Japan from 1985) it could end at ${about(L.hard)}. The bank rate is an example. Before tax. General information, not personal advice.</p></div>`};
function mount(el,opt){if(!el)return;opt=opt||{};let v={amount:null,goal:null,gain:null,sum:null,years:null,loss:null};const KEY='wt_pocket',other={};
  try{const q=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k in v)if(k==='goal'?/^(profit|sum|grow)$/.test(q[k]):q[k]===0&&k==='loss'||pos(q[k]))v[k]=q[k]}catch(e){}
  if(!document.getElementById('pkCss')){const s=document.createElement('style');s.id='pkCss';s.textContent=CSS;document.head.append(s)}
  const chips=(k,L,name)=>`<fieldset><legend>${name}</legend><div class="c">${L.map(([x,t])=>`<button type="button" data-k="${k}" data-v="${x}" aria-pressed="${other[k]?x==='other':x==='null'?v[k]==null:String(v[k])===String(x)}">${E(t)}</button>`).join('')}</div>${other[k]||(k==='goal'&&v.goal==='sum')?`<input data-i="${k==='goal'?'sum':k}" type="number" inputmode="numeric" min="1" aria-label="${k==='goal'?'The sum you want, in kroner':'Your amount in kroner'}" placeholder="${k==='goal'?'Sum in kr':'Amount in kr'}" value="${(k==='goal'?v.sum:v[k])||''}">`:''}</fieldset>`;
  const rows=R=>`<dl>${R.filter(Boolean).map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`,how={},KEEP=/^(Can fall|Ended with a loss|Worst past end|Worst on the way)$/,   // short (Simple): what can go wrong stays in sight, how to do it is one tap away
    card=(h,b,R,s)=>`<section><h3>${h}</h3><p class="b">${b}</p>${opt.short?(L=>rows(L.filter(r=>KEEP.test(r[0])))+`<details data-h="${h}"${how[h]?' open':''}><summary><u>How to do it</u></summary>${rows(L.filter(r=>!KEEP.test(r[0])))}</details>`)(R.filter(Boolean)):rows(R)}${s?`<p class="s" style="margin-top:10px">${s}</p>`:''}</section>`;
  function out(){const a=answer({...v,rate:opt.rate,fee:opt.fee,day:opt.day});if(a.error)return '<p>Write an amount above 0.</p>';
    const A=a.amount,goal=a.gain!=null,ex=a.example.amount?`Example with ${kr(A)}. `:'',B=a.bank,P=a.pot,L=a.leave,T=a.trade;
    if(a.note==='have')return '<p>You already have that sum.</p>';
    const W=[card('Keep it in the bank',goal?(B.months==null?'Not reached':`+${kr(A*a.gain)} in ${span(B.months)}`):`${about(B.end)} in ${yr(a.years)}`,[['Can fall','No'],['Interest',`${a.rate}% a year`],goal&&[`After ${yr(a.years)}`,about(B.end)]],B.cover?'':'The guarantee covers 2 million kr in each bank.')];
    if(P)W.push(card('Aim for the goal, then stop',`In the past: ${P.of100} of 100`,[['In a world fund',kr(P.fund)],P.bank>=1&&['Stays in the bank',kr(P.bank)],['Sell all when both show',kr(P.sellAt)],['If not, sell on',day(a.date)],P.months&&['Usual wait',span(P.months)],['Ended with a loss',`${P.below} of 100`],['Worst past end',about(P.worst)],['Worst on the way',about(P.low)]],P.more?`With ${yr(P.more)}: at least 70 of 100.`:''));
    if(L)W.push(card('Leave it to grow',`Middle past result: ${about(L.middle)}`,[['In a world fund',kr(L.fund)],L.bank>=1&&['Stays in the bank',kr(L.bank)],['Sell on',day(a.date)],['Ended with a loss',`${L.below} of 100`],['Worst past end',about(L.worst)],['Worst on the way',about(L.low)]]));
    const note={noloss:'If nothing may be lost, the bank is the only one of the three that fits.',short:'Under one year is too short for a fund.',toobig:'More than doubling the money was not tested. No way here shows it.'}[a.note];
    return `<p>${ex}${a.example.goal?`Example goal: +${kr(A*a.gain)} in ${yr(a.years)}. `:''}${a.example.loss?`Example loss limit: ${kr(A*EX.loss)}. `:''}${goal&&B.reaches?`<b>At ${a.rate}% interest, the bank gets there in ${span(B.months)}.</b>`:''}${note?E(note):''}</p><div class="w">${W.join('')}</div>
      ${opt.trades===false?'':`<p><b>WOLF\u2019s share trades:</b> with ${T.exFee?'an example fee':'your fee'} of ${n(T.fee)}\u00a0kr for each buy and each sale, costs are ${T.ok?'low enough with this amount':`too high under ${kr(T.min)}`}.</p>`}
      <details><summary><u>How sure is this?</u></summary><p class="s">This is what happened from 1972 to 2026, not a promise. A world fund owns shares in many companies all over the world. Few separate periods stand behind it: about 18 of 3 years, 5 of 10 years. A bank rate of ${a.rate}% is used for all years; rates change. Before tax.${L?` In harder times (USA from 1927, Japan from 1985) \u201cLeave it to grow\u201d could end at ${about(L.hard)}, and stand lower on the way.`:''} General information, not personal advice.</p></details>`}
  function draw(){const A=v.amount||EX.amount,g=v.goal,m=el.querySelector('.m'),open=m&&m.open;
    el.innerHTML=`<div class="pk"><h2>What can my money do?</h2>${chips('amount',[[10000,'10,000 kr'],[50000,'50,000 kr'],[100000,'100,000 kr'],[200000,'200,000 kr'],['other','Other'],['null','I don\u2019t know yet']],'How much money?')}
    ${chips('goal',[['grow','Leave it to grow'],['sum','Reach a sum'],['profit','A small profit, then stop'],['null','I don\u2019t know yet']],'What do you want?')}
    ${g==='profit'?chips('gain',[.01,.03,.05,.1].map(x=>[x,`+${kr(A*x)} (${x*100}%)`]),'How much profit?'):''}<details class="m"${open?' open':''}><summary>${g?`Time: ${yr(v.years)}. `:''}Can lose: ${v.loss==null?'I don\u2019t know yet':v.loss?kr(A*v.loss):'nothing'}. <u>Change</u></summary>${g?chips('years',RULE.years.map(x=>[x,yr(x)]),'How long can it wait?'):''}
    ${chips('loss',[[0,'Nothing'],...RULE.losses.map(x=>[x,kr(A*x)]),['null','I don\u2019t know yet']],'How much could you stand to lose? No limit is certain.')}</details><div class="o" aria-live="polite" style="display:grid;gap:14px">${out()}</div></div>`}
  el.addEventListener('toggle',e=>{const h=e.target.dataset&&e.target.dataset.h;if(h&&e.target.isConnected)how[h]=e.target.open},true);
  if(opt.general){el.innerHTML=generalHtml(answer({day:opt.day,loss:.3}),rows,(h,b,R)=>`<section><h3>${h}</h3><p class="b">${b}</p>${rows(R)}</section>`);return}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}};if(v.amount&&![1e4,5e4,1e5,2e5].includes(v.amount))other.amount=true;
  const def=()=>{if(v.goal==='profit'){v.gain=v.gain||.01;v.years=v.years||1}else if(v.goal==='grow')v.years=v.years||10;else if(v.goal==='sum')v.years=v.years||3};
  el.onclick=e=>{const b=e.target.closest('button[data-k]');if(!b)return;const k=b.dataset.k,x=b.dataset.v;other[k]=x==='other';if(x!=='other')v[k]=x==='null'?null:k==='goal'?x:+x;if(k==='goal'){v.gain=v.years=null;def()}save();draw();const f=el.querySelector(x==='other'||x==='sum'?`[data-i=${k==='goal'?'sum':k}]`:`[data-k="${k}"][data-v="${x}"]`);if(f)f.focus()};
  el.oninput=e=>{const k=e.target.dataset.i;if(!k)return;v[k]=+e.target.value>0?+e.target.value:null;save();el.querySelector('.o').innerHTML=out()};
  def();draw()}
root.Pocket=Object.assign(api,{mount});
})(typeof self!=='undefined'?self:this);
