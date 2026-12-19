// App update check: a new version reloads the app once, but never when it was opened from a BUY/SELL alert (the question must stay)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const build=(H.match(/const BUILD='(\d+)'/)||[])[1];const b=await chromium.launch();
const M={open:{ZZT:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:WOLF_SIG_D,mkt:{ok:true}};   // a BUY that is valid now (see wolfReady in _offline.js)
const open=async(ver,url)=>{const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});await wolfReady(p,{m4:M,px:{ZZT:100}});
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:ver})}));
  await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+url,{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
ok(/^\d{9,}$/.test(build||''),'page has a build number');
// release check: the version file the phones poll must name the build of this page, or phones never (or forever) reload
{const lv=JSON.parse(fs.readFileSync(process.argv[3]||require('path').join(WOLF_ROOT,'trade/version.json'),'utf8')).v;ok(lv===build,'version.json equals the page build ('+lv+' / '+build+')')}
let p=await open(build,'');ok(!/[?&]v=/.test(await p.evaluate(()=>location.search)),'same version: no reload');await p.close();
p=await open('9999999999','');ok(/v=9999999999/.test(await p.evaluate(()=>location.search)),'new version: reloads');await p.close();
const [t,o]=Object.entries(M.open)[0];
p=await open('9999999999','?buy='+encodeURIComponent(t+'|m4|'+o.sig_d));ok(await p.$('#sheet #mtY')!==null,'opened from a BUY alert during an update: question stays');ok(!/v=9999999999/.test(await p.evaluate(()=>location.search)),'no reload under the question');await p.close();
console.log(`update: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
