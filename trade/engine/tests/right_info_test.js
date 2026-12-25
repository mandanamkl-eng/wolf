// 25 Dec 2026: a stopped stock is not shown as alive, one model trade has one result on every page, a coin without a rule shows no past test of a rule, and the past of a coin is that coin's
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={');const b=await chromium.launch();const errs=[];
const p=await (await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Europe/Oslo'})).newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','pro')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const ev=s=>p.evaluate(s=>window.__ev(s),s),view=()=>p.$eval('#view',e=>e.innerText);
const dead=await ev("Object.keys(D.items).filter(t=>stopD(t))"),live=await ev("['NVDA','SPY','BTC','SATS'].filter(t=>stopD(t))");
ok(dead.includes('WBD')&&live.length===0,'stopped names: '+dead+' | wrongly stopped: '+live);
for(const t of dead){await ev(`open('${t}')`);await p.waitForTimeout(300);const v=await view();ok(/No new prices since \d+ \w+ \d{4}/.test(v)&&!/WOLF says|Growth start|Decline start|notification when it comes/i.test(v),t+' shows its last day and no signal or date')}
// one trade, one result: the row uses the entry and the price of now
const bad=await ev("Object.entries(D.items).flatMap(([t,it])=>Object.values(it.sig||{}).filter(s=>s.state==='hold'&&s.entry>0&&pxNow(t)>0).map(s=>[t,pnlNow(t,s),100*(pxNow(t)/s.entry-1)])).filter(x=>Math.abs(x[1]-x[2])>.01)");
ok(bad.length===0,'result = price now against the entry: '+JSON.stringify(bad.slice(0,3)));
const ho=await ev("(()=>{const n=Object.keys(D.items).find(t=>kind(t)!=='crypto'&&!stopD(t)&&act(D.items[t]).a==='hold');if(!n)return null;const s=act(D.items[n]).s;s.pnl=-55.5;s.px=1;return [n,s.entry,pnlNow(n,s)]})()");
if(ho){await ev("cur=null;PAGE='trade';render()");await p.waitForTimeout(600);const v=await p.$eval('#view',e=>e.textContent);ok(!/-55\.5%/.test(v),'an old stored result is not shown for '+ho[0])}
ok(await ev("(()=>{const t=Object.keys(D.items).find(t=>kind(t)==='crypto'&&!M4COINS.includes(t));return !t||!/Past test/.test(ansCard(t,D.items[t]))})()"),'no past test on a coin without a rule');
// the past of a coin never holds a jump that only another coin or a broken feed can give
for(const f of ['ARB','TIA','OP','TAO','SUI','UNI','APT','POL','HYPE']){const y=JSON.parse(fs.readFileSync(__dirname+'/../../past/'+f+'.json')),m=Math.max(...y.s,...y.x);ok(m<5000,f+' largest two-week move '+m/10+'%')}
ok(!errs.length,'no page errors '+errs);console.log(`right info: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})().catch(e=>{console.log('test crashed',e.message);process.exit(1)});
