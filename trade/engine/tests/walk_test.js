// Screen walker (21 Dec 2026): every page + symbol pages, 3 levels, light + dark, phone width.
// Checks per screen: page errors, bad text (undefined/NaN/null/[object/Infinity), colour vs sign (+ must not be red, - must not be green), empty cards, overflow, taps on every visible button/summary.
// Run: NODE_PATH=... WOLF_TEST_DATA=<snapshot> node -r ./_offline.js walk_test.js ../../index.html   (SHOTS=<dir> saves screenshots)
const pw=require('playwright');const fs=require('fs');(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const SH=process.env.SHOTS;if(SH)fs.mkdirSync(SH,{recursive:true});
const b=await pw.chromium.launch();let P=0,F=0;const fails=[];const rows=[];
const ok=(c,scr,m)=>{if(c)P++;else{F++;fails.push(scr+': '+m)}};
const SYMS=(process.env.WALK_SYMS||'NVDA,MU,BTC,SPY').split(',');
// WALK_ONLY=dark/beg runs one look and level, so that the parts can run beside each other. Two levels since 26 Dec 2026 (Advanced became Pro)
for(const dark of [true,false])for(const lvl of ['beg','pro']){if(process.env.WALK_ONLY&&process.env.WALK_ONLY!==(dark?'dark':'light')+'/'+lvl)continue;
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',colorScheme:dark?'dark':'light',hasTouch:true});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::|ERR_/.test(m.text()))errs.push('console: '+m.text())});
 await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(([l,d])=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_look',d?'dark':'light')},[lvl,dark]);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
 const tag=(dark?'dark':'light')+'/'+lvl;
 async function audit(name){
  const r=await p.evaluate(()=>{const bad=[],txt=document.body.innerText;const m=txt.match(/undefined|NaN|\[object|Infinity|\bnull\b|\$\s?NaN/g)||[];
   const cl=e=>{const c=getComputedStyle(e).color.match(/\d+/g).map(Number);return c};const wrong=[];
   document.querySelectorAll('#view *,#sheet *').forEach(e=>{if(e.children.length)return;const t=(e.textContent||'').trim();if(!/^[+\u2212\-]\d+(\.\d+)?%$/.test(t))return;const r=e.getBoundingClientRect();if(!r.width)return;const [R,G,B]=cl(e);const pos=t[0]==='+';if(pos&&R>G+40&&R>B+40)wrong.push(t+' red');if(!pos&&G>R+40&&G>B+40)wrong.push(t+' green')});
   const emptyL=[...document.querySelectorAll('#view .sum,#view .card')].filter(e=>e.getBoundingClientRect().height>0&&!e.closest('details:not([open])')&&e.innerText.trim().length<4).map(e=>e.className+'#'+e.id+' '+e.outerHTML.slice(0,90));const empty=emptyL.length;
   return {m:[...new Set(m)],wrong:wrong.slice(0,4),empty,emptyL:emptyL.slice(0,3),ov:document.documentElement.scrollWidth-document.documentElement.clientWidth}});
  ok(!r.m.length,tag+' '+name,'bad text '+r.m.join(','));ok(!r.wrong.length,tag+' '+name,'colour vs sign '+r.wrong.join('; '));ok(r.empty===0,tag+' '+name,'empty cards '+r.empty+' '+JSON.stringify(r.emptyL));ok(r.ov<=1,tag+' '+name,'horizontal overflow '+r.ov);
  if(SH&&lvl==='beg')await p.screenshot({path:SH+'/'+tag.replace('/','-')+'-'+name.replace(/\W+/g,'_')+'.png',fullPage:true}).catch(()=>{});
  rows.push([tag,name])}
 async function taps(name){const n=await p.evaluate(()=>[...document.querySelectorAll('#view button,#view summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.closest('a')}).length);
  const e0=errs.length;for(let i=0;i<Math.min(n,30);i++){const ok2=await p.evaluate(i=>{const l=[...document.querySelectorAll('#view button,#view summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.closest('a')});const e=l[i];if(!e)return false;if(/delete|clear|reset|remove|sign out|log out|erase/i.test(e.textContent||''))return false;e.click();return true},i).catch(()=>false);await p.waitForTimeout(40);
    await p.evaluate(()=>{const s=document.getElementById('sheet');if(s)s.remove()}).catch(()=>{})}
  ok(errs.length===e0,tag+' '+name,'errors after taps: '+errs.slice(e0).join(' | ').slice(0,200))}
 for(const pg of ['trade','sig','news','company','watch']){await p.evaluate(pg=>go(pg),pg);await p.waitForTimeout(900);await audit('page '+pg);await taps('page '+pg)}
 for(const s of SYMS){await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+s,{waitUntil:'networkidle'});await p.reload({waitUntil:'networkidle'});let has=false;for(let k=0;k<40&&!has;k++){await p.waitForTimeout(1000);has=await p.evaluate(()=>!!document.querySelector('.det'))}if(!has){ok(false,tag+' symbol '+s,'symbol page did not open');continue}await audit('symbol '+s);await taps('symbol '+s)}
 await p.evaluate(()=>{go('trade');setTimeout(()=>{const b=document.querySelector('[data-pg="trade"]');},0)});
 ok(errs.length===0,tag,'page errors: '+errs.slice(0,3).join(' | ').slice(0,300));
 await ctx.close()}
await b.close();console.log('screens audited: '+rows.length);fails.slice(0,60).forEach(f=>console.log('FAIL',f));console.log('walk: '+P+' passed, '+F+' failed');process.exit(F?1:0)})();
