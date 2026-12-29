// Moon + sigma (22 Dec 2026): Pro sees the exact sigma of each timeframe quietly in/under the moon, other levels do not; value equals the tile value.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',deviceScaleFactor:2,colorScheme:'dark'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2000);
const get=async lvl=>p.evaluate(async lvl=>{await ensureCh('NVDA');setLvl(lvl);const it=__wt.D.items.NVDA,h=moonCard('NVDA',it),d=document.createElement('div');d.innerHTML=h;d.id='mX';document.body.prepend(d);const z=it.tf['4h'].z;return {head:d.querySelector('.mnh').textContent,txt:d.innerText.replace(/\s+/g,' '),svgTxt:[...d.querySelectorAll('svg text')].map(x=>x.textContent),z:+z.toFixed(1),zs:Object.fromEntries(['15m','1h','4h','1d'].filter(f=>it.tf[f]).map(f=>[f,+it.tf[f].z.toFixed(1)])),rowz:[...d.querySelectorAll('.mnz')].map(x=>x.textContent)}},lvl);
const pr=await get('pro');const f=v=>(Math.abs(v)<0.05?'0.0':(v>0?'+':'−')+Math.abs(v).toFixed(1))+'σ';
ok(pr.svgTxt.length===0&&pr.txt.includes('· Momentum '+f(pr.z)),'Pro: sigma of the shown timeframe in the header, the moon itself stays clean (23 Dec 2026): '+JSON.stringify(pr.svgTxt)+' z='+pr.z);
ok(pr.rowz.length>=3&&Object.values(pr.zs).every(v=>pr.rowz.includes(f(v))),'Pro: every timeframe in the row shows its sigma | '+JSON.stringify([pr.rowz,pr.zs]));
ok(/4h · Momentum [+−]?[0-9.]+σ/.test(pr.txt),'Pro: header names the timeframe and calls the sigma Momentum (its name since 25 Dec 2026; before: Cycle Line): '+pr.txt.slice(0,120));
ok(pr.head.length>3&&!/cycle/i.test(pr.head),'Pro: the header never says Cycle Line: '+pr.head);
if(process.env.SHOTS)await (await p.$('#mX')).screenshot({path:process.env.SHOTS+'/moon-sigma-pro.png'});await p.evaluate(()=>document.getElementById('mX').remove());
// owner, 26 Dec 2026: two levels. A phone that still has Advanced saved gets the Pro moon
const ad=await get('adv');ok(ad.svgTxt.length===0&&ad.rowz.join()===pr.rowz.join(),'saved Advanced: the same moon as Pro: '+JSON.stringify([ad.svgTxt,ad.rowz]));
await p.evaluate(()=>document.getElementById('mX').remove());const be=await get('beg');ok(be.svgTxt.length===0&&be.rowz.length===0,'Simple: no sigma');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`moon sigma: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
