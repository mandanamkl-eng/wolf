// "Did the alerts work?" (owner, 29 Dec 2026): a three-week test of every alert WOLF sends, 29 Dec 2026 to 19 Jan 2027, with the result of each one.
// The verdicts are made by engine/msglog.py (data/sent-alerts.json); this page only counts and shows them. The rules were written before the first count.
// No part of the app reads these numbers: they change no signal. Opened from the alert list.
(function(){
const T0=Date.parse('2026-12-28T23:00:00Z'),T1=Date.parse('2027-01-19T23:00:00Z'),DAY=864e5,ENOUGH=30;
// how often the price stood higher / lower 24 hours after ANY moment, June to Dec 2026: 47 AI stocks, 33 coins, and 125 of WOLF's 1,000 stocks for the jumps (open to open)
const ANY={ai:{1:50,'-1':50},coin:{1:46,'-1':50},jump:{1:51,'-1':49}};
const X=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pc=v=>v==null||!isFinite(v)?'':(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1)+'%';
const when=a=>{try{return new Date(a).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Oslo'})}catch(e){return ''}};
const INFO={low4:['4-hour turned up from low','daily was rising too'],low1:['1-hour turned up from low','4-hour and daily were rising'],yellow:['Other momentum turns','4-hour and daily together'],cycle:['Cycle and Momentum turned','4-hour and daily together'],jump:['Big price jumps','8% or more']};
const clean=t=>String(t||'').replace(/⭐+|✅/g,'').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu,'').replace(/\s+/g,' ').trim();
const judged=r=>r.kind==='buy'||(r.kind==='look'&&!!r.way);
const inTest=r=>{const t=Date.parse(r.at);return t>=T0&&t<T1};
// the name of the rule as the alert itself said it: "👀 Take a look: KO · WOLF Swing" = WOLF Swing
const rule=r=>{const p=String(r.title||'').split(' · ').slice(1).map(clean).filter(x=>x&&x!==r.sym&&!/^part \d/.test(x));return p[0]||r.rule};
function kind(r){const c=r.group==='coin';
  if(r.kind==='buy')return {k:'b|'+rule(r)+'|'+r.group,trade:1,name:rule(r),sub:(c?'coins':'stocks')+', take a look'};
  const n=INFO[r.rule]||[clean(r.rule),''];return {k:'i|'+r.rule+'|'+r.group+'|'+r.way,name:n[0],sub:[c?'coins':r.rule==='jump'?'stocks':'AI stocks',(r.rule==='yellow'||r.rule==='cycle'||r.rule==='jump')?(r.way>0?'up':'down'):'',n[1]].filter(Boolean).join(', '),any:(r.rule==='jump'?ANY.jump:c?ANY.coin:INFO[r.rule]?ANY.ai:ANY.jump)[r.way]}}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function count(items){const G=new Map(),out={hit:0,miss:0,open:0,side:[],old:0,n:0};
  for(const r of items||[]){if(!r||!r.at)continue;if(!inTest(r)){if(Date.parse(r.at)<T0)out.old++;continue}
    if(r.to==='watchlist')continue;   // a turn near the middle: rings only where the name is on a phone's own watchlist, so it is not an alert for everyone
    if(!judged(r)){out.side.push(r);continue}
    const q=kind(r),g=G.get(q.k)||{...q,way:r.way,coin:r.group==='coin',L:[],hit:0,miss:0,open:0,target:0,named:0};G.set(q.k,g);const v=r.verdict&&r.verdict.v;
    g.L.push(r);out.n++;const s=v==='hit'?'hit':v==='miss'?'miss':'open';g[s]++;out[s]++;if(v&&r.target){g.named++;if(r.verdict.by==='target')g.target++}}
  out.kinds=[...G.values()].map(g=>{const D=g.L.filter(r=>r.verdict),M=D.filter(r=>r.verdict.market_pct!=null);g.done=D.length;g.avg=avg(D.map(r=>r.verdict.pct));g.market=avg(M.map(r=>r.verdict.market_pct));g.L.sort((a,b)=>a.at<b.at?1:-1);return g})
    .sort((a,b)=>(b.trade||0)-(a.trade||0)||b.L.length-a.L.length||(a.k<b.k?-1:1));out.side.sort((a,b)=>a.at<b.at?1:-1);return out}
const HOW={target:'target reached',stop:'fell to the stop',sold:'sold when WOLF said sell',last:'last day reached','1d':'price after 24 hours'};
const pill=(v,by)=>v==='hit'?`<b class="arP h">✓ ${by==='target'?'Target reached':'Hit'}</b>`:v==='miss'?'<b class="arP m">✕ Missed</b>':'<b class="arP">Open</b>';
function row(r){const v=r.verdict||{},j=judged(r),fin=v.v?`${pc(v.pct)}${r.kind==='buy'||r.way>0?' after costs':''}, ${HOW[v.by]||''}`:j?(r.kind==='buy'?'no result yet':'result 24 hours after the alert'):'';
  const mk=v.market_pct!=null?` · ${r.group==='coin'?'Bitcoin':'S&P 500'} ${pc(v.market_pct)}`:'',ph=r.phones==null?'':r.phones?` · reached ${r.phones} phone${r.phones>1?'s':''}`:' · reached no phone';
  return `<li><div><b>${X(r.sym)}</b> <span class="mut">${X(when(r.at))}</span></div>${j?pill(v.v,v.by):'<span class="mut">not counted</span>'}<p>${j?X(fin)+X(mk):X(clean(r.title))}${X(ph)}</p></li>`}
function card(g){const w=n=>g.L.length?100*n/g.L.length:0,few=g.done<ENOUGH,rate=g.done?Math.round(100*g.hit/g.done):null;
  const res=g.done?`<p>${g.trade||g.way>0?`Average ${pc(g.avg)} after costs`:`The price moved ${pc(g.avg)} on average`}${g.market!=null?`. ${g.coin?'Bitcoin':'S&P 500'} at the same time ${pc(g.market)}`:''}.</p>`:'';
  const base=!g.trade&&!few?`<p>Hit ${rate} of 100. Any moment: ${g.any} of 100.</p>`:'',tg=g.trade&&g.named?`<p>Target reached: ${g.target} of ${g.named} that named one.</p>`:'';
  return `<details class="arK" data-ark="${X(g.k)}"><summary><b>${X(g.name)}</b><span class="mut">${X(g.sub)}</span><span class="arN">${g.L.length} alert${g.L.length>1?'s':''}: <b class="h">${g.hit} hit</b>, <b class="m">${g.miss} missed</b>, ${g.open} open</span>
    <span class="arB" aria-hidden="true"><i class="h" style="width:${w(g.hit)}%"></i><i class="m" style="width:${w(g.miss)}%"></i></span>${tg}${res}${base}${few?`<p class="mut">Too few to judge: ${g.done} of ${ENOUGH} finished.</p>`:''}</summary><ul>${g.L.map(row).join('')}</ul></details>`}
const NFA='<p class="arF">Not financial advice</p>';
function html(S,now){const c=count(S&&S.items),day=Math.min(22,Math.max(1,Math.floor((now-T0)/DAY)+1)),over=now>=T1,at=Date.parse(S&&S.at);
  return `<p class="mut">${over?'The test is over: 29 Dec to 19 Jan.':`Day ${day} of 22. Every alert from 29 Dec to 19 Jan is checked here.`}</p>${NFA}
   <div class="arT"><div><b class="h">${c.hit}</b>hit</div><div><b class="m">${c.miss}</b>missed</div><div><b>${c.open}</b>open</div></div>
   ${c.n?c.kinds.map(card).join(''):'<p>No alert in the test yet. The first ones appear here within an hour after they are sent.</p>'}
   <details class="arK arR"><summary><b>What counts as a hit?</b></summary><p><b>Take a look:</b> you follow the alert one minute later. It ends at the stop, the target, WOLF’s sell alert or the last day, whichever comes first. A profit after costs is a hit.</p><p><b>Information:</b> 24 hours later the price stands on the side the alert named.</p><p>Costs: 0.2% for stocks, 2% for coins. Open is not a hit. These rules were written before the first count.</p><p>Three weeks are a hint, not proof.</p></details>
   ${c.side.length?`<details class="arK arR"><summary><b>Listed, not counted</b><span class="mut">${c.side.length}: sell alerts and reminders of a price</span></summary><ul>${c.side.map(row).join('')}</ul></details>`:''}
   <p class="mut">${c.old?`${c.old} older alerts from before the test are not counted. `:''}${at>0?`Checked ${X(when(at))} Oslo.`:''}${at>0&&!over&&now-at>6*36e5?' <b>This is old: the check did not run lately.</b>':''}</p>`}
const CSS=`.arS p{margin:6px 0;font-size:14px;line-height:1.45}.arS .arF{font-size:14px;font-weight:600}.arS .h{color:var(--up)}.arS .m{color:var(--dn)}.arT{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:14px 0}.arT div{padding:12px 4px;text-align:center;border:1px solid var(--line);border-radius:14px;font-size:14px}.arT b{display:block;font-size:26px;line-height:1.2;font-variant-numeric:tabular-nums}
.arK{border:1px solid var(--line);border-radius:14px;margin-top:10px;padding:0 14px}.arK summary{cursor:pointer;padding:12px 0;display:block;list-style:none}.arK summary::-webkit-details-marker{display:none}.arK summary>b{font-size:16px;display:block;padding-inline-end:24px;position:relative}.arK summary>b::after{content:'';position:absolute;inset-inline-end:4px;top:5px;width:8px;height:8px;border:solid var(--acc);border-width:0 2px 2px 0;transform:rotate(45deg)}.arK[open] summary>b::after{transform:rotate(225deg);top:9px}.arK summary>.mut{font-size:14px;display:block}.arN{display:block;font-size:14px;margin-top:6px}
.arB{display:flex;height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:8px 0}.arB i{display:block;height:100%}.arB .h{background:var(--up)}.arB .m{background:var(--dn)}.arK ul{list-style:none;margin:0;padding:0 0 8px}.arK li{display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center;border-top:1px solid var(--line);padding:10px 0;font-size:14px}.arK li p{grid-column:1/-1;margin:2px 0 0;color:var(--mut)}.arP{font-size:13px;padding:3px 9px;border-radius:999px;border:1px solid currentColor;white-space:nowrap;color:var(--mut)}.arP.h{color:var(--up)}.arP.m{color:var(--dn)}`;
async function open(){if(!document.getElementById('arCss')){const s=document.createElement('style');s.id='arCss';s.textContent=CSS;document.head.appendChild(s)}
  const top='<div style="position:sticky;top:-4px;z-index:2;display:flex;justify-content:flex-start;margin:-4px 0 6px"><button class="chip arX" style="min-height:44px;padding:8px 14px;font-weight:700;background:var(--card)">✕ Close</button></div>';
  const m=sheet(top+'<b style="font-size:20px">Did the alerts work?</b><div class="arS" aria-live="polite"><p class="mut">Loading…</p></div>');m.querySelector('.arX').onclick=()=>m.remove();const box=m.querySelector('.arS');let S=null;
  try{const r=await fetch('data/sent-alerts.json?x='+Date.now(),{cache:'no-store'});if(r.ok)S=await r.json()}catch(e){__quiet(e)}
  box.innerHTML=S&&Array.isArray(S.items)?html(S,Date.now()):'<p>The results could not be loaded now. Try again in a little while.</p>'+NFA}
window.WRES={open,count,html};
})();
