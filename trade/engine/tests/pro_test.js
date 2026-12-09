// Pro and Advanced also show "My trades" with the eToro card; BUY is green and SELL red everywhere
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:1400},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1200);
for(const lv of ['beg','adv','pro']){await p.click(`[data-lvl=${lv}]`);await p.waitForTimeout(700);
  ok(await p.$('#etc')!==null,lv+': eToro card');ok(await p.$('#mtc')!==null,lv+': my trades');
  ok(/Connect your trading account/.test(await p.textContent('#etc')),lv+': clear title');await p.click('#etO');await p.waitForTimeout(250);ok(await p.$('#sheet [data-br=etoro]')!==null,lv+': broker list opens');ok((await p.$('#brKeys')!==null)===(lv==='pro'),lv+': API keys only in Pro');if(lv==='pro'){await p.click('#brKeys');await p.waitForTimeout(250);ok(await p.$('#sheet #etS')!==null,'pro: key setup opens');await p.click('#etX');await p.waitForTimeout(150);await p.click('#etO');await p.waitForTimeout(250)}await p.click('#sheet [data-br=etoro]');await p.waitForTimeout(300);ok(/You trade at\s*eToro/.test(await p.textContent('#etc')),lv+': broker saved');await p.evaluate(()=>localStorage.removeItem('wt_broker'));await p.waitForTimeout(200)}
const col=async c=>p.evaluate(c=>{const e=document.createElement('span');e.className='badge '+c;document.body.appendChild(e);const v=getComputedStyle(e).backgroundColor;e.remove();return v},c);
ok(await col('buy')==='rgb(22, 163, 74)','BUY badge green');ok(await col('sell')==='rgb(220, 38, 38)','SELL badge red');
await p.screenshot({path:'/tmp/pro.png'});ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(`pro view: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
