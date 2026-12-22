const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_wtest','0')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#diag',{waitUntil:'networkidle'});await p.waitForTimeout(4500);
await p.evaluate(()=>{location.hash='#diag'});await p.waitForTimeout(3000);const t=await p.evaluate(()=>{const e=document.getElementById('wtDiag');return e?e.innerText:null});
ok(t&&/WOLF self-check/.test(t)&&/Build 1798020000/.test(t)&&/Symbols loaded/.test(t)&&/focus\.json/.test(t),'diag panel: '+t);ok(errs.length===0,'no errors '+errs);
console.log(`diag: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
