const {chromium}=require('playwright'),fs=require('fs');const TD=process.env.WOLF_TEST_DATA+'/trade/data/';
let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL '+m))};
// judge 26 Dec 2026: one age rule for the signal table. In market hours a table older than an hour is named as old on Home, on the answer card and in the header; a fresh one is not
(async()=>{const H=fs.readFileSync(process.argv[2]||(typeof WOLF_INDEX!=='undefined'?WOLF_INDEX:require('path').join(__dirname,'../../index.html')),'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch();
const J=JSON.parse(fs.readFileSync(TD+'elc.json','utf8')),A=Date.parse(J.at),NOW=A+8*6e4;
for(const h of [0.5,1.1,6])for(const lv of ['beg','pro']){const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();
 await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}});
 await p.clock.install({time:new Date(NOW)});
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 const E2=JSON.stringify(Object.assign({},J,{at:new Date(NOW-h*36e5).toISOString().replace(/\.\d+Z/,'Z')}));
 await p.route(/\/elc\.json/,r=>r.fulfill({body:E2,contentType:'application/json'}));
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'domcontentloaded'});await p.clock.runFor(3000);await p.waitForTimeout(600);
 const home=await p.evaluate(()=>({at:window.__ev('D.at'),fresh:window.__ev('dataFresh()'),mk:window.__ev('mktState().st'),head:[...document.querySelectorAll('#view h1,#view h2,#view .hero,#view .mlH')].map(e=>e.textContent.trim().replace(/\s+/g,' ').slice(0,90)).slice(0,5),hd:(document.querySelector('#mth b')||{}).textContent,sub:(document.querySelector('#mth .mut')||{}).textContent,cta:(document.querySelector('#mth .mlCta')||{}).textContent,bar:(document.querySelector('[data-tblage]')||{}).textContent,look:document.querySelectorAll('.mlLook').length,foot:document.getElementById('foot').textContent.slice(0,40)}));
 await p.evaluate(()=>window.__ev("open('PFE')"));for(let i=0;i<5;i++){await p.clock.runFor(900);await p.waitForTimeout(250)}
 const st=await p.evaluate(()=>({big:(document.querySelector('.actcard .big1')||{}).textContent,S:(document.querySelector('.wwS')||{}).textContent,L:(document.querySelector('.wwL')||{}).textContent,old:[...document.querySelectorAll('.actcard [data-tblold]')].map(e=>e.textContent),look:[...document.querySelectorAll('.actcard div.mut[data-nofold]')].map(e=>e.textContent).filter(x=>/short-term measure|4-hour view/.test(x))}));
 await p.evaluate(()=>window.__ev("go('sig')"));for(let i=0;i<3;i++){await p.clock.runFor(900);await p.waitForTimeout(250)}
 const sg=await p.evaluate(()=>({pg:window.__ev('PAGE'),old:[...document.querySelectorAll('#sgTodo [data-tblold]')].map(e=>e.textContent),ans:(document.querySelector('#view .mlAns')||{}).textContent||''}));
 const tag=h+' h old, '+lv+': ';
 if(h<1)ok(!sg.old.length,tag+'the Signals tab says nothing about age | '+sg.old);
 if(h<1){ok(home.fresh&&!/Signals from/.test(home.hd||'')&&!home.bar,tag+'Home and header say nothing about age | '+home.hd+' | '+home.bar);ok(!st.old.length&&st.look.every(x=>/has just turned up/.test(x)),tag+'the stock page reads as current | '+st.old+' | '+st.look)}
 else{ok(!home.fresh&&/^Signals from \d\d:\d\d.*WOLF is waiting for a fresh check\.$/.test(home.hd||'')&&!/to look at/.test(home.hd||'')&&home.look===0,tag+'Home headline names the time of the signals, no "things to look at" | '+home.hd);
  ok(!/Deadline passed|Watching only/.test(home.sub||'')&&(lv==='beg'?/^Nothing new is shown until WOLF's next check arrives/.test(home.sub||''):/Scan incomplete · entry paused/.test(home.sub||''))&&!/^Take a look$/.test(home.cta||''),tag+'the line under the headline and the gold button fit an old table | '+home.sub+' | '+home.cta);
  ok(/^signals \d+ h ago$/.test(home.bar||''),tag+'the header shows the age of the signals beside the price age | '+home.bar);
  ok(st.old.length===1&&/^Signals from \d\d:\d\d/.test(st.old[0]),tag+'the answer card carries the time of the signals | '+st.old);
  ok(sg.old.length===1&&/^Signals from \d\d:\d\d/.test(sg.old[0])&&!/passed its tests/.test(sg.ans),tag+'the Signals tab carries the time of the signals | '+sg.old+' | '+sg.ans);
  ok(st.look.length>0&&st.look.every(x=>!/has just/.test(x)&&/had turned up/.test(x)),tag+'no "has just turned up" from an old table | '+st.look)}
 await c.close()}
// market closed (Sunday 20 Dec 2026, 12:00 UTC): a table from after Friday's close is not old for a stock however many hours ago; a coin trades day and night, so for it 18 hours is old and 2 hours is not
for(const h of [2,18]){const SUN=Date.parse('2026-12-20T12:00:00Z'),c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();
 await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}});
 await p.clock.install({time:new Date(SUN)});
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 const E3=JSON.stringify(Object.assign({},J,{at:new Date(SUN-h*36e5).toISOString().replace(/\.\d+Z/,'Z')}));
 await p.route(/\/elc\.json/,r=>r.fulfill({body:E3,contentType:'application/json'}));
 await p.addInitScript(()=>{localStorage.setItem('wt_lvl','beg');localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'domcontentloaded'});await p.clock.runFor(3000);await p.waitForTimeout(600);
 const R={};for(const t of ['PFE','BTC']){await p.evaluate(t=>window.__ev("open('"+t+"')"),t);for(let i=0;i<5;i++){await p.clock.runFor(900);await p.waitForTimeout(250)}
  R[t]=await p.evaluate(()=>[...document.querySelectorAll('.actcard [data-tblold]')].map(e=>e.textContent))}
 const mk=await p.evaluate(()=>window.__ev('mktState().st'));
 ok(mk==='closed'&&R.PFE.length===0,'closed market, table '+h+' h old (after the close): a stock page is not called old | '+mk+' | '+R.PFE);
 if(h===2)ok(R.BTC.length===0,'closed market, table 2 h old: a coin page is not called old | '+R.BTC);
 else ok(R.BTC.length===1&&/^Signals from Sat 19 Dec, \d\d:\d\d/.test(R.BTC[0]),'closed market, table 18 h old: the coin page names day and time of the signals | '+R.BTC);
 await c.close()}
await b.close();console.log(`old table: ${P} passed, ${F} failed`);process.exit(F?1:0)})().catch(e=>{console.log(e.message);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
