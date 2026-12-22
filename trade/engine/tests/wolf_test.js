// The WOLF character: mood and words must follow the state of the app; tap opens and closes the reasons; every level; no motion when switched off.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch(),errs=[];
for(const [lv,w,rm] of [['beg',320,0],['adv',390,1],['pro',430,0]]){const c=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block',hasTouch:true,reducedMotion:rm?'reduce':'no-preference'});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await wolfReady(p,{clock:true,elc:false,px:{}});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForSelector('.wxS .wx');
 const o=await p.evaluate(()=>{const e=document.getElementById('mnStrip'),q=e.querySelector('.wxS').getBoundingClientRect(),m=e.querySelector('.skyM').getBoundingClientRect();return {m:m.top<q.top,wide:document.documentElement.scrollWidth<=innerWidth,one:document.querySelectorAll('.wxS').length}});
 ok(o.m,lv+': moons stay above the wolf');ok(o.wide,lv+': nothing wider than the screen at '+w);ok(o.one===1,lv+': one big wolf');
 const T={open:'2026-12-17T15:00:00Z',post:'2026-12-17T21:30:00Z',closed:'2026-12-19T15:00:00Z'};const say=async st=>{await p.clock.setFixedTime(new Date(T[st[1]]));return p.evaluate(([w,mk,at])=>{window.WOLFST=w;__wt.D.at=at?new Date(Date.now()-at).toISOString():'';const q=wolfNow();return q.m+'|'+q.txt},st)};
 ok(/^sell\|1 trade of yours/.test(await say([{sell:1,ready:2},'open',6e4])),lv+': a sale comes before everything');
 ok(/^call\|I found 2 signals that are valid now\. A test signal, not a promise/.test(await say([{ready:2},'open',6e4])),lv+': a valid signal is called, labelled as a test');
 ok(/^watch\|I follow 3 tracks/.test(await say([{wait:3},'open',6e4])),lv+': waiting ideas are only watched');
 ok(/^blind\|My last scan is old/.test(await say([{},'open',5*36e5])),lv+': old data = blind, no hunting');ok(/^blind\|I see nothing yet/.test(await say([{},'open',0])),lv+': no data is said');
 const z=await say([{},'closed',6e4]);ok(/^sleep\|/.test(z),lv+': closed market = asleep, got '+z);ok(/^rest\|/.test(await say([{},'post',6e4])),lv+': after the close = resting');
 const w0=()=>p.evaluate(()=>!document.querySelector('.wxV .w').hidden);const c1=()=>p.evaluate(()=>document.querySelector('.wxS').click());
 await c1();ok(await w0(),lv+': one tap opens the reasons');ok((await p.innerText('.wxV .w')).length>30,lv+': reasons have content');await c1();ok(!(await w0()),lv+': one tap closes them');
 await p.evaluate(()=>open('NVDA')&&0);await p.evaluate(()=>document.querySelector('#mnStrip .mnW[data-ft="NVDA"]')&&document.querySelector('#mnStrip .mnW[data-ft="NVDA"]').click());await p.waitForTimeout(900);
 ok(await p.evaluate(()=>document.querySelectorAll('#view .wxC .wx').length===1),lv+': the wolf is on the stock page');
 ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.wx .wxB')).animationName==='none')===!!rm,lv+': motion follows the phone setting');await c.close()}
ok(!errs.length,'no page errors '+errs.slice(0,3).join('|'));console.log(`wolf: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
