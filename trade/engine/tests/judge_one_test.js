// Judge report 23 Dec 2026, items 3, 5, 6, 10, 11: one "do now" list, one price, one record count, no "Hold" for a reader who owns nothing, one condition per row.
// Needs the private snapshot of 17 Dec 2026 (WOLF_TEST_DATA). The clock is 20:45Z, the US market is open; newer file times are moved back like in the judge's own walk.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const CL=Date.parse('2026-12-17T20:45:00Z'),TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{const H0=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),errs=[];
// ---- item 1: only a rule that passed its test may say BUY NOW. On this day every fresh signal is from the two-star 4h rule (test too thin): nothing may be offered.
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true});await c.clock.install({time:CL});await c.addInitScript(()=>{try{localStorage.setItem('wt_lvl','beg');localStorage.setItem('wt_inst','1')}catch(e){}});
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H0,contentType:'text/html'}));
 await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html');await p.waitForTimeout(600);await p.clock.runFor(6000);await p.waitForTimeout(600);
 const G=await p.evaluate(()=>{const T=__wt.todoNow(),R=(t,k)=>__wt.rulePass([t,k,{},'x']);return {ready:T.ready.length,wait:T.wait.length,watch:T.watch.map(x=>x[0]).sort(),dec:T.watch.map(x=>{const d=__wt.decide(x[3]);return d.k+'/'+d.why}),raw:T.watch.map(x=>__wt.decide(x[3],null,true).k),bc:document.querySelectorAll('.bc[data-card]').length,ib:window.__ibAct().filter(x=>x[0]==='buy').length,
   pass:[R('QQQ','tps')],fail:[R('PFE','4h'),R('NVDA','M4'),R('BTC','M4'),R('PFE','4hb'),R('BTC','8h'),R('QQQ','🔥 INTENSE'),R('PFE','30m')],say:[__wt.lookSay('swing'),__wt.lookSay('crypto'),__wt.lookSay('intense'),__wt.lookSay('4h'),__wt.lookSay('4hb'),__wt.lookSay('tps')],ns:__wt.noStopSay('XLK|tps|s').replace(/<[^>]+>/g,''),cl:['4hb','4h','swing','tps','intense'].map(k=>(__wt.clLine(k).match(/<summary>(.*?)<\/summary>/)||[])[1]),clIn:['4hb','4h','swing','tps'].map(k=>(__wt.clLine(k).match(/<b data-pt>(.*?)<\/b>/)||[])[1]),btn:[...document.querySelectorAll('#view button')].filter(b=>/^(Buy now|BUY NOW)/.test(b.innerText.trim())&&b.offsetParent).length}});
 ok(G.pass.every(Boolean)&&G.fail.every(x=>!x),'owner 23 Dec: one written bar decides every rule: only WOLF 90 passes it; Swing, Crypto and both Trend 4h rules are watched | '+JSON.stringify([G.pass,G.fail]));
 ok(/won 68 of 100, \+0\.53% a trade after costs\. Buying any of these stocks on any day and holding 10 days gave \+0\.46%\./.test(G.say[0])&&/won 69 of 100, \+0\.68%.*gave \+0\.88%\./.test(G.say[1])&&/too few trades/.test(G.say[2]),'a watched rule shows its record beside what no rule gave | '+G.say.join(' | '));
 // judge 23 Dec, full walk: the reason a rule is only watched is the first condition of the bar it fails, never "too few to judge" on thousands of trades
 ok(/^It did not clearly beat buying on any day\. In the test it won 68 of 100/.test(G.say[0])&&/^It did not beat buying on any day\. In the test it won 60 of 100, \+0\.67%/.test(G.say[3])&&/^It is tested on 2\.7 years only\. In the test it won 57 of 100, \+1\.08%/.test(G.say[4])&&/^In the test it won 84 of 100, \+0\.88% a trade after costs\. Buying QQQ on any day and holding 3 days gave −0\.06%\.$/.test(G.say[5]),'each watched rule names the condition it fails; WOLF 90 names none | '+G.say.slice(3).join(' | '));
 ok(G.cl[0]==='In the past this won 57 times of 100. It is tested on 2.7 years only. Not proven.'&&G.cl[1]==='In the past this won 60 times of 100. It did not beat buying on any day. Not proven.'&&/It did not clearly beat buying on any day\. Not proven\.$/.test(G.cl[2])&&G.cl[3]==='In the past this won 84 times of 100.'&&G.clIn[0]==='Past test: 57% won, +1.08% a trade.'&&G.clIn[1]==='Past test: 60% won, +0.67% a trade.'&&/^Past test: \d+% won, \+[\d.]+% a trade\.$/.test(G.clIn[2])&&G.clIn[3]==='Past test: 84% won, +0.88% a trade.'&&/only 10 trades, too few for a win rate/.test(G.cl[4])&&!G.cl.slice(0,4).some(x=>/too few/.test(x)),'the rule line says the same reason | '+G.cl.join(' | '));
 // WOLF 90 passed the bar but has no stop by design; the app's rule "no BUY NOW without a stop" stays, and the card says all of it plainly
 ok(/Take a look: this rule passed its test\./.test(G.ns)&&/It has no stop-loss, by design: it buys more on lower closes\. Its worst tested trade on XLK lost 11\.6%, and inside a trade it was down 12% to 24% at the deepest\. WOLF shows no Buy now without a stop, so the decision is yours\./.test(G.ns),'WOLF 90: no stop, worst tested loss of that fund, decision is the user\'s | '+G.ns.slice(-190));
 ok(G.watch.join()==='GD,PFE,ZTS'&&G.ready===0&&G.wait===0,'the three two-star signals are watched, none is ready | '+JSON.stringify(G));ok(G.dec.every(d=>d==='WAIT/watch')&&G.raw.every(k=>k!=='READY'),'the one decision says watching, also for a real order');
 ok(G.bc===0&&G.ib===0&&G.btn===0,'no buy card on Home, no buy in the inbox, no buy button | '+G.bc+' '+G.ib+' '+G.btn);
 await p.locator('#nav button',{hasText:'Signals'}).click();await p.clock.runFor(1500);await p.waitForTimeout(300);const sgN=await p.evaluate(()=>(document.getElementById('view').innerText.match(/Nothing to (do|buy) now/g)||[]).length);const sg=await p.evaluate(()=>{document.querySelectorAll('#sgTodo details').forEach(d=>d.open=true);return document.getElementById('sgTodo').innerText});
 ok(sgN===1&&/Watching only \(3\)/.test(sg)&&/WATCHING\s*PFE/i.test(sg)&&!/BUY NOW/i.test(sg),'Signals says the same: nothing to do, 3 watching | '+sg.replace(/\n+/g,' ').slice(0,150));
 // ---- judge round 2 (23 Dec 2026), A: Home said "Waiting for the US open" for the names Signals called "Watching only"
 await p.locator('#nav button').first().click();await p.clock.runFor(1500);await p.waitForTimeout(300);const hm=await p.evaluate(()=>document.getElementById('view').innerText);
 const hmAll=await p.evaluate(()=>document.getElementById('view').textContent);
 // 25 Dec 2026: the Simple Trade page (design) says it as "3 things to look at · Not a buy" with one card per name; the older line stays valid where it is shown.
 ok((/Watching only: PFE, ZTS, GD/.test(hm)||(/\b3 things to look at/.test(hm)&&/Not a buy/.test(hm)&&['PFE','ZTS','GD'].every(t=>new RegExp('\\b'+t+'\\b').test(hmAll))))&&!/Waiting for the US open/.test(hm)&&!/BUY NOW/i.test(hm),'A: Home says watching, and promises no open time | '+(hm.match(/[^\n]*(Watching only|things to look at|Waiting for the US)[^\n]*/)||[''])[0].slice(0,120));
 // ---- E: the amount line of the buy card can be read without marking a rule
 const am=await p.evaluate(()=>{const tx=h=>h.replace(/<[^>]+>/g,' ');localStorage.setItem('wt_amt','2500');const a=tx(__wt.riskRow({buy:100,stop:85,tg:106},100,null));localStorage.removeItem('wt_amt');return [a,tx(__wt.riskRow({buy:100,stop:85,tg:106},100,null))]});
 ok(/With your amount per trade, \$2,500:\s+at the stop\s+−\$375/.test(am[0])&&/You have set no amount yet\. Example with \$1,000:\s+at the stop\s+−\$150/.test(am[1]),'E: her own amount on the buy card, or the plain example | '+am[0].slice(0,70)+' | '+am[1].slice(0,70));
 // ---- G: no "HOLD" on any list for a name the reader does not own
 await p.evaluate(()=>localStorage.setItem('wt_fav',JSON.stringify(['NVDA','BTC','ETH','SOL','SPY'])));await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/');await p.waitForTimeout(500);await p.clock.runFor(3000);await p.waitForTimeout(300);
 for(const pg of ['watch','sig','trade']){await p.evaluate(g=>{const x=document.querySelector('#nav [data-pg="'+g+'"]');x&&x.click()},pg);await p.clock.runFor(1200);await p.waitForTimeout(250);const v=await p.evaluate(()=>document.getElementById('view').innerText);
  ok(!/\bHOLD\b/.test(v),'G: no HOLD on '+pg+' | '+(v.match(/[^\n]*\bHOLD\b[^\n]*/)||[''])[0].slice(0,80));if(pg==='watch')ok(/NVDA[\s\S]{0,60}Wait\s+no buy now/.test(v),'G: Watchlist row of NVDA says the same as its page (wait, no buy now) | '+(v.match(/NVDA[^\n]*(\n[^\n]*){0,4}/)||[''])[0].replace(/\n+/g,' / ').slice(0,90))}
 // ---- G2: in Pro too, the model's open signals are named as the model's, never "Hold" (hidden lists included)
 await c.close()}
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true});await c.clock.install({time:CL});await c.addInitScript(()=>{try{localStorage.setItem('wt_lvl','pro');localStorage.setItem('wt_inst','1')}catch(e){}});
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H0,contentType:'text/html'}));
 await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/');await p.waitForTimeout(500);await p.clock.runFor(3000);await p.waitForTimeout(300);
 for(const pg of ['trade','sig','watch']){await p.evaluate(g=>{const x=document.querySelector('#nav [data-pg="'+g+'"]');x&&x.click()},pg);await p.clock.runFor(1200);await p.waitForTimeout(250);const v=await p.evaluate(()=>document.getElementById('view').textContent);
  ok(!/\bH(OLD|old)\b/.test(v),'G2: Pro '+pg+' has no Hold for a reader who owns nothing | '+(v.match(/.{30}\bH(OLD|old)\b.{30}/)||[''])[0]);if(pg==='trade')ok(/MODEL OPEN/.test(v)||/Model open/.test(v),'G2: the open model signals are still listed, as the model\'s')}
 await c.close()}
// ---- the checks below need a buy that is ready. The two-star rule is marked "tested" in the page under test, as if it had passed: this exercises the one list, not the rule.
const H=H0.replace('"4hb":{"name":"Trend 4h","tag":"too_few"','"4hb":{"name":"Trend 4h","tag":"tested"').replace(/("4hb":\{.*?"buy":)false/,'$1true');ok(H!==H0,'the built-in claims table has the two-star rule as "too_few"');
for(const lv of ['beg','pro']){const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true});await c.clock.install({time:CL});
 await c.addInitScript(l=>{try{if(!localStorage.getItem('j_i')){localStorage.setItem('j_i','1');localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_look','dark');localStorage.setItem('wt_inst','1')}}catch(e){}},lv);
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
 const W=ms=>p.clock.runFor(ms).then(()=>p.waitForTimeout(250)),open=async h=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html'+(h||''));await p.waitForTimeout(600);await p.clock.runFor(3000);await p.waitForTimeout(600)};
 // ---- item 3: one list
 await open();await W(3000);
 const A=await p.evaluate(()=>{const T=__wt.todoNow();return {ready:T.ready.map(x=>x[3]).sort(),over:T.over.map(x=>x[3]),sell:T.sell.length,bc:[...new Set([...document.querySelectorAll('.bc[data-card]')].map(e=>e.dataset.card))].sort(),ib:window.__ibAct().filter(x=>x[0]==='buy').map(x=>(/BUY ([A-Z.]+)/.exec(x[2])||[])[1]).sort(),dec:T.over.map(x=>{const d=__wt.decide(x[3]);return d.k+'/'+d.why})}});
 ok(A.ready.length>0&&A.ready.length<=2,lv+': at most 2 new buys a day | '+A.ready);
 ok(JSON.stringify(A.bc)===JSON.stringify(A.ready),lv+': Home shows exactly the ready list | '+A.bc+' vs '+A.ready);
 ok(JSON.stringify(A.ib)===JSON.stringify(A.ready.map(x=>x.split('|')[0]).sort()),lv+': the inbox asks action for the same buys | '+A.ib);
 ok(A.over.length>0&&A.dec.every(d=>d==='WAIT/cap'),lv+': a valid buy over the daily cap is "not today" in the one decision | '+A.dec);
 await p.locator('#nav button',{hasText:'Signals'}).click();await W(1500);
 const sg=await p.evaluate(()=>{const e=document.getElementById('sgTodo');return e?e.innerText:''});
 ok(A.ready.every(x=>sg.includes(x.split('|')[0]))&&A.over.every(x=>!new RegExp('\\b'+x.split('|')[0]+'\\b').test(sg)),lv+': Signals opens with the same list | '+sg.replace(/\n+/g,' ').slice(0,160));
 ok(new RegExp(A.sell+' to sell · '+A.ready.length+' ready').test(sg),lv+': the same counts');
 const gb=await p.evaluate(()=>[...document.querySelectorAll('#view button')].filter(b=>/^(Buy now|BUY NOW)/.test(b.innerText.trim())&&b.offsetParent).map(b=>(b.closest('[data-card],[data-t],.row,.sum')||b).innerText.replace(/\n+/g,' ').slice(0,40)));
 ok(gb.every(t=>A.ready.some(x=>t.includes(x.split('|')[0]))),lv+': no buy button on Signals outside the list | '+gb.join(' ; '));
 // ---- item 6: one count of finished signals
 const all=await p.evaluate(()=>document.body.innerText),R=await p.evaluate(()=>{const r=__wt.recAll();return [r.length,r.filter(x=>x.r>0).length]});
 const seen=[...all.matchAll(/(\d{3}) (?:finished|closed) (?:signals|trades)/g)].map(m=>+m[1]);ok(seen.every(n=>n===R[0]),lv+': every count of finished signals is '+R[0]+' | '+seen);
 // ---- item 5: one price and one change
 await p.evaluate(()=>localStorage.removeItem('wt_page'));await open();await W(3000);
 for(const [t,nm] of [['SPY','S&P 500'],['BTC','Bitcoin']]){const q=await p.evaluate(([t,nm])=>{const g=s=>[...document.querySelectorAll(s)].map(e=>e.innerText.replace(/\n+/g,' '));const px=__wt.pxNow(t);return {px,tile:g('#mk .pt').find(x=>x.includes(nm))||'',moon:(g('.mn-n, .mmC, [class*=mm]').find(x=>x.includes(nm)&&/%/.test(x))||''),wx:g('#mk .wxy').join(' ')}},[t,nm]);
  const s=t==='BTC'?Math.round(q.px).toLocaleString('en-US'):q.px.toFixed(2),pc=(/[+\-−][\d.]+%/.exec(q.tile)||[''])[0];
  ok(q.tile.includes(s),lv+' '+t+': the tile shows the shared price '+s+' | '+q.tile);ok(pc&&q.moon.includes(pc),lv+' '+t+': moon and tile show the same change '+pc+' | '+q.moon.slice(0,60));
  if(t==='SPY')ok(!/%/.test(q.wx)||q.wx.includes(pc),lv+': the weather sentence uses the same change | '+q.wx.slice(0,120));
  await open('#'+t);await W(2500);const pg=await p.evaluate(()=>(document.querySelector('.det')||document.body).innerText.slice(0,400));ok(pg.replace(/,/g,'').includes(t==='BTC'?String(Math.round(q.px)):s),lv+' '+t+': its own page shows the same price | '+pg.replace(/\n+/g,' ').slice(0,90));await open();await W(2500)}
 // ---- item 10: the model's position is not the reader's
 await open('#NVDA');await W(2500);
 const N=await p.evaluate(()=>({a:(document.querySelector('.actcard')||{}).innerText||'',pp:(document.querySelector('.ppass summary')||{}).innerText||'',st:__wt.D.items.NVDA.sig['4hb'].state,own:Object.keys(__wt.POS).length}));
 ok(N.st==='hold'&&N.own===0,'NVDA: the model holds it and the reader owns nothing');ok(!/\bHold\b/i.test(N.a)&&/No buy now/.test(N.a),lv+': the answer does not tell a non-owner to hold | '+N.a.replace(/\n+/g,' ').slice(0,120));
 ok(/Wait/.test(N.pp)&&!/HOLD/i.test(N.pp),lv+': the passport says the same as the answer | '+N.pp.replace(/\n+/g,' '));ok(!/\b[1-9] trades,|too few trades to mean/.test(N.a),lv+': no win rate from a handful of trades');
 // ---- item 11: one condition per row, one RSI(2), one distance to EMA 200
 await open('#BTC');await W(2500);await p.evaluate(()=>document.querySelectorAll('#view details').forEach(d=>d.open=true));await W(800);
 const B=await p.evaluate(()=>({rows:[...document.querySelectorAll('.actcard .wwR')].map(e=>[e.classList.contains('ok'),e.innerText.replace(/\n+/g,' ')]),a:document.querySelector('.actcard').innerText,all:document.body.innerText}));
 const RS='(?:RSI\\(2\\)|2-day momentum score|2-day strength score)',MC=/MACD|Momentum trend|Strength trend/,rs=B.rows.find(r=>new RegExp(RS+' is').test(r[1])),v=rs&&+new RegExp(RS+' is (\\d+)').exec(rs[1])[1];   // Simple says the same numbers in plain words
 ok(rs&&rs[0]===(v<10)&&!MC.test(rs[1]),lv+': the RSI(2) row is marked by its own number only | '+(rs||[]).join(' '));ok(B.rows.filter(r=>MC.test(r[1])).length===1,lv+': MACD has its own row');
 ok((lv==='beg'?/WOLF is not buying coins now/.test(B.a)&&!/coin rule is off/.test(B.a)&&(!/These numbers are from/.test(B.a)||/These numbers are from the times WOLF was buying coins\./.test(B.a)):/coin rule is off now/.test(B.a))&&!/must rise about/.test(B.a),lv+': says plainly that the coin rule is off');
 const r2=[...B.all.matchAll(new RegExp(RS+' (?:is|=) (\\d+)','g'))].map(m=>+m[1]),em=[...B.all.matchAll(/(\d+)% (?:under|below) (?:its )?(?:daily )?(?:EMA 200|200-day EMA|200-day average)/g)].map(m=>+m[1]);
 ok(r2.length>=2&&new Set(r2).size===1,lv+': one RSI(2) on the page | '+r2);ok(em.length>=2&&new Set(em).size===1,lv+': one distance to EMA 200 on the page | '+em);
 // ---- item 12: a 24-hour move for every coin, from the ticker that also gives its price
 const c24=await p.evaluate(()=>{const px=__wt.pxNow('ETH');const none=__wt.coin24('ETH');__wt.c24Take('ETH',{o:px/1.05,c:px,E:Date.now()});const q=__wt.coin24('ETH');__wt.c24Take('SOL',{o:10,c:11,E:Date.now()-11*60e3});return {none,ch:q&&q.ch,v:q&&q.v,px,old:__wt.coin24('SOL')}});
 ok(c24.none===null&&Math.abs(c24.ch-5)<1e-6&&c24.v===c24.px&&c24.old===null,lv+': coin 24 h move = shown price against the price 24 h ago, and none when the stream is silent or old | '+JSON.stringify(c24));
 // ---- item 13: the example on the buy card is the reader's own amount, or says that none is set
 await p.evaluate(()=>localStorage.removeItem('wt_page'));await open();await W(2500);const rk0=await p.evaluate(()=>(document.querySelector('.bc .rsk')||{}).innerText||'');
 await p.evaluate(()=>localStorage.setItem('wt_amt','250'));await open();await W(2500);const rk1=await p.evaluate(()=>(document.querySelector('.bc .rsk')||{}).innerText||'');await p.evaluate(()=>localStorage.removeItem('wt_amt'));
 ok(/You have set no amount yet\. Example with \$1,000:/.test(rk0)||/With the suggested \$/.test(rk0),lv+': without an amount the card says so | '+rk0.slice(0,90));ok(/With your amount per trade, \$250:/.test(rk1)||/With the suggested \$/.test(rk1),lv+': with an amount the card uses it | '+rk1.slice(0,90));
 await c.close()}
// judge 23 Dec, full walk: NVDA showed three chances of "up" (chance card 58%, an RSI line 55% "normal 54%", and 49 of 100 for the price line). One tested number stays.
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.clock.install({time:CL});await c.addInitScript(()=>{try{window.mlAll=true;localStorage.setItem('wt_lvl','pro');localStorage.setItem('wt_inst','1')}catch(e){}});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H0,contentType:'text/html'}));
 await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
 for(const t of ['NVDA','BTC']){await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html#'+t);await p.waitForTimeout(600);await p.clock.runFor(4000);await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const tx=document.getElementById('view').textContent,L=window.LASTCH||{};return {n10:(tx.match(/higher 10 days later/g)||[]).length,rsi:(tx.match(/RSI \(daily\) now \d+ · /g)||[]).length,t:L.t,up:L.up}});
  ok(r.n10===0&&r.rsi===0&&r.t===t&&r.up===(t==='NVDA'?58:49),t+': the tested chance card is the one chance of "up" ('+r.up+'%); no RSI line prints a second "higher 10 days later" percentage | '+JSON.stringify(r))}
 await c.close()}
ok(!errs.length,'no page errors '+errs.slice(0,2).join('|'));console.log(`judge_one: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
