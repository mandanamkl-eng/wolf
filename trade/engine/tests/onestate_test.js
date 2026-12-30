// Review 1200 (17 Dec 2026) P0 checks: one status per BUY card (never "OK to buy" next to "Waiting for the open"), price time/source
// guard (an older price never overwrites a newer one), money at risk on $1,000, and the inbox number counts only alerts that need action.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const T0=Date.parse('2026-12-17T15:00:00Z');   // fixed clock: a Thursday, US market open
const errs=[];
const today=new Date(T0).toISOString().slice(0,10);
// ZZT: signal today (so it waits for the next open), price inside the limit. ZZH: signal today, price far above the limit.
const M={open:{ZZT:{kind:'stocks',sig_d:today,px:100,stop:85,tg:102.9},ZZH:{kind:'stocks',sig_d:today,px:50,stop:40,tg:52}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{}};
const AL={items:[{at:'2026-12-17T14:58:00Z',title:'GAP RADAR · APLD',body:'info',sym:'APLD',kind:'info',url:'https://mandanamkl-eng.github.io/wolf/trade/?radar=1'},
  {at:'2026-12-17T14:58:01Z',title:'MARKET',body:'info',kind:'info'},{at:'2026-12-17T14:58:02Z',title:'BUY OLD',body:'x',sym:'OLD',kind:'buy',url:'https://mandanamkl-eng.github.io/wolf/trade/?buy=OLD%7Cm4%7C2020-01-02'}]};
const ctx=await b.newContext({viewport:{width:390,height:1600},serviceWorkers:'block'});
await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2026-12-17T14:58:00Z',ses:'reg',px:{ZZT:100.5,ZZH:51.5}})}));
await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:new Date(T0-600e3).toISOString(),n:0,items:{}})}));   // engine file older than the price file
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.route(/data\/alerts\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(AL)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3000);
const card=t=>p.evaluate(t=>{const b=[...document.querySelectorAll('#mtc [data-bought]')].find(b=>b.dataset.bought.startsWith(t+'|'));return b?b.closest('[data-card]').innerText:''},t);
let tx=await card('ZZT');
ok(/WAIT · AT OPEN/i.test(tx),'ZZT waits for the open | '+tx.replace(/\s+/g,' ').slice(0,160));
ok(!/OK to buy|Buy now|BUY NOW/.test(tx),'ZZT never says buy now while waiting');
ok((tx.match(/Waiting for the next US open|Wait for the US open/g)||[]).length===1,'only one wait line');
ok(!/15:30 Oslo/.test(tx),'open time is computed, not fixed text');
// panel UX 2 (19 Dec 2026): the risk is shown on the suggested amount when there is one, else as an example on $1,000 (never 'On $1,000' beside a $50 suggestion)
{const t1=tx.replace(/\s+/g,' '),m=/(With the suggested \$([\d.]+)|Example with \$1,000):.*?at the stop −\$([\d.]+)/.exec(t1),base=m?(m[2]?+m[2]:1000):0;
ok(!!m&&!/On \$1,000/.test(t1)&&Math.abs(+m[3]/base-0.15)<0.012,'money at risk shown on the suggested amount or a $1,000 example (stop ≈ 15% of it): '+(m?m[0]:t1.slice(0,200)))}
ok(/× the gain at the target/.test(tx),'warns that the stop loss is much bigger than the target gain');
ok(/Price .*(5-min file|ago)/.test(tx),'price line says how old and from where');
tx=await card('ZZH');ok(tx==='','ZZH above the limit is not offered as a BUY');
const oo=await p.evaluate(pid=>[oppPill('ZZH',pid,50,51),limHtml('ZZH',pid,50,51)].join(' '),'ZZH|m4|'+today);ok(/OUT OF RANGE/i.test(oo)&&/Don't buy at the open/.test(oo)&&!/OK to buy|Buy now/.test(oo),'ZZH status line: out of range only | '+oo.replace(/<[^>]+>/g,'').slice(0,140));
// price guard
const g=await p.evaluate(()=>{const a=pxTake('QQX',10,2000,'sv'),c=pxTake('QQX',9,1000,'f5'),d=pxTake('QQX',11,3000,'yh');return [a,c,d,PXT.QQX.src]});
ok(g[0]&&!g[1]&&g[2]&&g[3]==='yh','older price is refused, newer accepted: '+g);
// inbox: no unseen alert needs action -> no red number
const n=await p.evaluate(()=>{const e=document.getElementById('inboxN');return e&&e.style.display!=='none'?e.textContent:''});ok(n==='','no red number for info + expired BUY: "'+n+'"');
await p.click('#inbox');await p.waitForTimeout(800);const it=await p.textContent('#sheet');ok(/Nothing needs action/.test(it)&&/Market info & past alerts/.test(it),'inbox groups: nothing needs action + archive');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`one state: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
