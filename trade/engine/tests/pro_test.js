// Pro and Advanced also show "My trades" with the eToro card; BUY is green and SELL red everywhere
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:1400},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1200);
for(const lv of ['beg','adv','pro']){await p.evaluate(l=>setLvl(l),lv);   // the level switch moved into ⚙️ Settings (Night Hunt home), so the test sets the level the same way the Settings button does
  await p.waitForTimeout(700);await p.evaluate(()=>{const d=document.getElementById('mtx');if(d)d.open=true});   // "My trades" is a folded card now
  ok(await p.$('#etc')!==null,lv+': eToro card');ok(await p.$('#mtc')!==null,lv+': my trades');
  ok(/Connect your trading account/.test(await p.textContent('#etc')),lv+': clear title');await p.click('#etO');await p.waitForTimeout(250);ok(await p.$('#sheet [data-br=etoro]')!==null,lv+': broker list opens');ok((await p.$('#brKeys')!==null),lv+': eToro one-tap (API keys) offered on every level, still Demo-locked');if(lv==='pro'){await p.click('#brKeys');await p.waitForTimeout(250);ok(await p.$('#sheet #etS')!==null,'pro: key setup opens');await p.click('#etX');await p.waitForTimeout(150);await p.click('#etO');await p.waitForTimeout(250)}await p.click('#sheet [data-br=etoro]');await p.waitForTimeout(300);ok(/You trade at\s*eToro/.test(await p.textContent('#etc')),lv+': broker saved');await p.evaluate(()=>localStorage.removeItem('wt_broker'));await p.waitForTimeout(200)}
const col=async c=>p.evaluate(c=>{const e=document.createElement('span');e.className='badge '+c;document.body.appendChild(e);const s=getComputedStyle(e),v=s.backgroundColor==='rgba(0, 0, 0, 0)'?s.backgroundImage:s.backgroundColor;e.remove();return v},c);
// Night Hunt colours (19 Dec 2026): up #4FD1A5 (teal green), down #FF7A66 (coral red). Computed colours can come back as rgb() or color(srgb 0-1), so compare channels.
const ch=s=>{const n=(s.match(/[\d.]+/g)||[]).map(Number);const sr=/srgb/.test(s);return n.slice(0,3).map(x=>sr?x*255:x)};
const g=await col('buy'),r=await col('sell'),G=ch(g),Rr=ch(r);ok(G[1]>G[0]&&G[1]>=G[2]&&G[1]>150,'BUY badge green: '+g);ok(Rr[0]>Rr[1]&&Rr[0]>Rr[2]&&Rr[0]>200,'SELL badge red: '+r);
await p.screenshot({path:'/tmp/pro.png'});ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(`pro view: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
