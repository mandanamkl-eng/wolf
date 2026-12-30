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
// a coin with a fresh price from a stream says live in lists and on its page, in every stock session, and never a pre-market tag; with an old price it says delayed in both (judge, 25 Dec 2026; one function for all pages since 29 Dec 2026)
const dot=await ev("(()=>{const k=[D.pxat,D.ses,PXT.NEAR],o=[];for(const s of ['reg','pre','post'])for(const n of [1,40]){D.ses=s;PXT.NEAR={ts:Date.now()-n*6e4,src:'bn',rx:Date.now()};const L=feedTag('NEAR')+sesMini(D.items.NEAR),G=liveTag('NEAR',D.items.NEAR);o.push([s,n,/class=.live/.test(L),/class=.live/.test(G),/PRE|POST|market/i.test(L+G),/delayed 40 min/.test(L)&&/delayed 40 min/.test(G)])}[D.pxat,D.ses,PXT.NEAR]=k;return o})()");
ok(dot.length===6&&dot.every(x=>x[2]===(x[1]<12)&&x[3]===(x[1]<12)&&!x[4]&&x[5]===(x[1]===40)),'coin live or delayed '+JSON.stringify(dot));
// the condition rows are requirements: their titles may not state as a fact what is not true now
await ev("open('BTC')");await p.waitForSelector('.actcard .wwR',{timeout:15000}).catch(()=>{});const cond=await ev("(()=>{const h=waitHtml('BTC')||'';return [...h.matchAll(/<span><b>(.*?)<\\/b>/g)].map(m=>m[1])})()");
ok(cond.length===4&&cond.every(x=>/\bmust\b/.test(x)),'condition titles are requirements: '+cond.join(' | '));
// one live record on every page, each signal once (two versions of one rule fired at the same moment: 94 of 480 rows were twins)
const rec=await ev("(()=>{const J=(JR||MDLJ).closed.filter(q=>typeof q.r==='number'),u=new Set(J.map(q=>q.t+'|'+q.at+'|'+String(q.tf).replace(/b$/,''))),md=((MDL&&MDL.trades)||[]).filter(t=>t.status==='closed'&&t.r!=null).length,m4=((M4&&M4.closed)||[]).filter(x=>!x.past&&typeof x.r==='number').length;return [recAll().length,u.size+md+m4,J.length,recSay()]})()");
ok(rec[0]===rec[1]&&rec[3].includes(`: ${rec[0]} finished`),'record counts each signal once '+JSON.stringify(rec));console.log('record',rec[3]);
await ev("cur=null;PAGE='sig';render()");await p.waitForTimeout(1500);const sg=await p.evaluate(()=>document.querySelector('#view').textContent);ok(sg.includes(`${rec[0]} finished`)&&!/no live result yet/.test(sg),'Signals prints the same record');
// WOLF Models, Review counts the same signals as Home, Signals and My record (three readers, 25 Dec 2026: 481 against 387)
const rv=await ev("(()=>{const d=document.createElement('div');d.innerHTML=mdlReview(MDL,Object.keys(MDL.models));const m=/(\\d+) closed signals.*?· (\\d+)% closed in profit · average ([^%]+)%/.exec(d.textContent)||[];const s=perfStats(recAll());return [m[1],m[2],m[3],recAll().length,Math.round(s.win),lgData().n,recSay()]})()");
ok(+rv[0]===rv[3]&&+rv[1]===rv[4]&&rv[6].includes(rv[0]+' finished, '+rv[1]+'%'),'Review and the one record agree '+JSON.stringify(rv));console.log('review',JSON.stringify(rv).slice(0,200));
// one set of support and resistance: the first line of the WOLF chart is the line of the Price cycle chart on the same candles; agree_test does all names (I16)
await ev("open('NVDA')");await p.waitForTimeout(1500);
const sr=await ev("(()=>{let n=0,b=[];for(const t in D.items)for(const f of ['1h','4h','1d','1w']){const x=(D.items[t].tf||{})[f];if(!x||!x.pc||!x.pc.length||!x.ind)continue;const m=srNow(t,D.items[t],kind(t)==='crypto',f),q=srOne(t,D.items[t],f);n++;if(m.r!=null&&q.r[0]!==m.r||m.s!=null&&q.s[0]!==m.s||q.r[1]<=q.r[0]||q.s[1]>=q.s[0])b.push(t+f)}return [n,b]})()");
ok(sr[0]>0&&!sr[1].length,'one support and resistance per timeframe '+JSON.stringify(sr));console.log('sr',sr[0]);
const lt=await ev("(()=>{const h=levelsCard(D.items.NVDA).replace(/<[^>]+>/g,' ');return h})()");ok(!/\\b[RS][123]\\b/.test(lt)&&/Not support or resistance/.test(lt)&&/How far the price usually moves/.test(lt),'usual moves are not called R and S '+lt.slice(0,200));
// one rule, one name on every page (B9)
const nm=await ev("['m4','M4','m4x','tps','4h','4hb','8h'].map(k=>[sysName(k,'NVDA'),clName(({m4:'swing',M4:'swing',m4x:'intense'})[k]||k)]).concat([[sysName('m4','BTC'),clName('crypto')]])");ok(nm.every(x=>x[0]===x[1]),'one name per rule '+JSON.stringify(nm));
const rn=await ev("mdlReview(MDL,Object.keys(MDL.models)).replace(/<[^>]+>/g,' ')");ok(!/Trend · WOLF/.test(rn)&&/WOLF Swing/.test(rn),'Review calls it WOLF Swing');
// a paused rule and a sold model trade give no order to a reader who owns nothing; an index of fear cannot be bought
const cmd=await ev("Object.keys(D.items).filter(t=>!ownsT(t)).map(t=>[t,actU(t,D.items[t]).a,act(D.items[t]).f]).filter(x=>x[1]==='sell'||/^30m/.test(x[2]))");ok(cmd.length===0,'no SELL and no paused rule for a non-owner: '+JSON.stringify(cmd.slice(0,5)));
await ev("open('VIX')");await p.waitForTimeout(900);const vx=await view();ok(/Cannot be bought/.test(vx)&&!/Buy ladder|Past test:|notification when it comes/i.test(vx),'VIX page has no buy text | '+(vx.match(/.{0,80}(Buy ladder|Past test:|notification when it comes).{0,60}/i)||[vx.slice(0,300)])[0]);
// "Own it?" on a signal that is no buy any more names one reason, never a list of possible ones (I33)
const own1=await ev("(()=>{const o=[];for(const s of document.querySelectorAll('#sheet'))s.remove();for(const w of [...(todoNow().watch||[]).slice(0,1).map(x=>x[3]),'PRU|m4|2026-12-08']){askBought(w,99);const m=document.getElementById('sheet');o.push(m?m.textContent.replace(/\\s+/g,' ').slice(0,330):'');if(m)m.remove()}return o})()");ok(own1.length&&own1.every(x=>x&&!/or WOLF cannot check/.test(x)&&/(Take a look|over|closed|paused|Wait)/.test(x)),'one reason in Own it '+JSON.stringify(own1));console.log(own1.join('\n'));
// a price carries its own day, also when the whole feed stops
const day=await ev("(()=>{const k=[D.pxat,D.at,window.PXT,window.OFFP],d=completedSession();let q=prevTd(prevTd(prevTd(d)));D.pxat=D.at=new Date(nyMs(q+' 15:00')).toISOString();window.PXT={};window.OFFP=null;const s=clsSay('NVDA');[D.pxat,D.at,window.PXT,window.OFFP]=k;return [s,dfNice(q),dfNice(d)]})()");ok(day[0].includes('last price '+day[1])&&!day[0].includes(day[2]),'an old price is dated with its own day '+JSON.stringify(day));
// the Shield and the plan give one market answer when the index is just over its long average
const mk=await ev("(()=>{const J={at:new Date().toISOString(),shield:{at:new Date().toISOString(),all:'red',idx:{SPY:{px:740.2,sma200:732.8,back:747.5}}}},k=window.PXL;window.PXL={};const r=[mktPlan(J,{bull:true}),shHtml(J).includes(shBand(J)),shBand(J)];window.PXL=k;return r})()");ok(mk[0]===mk[2]&&mk[1]&&/still careful/.test(mk[2]),'one market answer '+JSON.stringify(mk));
// the past of a coin never holds a jump that only another coin or a broken feed can give
for(const f of ['ARB','TIA','OP','TAO','SUI','UNI','APT','POL','HYPE']){const y=JSON.parse(fs.readFileSync(__dirname+'/../../past/'+f+'.json')),m=Math.max(...y.s,...y.x);ok(m<5000,f+' largest two-week move '+m/10+'%')}
ok(!errs.length,'no page errors '+errs);console.log(`right info: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})().catch(e=>{console.log('test crashed',e.message);process.exit(1)});
