// WOLF long-term plan for a beginner: one rule, the same for everyone. Tests and limits: research/invest-plan/README.md
//   when to buy   every month on payday, whatever the price is; one sum: all at once
//   what          one broad world index fund (no single stocks, no coins: neither passed)
//   how much      money needed in under 10 years: savings only. 10 years or more: the person picks the size by the fall they can stand
//   when to sell  never because of the price; in the last 36 months one equal part each month
// It is NOT a rule that earns more than the market. 32 rules were tried; none that sells or waits did reliably better.
(function(root){
const RULE={minYears:10,sellMonths:36,shares:{full:1,calm:.6},drift:.05,maxCost:.3,minCompanies:1000};
// Worst falls: world index in dollars, 1972-2026. Months under the money paid in and end results: every start month, plan as coded.
const FACTS={from:1972,to:2026,fall:{full:58,calm:38},yearsBack:6,
  end:{10:{full:{worst:1.07,mid:1.48},calm:{worst:1.07,mid:1.37}},15:{full:{worst:1.13,mid:1.92},calm:{worst:1.16,mid:1.59}},20:{full:{worst:1.47,mid:2.22},calm:{worst:1.44,mid:1.8}}},
  japan:{full:50,calm:47}};
const ym=s=>{const m=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(s||''));return m?+m[1]*12+(+m[2]-1):null};
const num=x=>typeof x==='number'&&isFinite(x)&&x>=0;

// One month of the plan. start, goal, month: 'YYYY-MM'. amount: new money this month. fund, savings: value now, before the new money.
// Returns kroner amounts: toFund, toSavings (new money), sell (from fund to savings), move (from savings to fund, January only).
function step(o){
  const s=ym(o.start),g=ym(o.goal),m=ym(o.month),amount=o.amount,fund=o.fund||0,savings=o.savings||0,share=RULE.shares[o.size];
  if(s==null||g==null||m==null)return {error:'date'};
  if(!num(amount)||!num(fund)||!num(savings))return {error:'amount'};
  if(share==null)return {error:'size'};
  if(g<=s||m<s)return {error:'date'};
  const left=g-m,r={action:'',toFund:0,toSavings:0,sell:0,move:0,part:0,left};
  if(left<=0)return Object.assign(r,{action:'done',toSavings:amount,sell:fund});
  if(g-s<RULE.minYears*12)return Object.assign(r,{action:'savings',toSavings:amount});
  if(left<=RULE.sellMonths)return Object.assign(r,{action:'sell',toSavings:amount,sell:fund/left,part:left});
  r.action='buy';
  const total=fund+savings+amount,gap=share*total-fund;
  if(m%12===0&&m>s&&Math.abs(gap)>RULE.drift*total){          // January: back to the chosen size
    if(gap<0){r.sell=-gap;r.toSavings=amount}
    else{r.toFund=Math.min(gap,amount);r.toSavings=amount-r.toFund;r.move=Math.min(gap-r.toFund,savings)}
  }else{r.toFund=share*amount;r.toSavings=amount-r.toFund}
  return r}

// The whole calendar, for "what happens when"
function plan(o){
  const s=ym(o.start),g=ym(o.goal);if(s==null||g==null||g<=s)return {error:'date'};
  if(RULE.shares[o.size]==null)return {error:'size'};
  const f=k=>Math.floor(k/12)+'-'+String(k%12+1).padStart(2,'0'),months=g-s,ok=months>=RULE.minYears*12;
  return {fund:ok,months,years:months/12,lastBuy:ok?f(g-RULE.sellMonths-1):null,firstSale:ok?f(g-RULE.sellMonths):null,goal:f(g)}}

// Is this the kind of fund the test is about? Everything unknown counts as no.
function fundOk(f){const no=[];f=f||{};
  if(f.world!==true)no.push('world');if(f.index!==true)no.push('index');
  if(!(f.companies>=RULE.minCompanies))no.push('companies');if(!(typeof f.cost==='number'&&f.cost>=0&&f.cost<=RULE.maxCost))no.push('cost');
  if(f.leverage!==false)no.push('leverage');return {ok:!no.length,no}}

const TX={en:{h:'Long-term plan',sum:'New money each month (kr)',year:'Year you need it',size:'If 100,000 kr fell for a while, which could you live with?',
  full:v=>`down to ${v} kr`,calm:v=>`down to ${v} kr`,when:'When to buy',what:'What',much:'How much',sell:'When to sell',
  w1:'Every month, on payday. The price does not matter.',w0:'Not now.',a1:'One index fund that owns companies all over the world, yearly cost at most 0.3%.',a0:'A savings account.',
  m1:(a,b)=>`${a} kr in the fund`+(b?`, ${b} kr in savings`:'')+' each month.',m0:a=>`${a} kr in savings each month.`,
  s1:(d,g)=>`Never because the price falls. From ${d}, sell one equal part each month, so all is in savings by ${g}.`,s0:'Nothing to sell.',
  short:'Under 10 years is too short: a fall may not come back in time.',
  hist:(y,p,w,m)=>`If the past repeated: ${y} years, ${p} kr paid in, worst result ${w} kr, middle ${m} kr. World index since 1972 in dollars, before tax and inflation.`,
  risk:'Not a promise. In Japan alone, about half of all 10-year starts since 1985 ended below what was paid in. Only use money you do not need before then. General information, not personal advice.',pick:'Press one of the two boxes above.',bad:'Write an amount and a later year.'},
 fa:{h:'برنامه‌ی بلندمدت',sum:'پول تازه در هر ماه (کرون)',year:'سالی که پول را لازم داری',size:'اگر ۱۰۰٬۰۰۰ کرون مدتی کم شود، کدام را تحمل می‌کنی؟',
  full:v=>`تا ${v} کرون`,calm:v=>`تا ${v} کرون`,when:'کی بخری',what:'چی',much:'چقدر',sell:'کی بفروشی',
  w1:'هر ماه، روز حقوق. قیمت مهم نیست.',w0:'الان نه.',a1:'یک صندوق شاخصی که شرکت‌های همه‌ی دنیا را دارد، هزینه‌ی سالانه حداکثر ۰٫۳٪.',a0:'حساب پس‌انداز.',
  m1:(a,b)=>`هر ماه ${a} کرون در صندوق`+(b?` و ${b} کرون در پس‌انداز`:'')+'.',m0:a=>`هر ماه ${a} کرون در پس‌انداز.`,
  s1:(d,g)=>`هیچ‌وقت به خاطر افت قیمت. از ${d} هر ماه یک قسمت مساوی بفروش تا ${g} همه در پس‌انداز باشد.`,s0:'چیزی برای فروش نیست.',
  short:'کمتر از ۱۰ سال کوتاه است: شاید افت تا آن موقع جبران نشود.',
  hist:(y,p,w,m)=>`اگر گذشته تکرار می‌شد: ${y} سال، ${p} کرون پرداختی، بدترین نتیجه ${w} کرون، وسط ${m} کرون. شاخص جهان از ۱۹۷۲ به دلار، قبل از مالیات و تورم.`,
  risk:'این قول نیست. فقط در ژاپن، حدود نیمی از شروع‌های ده‌ساله از ۱۹۸۵ کمتر از پول پرداختی شد. فقط پولی که تا آن موقع لازم نداری. اطلاعات عمومی است، نه مشاوره‌ی شخصی.',pick:'یکی از دو دکمه‌ی بالا را بزن.',bad:'یک مبلغ و یک سال بعدتر بنویس.'}};

// Card. now: Date (for tests). Inputs stay on this phone only.
function mount(el,lang,now){
  if(!el)return;now=now||new Date();const t=TX[lang]||TX.en,loc=lang==='fa'?'fa-IR':'en-US',n=x=>Math.round(x).toLocaleString(loc);
  const start=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');let v={amount:1000,year:now.getFullYear()+15,size:''};   // no size is chosen for the person: the test cannot say which is right
  try{const q=JSON.parse(localStorage.getItem('investPlan')||'{}');if(num(q.amount))v.amount=q.amount;if(Number.isInteger(q.year))v.year=q.year;if(RULE.shares[q.size])v.size=q.size}catch(e){}
  const left=k=>n(100000*(1-FACTS.fall[k]/100));
  el.innerHTML=`<h2>${t.h}</h2><div class="ipf"><label>${t.sum}<input id="ip_a" type="number" inputmode="numeric" min="0" value="${v.amount}"></label><label>${t.year}<input id="ip_y" type="number" inputmode="numeric" value="${v.year}"></label></div>
   <p class="why">${t.size}</p><div class="tabs" id="ip_s">${['full','calm'].map(k=>`<button type="button" data-k="${k}">${t[k](left(k))}</button>`).join('')}</div><div id="ip_o" aria-live="polite"></div>`;
  const $=i=>el.querySelector('#'+i);
  const paint=()=>{const goal=v.year+'-'+start.slice(5),p=plan({start,goal,size:v.size||'full'}),r=step({start,goal,month:start,amount:v.amount,size:v.size||'full'});
    el.querySelectorAll('[data-k]').forEach(b=>{b.classList.toggle('on',b.dataset.k===v.size);b.setAttribute('aria-pressed',b.dataset.k===v.size)});
    if(p.error||r.error||!v.amount){$('ip_o').innerHTML=`<p>${t.bad}</p>`;return}
    const date=s=>new Date(+s.slice(0,4),+s.slice(5)-1,1).toLocaleDateString(lang==='fa'?'fa-IR-u-ca-gregory':'en-GB',{month:'long',year:'numeric'}),row=(a,b)=>`<div class="ipr"><span>${a}</span><strong>${b}</strong></div>`;
    const y=[20,15,10].find(k=>k<=p.years),e=p.fund&&v.size&&FACTS.end[y][v.size],paid=y*12*v.amount;
    $('ip_o').innerHTML=row(t.when,p.fund?t.w1:t.w0)+row(t.what,p.fund?t.a1:t.a0)+row(t.much,p.fund?(v.size?t.m1(n(r.toFund),r.toSavings?n(r.toSavings):''):t.pick):t.m0(n(v.amount)))+row(t.sell,p.fund?t.s1(date(p.firstSale),date(p.goal)):t.s0)
      +`<p class="why">${p.fund?(e?t.hist(n(y),n(paid),n(paid*e.worst),n(paid*e.mid))+'<br>':'')+t.risk:t.short}</p>`};
  const save=()=>{try{localStorage.setItem('investPlan',JSON.stringify(v))}catch(e){}paint()};
  $('ip_a').oninput=e=>{v.amount=e.target.value===''?0:+e.target.value;save()};$('ip_y').oninput=e=>{v.year=+e.target.value;if(v.year>999&&v.year<2200)save();else $('ip_o').innerHTML=`<p>${t.bad}</p>`};
  el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{v.size=b.dataset.k;save()});paint()}

const api={RULE,FACTS,step,plan,fundOk,mount};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.InvestPlan=api;
})(typeof self!=='undefined'?self:this);
