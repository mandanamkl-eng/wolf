// Screenshot harness: node -r ../_offline.js shots.js <index.html> <outdir> <label> [iso time] [localStorage json] [path+query]
// Fixed clock, local data from this checkout, no network. Captures 360x740, 390x844, 1280x713 (first screen only).
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const [,,idx,out,label,when,ls,q]=process.argv;fs.mkdirSync(out,{recursive:true});const H=fs.readFileSync(idx,'utf8');
const b=await chromium.launch();const rep=[];
for(const [w,h] of [[360,740],[390,844],[1280,713]]){const p=await b.newPage({viewport:{width:w,height:h},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.clock.setFixedTime(new Date(when||'2026-12-14T21:42:00Z'));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  if(ls)await p.addInitScript(o=>{for(const[k,v]of Object.entries(o))localStorage.setItem(k,v)},JSON.parse(ls));
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(q||''),{waitUntil:'networkidle'});await p.waitForTimeout(1500);
  await p.screenshot({path:path.join(out,`${label}-${w}x${h}.png`)});
  rep.push({w,h,errs,text:(await p.evaluate(()=>document.body.innerText)).slice(0,1500)});await p.close()}
fs.writeFileSync(path.join(out,label+'.json'),JSON.stringify(rep,null,1));await b.close()})();
