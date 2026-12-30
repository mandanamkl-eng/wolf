// AI panic meter row: live average of the AI stocks, tested state (panic / first drop / ...), details and the live record on tap
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
const base=()=>({at:new Date(Date.now()-120e3).toISOString().slice(0,19)+'Z',ses:'reg',wx:null,cards:[{t:'SPY',n:'S&P 500',px:700,ch:0.5,sp:[1,2,3]},{t:'QQQ',n:'Nasdaq 100',px:600,ch:0.5,sp:[1,2,3]},{t:'BTC',n:'Bitcoin',px:47000,ch:-1,sp:[3,2,1]}],up:[],dn:[]});
const mk=async mv=>{const p=await (await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/movers\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(mv)}));
 await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','adv')});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let M=base();M.ai={k:'panic',sec:-8.07,br:82,n:49,worst:[['APLD',-17.8],['SNDK',-16.1],['AAOI',-16.5]],best:[]};M.lab={start:'2026-12-14',sig:[{d:'2026-12-15',k:'first',sec:-5.6,br:61,smh:300,r1:-1.8,d1:'2026-12-16'},{d:'2026-12-18',k:'panic',sec:-8.07,br:82,smh:280}]};
let p=await mk(M);let t=await p.$eval('#aim',e=>e.innerText.replace(/\s+/g,' '));
ok(/AI stocks/.test(t)&&/−8\.07%/.test(t)&&/82% (fell|down) 5%\+/.test(t)&&/PANIC DAY/.test(t),'panic row: '+t.slice(0,80));
ok(await p.$eval('#aim',e=>e.classList.contains('panic')&&e.querySelector('.more').getBoundingClientRect().height===0),'panic state marked, details closed');
ok(await p.$eval('#aim .r1',e=>{const r=[...e.children].map(c=>c.getBoundingClientRect()).filter(q=>q.width>0);return r.every(q=>q.left>=0&&q.right<=innerWidth)&&new Set(r.map(q=>Math.round((q.top+q.height/2)/14))).size<=2}),'on a phone: nothing cut off, at most two lines (the row may wrap since the larger text of 19 Dec 2026)');
await p.click('#aim .r1');await p.waitForTimeout(200);t=await p.$eval('#aim',e=>e.innerText.replace(/\s+/g,' '));
ok(/Hardest hit: APLD −17\.8%/.test(t)&&/79%/.test(t)&&/26%/.test(t)&&/Not advice/.test(t),'details: fallers, tested numbers');
ok(/Live record since 14 Dec 2026/.test(t)&&/18 Dec 2026\s*(🧲\s*)?panic · AI −8\.07% waiting/.test(t)&&/15 Dec 2026\s*(⚠️\s*)?first drop · AI −5\.6% SMH −1\.8% next day/.test(t),'live record, newest first, result or waiting');
await p.click('#aim .r1');await p.waitForTimeout(200);ok(await p.$eval('#aim',e=>!e.classList.contains('open')),'closes again');
for(const [k,lab] of [['first','FIRST DROP · wait'],['again','dropping again'],['down','weak day'],['up','strong day'],['normal','normal day']]){M=base();M.ai={k,sec:k==='up'?3.4:-5.5,br:40,n:49,worst:[],best:[]};M.lab={start:'2026-12-14',sig:[]};p=await mk(M);
 ok((await p.textContent('#aim .st')).includes(lab),k+' label: '+lab);if(k==='first')ok(await p.$eval('#aim',e=>e.classList.contains('first')),'first drop is amber');
 if(k==='up')ok(await p.$eval('#aim .r1 b',e=>e.textContent==='+3.4%'&&e.classList.contains('mku')),'up day is green with +');
 if(k==='normal'){await p.click('#aim .r1');ok(/no panic day or first drop since 14 Dec 2026/.test(await p.textContent('#aim')),'empty record text')}}
p=await mk(base());ok(!(await p.$('#aim'))&&!!(await p.$('#mk .pt')),'no AI data: no row, the rest works');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`ai row: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
