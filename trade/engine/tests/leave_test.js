// Leaving for the broker from an iPhone home-screen app: the app itself goes to the link, and the question comes back on return
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const M={open:{ZZT:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:WOLF_SIG_D,mkt:{ok:true}};const PID='ZZT|m4|'+WOLF_SIG_D;   // a BUY that is valid now (see wolfReady in _offline.js)
const open=async(ios,url,ls)=>{const p=await b.newPage({viewport:{width:390,height:1000},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await wolfReady(p,{m4:M,px:{ZZT:100}});
  await p.addInitScript(([ios,ls])=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_broker','etoro');for(const k in ls)localStorage.setItem(k,ls[k]);
    if(ios)Object.defineProperty(navigator,'standalone',{value:true,configurable:true});window.__navs=[];window.__nav=u=>window.__navs.push(u)},[ios,ls||{}]);
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(url||''),{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
// iPhone home-screen app: in-app navigation, remembered question, hint if still here
let p=await open(true,'?buy='+encodeURIComponent(PID));await p.click('#brGo');await p.waitForTimeout(300);
ok(JSON.stringify(await p.evaluate(()=>window.__navs))==='["https://www.etoro.com/markets/zzt"]','iPhone app: goes to the eToro link itself');
const bk=JSON.parse(await p.evaluate(()=>sessionStorage.getItem('wt_back')));ok(bk&&bk.pid===PID&&bk.k==='buy','question remembered');
await p.waitForTimeout(2000);ok(await p.isVisible('#brHint')&&/search for\s*ZZT/.test(await p.textContent('#brHint')),'still here after 2 s: hint with the symbol');
// came back and the app was reloaded: the question opens again
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2500);ok(await p.$('#sheet #mtY')!==null,'back in WOLF after reload: question again');ok(await p.evaluate(()=>sessionStorage.getItem('wt_back'))===null,'asked once');
await p.click('#mtN');await p.evaluate(()=>__wt.backAsk());await p.waitForTimeout(300);ok(await p.$('#sheet')===null,'not asked again');await p.close();
// came back, app not reloaded, sheet still open: nothing doubled
p=await open(true,'?buy='+encodeURIComponent(PID));await p.fill('#mtA','555');await p.click('#brGo');await p.evaluate(()=>__wt.backAsk());await p.waitForTimeout(300);ok(await p.inputValue('#mtA')==='555','sheet untouched on return');await p.close();
// sell
const pos={};pos[PID]={px:100,amt:200,ts:1};p=await open(true,'',{wt_pos:JSON.stringify(pos)});await p.click('[data-sold="'+PID+'"]');await p.waitForTimeout(400);await p.click('#sheet #brGo');await p.waitForTimeout(200);
ok((await p.evaluate(()=>window.__navs))[0]==='https://www.etoro.com/markets/zzt'&&JSON.parse(await p.evaluate(()=>sessionStorage.getItem('wt_back'))).k==='sell','sell: same');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2500);ok(await p.$('#sheet #mtS')!==null,'back: sell question again');await p.close();
// normal browser (Android, computer): ordinary new tab, app stays
p=await open(false,'?buy='+encodeURIComponent(PID));const pop=p.context().waitForEvent('page',{timeout:5000}).catch(()=>null);const href=await p.getAttribute('#brGo','href'),tgt=await p.getAttribute('#brGo','target');await p.click('#brGo');const np=await pop;
ok(!!np&&tgt==='_blank'&&/etoro\.com\/markets\/zzt/.test(href),'browser: opens a new tab (a popup opened; the link is eToro, target=_blank; the test network blocks the page itself)');ok((await p.evaluate(()=>window.__navs)).length===0&&await p.$('#sheet')!==null,'browser: WOLF stays with the question');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`leave: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
