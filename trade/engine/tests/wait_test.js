// "Wait" must say what WOLF waits for, on every level, and the checks must be the rule of engine/m4.py (same candidates as the engine's own list).
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const TD=process.env.WOLF_TEST_DATA+'/trade/data/',J=f=>JSON.parse(fs.readFileSync(f,'utf8')),uni=new Set(fs.readFileSync(path.join(__dirname,'..','m4_symbols.txt'),'utf8').split(/\s+/).filter(Boolean));
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),errs=[];
const go=async(lv,sym)=>{const c=await b.newContext({viewport:{width:lv==='beg'?320:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await wolfReady(p,{clock:true,elc:false,px:{}});
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.clock.setSystemTime(Date.parse('2026-12-17T14:50:00Z'));
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+sym,{waitUntil:'networkidle'});await p.waitForSelector('.actcard');await p.waitForTimeout(1500);return {c,p}};
for(const lv of ['beg','adv','pro']){const {c,p}=await go(lv,'BTC');const t=await p.innerText('.actcard');
 ok(/Wait/.test(t),lv+': the answer is on the Bitcoin page');ok((lv==='beg'?/WOLF is not buying coins now\. Bitcoin is far under its average price of the last 200 days/:/buys no coin while Bitcoin is under its daily EMA 200/).test(t),lv+': says why');ok(await p.locator('.actcard .wwR').count()===4&&await p.locator('.actcard .wwR').last().isVisible(),lv+': all four conditions visible, one fact counted once (Bitcoin above its long average is the uptrend row), RSI(2) and MACD each on their own row');
 ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lv+': fits the screen');ok(await p.locator('.actcard').count()===1,lv+': one answer');await c.close()}
{const {c,p}=await go('pro','MRK');ok(/4 of 4 now/.test(await p.innerText('.actcard')),'MRK: an engine candidate meets every condition');
 const no=await p.evaluate(()=>[...WT.noM4]),syms=await p.evaluate(()=>Object.keys(WT.items()).filter(k=>!WT.m4c.includes(k)));
 ok(no.every(x=>!uni.has(x)),'no scanned stock is on the not-scanned list');const cr=new Set('TAO HYPE HBAR ICP FIL ETC APT ARB OP INJ TIA SEI PEPE SHIB WIF FET RENDER AAVE UNI ATOM ENA ONDO POL ALGO'.split(' '));ok(syms.every(x=>uni.has(x)||no.includes(x)||cr.has(x)),'every app stock is scanned or listed as not scanned');
 const m4=J(TD+'m4.json'),ca=m4.cands,top=ca[ca.length-1][0],S=syms.filter(x=>uni.has(x)&&fs.existsSync(TD+'c/'+x+'.json')),dd={};S.forEach(x=>{const d=((J(TD+'c/'+x+'.json')||{})['1d']||{}).ind;if(d)dd[x]=d});
 const mine=await p.evaluate(dd=>Object.keys(dd).map(k=>[k,WT.wait(dd[k],false)]).filter(x=>x[1]).map(([k,w])=>[k,w.r2,w.trend&&w.fib>=.382&&w.r2<10&&w.macd===true]),dd);
 const eng=ca.map(x=>x[1]).filter(x=>dd[x]),me=mine.filter(x=>x[2]&&x[1]<top-.05).map(x=>x[0]);console.log('compared',mine.length,'stocks; engine',eng.join(','),'; app',me.join(','));
 ok(eng.length>3&&eng.every(x=>mine.find(y=>y[0]===x&&y[2])),'every engine candidate passes in the app');ok(me.every(x=>eng.includes(x)),'the app shows no extra candidate');await c.close()}
{const {c,p}=await go('adv','HYPE');ok(/no tested buy rule for HYPE/.test(await p.innerText('.actcard')),'a coin without a rule says so');await c.close()}
ok(!errs.length,'no page errors '+errs.slice(0,2).join('|'));console.log(`wait: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
