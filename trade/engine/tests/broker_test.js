// "Open in my broker": right link per broker and asset, shown in the buy and sell sheets, no account access
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const M={open:{ZZT:{kind:'stocks',sig_d:'2026-12-08',px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:'2026-12-08',mkt:{ok:true}};
const open=async(ls,url)=>{const p=await b.newPage({viewport:{width:390,height:1200},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2099-01-01T00:00:00Z',ses:'reg',px:{ZZT:100}})}));   // live price so the BUY is valid (audit W05)
  await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
  await p.addInitScript(ls=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');for(const k in ls)localStorage.setItem(k,ls[k])},ls||{});
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(url||''),{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let p=await open();
const U=(k,t)=>p.evaluate(([k,t])=>__wt.brkUrl(k,t),[k,t]);
const exp=[['etoro','PRU','https://www.etoro.com/markets/pru'],['etoro','BTC','https://www.etoro.com/markets/btc'],['etoro','BRK-B','https://www.etoro.com/markets/brk.b'],
 ['robinhood','PRU','https://robinhood.com/stocks/PRU'],['robinhood','BTC','https://robinhood.com/crypto/BTC'],['coinbase','ETH','https://www.coinbase.com/advanced-trade/ETH-USD'],['coinbase','NVDA','https://www.coinbase.com/stock/NVDA'],
 ['t212','PRU','https://app.trading212.com/'],['nordnet','PRU','https://www.nordnet.no/'],['firi','BTC','https://platform.firi.com/']];
for(const [k,t,u] of exp)ok(await U(k,t)===u,`${k} ${t} -> ${await U(k,t)}`);
ok(await U('etoro','"><script>')==='https://www.etoro.com/markets/','bad symbol never goes into a link: '+await U('etoro','"><script>'));ok(await U('nope','PRU')===null,'unknown broker: no link');
for(const [k,t] of exp){const u=await U(k,t);ok(/^https:\/\/(www\.etoro\.com|robinhood\.com|www\.coinbase\.com|app\.trading212\.com|www\.nordnet\.no|platform\.firi\.com)\//.test(u),'only official https sites: '+u)}
await p.close();
// no broker chosen: buy sheet offers to choose
p=await open({},'?buy='+encodeURIComponent('ZZT|m4|2026-12-08'));ok(await p.$('#brPick')!==null&&await p.$('#brGo')===null,'no broker: offer to choose');await p.click('#brPick');await p.waitForTimeout(300);
ok(await p.$('#sheet [data-br=robinhood]')!==null,'chooser opens');ok(/never sees your login/.test(await p.textContent('#sheet')),'safety note shown');await p.click('#sheet [data-br=robinhood]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>localStorage.getItem('wt_broker'))==='robinhood','choice saved');ok(/You trade at\s*Robinhood/.test(await p.textContent('#etc')),'card shows broker');await p.close();
// eToro chosen: deep link + stop chip
p=await open({wt_broker:'etoro'},'?buy='+encodeURIComponent('ZZT|m4|2026-12-08'));
ok(await p.getAttribute('#brGo','href')==='https://www.etoro.com/markets/zzt','buy sheet link');ok(/Open ZZT in eToro/.test(await p.textContent('#brGo')),'button text');ok(await p.getAttribute('#brGo','rel')==='noopener noreferrer'&&await p.getAttribute('#brGo','target')==='_blank','opens outside, no opener');
ok(await p.$('#sheet .cpy[data-cp="85"]')!==null,'stop 85 ready to copy');ok(await p.$('#etB')===null,'no API button without keys');
await p.fill('#mtA','300');await p.click('#mtY');await p.waitForTimeout(400);const pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));ok(pos['ZZT|m4|2026-12-08']&&pos['ZZT|m4|2026-12-08'].amt===300,'I bought still works');
await p.click('[data-sold="ZZT|m4|2026-12-08"]');await p.waitForTimeout(400);ok(await p.getAttribute('#sheet #brGo','href')==='https://www.etoro.com/markets/zzt','sell sheet link');await p.close();
// Nordnet: app link + search chip
p=await open({wt_broker:'nordnet'},'?buy='+encodeURIComponent('ZZT|m4|2026-12-08'));ok(await p.getAttribute('#brGo','href')==='https://www.nordnet.no/'&&/Open Nordnet/.test(await p.textContent('#brGo')),'Nordnet opens the site');ok(await p.$('#brkB [data-cp="ZZT"]')!==null,'symbol ready to copy');await p.close();
// keys connected (Pro): one-tap button instead of the link
p=await open({wt_broker:'etoro',wt_etoro:JSON.stringify({api:'a',usr:'u',env:'demo'})},'?buy='+encodeURIComponent('ZZT|m4|2026-12-08'));ok(await p.$('#etB')!==null&&await p.$('#brGo')===null,'with keys: one-tap button, no link');await p.close();
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`broker: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
