const {chromium}=require('playwright'),fs=require('fs');const TD=process.env.WOLF_TEST_DATA+'/trade/data/';
let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL '+m))};
// owner 25 Dec 2026: in Simple the front lines use no rule name, no indicator name and no unexplained percentage; the exact words stay one tap away and in Advanced
(async()=>{const H=fs.readFileSync(process.argv[2]||(typeof WOLF_INDEX!=='undefined'?WOLF_INDEX:require('path').join(__dirname,'../../index.html')),'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch();
const A=Date.parse(JSON.parse(fs.readFileSync(TD+'elc.json','utf8')).at);
for(const lv of ['beg','adv']){const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();
 await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}});
 await p.clock.install({time:new Date(A+8*6e4)});
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'domcontentloaded'});await p.clock.runFor(3000);await p.waitForTimeout(600);
 for(const t of (process.env.SY||'BTC,ETH,PFE,NVDA,TSLA,KO,MU,SO').split(',')){await p.evaluate(t=>window.__ev("open('"+t+"')"),t);for(let i=0;i<5;i++){await p.clock.runFor(900);await p.waitForTimeout(250)}
  const r=await p.evaluate(()=>{const q=s=>[...new Set([...document.querySelectorAll(s)].map(e=>e.textContent.trim().replace(/\s+/g,' ').slice(0,210)))];return {S:q('.wwS'),H:q('.wwH'),tap:q('details.tap1>summary'),look:q('.actcard div.mut[data-nofold]').filter(x=>/short-term measure|4-hour view/.test(x)),word:q('.actcard .big1'),w:q('#sec-ans div, .ans div').filter(x=>/^(No buy now|Nothing to do now|No buy or sell)/.test(x))}});
  const all=r.S.concat(r.H,r.look,r.tap.filter(x=>!/^Risk/.test(x))),J=all.join(' | ');
  if(lv==='beg'){ok(!/EMA|RSI|MACD|WOLF (Swing|Crypto)|Trend 4h|stars|\d%|\d-hour|\b[48]h\b/.test(J),t+' Simple: no rule name, indicator or percentage in the front lines | '+J);
   if(t==='BTC'||t==='ETH')ok(/^WOLF is not buying coins now\. Bitcoin is far under its average price of the last 200 days/.test(r.S[0]||''),t+' Simple: the coin sentence | '+r.S);
   if(t==='BTC'){const on=await p.evaluate(()=>{const e=document.querySelector('[data-offn]');return [e?e.textContent:'',/coin rule is off/.test(document.getElementById('view').textContent)]});ok((on[0]===''||on[0]==='These numbers are from the times WOLF was buying coins.')&&!on[1],'BTC Simple: the note above the past test has no rule word | '+on)}
   if(t==='PFE')ok(/^Its short-term measure was at a low and has just turned up\.$/.test(r.look[0]||'')&&r.word[0]==='Watch · not a buy','PFE Simple: the second-rule note names no chart | '+r.look);
   {const o=await p.evaluate(t=>{const o=plainOf(t);return {sh:o.answer.short||'',k:o.answer.k,sg:o.answer.signal||null}},t);
    if(r.S.length&&!/Every condition/.test(r.S[0]))ok(o.sh&&o.sh.split(/\s+/).length<=10&&!/EMA|RSI|rule|\d/.test(o.sh),t+': a short reason of at most ten words, no rule or indicator name | '+o.sh);
    if(t==='BTC')ok(o.sh==='Bitcoin is under its long average. WOLF waits.','BTC: the short reason says the same fact as the full sentence | '+o.sh);
    if(t==='PFE')ok(o.k==='look'&&o.sg&&o.sg.price>0&&o.sg.stop>0&&o.sg.stop<o.sg.price&&Math.abs(o.sg.stopPct-100*(1-o.sg.stop/o.sg.price))<0.06&&o.sg.noGoal===true&&o.sg.known>o.sg.start&&o.sg.ends>=o.sg.known,'PFE: the watched signal gives price, stop, no goal, the time it was known and its end | '+JSON.stringify(o.sg))}
   if(t==='PFE')ok(/^PFE is under its average price of the last 200 days/.test(r.S[0]||'')&&r.look.length===1&&!/Worth a look/.test(J),'PFE Simple: wait sentence and one reason under the one word WATCH | '+r.S+' | '+r.look);
   if(r.H.length)ok(/^What WOLF is waiting for · \d of \d are there$/.test(r.H[0].replace(/(are there)What WOLF waits for\d of \d are there$/,'$1')),t+' Simple: heading of the conditions | '+r.H);
   const pt=await p.evaluate(()=>[...document.querySelectorAll('details.tap1 b[data-pt]')].map(e=>e.textContent));
   if(r.tap.some(x=>/^In the past this won \d+ times of 100/.test(x)))ok(pt.length&&pt.every(x=>/^Past test: \d+% won, [+-]?[\d.]+% a trade after [\d.]+% costs(, −[\d.]+% after 2% \(eToro\))?\.$/.test(x)),t+' Simple: the exact past test is inside the opened line | '+pt)}
  else{if(t==='BTC')ok(/daily EMA 200, and Bitcoin is \d+% under it/.test(r.S[0]||'')&&/^What the WOLF Crypto rule needs to buy/.test(r.H[0]||''),'BTC Advanced keeps the exact sentence | '+r.S+' | '+r.H);
   if(t==='PFE')ok(/^By Trend 4h \(2 stars\): Its strength was low on the 4-hour view/.test(r.look[0]||'')&&r.word[0]==='Watch · not a buy'&&r.tap.some(x=>/^Past test: \d+% won, /.test(x)),'PFE Advanced keeps rule name and past test | '+r.look+' | '+r.tap)}}await c.close()}
await b.close();console.log(`plain words: ${P} passed, ${F} failed`);process.exit(F?1:0)})().catch(e=>{console.log(e.message);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
