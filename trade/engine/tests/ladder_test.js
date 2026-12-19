// Buy ladder (Mandana T/I): shown when the swing is intact, replaced by a clear note when the price broke below the swing low (never "filled" steps above the price)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
const elc=wolfData('trade/data/elc.json');   // the same local file the page is served (no network)
const all=Object.entries(elc.items).filter(([t,v])=>v.lv&&v.lv.lad);let broken=0,intact=0,checked=0;
// 6 symbols whose ladder is intact and 6 whose price broke the swing low (alphabetical, so the same ones on every run)
const isBr=([t,v])=>!!(v.lv.lad.br||v.px<v.lv.lad.lo);all.sort((a,b)=>a[0]<b[0]?-1:1);const pick=[...all.filter(x=>!isBr(x)).slice(0,6),...all.filter(isBr).slice(0,6)];
for(const [t,v] of pick){await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?s='+t+'#'+t,{waitUntil:'networkidle'});await p.waitForTimeout(1200);
  const r=await p.evaluate(()=>{const c=[...document.querySelectorAll('#view .sum')].find(x=>/Buy ladder/.test(x.textContent));if(!c)return null;
    const px=parseFloat((document.querySelector('#view h2 small')||{}).textContent.replace(/,/g,''));const rows=[...c.querySelectorAll('div')].filter(d=>/^B\d/.test(d.textContent.trim())&&d.children.length>=2).map(d=>parseFloat(d.children[1].textContent.replace(/,/g,'')));
    return {px,rows,note:/No ladder right now/.test(c.textContent)}});
  if(!r)continue;checked++;const lad=v.lv.lad,isBroken=lad.br||r.px<lad.lo;
  if(isBroken){broken++;ok(r.note&&r.rows.length===0,`${t}: broken ladder hidden with a note`)}else{intact++;ok(!r.note,`${t}: intact ladder shown`)}}
ok(checked>=Math.min(8,pick.length)&&checked>0,'checked '+checked+' of '+pick.length+' symbols with a ladder');ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(`ladder: ${P} passed, ${F} failed (intact ${intact}, broken ${broken})`);await b.close();process.exit(F?1:0)})()
