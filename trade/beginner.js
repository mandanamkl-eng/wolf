// WOLF for a beginner (owner, 28 Dec 2026): two tested rules on Simple Home, each as when / what / how much / when to sell.
//   Short trades  the ETF bounce (private engine, short_trades.py). BEING TESTED, not proven: never green, never "Buy now". Reads data/short.json when a job writes it;
//                 without that file only a marked sample is shown.   {at, ok, why, trades:[the dicts of trades_today() / follow()]}, at = Oslo time with offset
//   Every month   the long-term plan. The rule itself is invest-plan.js (a copy of the file of the Invest page, engine/tests/beginner_test.js compares them)
(function(root){
const RULE={from:17*60,to:17*60+25,target:.02,stop:.08,won:66,avg:.36,worst:9.8,days:16,years:'2017 to 2026'},LATE=RULE.to+10;   // the numbers: wolf-rules/short-beginner, 45 European ETFs, 0.20% cost
const oslo=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value])),day=`${p.year}-${p.month}-${p.day}`;return {day,min:+p.hour*60+ +p.minute,wd:new Date(day+'T12:00:00Z').getUTCDay()}};
const OPEN=/^(buy_open|holding)$/,okT=t=>t&&t.buy>0&&t.sell>t.buy&&t.stop>0&&t.stop<t.buy&&/^\d{4}-\d\d-\d\d$/.test(t.day)&&/^\d{4}-\d\d-\d\d$/.test(t.sell_by);
// one answer for the whole rule. off = no job yet | before | buy | over | none | unknown. "unknown" is never shown as "no trade"
function state(j,ms){if(!j)return {k:'off',buys:[],held:[],done:[]};const o=oslo(ms),L=(Array.isArray(j.trades)?j.trades:[]),bad=L.some(t=>!okT(t)),T=L.filter(okT),ran=String(j.at||'').slice(0,10)===o.day;
  const buys=T.filter(t=>t.day===o.day&&OPEN.test(t.state)),held=T.filter(t=>t.day<o.day&&OPEN.test(t.state)),done=T.filter(t=>!OPEN.test(t.state)&&t.exit_day===o.day),r=k=>({k,buys,held,done,day:o.day});
  if(o.wd===0||o.wd===6)return r('none');
  if(!ran)return r(o.min<LATE?'before':'unknown');
  if(!j.ok||!Array.isArray(j.trades)||bad)return r('unknown');
  return r(buys.length?(o.min>=RULE.from&&o.min<=RULE.to?'buy':'over'):'none')}
const api={RULE,state,oslo};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const E=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),n0=v=>Math.round(v).toLocaleString('en-US'),kr=v=>n0(v)+'\u00a0kr',get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const px=v=>typeof pxFmt==='function'?pxFmt(v):String(+(+v).toPrecision(6)),dayW=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).replace(',',''),names=a=>a.length===1?a[0].name:a.length+' trades';
let J=null,at=0;
async function load(){if(Date.now()-at<5*60e3)return;at=Date.now();try{const r=await fetch('data/short.json',{cache:'no-cache'});if(r.status===404){J=null;set('wt_short_on','0')}else if(r.ok){J=await r.json();set('wt_short_on','1')}else throw 0}catch(e){if(!J&&get('wt_short_on')==='1')J={at:'',ok:false,trades:[]}}home()}
// the line on Home: [title, small line]
function line(s){const h=s.held.length?`Keep: ${names(s.held)}`:'';return {off:['Short trades','Being tested. See a sample'],before:[h||'Short trades','Next check today at 17:00'],none:['No short trade today',h||'Nothing you need to do'],unknown:['Could not check today','Do not buy. A price is missing'],
  buy:[`Test trade: ${names(s.buys)}`,'Buy only before 17:25'],over:['Buy time is over','Do not buy now']}[s.k]}
const IC={short:'<path d="M13 3L5 13.500h6L10 21l8-10.500h-6z"/>',month:'<path d="M5 6h14v14H5zM5 10.500h14M9 3.500v4M15 3.500v4M12 13v4.500M9.750 15.250h4.500"/>',unknown:'<path d="M9 9a3 3 0 1 1 4.300 2.700c-.9.450-1.300 1-1.300 2.100M12 17.500h.01"/>'};
function home(){const c=document.getElementById('mtc'),b=document.body;if(!c)return;let r=c.querySelector(':scope>.bgR');const act=!!c.querySelector(':scope>.mlHp'),s=state(J,Date.now());
  if(window.mlAll||b.dataset.lv!=='beg'||b.dataset.pg!=='trade'||(act&&s.k==='off')){if(r)r.remove();return}
  const [t,u]=line(s),row=(k,i,a,z)=>`<button type="button" data-bg="${k}" data-st="${k==='short'?s.k:''}"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[i]}</svg><span><b>${E(a)}</b><i>${E(z)}</i></span></button>`;
  const h=row('short',s.k==='unknown'?'unknown':'short',t,u)+(act?'':row('month','month','Invest every month','One world fund, no price to guess'));
  if(!r){r=document.createElement('div');r.className='bgR';r.setAttribute('data-nofold','');r.addEventListener('click',e=>{const x=e.target.closest('[data-bg]');if(x)(x.dataset.bg==='short'?shortSheet:monthSheet)()})}
  if(r.parentNode!==c){const a=[...c.querySelectorAll(':scope>.mlHp,:scope>.mlTok,:scope>.mlNames,:scope>#mth')].pop();if(a)a.after(r);else c.append(r)}if(r.dataset.h!==h){r.dataset.h=h;r.innerHTML=h}}
const rows=R=>`<dl class="mlPl">${R.map(([l,v,s])=>`<div${/^(Sell|Stop|Latest|What|When)$/.test(l)?' class="w"':''}><dt>${E(l)}</dt><dd>${E(v)}${s?`<small>${E(s)}</small>`:''}</dd></div>`).join('')}</dl>`;
const amt=()=>{const a=+get('wt_short_amt');return a>0?a:1000};
function tradeRows(t,s){const a=amt(),own=+get('wt_short_amt')>0,buy=t.state==='buy_open'&&t.day===s.day,out={sold_target:['Sold','At the target'],sold_stop:['Sold','At the stop'],time_up:['Sold','Time was up']}[t.state];
  if(out)return rows([[out[0],px(t.exit),out[1]],['Result',(t.result>=0?'+':'\u2212')+kr(Math.abs(a*t.result)),'Before costs']]);
  return rows([...(buy||t.sample?[['When',s.k==='over'?'Too late today':'Only 17:00 to 17:25',s.k==='over'?'Do not buy now':'Oslo time, the same day']]:[]),[buy||t.sample?'Price':'Bought at',px(t.buy),''],['How much',kr(a),own?'Your amount':'Only an example'],['Sell','At '+px(t.sell),`About +${kr(a*RULE.target)} before costs`],['Stop','Sell if it falls to '+px(t.stop),`You lose about ${kr(a*RULE.stop)}`],
    ['Latest',t.sample?'Close of the second day':t.sell_by<=s.day?'Sell today':dayW(t.sell_by),t.sample?'Sell whatever the price is':'Before 17:25, whatever the price is']])}
function shortSheet(){const s=state(J,Date.now()),smp={sample:true,name:'Sample fund',buy:100,sell:102,stop:92,state:'buy_open',day:'',sell_by:''};
  const card=(t,w)=>`<section class="bgC${t.sample?' smp':''}">${t.sample?'<p class="bgS">SAMPLE. Not a real trade</p>':''}<h3>${E(w?w+': '+t.name:t.name)}</h3>${tradeRows(t,s)}</section>`,[h,u]=line(s);
  const list=()=>s.k==='off'?card(smp,''):[...s.buys.map(t=>card(t,s.k==='over'?'Too late':'Test trade')),...s.held.map(t=>card(t,t.sell_by<=s.day?'Sell today':'Keep')),...s.done.map(t=>card(t,'Sold'))].join('');
  const m=sheet(`<div class="bgB" data-nofold data-st="${s.k}"><b class="bgH">${E(s.k==='off'?'Short trades':h)}</b><p>${E(s.k==='off'?'WOLF does not send these yet. This is how one will look.':u+'.')}</p><span class="mlFrN">Being tested, not proven</span><div id="bgL">${list()}</div>
    <label class="bgA">My amount, the same for each trade<input id="bgAmt" type="number" inputmode="numeric" min="1" value="${amt()}"></label>
    <p>In a test on old prices (${RULE.years}): ${RULE.won} of 100 won, +${RULE.avg}% on average after costs, worst \u2212${RULE.worst}%. About ${RULE.days} buy days a year. Not a promise.</p><button type="button" class="mlDo" id="bgX">Close</button></div>`);
  m.querySelector('#bgX').onclick=()=>m.remove();m.querySelector('#bgAmt').oninput=e=>{const v=+e.target.value;if(v>0){set('wt_short_amt',String(v));m.querySelector('#bgL').innerHTML=list()}}}
function monthSheet(){const P=root.InvestPlan;if(!P)return;const now=new Date(),start=oslo(now).day.slice(0,7),y0=+start.slice(0,4),v={amount:1000,year:y0+15,size:''};
  try{const q=JSON.parse(get('investPlan')||'{}');if(q.amount>=0&&typeof q.amount==='number')v.amount=q.amount;if(Number.isInteger(q.year))v.year=q.year;if(P.RULE.shares[q.size])v.size=q.size}catch(e){}   // the same saved choices as on the Invest page
  const low=k=>kr(100000*(1-P.FACTS.fall[k]/100)),m=sheet(`<div class="bgB" data-nofold><b class="bgH">Invest every month</b><div class="bgF"><label>Each month (kr)<input id="bgM" type="number" inputmode="numeric" min="0" value="${v.amount}"></label><label>Year I need it<input id="bgY" type="number" inputmode="numeric" value="${v.year}"></label></div>
    <p>If 100,000 kr fell for a while, what could you live with?</p><div class="bgK">${['full','calm'].map(k=>`<button type="button" data-k="${k}">Down to ${low(k)}</button>`).join('')}</div><div id="bgO" aria-live="polite"></div><button type="button" class="mlDo" id="bgX">Close</button></div>`),q=i=>m.querySelector('#'+i);
  const mon=s=>new Date(s+'-15T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  const paint=()=>{const goal=v.year+start.slice(4),size=v.size||'full',p=P.plan({start,goal,size}),r=P.step({start,goal,month:start,amount:v.amount,size});m.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===v.size));
    if(p.error||r.error||!v.amount){q('bgO').innerHTML='<p>Write an amount and a later year.</p>';return}
    const f=p.fund,y=[20,15,10].find(k=>k<=p.years),e=f&&v.size&&P.FACTS.end[y][v.size],paid=y*12*v.amount;
    q('bgO').innerHTML=rows([['When',f?'Every month, on payday':'Not now',f?'The price does not matter':'Under 10 years is too short'],['What',f?'One world index fund':'A savings account',f?`Yearly cost at most ${P.RULE.maxCost}%`:''],['How much',!f?kr(v.amount):v.size?kr(r.toFund):'Choose above',f&&v.size&&r.toSavings?`and ${kr(r.toSavings)} in savings`:''],['Sell',f?`From ${mon(p.firstSale)}`:'Nothing to sell',f?`One equal part a month until ${mon(p.goal)}. Never because the price falls`:'']])
      +(f?`<p>It can fall by more than half and stay low for years. Only use money you do not need before then. Not advice.</p><details><summary>Past results</summary><p>${e?`If the past repeated: ${y} years, ${kr(paid)} paid in, worst result ${kr(paid*e.worst)}, middle ${kr(paid*e.mid)}. `:''}World index since ${P.FACTS.from} in dollars, before tax and inflation. In Japan alone, about half of all 10-year starts since 1985 ended below what was paid in.</p></details>`:'')};
  const save=()=>{set('investPlan',JSON.stringify(v));paint()};q('bgM').oninput=e=>{v.amount=e.target.value===''?0:+e.target.value;save()};q('bgY').oninput=e=>{v.year=+e.target.value;if(v.year>999&&v.year<2200)save();else q('bgO').innerHTML='<p>Write an amount and a later year.</p>'};
  m.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{v.size=b.dataset.k;save()});q('bgX').onclick=()=>m.remove();paint()}
root.WBEG=Object.assign(api,{home:()=>{load();home()}});root.WBEG.home();setInterval(()=>{if(!document.hidden)root.WBEG.home()},60e3);
})(typeof self!=='undefined'?self:this);
