// Buy ladder on the symbol page (owner 25 Dec 2026: "20% of my money looks abnormal"). The three steps are ONE trade: they add up to the same amount
// the buy card suggests, with one stop and one loss. A broken swing shows a note, never steps.   WOLF_TEST_DATA=<snapshot> node -r ./_offline.js ladder_test.js
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const c=await b.newContext({viewport:{width:390,height:900},deviceScaleFactor:process.env.SHOTS?2:1,serviceWorkers:'block'}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{for(const [k,v] of Object.entries({wt_gd:'0',wt_inst:'1',wt_todo:'1',wt_rad:'1',wt_lvl:'pro'}))localStorage.setItem(k,v)});
const COINS=['BTC','ETH','SOL','XRP','ADA','DOGE','LINK','LTC','ALGO','AVAX','DOT','BCH','AAVE','UNI','NEAR'];
const elc=wolfData('trade/data/elc.json'),all=Object.entries(elc.items).filter(([t,v])=>v.lv&&v.lv.lad).sort((a,b)=>a[0]<b[0]?-1:1),isBr=([t,v])=>!!(v.lv.lad.br||v.px<v.lv.lad.lo);
const isC=([t,v])=>v.crypto||COINS.includes(t),st=all.filter(x=>!isC(x)),good=st.filter(x=>!isBr(x)),bad=st.filter(isBr),coin=[...all.filter(x=>isC(x)&&!isBr(x)).slice(0,2),...all.filter(x=>isC(x)&&isBr(x)).slice(0,1)];
const open=async t=>{await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?s='+t+Math.random()+'#'+t,{waitUntil:'load'});await p.waitForFunction(()=>window.__wt&&__wt.D&&/Next 4 hours|🎚/.test(document.querySelector('#view').textContent),null,{timeout:20000}).catch(()=>{});await p.waitForTimeout(300)};
const read=()=>p.evaluate(()=>{const e=document.querySelector('#ladder'),v=document.querySelector('#view').textContent;return {note:/No ladder right now/.test(v),x:e?e.innerText.replace(/\s+/g,' '):null}});
for(const [t,v] of good.slice(0,4)){await p.addInitScript(()=>{localStorage.setItem('wt_budget',JSON.stringify({amt:1000,pct:.1}));localStorage.removeItem('wt_pos')});await open(t);const r=await read();ok(r.x&&!r.note,t+': ladder shown');if(!r.x)continue;
  const m=await p.evaluate(t=>{const w=__wt,l=w.D.items[t].lv.lad,px=w.pxNow(t)||w.D.items[t].px,M=w.ladMoney(t),q=w.ladPlan(l,px,M.amt);return {l,px,M:{amt:M.amt,src:M.src},q,one:w.tradeMoney(null).amt}},t);
  ok(m.M.src==='suggested'&&m.M.amt===m.one&&m.M.amt<=100,`${t}: whole ladder = the amount of one trade (${m.M.amt}), at most 10% of 1,000`);
  ok(Math.abs(m.q.steps.reduce((a,x)=>a+x.a,0)-m.M.amt)<.011,t+': the three steps add up to it');
  const sh=m.q.steps.reduce((a,x)=>a+x.a/Math.min(x.p,m.px),0),loss=m.M.amt-sh*m.l.lo*.97;ok(Math.abs(loss-m.q.loss)<.02&&r.x.includes('You lose about $'+(loss<20?(+loss.toFixed(2)).toLocaleString('en-US',{minimumFractionDigits:2}).replace(/\.00$/,''):Math.round(loss))),`${t}: loss at the stop recounted from the shares: ${loss.toFixed(2)} | ${r.x.slice(-330)}`);
  ok(m.q.stop<m.l.lo&&m.q.tg>m.q.avg&&m.q.tg<m.l.hi,t+': stop under step 3, target between average price and the high');
  ok(!/of money/.test(r.x)&&/not a buy signal/.test(r.x),t+': no "% of money", says it is not a signal');
  ok(/If the price falls to you buy for/.test(r.x)&&/If it goes up again: .* gain about \$/.test(r.x)&&!/\bB[123]\b|🎯|\{\w\}/.test(r.x),t+': every column named, no codes');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#ladder .lvr')].length===3&&[...document.querySelectorAll('#ladder .lvr')].every(e=>e.children.length===3&&(e.textContent.match(/\$/g)||[]).length===2)),t+': one price and one amount in each row');
  ok(await p.evaluate(()=>/If only step 1 was bought, sell at \$[\d,.]+\. If steps 1 and 2 were bought, sell both at \$[\d,.]+\./.test(document.querySelector('#view').textContent)),t+': sell price after one or two steps is in the fold');
  for(const w of [320,390]){await p.setViewportSize({width:w,height:900});ok(await p.evaluate(()=>[...document.querySelectorAll('#ladder,#ladder *')].every(e=>e.scrollWidth<=e.clientWidth+1||getComputedStyle(e).display==='inline')),t+': fits at '+w)}if(process.env.SHOTS)await p.locator('#ladder').screenshot({path:`${process.env.SHOTS}/ladder-${t}.png`})}
{const t=good[0][0],S=(o)=>p.evaluate(([t,o])=>{const w=__wt;w.BUD=o.bud||null;for(const k in w.POS)delete w.POS[k];Object.assign(w.POS,o.pos||{});w.CUR=o.cur||'$';if(o.own)localStorage.setItem('wt_amt',o.own);else localStorage.removeItem('wt_amt');const m=w.ladMoney(t);delete m.m;return m},[t,o]);
 ok((await S({})).src==='example','nothing set: marked as an example');ok((await S({own:'250'})).amt===250,'her usual amount is used');
 const full=(await S({bud:{amt:1000,pct:.05}})).amt;ok(full>0&&full<=50,'Careful plan: at most 5% ('+full+')');
 ok((await S({bud:{amt:1000,pct:.1},pos:{[t+'|x']:{px:1,amt:100}}})).held,'already holds it: no second amount');ok((await S({bud:{amt:1000,pct:.1},pos:{'ZZZ|x':{px:1,amt:null}}})).unk,'a trade without amount: free money unknown');ok((await S({bud:{amt:1000,pct:.1},pos:{'ZZZ|x':{px:1,amt:1000}}})).none,'no free money: says so');
 const kr=await p.evaluate(()=>{const w=__wt;w.BUD={amt:10000,pct:.1};for(const k in w.POS)delete w.POS[k];w.CUR='kr';const h=w.riskRow({buy:100,stop:85,tg:106},100,'QQQ|x|y');w.CUR='$';return h.replace(/<[^>]+>/g,'')});ok(/suggested [\d,]+ NOK: at the stop −\d+ NOK/.test(kr),'kroner stay kroner on the buy card | '+kr.slice(0,90))}
for(const [t] of bad.slice(0,3)){await open(t);const r=await read();ok(r.note&&!r.x,t+': broken ladder hidden with a note')}
ok(coin.length>0,'the data has coins with a ladder');for(const [t] of coin){await open(t);const r=await p.evaluate(()=>{const v=document.querySelector('#view').textContent;return {lv:/🎚|Next 4 hours/.test(v),lad:/Buy ladder|No ladder right now/.test(v)}});ok(r.lv&&!r.lad,t+': coin, levels shown and no ladder (tests lost money) '+JSON.stringify(r))}
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`ladder: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
