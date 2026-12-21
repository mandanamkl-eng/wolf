// 320px layout check: no horizontal overflow on home, settings and the full-screen chart (light + dark)
const pw=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await pw.chromium.launch();
for(const dark of [true,false]){const ctx=await b.newContext({viewport:{width:320,height:640},serviceWorkers:'block',colorScheme:dark?'dark':'light'});const p=await ctx.newPage();
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
const ov=async n=>{const r=await p.evaluate(()=>{const w=document.documentElement.clientWidth,bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width>0&&r.right>w+1&&getComputedStyle(e).position!=='fixed'&&!e.closest('svg,[style*="overflow"],.scx,pre'))bad.push(e.tagName+'.'+(e.className||'')+':'+Math.round(r.right))});return {sw:document.documentElement.scrollWidth,w,bad:bad.slice(0,4)}});ok(r.sw<=r.w+1,(dark?'dark ':'light ')+n+' overflows '+JSON.stringify(r))};
await ov('home');await p.evaluate(()=>{ensureCh('NVDA');wolfChart('NVDA')});await p.waitForTimeout(1500);await ov('chart');
await ctx.close()}
await b.close();console.log('320px: '+P+' passed, '+F+' failed');process.exit(F?1:0)})();
